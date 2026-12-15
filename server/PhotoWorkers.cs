using System.Buffers.Binary;
using System.ComponentModel;
using System.Diagnostics;

enum PhotoMode : byte { Single, FlatLay, Outfit, Auto }

// Each worker serves exactly one caller at a time. Reuse the most recently
// released process first so a sequential import only loads the models once.
sealed class PhotoWorkers(IConfiguration config, IHostApplicationLifetime lifetime,
                          ILogger<PhotoWorkers> logger) : IDisposable
{
    private readonly Stack<Process> idle = new();
    private readonly SemaphoreSlim capacity = new(2, 2);
    private readonly string python = config["FORMA_PYTHON"] ??
        Path.Combine(Directory.GetCurrentDirectory(), ".venv/bin/python");

    public async Task<IResult> Analyze(string image, PhotoMode mode, CancellationToken aborted)
    {
        if (string.IsNullOrWhiteSpace(image)) return Results.BadRequest();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(
            aborted, lifetime.ApplicationStopping);
        timeout.CancelAfter(TimeSpan.FromSeconds(mode is PhotoMode.FlatLay or PhotoMode.Outfit ? 45 : 35));
        var stop = timeout.Token;

        if (!await capacity.WaitAsync(3000, stop)) return Results.StatusCode(429);
        try
        {
            var bytes = Convert.FromBase64String(image);
            for (int attempt = 0; attempt < 2; ++attempt)
            {
                Process? process = null;
                try
                {
                    stop.ThrowIfCancellationRequested();
                    process = Acquire();
                    var result = await Exchange(process, bytes, mode, stop);
                    lock (idle)
                    {
                        stop.ThrowIfCancellationRequested();
                        idle.Push(process);
                        process = null;
                    }
                    return result.Length == 0 ? Results.UnprocessableEntity()
                        : Results.Bytes(result, "application/json");
                }
                catch (Exception e) when (e is IOException or Win32Exception or InvalidOperationException)
                {
                    stop.ThrowIfCancellationRequested();
                    // Never log a photo or an exception that could contain input data.
                    logger.LogWarning("Photo worker unavailable ({Reason})", e.GetType().Name);
                }
                finally
                {
                    // A partial exchange must never supply a reply to the next caller.
                    if (process != null) Close(process);
                }
            }
            return Results.StatusCode(503);
        }
        catch (FormatException) { return Results.BadRequest(); }
        catch (OperationCanceledException) when (stop.IsCancellationRequested)
        {
            return Results.StatusCode(504);
        }
        finally { capacity.Release(); }
    }

    private Process Acquire()
    {
        lock (idle)
        {
            while (idle.TryPop(out var worker))
            {
                if (!worker.HasExited) return worker;
                worker.Dispose();
            }
        }
        var process = Process.Start(new ProcessStartInfo(python, "vision/worker.py")
        {
            RedirectStandardInput = true, RedirectStandardOutput = true,
            RedirectStandardError = true, UseShellExecute = false
        })!;
        // Drain, without logging, any interpreter diagnostics.
        process.BeginErrorReadLine();
        return process;
    }

    private static async Task<byte[]> Exchange(Process process, byte[] image, PhotoMode mode, CancellationToken stop)
    {
        using var cancel = stop.Register(() => Kill(process));
        var input = process.StandardInput.BaseStream;
        var output = process.StandardOutput.BaseStream;
        byte[] header = new byte[5];
        header[0] = (byte)mode;
        BinaryPrimitives.WriteInt32BigEndian(header.AsSpan(1), image.Length);
        await input.WriteAsync(header, stop);
        await input.WriteAsync(image, stop);
        await input.FlushAsync(stop);

        // A length of zero means unprocessable image. Missing/truncated
        // responses throw EndOfStreamException and force worker replacement.
        await output.ReadExactlyAsync(header.AsMemory(0, 4), stop);
        int size = BinaryPrimitives.ReadInt32BigEndian(header);
        if (size is < 0 or > 32 * 1024 * 1024) throw new IOException("Invalid response size");
        var result = new byte[size];
        await output.ReadExactlyAsync(result, stop);
        return result;
    }

    private static void Kill(Process process)
    {
        try { if (!process.HasExited) process.Kill(); }
        catch (InvalidOperationException) { } // Already exited.
        catch (Win32Exception) when (process.HasExited) { }
    }

    private static void Close(Process process)
    {
        Kill(process);
        process.WaitForExit(1000);
        process.Dispose();
    }

    public void Dispose()
    {
        lock (idle)
        {
            while (idle.TryPop(out var process)) Close(process);
        }
        capacity.Dispose();
    }
}
