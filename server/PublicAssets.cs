using System.Diagnostics.CodeAnalysis;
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

    const string Packed = ".br";

    static bool Versioned(PathString path) =>
        (path.StartsWithSegments("/_expo/static") || path.StartsWithSegments("/assets")) &&
        Regex.IsMatch(path.Value!, @"[.-][0-9a-f]{32}\.(js|css|webp|png|jpe?g|svg|gif|woff2?|ttf)$");

    // Fonts and catalog pictures have plain names but change about once a year.
    static bool Lasting(PathString path) =>
        path.StartsWithSegments("/fonts") || path.StartsWithSegments("/catalog");

    // A packed script keeps the type of the script inside.
    sealed class PackedContentTypes(IContentTypeProvider types) : IContentTypeProvider
    {
        public bool TryGetContentType(string path, [MaybeNullWhen(false)] out string type) =>
            types.TryGetContentType(path.EndsWith(Packed) ? path[..^Packed.Length] : path, out type);
    }

    public static void AddPublicAssetCompression(this IServiceCollection services)
    {
        services.AddResponseCompression(options => options.MimeTypes = Compressible);
        services.Configure<BrotliCompressionProviderOptions>(o => o.Level = CompressionLevel.Optimal);
        services.Configure<GzipCompressionProviderOptions>(o => o.Level = CompressionLevel.Optimal);
    }

    public static void UsePublicAssets(this WebApplication app, string root, string? origin = null)
    {
        var disk = new PhysicalFileProvider(root);
        app.Lifetime.ApplicationStopped.Register(disk.Dispose);
        IFileProvider files = origin is null ? disk : new SharedPages(disk, origin);
        var types = new FileExtensionContentTypeProvider();
        types.Mappings[".glb"] = "model/gltf-binary";
        types.Mappings[".woff2"] = "font/woff2";
        var packed = new PackedContentTypes(types);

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
            // The build leaves a smaller copy next to each script. Without one, compress on the fly.
            branch.Use((ctx, next) => {
                var request = ctx.Request;
                if (Versioned(request.Path) && request.Headers.Range.Count == 0 &&
                    request.GetTypedHeaders().AcceptEncoding.Any(e => e.Value == "br" && e.Quality is null or > 0) &&
                    files.GetFileInfo(request.Path + Packed).Exists)
                    request.Path += Packed;
                return next(ctx);
            });
            branch.UseResponseCompression();
            branch.UseStaticFiles(new StaticFileOptions {
                FileProvider = files,
                ContentTypeProvider = packed,
                OnPrepareResponse = file => {
                    var response = file.Context.Response;
                    var path = file.Context.Request.Path.Value!;
                    if (path.EndsWith(Packed)) {
                        path = path[..^Packed.Length];
                        response.Headers.ContentEncoding = "br";
                    }
                    response.Headers.CacheControl = Versioned(path) && response.StatusCode < 400
                        ? "public, max-age=31536000, immutable"
                        : Lasting(path) && response.StatusCode < 400
                            // The app waits for its fonts. Checking each one again would delay every visit.
                            ? "public, max-age=604800, stale-while-revalidate=2592000" : "no-cache";
                    // Include the identity and 304 variants, even with no Accept-Encoding header.
                    if (packed.TryGetContentType(file.File.Name, out var mime) && Compressible.Contains(mime)) {
                        response.Headers.Vary = "Accept-Encoding";
                        if (response.Headers.ETag.Count > 0) response.Headers.ETag = "W/" + response.Headers.ETag;
                    }
                }
            });
        });
        // The app's own worker receives shared photos on the device. Without it the
        // request ends up here, where the photo is neither read nor kept.
        app.MapPost("/share", () => Results.LocalRedirect("/?share=missed", preserveMethod: false));
        app.MapFallbackToFile("index.html", new StaticFileOptions {
            FileProvider = files,
            OnPrepareResponse = file => file.Context.Response.Headers.TryAdd("Cache-Control", "no-cache")
        });
    }
}
