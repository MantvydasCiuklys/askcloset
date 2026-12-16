using Microsoft.Extensions.FileProviders;
using Microsoft.AspNetCore.StaticFiles;
using Npgsql;
using Azure.Storage.Blobs;

var builder = WebApplication.CreateBuilder(args);
var root = Directory.GetCurrentDirectory();
var webRoot = Path.Combine(root,"dist");
Directory.CreateDirectory(webRoot);
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 8 * 1024 * 1024);
builder.Logging.AddFilter("Microsoft.AspNetCore",LogLevel.Warning);
builder.Services.AddSingleton<PhotoWorkers>();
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
var web = new PhysicalFileProvider(webRoot);
app.UseDefaultFiles(new DefaultFilesOptions{FileProvider=web});
var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".glb"] = "model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions{FileProvider=web,ContentTypeProvider=contentTypes});
app.MapWardrobes(db, clerk, container);

app.MapPost("/api/analyze", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, body.Mode == "auto" ? PhotoMode.Auto : PhotoMode.Single, ctx.RequestAborted));
app.MapPost("/api/scan", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, body.Mode == "outfit" ? PhotoMode.Outfit : PhotoMode.FlatLay, ctx.RequestAborted));

app.MapPost("/api/reconstruct", (HttpContext ctx, VideoViews views, PhotoWorkers workers) =>
    workers.Reconstruct(views, ctx.RequestAborted));

var http=new HttpClient {Timeout=TimeSpan.FromSeconds(10)};
app.MapPost("/api/stylist", (Selection s, CancellationToken stop)=>Refine.Choose(s,http,config,stop));
app.MapGet("/api/weather", (string city, CancellationToken stop) =>
    ClosetWeather.Query(http, city, false, stop));
app.MapGet("/api/forecast", (string city, CancellationToken stop) =>
    ClosetWeather.Query(http, city, true, stop));
app.MapFallbackToFile("index.html",new StaticFileOptions{FileProvider=web});
app.Run();
record Photo(string Image, string? Mode = null);
