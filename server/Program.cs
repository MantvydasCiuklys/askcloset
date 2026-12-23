using Npgsql;
using Azure.Storage.Blobs;

var builder = WebApplication.CreateBuilder(args);
var privateMode = builder.Configuration["RAILWAY_PRIVATE_MODE"];
if (privateMode is not (null or "true" or "false"))
    throw new InvalidOperationException("RAILWAY_PRIVATE_MODE must be true or false.");
if (privateMode == "true") {
    if (builder.Configuration["CLERK_ENVIRONMENT"] != "production")
        throw new InvalidOperationException("RAILWAY_PRIVATE_MODE requires CLERK_ENVIRONMENT=production.");

    // Keep infrastructure checks independent of application data and credentials.
    var healthOnly = builder.Build();
    healthOnly.UseSecurityHeaders(null);
    healthOnly.Run(ctx => {
        ctx.Response.Headers.CacheControl = "no-store";
        if (ctx.Request.Method == "GET" && ctx.Request.Path.Value == "/healthz")
            return ctx.Response.WriteAsJsonAsync(new { status = "private" });
        ctx.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        return Task.CompletedTask;
    });
    healthOnly.Run();
    return;
}

var root = Directory.GetCurrentDirectory();
var webRoot = Path.Combine(root,"dist");
Directory.CreateDirectory(webRoot);
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 8 * 1024 * 1024);
builder.Logging.AddFilter("Microsoft.AspNetCore",LogLevel.Warning);
builder.Services.AddSingleton<PhotoWorkers>();
builder.Services.AddSingleton<PhotoThumbnails>();
builder.Services.AddPublicAssetCompression();
builder.Services.AddRequestLimits();
var app = builder.Build();
var config = app.Configuration;
var clerk = ClerkSessions.FromConfiguration(config);
var db = NpgsqlDataSource.Create(config["FORMA_DB"] ?? throw new Exception("Set FORMA_DB or use npm start"));
await WardrobeApi.Initialize(db, clerk);

BlobContainerClient? container = null;
if (config["AZURE_STORAGE_CONNECTION_STRING"] is string connection) {
    container = new BlobContainerClient(connection, "forma-photos");
    await container.CreateIfNotExistsAsync();
}
if (config["CLERK_ENVIRONMENT"] == "production") {
    app.MapGet("/healthz", (HttpContext ctx) => {
        ctx.Response.Headers.CacheControl = "no-store";
        return Results.Ok(new { status = "ok" });
    });
}
app.UseSecurityHeaders(clerk);
app.UsePublicAssets(webRoot, clerk?.Origins.Single());
app.MapWardrobes(db, clerk, container);
// After the ownership check above, which identifies the account to count against.
app.UseRateLimiter();

app.MapAnalysis(new HttpClient { Timeout = TimeSpan.FromSeconds(10) });
app.Run();
record Photo(string Image, string? Mode = null);
