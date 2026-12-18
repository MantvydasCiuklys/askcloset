using System.IO.Compression;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;
using Microsoft.Net.Http.Headers;

static class PublicAssets
{
    static readonly string[] Compressible = [
        "text/html", "text/css", "text/plain", "text/javascript", "application/javascript",
        "application/json", "application/manifest+json", "image/svg+xml", "image/x-icon", "font/ttf"
    ];

    public static void AddPublicAssetCompression(this IServiceCollection services)
    {
        services.AddResponseCompression(options => options.MimeTypes = Compressible);
        services.Configure<BrotliCompressionProviderOptions>(o => o.Level = CompressionLevel.Optimal);
        services.Configure<GzipCompressionProviderOptions>(o => o.Level = CompressionLevel.Optimal);
    }

    public static void UsePublicAssets(this WebApplication app, string root)
    {
        var files = new PhysicalFileProvider(root);
        app.Lifetime.ApplicationStopped.Register(files.Dispose);
        var types = new FileExtensionContentTypeProvider();
        types.Mappings[".glb"] = "model/gltf-binary";
        types.Mappings[".woff2"] = "font/woff2";

        // Resolve / and /about/ before routing can select the SPA fallback.
        static bool OutsideApi(HttpContext ctx) => !ctx.Request.Path.StartsWithSegments("/api");
        app.UseWhen(OutsideApi, branch =>
            branch.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files }));
        app.UseRouting();

        // A terminal branch keeps compression away from APIs, routed pages and fallback responses.
        app.MapWhen(ctx => OutsideApi(ctx) && ctx.GetEndpoint() is null, branch => {
            // Each encoding has different bytes, so share a weak validator. StaticFileMiddleware
            // compares If-None-Match strictly, even for GET, unless we normalize the request.
            branch.Use((ctx, next) => {
                var request = ctx.Request.GetTypedHeaders();
                if (request.IfNoneMatch is { } tags && tags.Any(tag => tag.IsWeak))
                    request.IfNoneMatch = tags.Select(tag => tag.IsWeak ? new EntityTagHeaderValue(tag.Tag) : tag).ToList();
                return next(ctx);
            });
            branch.UseResponseCompression();
            branch.UseStaticFiles(new StaticFileOptions {
                FileProvider = files,
                ContentTypeProvider = types,
                OnPrepareResponse = file => {
                    var response = file.Context.Response;
                    var path = file.Context.Request.Path;
                    bool hashed = (path.StartsWithSegments("/_expo/static") || path.StartsWithSegments("/assets")) &&
                        Regex.IsMatch(file.File.Name, @"[.-][0-9a-f]{32}\.(js|css|webp|png|jpe?g|svg|gif|woff2?|ttf)$");
                    response.Headers.CacheControl = hashed && response.StatusCode < 400
                        ? "public, max-age=31536000, immutable" : "no-cache";
                    // Include the identity and 304 variants, even with no Accept-Encoding header.
                    if (types.TryGetContentType(file.File.Name, out var mime) && Compressible.Contains(mime)) {
                        response.Headers.Vary = "Accept-Encoding";
                        if (response.Headers.ETag.Count > 0) response.Headers.ETag = "W/" + response.Headers.ETag;
                    }
                }
            });
        });
        app.MapFallbackToFile("index.html", new StaticFileOptions {
            FileProvider = files,
            OnPrepareResponse = file => file.Context.Response.Headers.TryAdd("Cache-Control", "no-cache")
        });
    }
}
