// Photo analysis, styling suggestions and weather. Every route costs worker time
// or an outside call, so each one names the limit that applies to it.
static class AnalysisApi
{
    public static void MapAnalysis(this WebApplication app, HttpClient http)
    {
        var config = app.Configuration;
        app.MapPost("/api/analyze", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
            workers.Analyze(body.Image, body.Mode == "auto" ? PhotoMode.Auto : PhotoMode.Single, ctx.RequestAborted))
            .UsesPhotoWorker(RequestLimits.Photos);
        app.MapPost("/api/scan", (HttpContext ctx, Photo body, PhotoWorkers workers) =>
            workers.Analyze(body.Image, body.Mode == "outfit" ? PhotoMode.Outfit : PhotoMode.FlatLay, ctx.RequestAborted))
            .UsesPhotoWorker(RequestLimits.Photos);
        app.MapPost("/api/reconstruct", (HttpContext ctx, VideoViews views, PhotoWorkers workers) =>
            workers.Reconstruct(views, ctx.RequestAborted))
            .UsesPhotoWorker(RequestLimits.Scans);

        app.MapPost("/api/stylist", (Selection s, CancellationToken stop) => Refine.Choose(s, http, config, stop))
            .RequireRateLimiting(RequestLimits.Stylist);
        app.MapGet("/api/weather", (string city, CancellationToken stop) =>
            ClosetWeather.Query(http, city, false, stop))
            .RequireRateLimiting(RequestLimits.Lookups);
        app.MapGet("/api/forecast", (string city, CancellationToken stop) =>
            ClosetWeather.Query(http, city, true, stop))
            .RequireRateLimiting(RequestLimits.Lookups);
    }
}
