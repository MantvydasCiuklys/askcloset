using System.Buffers.Binary;
using System.Buffers.Text;
using System.ComponentModel;
using System.Diagnostics;

enum PhotoMode : byte { Single, FlatLay, Outfit, Auto, Turntable }
record VideoViews(string[] Frames, bool Reverse);

// Both workers are taken for a moment. The app waits and sends the photo again
// by itself, so a short queue never looks like a failed check.
sealed class Busy : IResult
{
    public const int Seconds = 2;
    public Task ExecuteAsync(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        ctx.Response.Headers.RetryAfter = Seconds.ToString(System.Globalization.CultureInfo.InvariantCulture);
        return Task.CompletedTask;
    }
}

// Each worker serves exactly one caller at a time. Reuse the most recently
// released process first so a sequential import only loads the models once.
sealed class PhotoWorkers(IConfiguration config, IHostApplicationLifetime lifetime,
                          ILogger<PhotoWorkers> logger) : IDisposable
{
    private readonly Stack<Process> idle = new();
    private readonly SemaphoreSlim capacity = new(2, 2);
    private readonly string python = LocalPython.Find(config, Directory.GetCurrentDirectory());

    // Keep a slot for ordinary single-photo checks during a reconstruction.
    private readonly SemaphoreSlim scans = new(1, 1);

    public Task<IResult> Analyze(string image, PhotoMode mode, CancellationToken aborted)
    {
        if (string.IsNullOrWhiteSpace(image)) return Task.FromResult<IResult>(Results.BadRequest());
        return ProcessRequest(() => Convert.FromBase64String(image), mode, aborted);
    }

    public async Task<IResult> Reconstruct(VideoViews views, CancellationToken aborted)
    {
        if (views.Frames is not { Length: 17 } ||
            views.Frames.Any(f => string.IsNullOrEmpty(f) || f.Length > 699052))
            return Results.BadRequest();
        if (!await scans.WaitAsync(0, aborted)) return Results.StatusCode(429);
        try {
            return await ProcessRequest(() => Pack(views), PhotoMode.Turntable, aborted);
        }
        finally { scans.Release(); }
    }

    private static byte[] Pack(VideoViews views)
    {
        // Size the packet before decoding. A full turn can be several MiB,
        // so avoid 17 temporary arrays, stream growth and a final copy.
        var size = 1;
        foreach (var encoded in views.Frames) {
            if (!Base64.IsValid(encoded, out var length) || length is < 128 or > 524288)
                throw new FormatException("Invalid scan frame");
            size += 4 + length;
        }
        var packet = new byte[size];
        packet[0] = views.Reverse ? (byte)1 : (byte)0;
        var offset = 1;
        foreach (var encoded in views.Frames) {
            var image = packet.AsSpan(offset + 4);
            if (!Convert.TryFromBase64String(encoded, image, out var length) ||
                image[0] != 255 || image[1] != 216)
                throw new FormatException("Invalid scan frame");
            BinaryPrimitives.WriteInt32BigEndian(packet.AsSpan(offset), length);
            offset += 4 + length;
        }
        return packet;
    }

    private async Task<IResult> ProcessRequest(Func<byte[]> read, PhotoMode mode, CancellationToken aborted)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(
            aborted, lifetime.ApplicationStopping);
        timeout.CancelAfter(TimeSpan.FromSeconds(mode switch {
            PhotoMode.Turntable => 100,
            PhotoMode.FlatLay or PhotoMode.Outfit => 45,
            _ => 35
        }));
        var stop = timeout.Token;

        if (!await capacity.WaitAsync(3000, stop)) return new Busy();
        try
        {
            var bytes = read();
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
        scans.Dispose();
    }
}
