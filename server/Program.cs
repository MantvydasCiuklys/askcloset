using System.Security.Cryptography;
using System.Text;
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
var db = NpgsqlDataSource.Create(config["FORMA_DB"] ?? throw new Exception("Set FORMA_DB or use npm start"));
await using (var setup = db.CreateCommand("""
    create table if not exists wardrobes (owner text primary key, content jsonb not null);
    create table if not exists photos (id uuid primary key, owner text not null, content bytea);
    """))
    await setup.ExecuteNonQueryAsync();

BlobContainerClient? container = null;
if (config["AZURE_STORAGE_CONNECTION_STRING"] is string connection) {
    container = new BlobContainerClient(connection, "forma-photos");
    await container.CreateIfNotExistsAsync();
}
var web = new PhysicalFileProvider(webRoot);
app.UseDefaultFiles(new DefaultFilesOptions{FileProvider=web});
app.UseStaticFiles(new StaticFileOptions{FileProvider=web});
app.Use(async (ctx,next)=>{
    if (ctx.Request.Path.StartsWithSegments("/api")) {
        ctx.Response.Headers.CacheControl="private, no-store";
        if (!Guid.TryParseExact(ctx.Request.Headers["X-Wardrobe"],"D",out var token)) {
            ctx.Response.StatusCode=401;
            return;
        }
        ctx.Items["owner"]=Convert.ToHexString(SHA256.HashData(token.ToByteArray()));
    }
    await next(ctx);
});
string Owner(HttpContext ctx)=>(string)ctx.Items["owner"]!;
app.MapGet("/api/state", async (HttpContext ctx)=>{
    await using var q = db.CreateCommand("select content::text from wardrobes where owner=$1");
    q.Parameters.AddWithValue(Owner(ctx));
    return Results.Text((string?)await q.ExecuteScalarAsync()??"null","application/json");
});
app.MapPut("/api/state", async (HttpContext ctx,JsonElement state)=>{
    if(!state.TryGetProperty("items",out var items)||items.ValueKind!=JsonValueKind.Array) return Results.BadRequest();
    await using var q = db.CreateCommand("""
        insert into wardrobes (owner,content) values ($1,$2::jsonb)
        on conflict (owner) do update set content=excluded.content
        """);
    q.Parameters.AddWithValue(Owner(ctx));
    q.Parameters.AddWithValue(state.GetRawText());
    await q.ExecuteNonQueryAsync();
    return Results.NoContent();
});
app.MapPost("/api/photos",async (HttpContext ctx,Photo body)=>{
    var id=Guid.NewGuid();
    byte[] bytes;
    try{bytes=Convert.FromBase64String(body.Image);}catch(FormatException){return Results.BadRequest();}
    if(!(bytes.AsSpan().StartsWith(new byte[]{137,80,78,71,13,10,26,10})||bytes.AsSpan().StartsWith(new byte[]{255,216,255})))
        return Results.BadRequest();
    if(container!=null) await container.GetBlobClient(id.ToString()).UploadAsync(new BinaryData(bytes));
    await using var q = db.CreateCommand("insert into photos (id,owner,content) values ($1,$2,$3)");
    q.Parameters.AddWithValue(id);
    q.Parameters.AddWithValue(Owner(ctx));
    q.Parameters.AddWithValue(NpgsqlTypes.NpgsqlDbType.Bytea, container==null?bytes:DBNull.Value);
    await q.ExecuteNonQueryAsync();
    return Results.Ok(new {id});
});
app.MapGet("/api/photos/{id:guid}",async (HttpContext ctx,Guid id)=>{
    await using var q = db.CreateCommand("select content from photos where id=$1 and owner=$2");
    q.Parameters.AddWithValue(id);
    q.Parameters.AddWithValue(Owner(ctx));
    var value=await q.ExecuteScalarAsync();
    if(value is null) return Results.NotFound();
    byte[] bytes;
    if(value is byte[] data) bytes=data;
    else if(container!=null) bytes=(await container.GetBlobClient(id.ToString()).DownloadContentAsync()).Value.Content.ToArray();
    else return Results.NotFound();
    var mime=bytes[0]==137?"image/png":"image/jpeg";
    return Results.Text("data:"+mime+";base64,"+Convert.ToBase64String(bytes));
});
app.MapDelete("/api/photos/{id:guid}",async (HttpContext ctx,Guid id)=>{
    await using var q=db.CreateCommand("delete from photos where id=$1 and owner=$2");
    q.Parameters.AddWithValue(id);
    q.Parameters.AddWithValue(Owner(ctx));
    if(await q.ExecuteNonQueryAsync()==1 && container!=null) await container.GetBlobClient(id.ToString()).DeleteIfExistsAsync();
    return Results.NoContent();
});

app.MapPost("/api/analyze", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, false, ctx.RequestAborted));
app.MapPost("/api/scan", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
    workers.Analyze(body.Image, true, ctx.RequestAborted));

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
record Photo(string Image);
