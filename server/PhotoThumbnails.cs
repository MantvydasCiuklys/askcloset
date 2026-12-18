using System.Buffers.Binary;
using System.ComponentModel;
using System.Diagnostics;
using Microsoft.Extensions.Caching.Memory;

// A single lightweight Pillow worker keeps scrolling independent of the two ML
// workers. Overload or decoder failure falls back to the original in this GET.
sealed class PhotoThumbnails : IDisposable
{
    readonly MemoryCache cache = new(new MemoryCacheOptions { SizeLimit = 8 * 1024 * 1024 });
    readonly SemaphoreSlim admitted = new(4, 4);
    readonly SemaphoreSlim serial = new(1, 1);
    readonly string python;
    readonly string root;
    readonly CancellationToken stopping;
    readonly Timer idle;
    Process? worker;
    int jobs;
    long retryAfter;

    public PhotoThumbnails(IConfiguration config, IHostApplicationLifetime lifetime, IHostEnvironment environment)
    {
        root = environment.ContentRootPath;
        python = config["FORMA_PYTHON"] ?? Path.Combine(root, ".venv/bin/python");
        stopping = lifetime.ApplicationStopping;
        idle = new Timer(_ => {
            if (!serial.Wait(0)) return;
            try { Close(); }
            finally { serial.Release(); }
        }, null, Timeout.Infinite, Timeout.Infinite);
    }

    // A hit saves reading the original bytes. The caller must still check
    // the SQL ownership row for this request, including after a transfer.
    public byte[]? Lookup(string owner, Guid id) => cache.Get<byte[]>((owner, id));
    public void Forget(string owner, Guid id) => cache.Remove((owner, id));

    public async Task<byte[]?> Create(string owner, Guid id, ReadOnlyMemory<byte> original, CancellationToken stop)
    {
        if (original.Length is < 8192 or > 6 * 1024 * 1024 || !admitted.Wait(0)) return null;
        try {
            if (!await serial.WaitAsync(500, stop)) return null;
            try {
                if (stopping.IsCancellationRequested || Environment.TickCount64 < retryAfter) return null;
                if (Lookup(owner, id) is byte[] hit) return hit;
                using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stop, stopping);
                deadline.CancelAfter(1500);
                if (worker?.HasExited == true) Close();
                worker ??= Start();
                var preview = await Exchange(worker, original, deadline.Token);
                deadline.Token.ThrowIfCancellationRequested();
                if (preview == null) return null;
                return cache.Set((owner, id), preview, new MemoryCacheEntryOptions {
                    Size = Math.Max(1024, preview.Length),
                    AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5)
                });
            }
            catch (Exception e) when (e is IOException or Win32Exception or InvalidOperationException or OperationCanceledException) {
                // Never reuse a partial exchange or log photo data or decoder diagnostics.
                Close();
                stop.ThrowIfCancellationRequested();
                retryAfter = Environment.TickCount64 + 5000;
                return null;
            }
            finally {
                if (worker != null) {
                    if (++jobs >= 128) Close();
                    else idle.Change(30000, Timeout.Infinite);
                }
                serial.Release();
            }
        }
        finally { admitted.Release(); }
    }

    Process Start()
    {
        var process = Process.Start(new ProcessStartInfo(python, "-I -B vision/thumbnail.py") {
            RedirectStandardInput = true, RedirectStandardOutput = true,
            RedirectStandardError = true, UseShellExecute = false, WorkingDirectory = root
        })!;
        process.BeginErrorReadLine();
        return process;
    }

    static async Task<byte[]?> Exchange(Process process, ReadOnlyMemory<byte> original, CancellationToken stop)
    {
        using var cancel = stop.Register(() => Kill(process));
        var input = process.StandardInput.BaseStream;
        var output = process.StandardOutput.BaseStream;
        var header = new byte[4];
        BinaryPrimitives.WriteInt32BigEndian(header, original.Length);
        await input.WriteAsync(header, stop);
        await input.WriteAsync(original, stop);
        await input.FlushAsync(stop);
        await output.ReadExactlyAsync(header, stop);
        int size = BinaryPrimitives.ReadInt32BigEndian(header);
        if (size == 0) return null;
        if (size is < 20 or > 256 * 1024 || size >= original.Length) throw new IOException();
        var bytes = new byte[size];
        await output.ReadExactlyAsync(bytes, stop);
        if (!bytes.AsSpan(0, 4).SequenceEqual("RIFF"u8) || !bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8) ||
            BinaryPrimitives.ReadInt32LittleEndian(bytes.AsSpan(4)) != size - 8) throw new IOException();
        return bytes;
    }

    static void Kill(Process process)
    {
        try { if (!process.HasExited) process.Kill(); }
        catch (InvalidOperationException) { }
        catch (Win32Exception) when (process.HasExited) { }
    }

    void Close()
    {
        if (worker == null) return;
        Kill(worker);
        worker.WaitForExit(500);
        worker.Dispose();
        worker = null;
        jobs = 0;
    }

    public void Dispose()
    {
        serial.Wait();
        try {
            idle.Dispose();
            Close();
            cache.Dispose();
        }
        finally { serial.Release(); }
    }
}
