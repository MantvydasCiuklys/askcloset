using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

// No cloud credentials, live provider, blob container or FORMA_DB. A brand new
// schema in a dedicated local test database is dropped on every exit.
var schema = "test_" + Guid.NewGuid().ToString("N");
var connection = new NpgsqlConnectionStringBuilder {
    Host = "127.0.0.1",
    Port = int.Parse(Environment.GetEnvironmentVariable("PGPORT") ?? "25496"),
    Database = "askcloset_tests", Username = "askcloset_test",
    Password = Environment.GetEnvironmentVariable("PGPASSWORD") ?? throw new Exception("Set local PGPASSWORD."),
    SearchPath = schema
};
await using var db = NpgsqlDataSource.Create(connection.ConnectionString);
async Task Sql(string sql) {
    await using var q = db.CreateCommand(sql);
    await q.ExecuteNonQueryAsync();
}
async Task<int> Count(string table) {
    await using var q = db.CreateCommand($"select count(*)::int from {table}");
    return (int)(await q.ExecuteScalarAsync())!;
}
static void Check(bool allowed, string message) {
    if (!allowed) throw new Exception(message);
}
static async Task Reject(Func<Task> action) {
    try { await action(); } catch (Exception e) when (e is InvalidOperationException or FormatException) { return; }
    throw new Exception("Accepted invalid account settings.");
}
const string origin = "http://localhost:5044";
const string domain = "closet-test.clerk.accounts.dev";
const string issuer = "https://" + domain;
static string Encode(string input) => Base64UrlEncoder.Encode(Encoding.UTF8.GetBytes(input));
string pk = "pk_test_" + Encode(domain + "$");
using var key = RSA.Create(2048);
using var foreign = RSA.Create(2048);
var jwks = new KeyHandler(key.ExportParameters(false), issuer);
using var keys = new HttpClient(jwks);
ClerkSessions? Settings(string? publishableKey, string? origins, string? stage = null, HttpClient? keyClient = null,
                        TimeProvider? clock = null) {
    var config = new ConfigurationManager();
    config["CLERK_PUBLISHABLE_KEY"] = publishableKey;
    config["CLERK_ALLOWED_ORIGINS"] = origins;
    config["CLERK_ENVIRONMENT"] = stage;
    return ClerkSessions.FromConfiguration(config, keyClient ?? keys, clock);
}
var clerk = Settings(pk, origin)!;
foreach (var (badKey, badOrigin) in new (string?,string?)[] {
    (null, origin), (pk, null), ("", ""), ("pk_test_@@", origin), (pk, "*"),
    (pk, "https://example.test/"), (pk, "http://example.test"), (pk, "https://a.test,https://b.test"),
    ("pk_test_" + Encode("test.example.com$"), origin)
}) await Reject(() => Task.FromResult(Settings(badKey, badOrigin)));

const string testSite = "https://askcloset-test.up.railway.app";
const string site = "https://app.example.test";
const string liveIssuer = "https://clerk.app.example.test";
static string LiveKey(string site) => "pk_live_" + Encode("clerk." + new Uri(site).Host + "$");
var liveKey = LiveKey(site);
Check(Settings(pk, origin, "development")!.Issuer == issuer, "Wrong local issuer.");
Check(Settings(pk, testSite, "test")!.Issuer == issuer, "Wrong test issuer.");
using var liveKeys = new HttpClient(new KeyHandler(key.ExportParameters(false), liveIssuer));
var production = Settings(liveKey, site, "production", liveKeys)!;
Check(production.Issuer == liveIssuer, "Wrong production issuer.");
foreach (var (badKey, badOrigin, stage) in new (string?,string?,string?)[] {
    (null, null, "test"), (pk, origin, ""), (pk, site, "prod"), (liveKey, site, null),
    (pk, testSite, "development"), (liveKey, origin, "development"), (pk, origin, "test"),
    (liveKey, testSite, "test"), (pk, "https://*.example.test", "test"), (pk, site + "," + site, "test"),
    (pk, site + "/", "test"), (pk, site, "production"), (pk.Replace("test", "live"), site, "production"),
    (liveKey, testSite, "production"), (LiveKey(testSite), testSite, "production"),
    (LiveKey(issuer), issuer, "production"), (liveKey, site + ":8443", "production"),
    (liveKey, "https://other.example.test", "production"), (LiveKey(origin), origin, "production")
}) await Reject(() => Task.FromResult(Settings(badKey, badOrigin, stage)));

string Jwt(string user, string? claim = null, object? value = null, RSA? signer = null,
           string tokenIssuer = issuer, string party = origin) {
    var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    var claims = new Dictionary<string, object?> {
        ["sub"] = user, ["iss"] = tokenIssuer, ["azp"] = party, ["sid"] = "sess_demo",
        ["nbf"] = now - 5, ["iat"] = now, ["exp"] = now + 60
    };
    if (claim != null) {
        if (value == null) claims.Remove(claim);
        else claims[claim] = value;
    }
    var message = Encode("""{"kid":"test","typ":"JWT","alg":"RS256"}""") + "." + Encode(JsonSerializer.Serialize(claims));
    var signature = (signer ?? key).SignData(Encoding.ASCII.GetBytes(message), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
    return message + "." + Base64UrlEncoder.Encode(signature);
}

var request = new DefaultHttpContext().Request;
request.Headers.Origin = site;
request.Headers.Authorization = "Bearer " + Jwt("user_A", tokenIssuer: liveIssuer, party: site);
Check(await production.Owner(request) != null, "Production rejected its own token.");
request.Headers.Authorization = "Bearer " + Jwt("user_A", party: site);
Check(await production.Owner(request) == null, "Production accepted a development issuer.");
request.Headers.Authorization = "Bearer " + Jwt("user_A", tokenIssuer: liveIssuer, party: testSite);
Check(await production.Owner(request) == null, "Production accepted a test origin.");

var keyService = new KeyHandler(key.ExportParameters(false), issuer);
using var keyClient = new HttpClient(keyService);
var clock = new ManualClock();
await AccountTests.SigningKeys(Settings(pk, origin, "development", keyClient, clock)!, keyService, clock, () => {
    var incoming = new DefaultHttpContext().Request;
    incoming.Headers.Authorization = "Bearer " + Jwt("user_A");
    return incoming;
});
var hostedPolicy = SecurityHeaders.Policy(liveIssuer);
Check(hostedPolicy.Contains($"script-src 'self' {liveIssuer} ") && hostedPolicy.Contains($"connect-src 'self' data: blob: {liveIssuer} ") &&
      !hostedPolicy.Contains("unsafe-eval"), "The page policy does not match the Clerk instance.");

async Task<WebApplication> Start(ClerkSessions? sessions, MediaTests.Storage? storage = null,
                                 int? files = null, Action<WebApplication>? routes = null) {
    var builder = WebApplication.CreateBuilder(new WebApplicationOptions { ContentRootPath = MediaTests.Root });
    builder.WebHost.UseUrls("http://127.0.0.1:0");
    builder.Logging.ClearProviders();
    builder.Services.AddSingleton<PhotoWorkers>();
    builder.Services.AddSingleton<PhotoThumbnails>();
    builder.Services.AddRequestLimits();
    // A tiny allowance keeps the test independent of the real numbers.
    builder.Services.Configure<RateLimiterOptions>(o => o.AddPolicy("costly", ctx =>
        RateLimitPartition.GetFixedWindowLimiter((string)ctx.Items["owner"]!, _ => new FixedWindowRateLimiterOptions {
            PermitLimit = 2, Window = TimeSpan.FromHours(1)
        })));
    if (files != null) builder.Configuration["FORMA_MEDIA_FILES"] = files.ToString();
    var app = builder.Build();
    await WardrobeApi.Initialize(db, sessions);
    app.MapWardrobes(db, sessions, storage);
    app.UseRateLimiter();
    routes?.Invoke(app);
    await app.StartAsync();
    return app;
}
static HttpClient Client(WebApplication app, string? token = null, string? device = null) {
    var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single() + "/api/") };
    if (token != null) client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    if (device != null) client.DefaultRequestHeaders.Add("X-Wardrobe", device);
    client.DefaultRequestHeaders.Add("Origin", origin);
    return client;
}
static async Task<HttpResponseMessage> Expect(Task<HttpResponseMessage> request, int code) {
    var response = await request;
    Check((int)response.StatusCode == code, $"Expected {code} at {response.RequestMessage!.RequestUri!.AbsolutePath}, got {response.StatusCode}");
    return response;
}
static object Closet(string name) => new { items = Array.Empty<string>(), name };
static async Task<string> Name(HttpClient client) => (await client.GetFromJsonAsync<JsonElement>("state")).GetProperty("name").GetString()!;
static Task<HttpResponseMessage> Move(HttpClient client, bool consent = true, bool pending = false) =>
    client.PostAsJsonAsync("auth/transfer", new { consent, local = Closet("pending"), pending });

await Sql($"create schema {schema}");
try {
    // Bootstrap an existing device using the original API protocol.
    var device = Guid.NewGuid().ToString();
    var other = Guid.NewGuid().ToString();
    await using var legacy = await Start(Settings(null, null));
    await PublicAssetsTests.Run(db);
    using var old = Client(legacy, device: device);
    using var original = Client(legacy, device: other);
    await Expect(old.PutAsJsonAsync("state", Closet("cloud")), 204);
    await Expect(original.PutAsJsonAsync("state", Closet("other")), 204);
    foreach (var text in new[] { "\\u0000", "\\ud83d" })
        await Expect(original.PutAsync("state", new StringContent($"{{\"items\":[\"{text}\"]}}",
            System.Text.Encoding.UTF8, "application/json")), 400);
    var file = await Expect(old.PostAsJsonAsync("photos", new { image = Convert.ToBase64String(new byte[]{255,216,255,1}) }), 200);
    var photo = "photos/" + (await file.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();
    await Expect(original.GetAsync(photo), 404);
    await MediaTests.Run(db, old, original, photo);
    HttpClient Device(WebApplication app) => Client(app, device: Guid.NewGuid().ToString());
    var limitedStorage = new MediaTests.Storage();
    await using (var small = await Start(null, files: 3)) await AccountTests.Quota(db, small, null, Device);
    await using (var small = await Start(null, limitedStorage, files: 3)) await AccountTests.Quota(db, small, limitedStorage, Device);
    await AccountTests.QuotaBytes(db);
    using var running = new SemaphoreSlim(0);
    var finish = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    await using (var busy = await Start(null, routes: app => {
        AccountTests.Routes(app);
        app.MapPost("/api/work", async (CancellationToken stop) => {
            running.Release();
            await finish.Task.WaitAsync(stop);
            return Results.Ok();
        }).UsesPhotoWorker(RequestLimits.Photos);
        app.MapGet("/api/costly", () => Results.Ok()).RequireRateLimiting("costly");
    })) await AccountTests.Limits(busy, running, finish, Device);

    await using var app = await Start(clerk);
    await WardrobeApi.Initialize(db, clerk); // Restart and retry additive migration.
    await Reject(() => WardrobeApi.Initialize(db, null));
    await Reject(() => WardrobeApi.Initialize(db, production));
    await Reject(() => WardrobeApi.Initialize(db, Settings("pk_test_" + Encode("different.clerk.accounts.dev$"), origin)));
    await Expect(old.GetAsync("state"), 401);
    var accountStorage = new MediaTests.Storage();
    await using (var blobs = await Start(clerk, accountStorage))
        await AccountTests.Erasure(db, app, blobs, accountStorage, (target, user) => Client(target, Jwt(user)));
    using var guest = Client(app, device: device);
    await Expect(guest.DeleteAsync("account"), 401);
    await Expect(guest.GetAsync("auth/config"), 200);
    await Expect(guest.GetAsync("state"), 401);
    await Expect(guest.GetAsync(photo), 401);
    await Expect(guest.PostAsJsonAsync("photos", new { image = "" }), 401);
    await Expect(guest.DeleteAsync(photo), 401);
    await Expect(Move(guest), 401);
    long later = DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 30;
    foreach (var token in new [] {
        "malformed", Jwt("user_A", signer: foreign), Jwt("user_A", "exp", 1),
        Jwt("user_A", "exp"), Jwt("user_A", "nbf"), Jwt("user_A", "nbf", later),
        Jwt("user_A", "iat", later), Jwt("user_A", "iat"), Jwt("user_A", "azp"),
        Jwt("user_A", "azp", "https://another.test"), Jwt("user_A", "sts", "pending"),
        Jwt("user_A", "sts", "revoked"), Jwt("user_A", "act", new { sub = "user_B" }),
        Jwt("user_A", "iss", "https://another.clerk.accounts.dev"), Jwt("user_A", "sid"),
        Jwt("user_A", "aud", "https://another.test"), Jwt("invalid")
    }) {
        using var rejected = Client(app, token);
        await Expect(rejected.GetAsync("state"), 401);
    }
    using var wrong = Client(app, Jwt("user_A"));
    wrong.DefaultRequestHeaders.Remove("Origin");
    wrong.DefaultRequestHeaders.Add("Origin", "https://wrong.test");
    await Expect(wrong.GetAsync("state"), 401);
    using var owner = Client(app, Jwt("user_A", "sts", "active"), device);
    using var second = Client(app, Jwt("user_A", "sid", "sess_second"));
    using var stranger = Client(app, Jwt("user_B"), device);
    var auth = await owner.GetFromJsonAsync<JsonElement>("auth/session");
    var scope = auth.GetProperty("scope").GetString();
    Check(scope != null && scope.StartsWith("clerk:"), "Missing scope");
    owner.DefaultRequestHeaders.Add("X-Account-Scope", scope);
    await MediaTests.Thumbnails(db, owner, stranger);
    stranger.DefaultRequestHeaders.Add("X-Account-Scope", scope);
    await Expect(stranger.GetAsync("state"), 401);
    stranger.DefaultRequestHeaders.Remove("X-Account-Scope");
    Check(jwks.Calls == 1, "Signing keys were not cached.");
    using var noOrigin = Client(app, Jwt("user_A"), device);
    noOrigin.DefaultRequestHeaders.Remove("Origin");
    await Expect(Move(noOrigin), 400);
    Console.WriteLine("Passed signed sessions, isolation, bad settings, guest access and activation guard.");

    await Expect(Move(owner, consent:false), 400);
    await Expect(Move(second), 400);
    using var missing = Client(app, Jwt("user_A"), Guid.NewGuid().ToString());
    await Expect(missing.PostAsJsonAsync("auth/transfer", new { consent = true }), 404);
    await Sql("""
        create function block_transfer() returns trigger language plpgsql as $$
        begin raise exception 'synthetic rollback'; end $$;
        create trigger block_transfer before update on photos for each row execute function block_transfer();
        """);
    await Expect(Move(owner), 500);
    Check(await Count("wardrobe_claims") == 0 && await Count("wardrobes") == 2, "Claim or wardrobe leaked after failure.");
    await Expect(owner.GetAsync(photo), 404);
    await Sql("drop trigger block_transfer on photos");
    await Expect(Move(owner), 204);
    Check(await Name(second) == "cloud", "Stale cache replaced cloud wardrobe.");
    var image = await Expect(second.GetAsync(photo), 200);
    Check(image.Headers.CacheControl?.NoStore == true, "Photo cached.");
    await Expect(stranger.GetAsync(photo), 404);
    await Expect(stranger.DeleteAsync(photo), 204);
    await Expect(owner.GetAsync(photo), 200);
    await Expect(Move(stranger), 409);
    using var conflict = Client(app, Jwt("user_A"), other);
    await Expect(Move(conflict), 409);
    Check(await Count("wardrobe_claims") == 1, "Conflicting transfer retired the source.");

    // A late first save, a stale update and a retried transfer cannot overwrite a more recent edit.
    await Expect(second.PutAsJsonAsync("state", Closet("stale")), 428);
    second.DefaultRequestHeaders.Add("If-None-Match", "*");
    await Expect(second.PutAsJsonAsync("state", Closet("stale")), 412);
    var etag = (await owner.GetAsync("state")).Headers.ETag!;
    owner.DefaultRequestHeaders.IfMatch.Add(etag);
    await Expect(owner.PutAsJsonAsync("state", Closet("updated")), 204);
    await Expect(owner.PutAsJsonAsync("state", Closet("updated")), 204);
    await Expect(owner.PutAsJsonAsync("state", Closet("stale")), 412);
    await Expect(Move(owner, pending:true), 204);
    Check(await Name(second) == "updated", "Replay changed the destination.");
    using var raceOne = Client(app, Jwt("user_B"), other);
    using var raceTwo = Client(app, Jwt("user_C"), other);
    var race = await Task.WhenAll(Move(raceOne, pending:true), Move(raceTwo, pending:true));
    Check(race.Count(r => r.StatusCode == HttpStatusCode.NoContent) == 1 && race.Count(r => r.StatusCode == HttpStatusCode.Conflict) == 1, "Two claims won.");
    Check(await Name(race[0].IsSuccessStatusCode ? raceOne : raceTwo) == "pending", "Pending edits lost.");
    using var fresh = Client(app, Jwt("user_Fresh"));
    Check(await fresh.GetStringAsync("state") == "null", "Unexpected wardrobe on first sign-in.");
    fresh.DefaultRequestHeaders.Add("If-None-Match", "*");
    var first = await Expect(fresh.PutAsJsonAsync("state", Closet("first")), 204);
    Check(first.Headers.ETag != null, "Missing initial revision.");
    await Expect(fresh.PutAsJsonAsync("state", Closet("first")), 204);
    await Expect(fresh.PutAsJsonAsync("state", Closet("later")), 412);

    // A shopper whose replies got lost can keep saving. Another device still can't overwrite that.
    using var phone = Client(app, Jwt("user_Phone"));
    using var laptop = Client(app, Jwt("user_Phone"));
    async Task<HttpResponseMessage> Put(HttpClient client, string name, string? match, Guid next, params Guid[] own) {
        using var request = new HttpRequestMessage(HttpMethod.Put, "state") { Content = JsonContent.Create(Closet(name)) };
        if (match == null) request.Headers.Add("If-None-Match", "*");
        else request.Headers.Add("If-Match", match);
        request.Headers.Add("X-Revision", next.ToString());
        request.Headers.Add("X-Own-Revisions", string.Join(',', own.Append(next)));
        return await client.SendAsync(request);
    }
    Guid one = Guid.NewGuid(), two = Guid.NewGuid(), three = Guid.NewGuid();
    var saved = await Expect(Put(phone, "one", null, one), 204);
    Check(saved.Headers.ETag!.Tag == $"\"{one}\"", "Chosen revision ignored.");
    await Expect(Put(phone, "two", null, two, one), 204);
    await Expect(Put(phone, "three", $"\"{one}\"", three, two), 204);
    await Expect(Put(laptop, "stale", $"\"{two}\"", Guid.NewGuid()), 412);
    await Expect(Put(laptop, "laptop", $"\"{three}\"", Guid.NewGuid()), 204);
    await Expect(Put(phone, "four", $"\"{one}\"", Guid.NewGuid(), two, three), 412);
    Check(await Name(phone) == "laptop", "A lost reply overwrote another device.");
    var upload = await Expect(fresh.PostAsJsonAsync("photos", new { image = Convert.ToBase64String(new byte[]{255,216,255,1}) }), 200);
    var fileId = (await upload.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    var stored = "photos/" + fileId;
    await Expect(stranger.GetAsync(stored), 404);
    await Expect(stranger.DeleteAsync(stored), 204);
    await Expect(fresh.GetAsync(stored), 200);
    // A delayed cleanup from an older tab must see current references, even
    // when an item was moved out of the wardrobe and into shopping history.
    fresh.DefaultRequestHeaders.Remove("If-None-Match");
    async Task Save(object data) {
        fresh.DefaultRequestHeaders.IfMatch.Clear();
        fresh.DefaultRequestHeaders.IfMatch.Add((await fresh.GetAsync("state")).Headers.ETag!);
        await Expect(fresh.PutAsJsonAsync("state", data), 204);
    }
    await Save(new { items = new[] { new { photo = fileId } } });
    await Expect(fresh.DeleteAsync(stored), 409);
    await Save(new { items = Array.Empty<string>(), shopping = new[] { new { piece = new { modelId = fileId.ToString().ToUpperInvariant() } } } });
    await Expect(fresh.DeleteAsync(stored), 409);
    await Expect(fresh.GetAsync(stored), 200);
    await Save(Closet("unlinked"));
    // An unavailable blob store must leave the ownership row for a later retry.
    var offlineBlob = Guid.NewGuid();
    await using (var seed = db.CreateCommand("insert into photos(id,owner) select $1,owner from photos where id=$2")) {
        seed.Parameters.AddWithValue(offlineBlob);
        seed.Parameters.AddWithValue(fileId);
        await seed.ExecuteNonQueryAsync();
    }
    var before = await Count("photos");
    await Expect(fresh.DeleteAsync("photos/" + offlineBlob), 503);
    Check(await Count("photos") == before, "Lost blob owner on failure.");
    await Expect(fresh.DeleteAsync(stored), 204);
    await Expect(fresh.DeleteAsync(stored), 204);
    await Expect(fresh.GetAsync(stored), 404);
    Console.WriteLine("Passed referenced media, unavailable blob storage and idempotent cleanup.");
    await Sql("delete from wardrobe_auth"); // Explicit rollback within this disposable schema.
    await WardrobeApi.Initialize(db, null);
    await Expect(old.GetAsync("state"), 401);
    await Expect(old.GetAsync(photo), 401);
    using var newDevice = Client(legacy, device: Guid.NewGuid().ToString());
    await Expect(newDevice.GetAsync("state"), 200);
    Console.WriteLine("Passed rollback, concurrent transfers, owner-only photos, replay, stale saves and retirement.");
} finally {
    await Sql($"drop schema {schema} cascade");
}

sealed class KeyHandler(RSAParameters key, string issuer) : HttpMessageHandler
{
    public int Calls;
    public HttpStatusCode Status = HttpStatusCode.OK;
    public bool Empty;
    public TaskCompletionSource? Gate;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken stop)
    {
        if (request.RequestUri?.AbsoluteUri != issuer + "/.well-known/jwks.json")
            throw new Exception("Unexpected signing-key request.");
        Calls++;
        if (Gate != null) await Gate.Task.WaitAsync(stop);
        var jwk = new { kty = "RSA", alg = "RS256", use = "sig", kid = "test",
            n = Base64UrlEncoder.Encode(key.Modulus!), e = Base64UrlEncoder.Encode(key.Exponent!) };
        return new HttpResponseMessage(Status) {
            Content = JsonContent.Create(new { keys = Empty ? [] : new[] { jwk } })
        };
    }
}
