using System.Text.Json;
using Microsoft.Extensions.FileProviders;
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
app.UseStaticFiles(new StaticFileOptions{FileProvider=web});
app.MapWardrobes(db, clerk, container);

app.MapPost("/api/analyze", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, body.Mode == "auto" ? PhotoMode.Auto : PhotoMode.Single, ctx.RequestAborted));
app.MapPost("/api/scan", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, body.Mode == "outfit" ? PhotoMode.Outfit : PhotoMode.FlatLay, ctx.RequestAborted));

var http=new HttpClient {Timeout=TimeSpan.FromSeconds(10)};
app.MapPost("/api/stylist", (Selection s, CancellationToken stop)=>Refine.Choose(s,http,config,stop));
app.MapGet("/api/weather",async (string city)=>{
    if(string.IsNullOrWhiteSpace(city)||city.Length>100)return Results.BadRequest();
    try {
        var geo=await http.GetFromJsonAsync<JsonElement>("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name="+Uri.EscapeDataString(city));
        if(!geo.TryGetProperty("results",out var rows)||rows.GetArrayLength()==0)return Results.NotFound();
        var place=rows[0];
        var lat=place.GetProperty("latitude").GetDouble();
        var lon=place.GetProperty("longitude").GetDouble();
        var response=await http.GetFromJsonAsync<JsonElement>(FormattableString.Invariant($"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,weather_code"));
        var now=response.GetProperty("current");
        var code=now.GetProperty("weather_code").GetInt32();
        var condition=code switch {0=>"Sunny",1 or 2=>"Partly cloudy", <=48=>"Cloudy",>=71 and <=77 or 85 or 86=>"Snowy",_=>"Rainy"};
        return Results.Ok(new{city=place.GetProperty("name").GetString(),condition,temp=(int)Math.Round(now.GetProperty("temperature_2m").GetDouble())});
    }catch(Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException){return Results.StatusCode(503);}
});
app.MapFallbackToFile("index.html",new StaticFileOptions{FileProvider=web});
app.Run();
record Photo(string Image, string? Mode = null);
