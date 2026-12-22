using System.Net;
using System.Text.Json;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Npgsql;

static class MediaTests
{
    const string Accept = "image/png, image/jpeg, text/plain;q=0.5";
    const string Preview = "image/webp, " + Accept;
    public static readonly string Root = Path.GetFullPath("../../../../../", AppContext.BaseDirectory);
    static void Check(bool ok, string message)
    {
        if (!ok) throw new Exception(message);
    }

    static async Task<HttpResponseMessage> Get(HttpClient client, string path, string accept)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Accept.ParseAdd(accept);
        return await client.SendAsync(request);
    }

    public static async Task Thumbnails(NpgsqlDataSource db, HttpClient client, HttpClient other, Func<int>? reads = null)
    {
        var png = await File.ReadAllBytesAsync(Path.Combine(Root, "public/models/cardigan.png"));
        using var upload = await client.PostAsJsonAsync("photos", new { image = Convert.ToBase64String(png) });
        var id = (await upload.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var path = "photos/" + id;
        var thumb = path + "?size=thumb";
        using var first = await Get(client, thumb, Preview);
        var bytes = await first.Content.ReadAsByteArrayAsync();
        Check(first.IsSuccessStatusCode && first.Headers.CacheControl is { Private: true, NoStore: true } &&
              first.Headers.Vary.Contains("Accept") && first.Headers.GetValues("X-Content-Type-Options").Single() == "nosniff",
              "Missing private preview headers.");
        // The account suite also runs on machines without the optional local Python environment.
        if (File.Exists(LocalPython.Find(new ConfigurationBuilder().AddEnvironmentVariables().Build(), Root))) {
            Check(first.Content.Headers.ContentType?.MediaType == "image/webp" && bytes.Length < png.Length &&
                  bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8), "Expected a smaller WebP preview.");
            using var warm = await Get(client, thumb, Preview);
            Check((await warm.Content.ReadAsByteArrayAsync()).SequenceEqual(bytes) && (reads == null || reads() == 1),
                  "A warm thumbnail read the original blob again.");
        } else Check(bytes.SequenceEqual(png), "Missing decoder lost the original.");

        using var foreign = await Get(other, thumb, Preview);
        Check(foreign.StatusCode == HttpStatusCode.NotFound && (reads == null || reads() == 1),
              "Another owner accessed the thumbnail or downloaded the blob.");
        foreach (var (url, accept) in new[] { (path, Preview), (thumb, Accept), (thumb, "image/webp;q=0, " + Accept) }) {
            using var full = await Get(client, url, accept);
            Check(full.Content.Headers.ContentType?.MediaType == "image/png" &&
                  (await full.Content.ReadAsByteArrayAsync()).SequenceEqual(png), "Unexpected thumbnail negotiation.");
        }
        // A deletion outside this app instance leaves its local cache warm.
        await using var delete = db.CreateCommand("delete from photos where id=$1");
        delete.Parameters.AddWithValue(id);
        Check(await delete.ExecuteNonQueryAsync() == 1, "Missing test image.");
        using var removed = await Get(client, thumb, Preview);
        Check(removed.StatusCode == HttpStatusCode.NotFound, "Warm thumbnail outlived its ownership row.");
    }

    public static async Task Run(NpgsqlDataSource db, HttpClient legacy, HttpClient other, string jpeg)
    {
        byte[] jpg = [255, 216, 255, 1];
        foreach (var accept in new[] { "*/*", "image/*", "image/png", "image/jpeg;q=0, */*" }) {
            using var text = await Get(legacy, jpeg, accept);
            Check(await text.Content.ReadAsStringAsync() == "data:image/jpeg;base64," + Convert.ToBase64String(jpg),
                  "Legacy photo response changed.");
        }
        using var binary = await Get(legacy, jpeg, Accept);
        Check(binary.Content.Headers.ContentType?.MediaType == "image/jpeg" &&
              (await binary.Content.ReadAsByteArrayAsync()).SequenceEqual(jpg), "JPEG changed.");
        Check(binary.Headers.CacheControl is { Private: true, NoStore: true } &&
              binary.Headers.Vary.Contains("Accept"), "Private photo cache headers missing.");
        using var tiny = await Get(legacy, jpeg + "?size=thumb", Preview);
        Check((await tiny.Content.ReadAsByteArrayAsync()).SequenceEqual(jpg), "Tiny JPEG was not preserved.");
        using var denied = await Get(other, jpeg, Accept);
        Check(denied.StatusCode == HttpStatusCode.NotFound, "Binary response escaped the owner's wardrobe.");

        // One isolated instance with in-memory Azure clients. The rest of the
        // suite continues to exercise the normal database-backed storage path.
        var storage = new Storage();
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { ContentRootPath = Root });
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Services.AddSingleton<PhotoThumbnails>();
        await using var app = builder.Build();
        app.MapWardrobes(db, null, storage);
        await app.StartAsync();
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single() + "/api/") };
        client.DefaultRequestHeaders.Add("X-Wardrobe", Guid.NewGuid().ToString());
        using var stranger = new HttpClient { BaseAddress = client.BaseAddress };
        stranger.DefaultRequestHeaders.Add("X-Wardrobe", Guid.NewGuid().ToString());
        await Thumbnails(db, client, stranger, () => storage.Last.Reads);
        client.DefaultRequestHeaders.Accept.ParseAdd(Accept);
        byte[] png = [137, 80, 78, 71, 13, 10, 26, 10, 0];
        var photo = new { image = Convert.ToBase64String(png) };
        using var upload = await client.PostAsJsonAsync("photos", photo);
        upload.EnsureSuccessStatusCode();
        var id = (await upload.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var path = "photos/" + id;
        var blob = storage.Last;
        using var unauthorized = await Get(other, new Uri(client.BaseAddress!, path).AbsoluteUri, Accept);
        Check(unauthorized.StatusCode == HttpStatusCode.NotFound && blob.Reads == 0,
              "Another wardrobe triggered a private blob download.");
        using var read = await client.GetAsync(path);
        Check(read.Content.Headers.ContentType?.MediaType == "image/png" &&
              (await read.Content.ReadAsByteArrayAsync()).SequenceEqual(png), "PNG bytes changed.");
        using var wrongType = await client.GetAsync("models/" + id);
        Check(wrongType.StatusCode == HttpStatusCode.NotFound, "Image served as a model.");
        Check(blob.Deletes == 0, "Deleted a saved blob.");

        blob.Stall = true;
        using var stop = new CancellationTokenSource();
        var pending = client.GetAsync(path, stop.Token);
        var limit = TimeSpan.FromSeconds(5);
        await blob.Reading.Task.WaitAsync(limit);
        stop.Cancel();
        try { await pending; throw new Exception("Photo read continued after cancellation."); }
        catch (OperationCanceledException) { }
        await blob.Stopped.Task.WaitAsync(limit);

        async Task Sql(string sql) {
            await using var q = db.CreateCommand(sql);
            await q.ExecuteNonQueryAsync();
        }
        async Task<StoredPhoto> FailedUpload() {
            var last = storage.Last;
            using var failure = await client.PostAsJsonAsync("photos", photo);
            Check(!failure.IsSuccessStatusCode && storage.Last != last, "Expected a new failed upload.");
            return storage.Last;
        }
        storage.Unconfirmed = true;
        Check((await FailedUpload()).Deletes == 0, "Deleted an unconfirmed upload.");
        storage.Unconfirmed = false;
        await Sql("""
            create function reject_photo() returns trigger language plpgsql as $$
            begin raise exception 'Synthetic insert failure'; end $$;
            create trigger reject_insert before insert on photos for each row execute function reject_photo();
            """);
        var rejected = await FailedUpload();
        Check(rejected.Deletes == 1 && rejected.Match == rejected.Version,
              "Rejected insert did not remove the exact confirmed upload.");
        storage.NoVersion = true;
        Check((await FailedUpload()).Deletes == 0, "Deleted an upload without a version.");
        storage.NoVersion = false;
        await Sql("""
            drop trigger reject_insert on photos;
            create constraint trigger reject_commit after insert on photos deferrable initially deferred
                for each row execute function reject_photo();
            """);
        Check((await FailedUpload()).Deletes == 0, "Deleted after an uncertain commit.");
        await Sql("drop trigger reject_commit on photos; drop function reject_photo();");
        Console.WriteLine("Passed binary and legacy photos, ownership, private headers, cancellation and upload cleanup.");
    }

    public sealed class Storage : BlobContainerClient
    {
        readonly Dictionary<string, StoredPhoto> files = new();
        public bool Unconfirmed;
        public bool NoVersion;
        public bool Offline;
        public Action? Used;
        public StoredPhoto Last = null!;
        public int Stored { get { lock (files) return files.Values.Count(f => f.Saved); } }
        public override BlobClient GetBlobClient(string blobName)
        {
            if (Offline) throw new RequestFailedException("Synthetic storage outage.");
            Used?.Invoke();
            lock (files) {
                if (!files.TryGetValue(blobName, out var file))
                    files[blobName] = file = new StoredPhoto(Unconfirmed, NoVersion);
                return Last = file;
            }
        }
    }

    public sealed class StoredPhoto(bool unconfirmed, bool noVersion) : BlobClient
    {
        public readonly ETag Version = new("\"new-upload\"");
        public ETag? Match;
        public int Reads;
        public int Deletes;
        public bool Saved;
        public bool Stall;
        public readonly TaskCompletionSource Reading = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public readonly TaskCompletionSource Stopped = new(TaskCreationOptions.RunContinuationsAsynchronously);
        BinaryData contents = null!;

        public override Task<Response<BlobContentInfo>> UploadAsync(BinaryData content)
        {
            contents = content;
            Saved = true;
            if (unconfirmed) throw new IOException("Synthetic lost acknowledgment.");
            var receipt = BlobsModelFactory.BlobContentInfo(noVersion ? default : Version,
                                                             default, null, null, null, null, 0);
            return Task.FromResult(Response.FromValue(receipt, null!));
        }

        public override async Task<Response<BlobDownloadResult>> DownloadContentAsync(CancellationToken cancellationToken)
        {
            Reads++;
            if (Stall) {
                Reading.TrySetResult();
                try { await Task.Delay(TimeSpan.FromSeconds(10), cancellationToken); }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) {
                    Stopped.TrySetResult();
                    throw;
                }
            }
            return Response.FromValue(BlobsModelFactory.BlobDownloadResult(contents), null!);
        }

        public override Task<Response<bool>> DeleteIfExistsAsync(DeleteSnapshotsOption snapshotsOption,
            BlobRequestConditions conditions, CancellationToken cancellationToken)
        {
            Deletes++;
            Saved = false;
            Match = conditions?.IfMatch;
            return Task.FromResult(Response.FromValue(true, null!));
        }
    }
}
