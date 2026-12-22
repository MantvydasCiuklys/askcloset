using System.Net;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Npgsql;

// Outage handling, per-account limits and permanent deletion.
static class AccountTests
{
    static readonly TimeSpan Limit = TimeSpan.FromSeconds(10);
    static readonly byte[] Jpeg = [255, 216, 255, 1];

    static void Check(bool ok, string message)
    {
        if (!ok) throw new Exception(message);
    }

    static async Task<HttpResponseMessage> Expect(Task<HttpResponseMessage> request, int code)
    {
        var response = await request;
        Check((int)response.StatusCode == code,
              $"Expected {code} at {response.RequestMessage!.RequestUri!.AbsolutePath}, got {response.StatusCode}");
        return response;
    }

    static Task<HttpResponseMessage> Upload(HttpClient client) =>
        client.PostAsJsonAsync("photos", new { image = Convert.ToBase64String(Jpeg) });

    static async Task<long> Count(NpgsqlDataSource db, string table, string column, string owner)
    {
        await using var q = db.CreateCommand($"select count(*) from {table} where {column}=$1");
        q.Parameters.AddWithValue(owner);
        return (long)(await q.ExecuteScalarAsync())!;
    }

    public static async Task SigningKeys(ClerkSessions sessions, KeyHandler keys, ManualClock clock, Func<HttpRequest> request)
    {
        async Task Valid(int calls, string message) =>
            Check(await sessions.Owner(request()) != null && keys.Calls == calls, message);
        await Valid(1, "Rejected a valid session.");
        clock.Now += TimeSpan.FromMinutes(11);
        keys.Status = HttpStatusCode.ServiceUnavailable;
        await Valid(2, "A failed key refresh rejected a valid session.");
        await Valid(2, "Every request retried the unavailable key service.");
        clock.Now += TimeSpan.FromSeconds(31);
        await Valid(3, "The key service was not retried.");
        keys.Status = HttpStatusCode.OK;
        keys.Empty = true;
        clock.Now += TimeSpan.FromSeconds(31);
        await Valid(4, "An empty key set replaced working keys.");

        // One request waits for the slow service. Others continue with the known key.
        keys.Empty = false;
        keys.Gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        clock.Now += TimeSpan.FromSeconds(31);
        var waiting = sessions.Owner(request());
        Check(await sessions.Owner(request()).WaitAsync(Limit) != null, "A slow refresh rejected another request.");
        Check(!waiting.IsCompleted, "Expected a pending key refresh.");
        keys.Gate.SetResult();
        Check(await waiting.WaitAsync(Limit) != null && keys.Calls == 5, "Lost the refreshed keys.");
        keys.Gate = null;

        // Callers that hang up neither cancel a refresh nor start one each.
        keys.Gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        keys.Status = HttpStatusCode.ServiceUnavailable;
        clock.Now += TimeSpan.FromMinutes(11);
        using var gone = new CancellationTokenSource();
        var abandoned = request();
        abandoned.HttpContext.RequestAborted = gone.Token;
        var refresh = sessions.Owner(abandoned);
        gone.Cancel();
        keys.Gate.SetResult();
        await refresh.WaitAsync(Limit);
        keys.Gate = null;
        await Valid(6, "An abandoned request reset the retry spacing.");

        // Keys that could have been withdrawn hours ago are not trusted indefinitely.
        keys.Status = HttpStatusCode.ServiceUnavailable;
        clock.Now += TimeSpan.FromHours(7);
        foreach (var _ in Enumerable.Range(0, 2)) {
            try { await sessions.Owner(request()); }
            catch (HttpRequestException) { continue; }
            throw new Exception("Accepted a key without a recent check.");
        }
        keys.Status = HttpStatusCode.OK;
        clock.Now += TimeSpan.FromSeconds(31);
        Check(await sessions.Owner(request()) != null, "Did not recover after the outage.");
        Console.WriteLine("Passed signing-key outages, retry spacing, slow refreshes and expiry of old keys.");
    }

    public static async Task Quota(NpgsqlDataSource db, WebApplication app, MediaTests.Storage? storage,
                                   Func<WebApplication, HttpClient> connect)
    {
        using var client = connect(app);
        using var other = connect(app);
        // The limit in this app is three files. Parallel uploads must not slip past it.
        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => Upload(client)));
        Check(results.Count(r => r.StatusCode == HttpStatusCode.OK) == 3 &&
              results.Count(r => r.StatusCode == HttpStatusCode.InsufficientStorage) == 5, "Wrong number of saved files.");
        if (storage != null) Check(storage.Stored == 3, "A rejected upload stayed in blob storage.");
        await Expect(Upload(other), 200);
        var saved = results.First(r => r.IsSuccessStatusCode);
        var id = (await saved.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>()).GetProperty("id").GetString();
        await Expect(client.DeleteAsync("photos/" + id), 204);
        await Expect(Upload(client), 200);
        await Expect(Upload(client), 507);
    }

    // Sizes from before this version are read from the stored bytes.
    public static async Task QuotaBytes(NpgsqlDataSource db)
    {
        var owner = "quota-" + Guid.NewGuid();
        await using (var old = db.CreateCommand("insert into photos(id,owner,content) values (gen_random_uuid(),$1,$2)")) {
            old.Parameters.AddWithValue(owner);
            old.Parameters.AddWithValue(new byte[700]);
            await old.ExecuteNonQueryAsync();
        }
        var quota = new MediaQuota(10, 1000);
        Check(await quota.Fits(db, owner, 300) && !await quota.Fits(db, owner, 301), "Wrong stored size.");
        await using var connection = await db.OpenConnectionAsync();
        Check(!await quota.Insert(connection, null, Guid.NewGuid(), owner, new byte[301], 301) &&
              await quota.Insert(connection, null, Guid.NewGuid(), owner, new byte[300], 300) &&
              await Count(db, "photos", "owner", owner) == 2, "Wrong byte limit.");
        Console.WriteLine("Passed file and byte limits, parallel uploads and cleanup of rejected files.");
    }

    public static async Task Limits(WebApplication app, SemaphoreSlim running, TaskCompletionSource finish,
                                    Func<WebApplication, HttpClient> connect)
    {
        using var client = connect(app);
        using var other = connect(app);
        var first = client.PostAsync("work", null);
        Check(await running.WaitAsync(Limit), "The first photo did not start.");
        var queued = new[] { client.PostAsync("work", null), client.PostAsync("work", null) };
        // The queue is full once a request is turned away.
        var refused = client.PostAsync("work", null);
        var extra = await Task.WhenAny(queued.Append(refused)).WaitAsync(Limit);
        Check((await extra).StatusCode == HttpStatusCode.TooManyRequests, "One account queued without a limit.");
        var elsewhere = other.PostAsync("work", null);
        Check(await running.WaitAsync(Limit), "One account blocked the photo workers for another.");
        Check(!await running.WaitAsync(200), "One account used two photo workers at once.");
        finish.SetResult();
        await Expect(first.WaitAsync(Limit), 200);
        await Expect(elsewhere.WaitAsync(Limit), 200);
        var rest = await Task.WhenAll(queued.Append(refused)).WaitAsync(Limit);
        Check(rest.Count(r => r.StatusCode == HttpStatusCode.OK) == 2, "A queued photo was lost.");

        for (var i = 0; i < 2; i++) await Expect(client.GetAsync("costly"), 200);
        var limited = await Expect(client.GetAsync("costly"), 429);
        Check(limited.Headers.CacheControl?.NoStore == true, "A refusal could be cached.");
        Check(limited.Headers.RetryAfter?.Delta > TimeSpan.Zero, "A refusal did not say how long to wait.");
        await Expect(other.GetAsync("costly"), 200);
        Console.WriteLine("Passed separate account limits, photo queueing and refusal of excess requests.");
    }

    // Losing the limit of a costly route would otherwise go unnoticed.
    public static void Routes(WebApplication app)
    {
        var http = new HttpClient();
        app.MapAnalysis(http);
        var policies = ((IEndpointRouteBuilder)app).DataSources.SelectMany(s => s.Endpoints).OfType<RouteEndpoint>()
            .Select(e => (e.RoutePattern.RawText, Policy: e.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName))
            .Where(e => e.Policy != null).GroupBy(e => e.RawText!).ToDictionary(g => g.Key, g => g.First().Policy);
        foreach (var (route, policy) in new[] {
            ("/api/analyze", RequestLimits.Photos), ("/api/scan", RequestLimits.Photos),
            ("/api/reconstruct", RequestLimits.Scans), ("/api/stylist", RequestLimits.Stylist),
            ("/api/weather", RequestLimits.Lookups), ("/api/forecast", RequestLimits.Lookups),
            ("/api/photos", RequestLimits.Uploads), ("/api/models", RequestLimits.Uploads)
        })
            Check(policies.GetValueOrDefault(route) == policy, $"{route} lost its request limit.");
    }

    public static async Task Erasure(NpgsqlDataSource db, WebApplication plain, WebApplication blobs,
                                     MediaTests.Storage storage, Func<WebApplication, string, HttpClient> connect)
    {
        foreach (var app in new[] { plain, blobs }) {
            using var client = connect(app, "user_Erase");
            using var neighbor = connect(app, "user_Neighbor");
            foreach (var account in new[] { client, neighbor }) {
                using var save = new HttpRequestMessage(HttpMethod.Put, "state") {
                    Content = JsonContent.Create(new { items = Array.Empty<string>() })
                };
                save.Headers.Add("If-None-Match", "*");
                await Expect(account.SendAsync(save), 204);
                await Expect(Upload(account), 200);
                await Expect(Upload(account), 200);
            }
            var scope = (await client.GetFromJsonAsync<System.Text.Json.JsonElement>("auth/session")).GetProperty("scope").GetString()!;
            var kept = (await neighbor.GetFromJsonAsync<System.Text.Json.JsonElement>("auth/session")).GetProperty("scope").GetString()!;
            await using (var claim = db.CreateCommand("insert into wardrobe_claims values ($1,$2)")) {
                claim.Parameters.AddWithValue(Guid.NewGuid().ToString());
                claim.Parameters.AddWithValue(scope);
                await claim.ExecuteNonQueryAsync();
            }
            await Expect(client.DeleteAsync("account"), 400);
            client.DefaultRequestHeaders.Add("X-Account-Scope", kept);
            await Expect(client.DeleteAsync("account"), 401);
            client.DefaultRequestHeaders.Remove("X-Account-Scope");
            client.DefaultRequestHeaders.Add("X-Account-Scope", scope);
            Check(await Count(db, "wardrobes", "owner", scope) == 1, "An unconfirmed deletion removed data.");
            var stored = storage.Stored;
            if (app == blobs) {
                storage.Offline = true;
                await Expect(client.DeleteAsync("account"), 503);
                Check(await Count(db, "photos", "owner", scope) == 2, "Lost track of files that still exist.");
                storage.Offline = false;
                // Another tab keeps uploading for as long as files are being removed.
                storage.Used = () => {
                    using var late = db.CreateCommand("insert into photos (id, owner) values ($1,$2)");
                    late.Parameters.AddWithValue(Guid.NewGuid());
                    late.Parameters.AddWithValue(scope);
                    late.ExecuteNonQuery();
                };
                await Expect(client.DeleteAsync("account"), 503);
                storage.Used = null;
                Check(await Count(db, "photos", "owner", scope) > 0, "The outage test left nothing to retry.");
            }
            await Expect(client.DeleteAsync("account"), 204);
            await Expect(client.DeleteAsync("account"), 204);
            foreach (var (table, column) in new[] { ("wardrobes", "owner"), ("photos", "owner"), ("wardrobe_claims", "account") })
                Check(await Count(db, table, column, scope) == 0, $"Data left in {table}.");
            if (app == blobs) Check(storage.Stored == stored - 2, "Files left in blob storage.");
            Check(await client.GetStringAsync("state") == "null", "The deleted wardrobe is still readable.");
            // A tab that was still open cannot bring the old wardrobe back.
            using var late = new HttpRequestMessage(HttpMethod.Put, "state") {
                Content = JsonContent.Create(new { items = Array.Empty<string>() })
            };
            late.Headers.Add("If-Match", $"\"{Guid.NewGuid()}\"");
            await Expect(client.SendAsync(late), 412);
            Check(await Count(db, "wardrobes", "owner", kept) == 1 && await Count(db, "photos", "owner", kept) == 2,
                  "Deleting one account changed another.");
            neighbor.DefaultRequestHeaders.Add("X-Account-Scope", kept);
            await Expect(neighbor.DeleteAsync("account"), 204);
        }
        Console.WriteLine("Passed confirmed, repeatable account deletion with and without blob storage.");
    }
}

sealed class ManualClock : TimeProvider
{
    public DateTimeOffset Now = DateTimeOffset.UtcNow;
    public override DateTimeOffset GetUtcNow() => Now;
}
