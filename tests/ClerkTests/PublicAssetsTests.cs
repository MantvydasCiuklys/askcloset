using System.IO.Compression;
using System.Net;
using Npgsql;

static class PublicAssetsTests
{
    public static async Task Run(NpgsqlDataSource db)
    {
        var root = Directory.CreateTempSubdirectory();
        try {
            const string script = "_expo/static/js/web/index-0123456789abcdef0123456789abcdef.js";
            const string photo = "assets/items/knit.0123456789abcdef0123456789abcdef.webp";
            const string unversioned = "_expo/static/js/web/index-1234.js";
            foreach (var name in new[] { "index.html", "about/index.html", "askcloset.svg", "favicon.ico",
                                        "font.woff2", "fonts/Lora.woff2", "catalog/jeans.webp", "api/secret.js", script, photo, unversioned }) {
                var path = Path.Combine(root.FullName, name);
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await File.WriteAllTextAsync(path, name);
            }

            var builder = WebApplication.CreateBuilder();
            builder.WebHost.UseUrls("http://127.0.0.1:0");
            builder.Logging.ClearProviders();
            builder.Services.AddSingleton<PhotoThumbnails>();
            builder.Services.AddPublicAssetCompression();
            await using var app = builder.Build();
            app.Use((ctx, next) => {
                ctx.Request.Scheme = "https";
                return next(ctx);
            });
            app.UseSecurityHeaders(null);
            app.UsePublicAssets(root.FullName, "https://closet.example");
            app.MapWardrobes(db, null, null);
            await app.StartAsync();
            using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };

            using var plain = await client.GetAsync(script);
            Check(plain.Headers.Vary.Contains("Accept-Encoding") && await plain.Content.ReadAsStringAsync() == script,
                  "Identity script was encoded or cannot vary by encoding.");
            foreach (var asset in new[] { script, photo }) {
                using var versioned = await client.GetAsync(asset);
                var cache = versioned.Headers.CacheControl;
                Check(cache?.MaxAge == TimeSpan.FromDays(365) && cache.Extensions.Any(v => v.Name == "immutable"),
                      $"Missing long cache on {asset}.");
            }
            foreach (var (path, expected) in new[] {
                ("/", "index.html"), ("about/", "about/index.html"), ("askcloset.svg", "askcloset.svg"),
                ("favicon.ico", "favicon.ico"), (script, script), (unversioned, unversioned)
            }) {
                foreach (var encoding in new[] { "br", "gzip" }) {
                    using var request = new HttpRequestMessage(HttpMethod.Get, path);
                    request.Headers.AcceptEncoding.ParseAdd(encoding);
                    using var result = await client.SendAsync(request);
                    Check(result.Content.Headers.ContentEncoding.Single() == encoding &&
                          result.Headers.Vary.Contains("Accept-Encoding"), $"Wrong encoding on {path}.");
                    await using var body = await result.Content.ReadAsStreamAsync();
                    using var reader = new StreamReader(encoding == "br"
                        ? new BrotliStream(body, CompressionMode.Decompress)
                        : new GZipStream(body, CompressionMode.Decompress));
                    Check(await reader.ReadToEndAsync() == expected, $"Wrong file for {path}.");
                    if (path != script) Check(result.Headers.CacheControl?.NoCache == true, $"Cached {path}.");
                    using var again = new HttpRequestMessage(HttpMethod.Get, path);
                    again.Headers.AcceptEncoding.ParseAdd(encoding);
                    again.Headers.IfNoneMatch.Add(result.Headers.ETag!);
                    using var unchanged = await client.SendAsync(again);
                    Check(unchanged.StatusCode == HttpStatusCode.NotModified && unchanged.Headers.Vary.Contains("Accept-Encoding"),
                          $"Revalidation failed for {path}.");
                }
            }
            foreach (var lasting in new[] { "fonts/Lora.woff2", "catalog/jeans.webp" }) {
                using var kept = await client.GetAsync(lasting);
                Check(kept.IsSuccessStatusCode && kept.Headers.CacheControl?.MaxAge == TimeSpan.FromDays(7), $"{lasting} is checked on every visit.");
            }
            // A copy packed by the build is sent as it is, with the type and cache of its script.
            var packed = new MemoryStream();
            await using (var pack = new BrotliStream(packed, CompressionLevel.SmallestSize, leaveOpen: true))
                await pack.WriteAsync("packed"u8.ToArray());
            await File.WriteAllBytesAsync(Path.Combine(root.FullName, script + ".br"), packed.ToArray());
            foreach (var (accept, expected) in new[] { ("br", "br"), ("gzip", "gzip"), ("br;q=0, gzip", "gzip"), ("", "") }) {
                using var request = new HttpRequestMessage(HttpMethod.Get, script);
                if (accept != "") request.Headers.AcceptEncoding.ParseAdd(accept);
                using var result = await client.SendAsync(request);
                var headers = result.Content.Headers;
                Check(string.Join(",", headers.ContentEncoding) == expected && headers.ContentType?.MediaType == "text/javascript" &&
                      result.Headers.CacheControl?.MaxAge == TimeSpan.FromDays(365) &&
                      result.Headers.Vary.Contains("Accept-Encoding"), $"Wrong packed script for '{accept}'.");
                if (expected == "br")
                    Check((await result.Content.ReadAsByteArrayAsync()).SequenceEqual(packed.ToArray()), "Packed script was changed.");
            }
            client.DefaultRequestHeaders.AcceptEncoding.ParseAdd("br, gzip");
            using var font = await client.GetAsync("font.woff2");
            Check(font.Content.Headers.ContentType?.MediaType == "font/woff2" && !font.Content.Headers.ContentEncoding.Any()
                && font.Headers.CacheControl?.NoCache == true, "WOFF2 served incorrectly.");
            using var deepLink = await client.GetAsync("closet");
            Check(deepLink.Headers.CacheControl?.NoCache == true && await deepLink.Content.ReadAsStringAsync() == "index.html",
                  "SPA fallback was encoded or cached.");
            using var secret = await client.GetAsync("api/secret.js");
            Check(secret.StatusCode == HttpStatusCode.Unauthorized, "Static files shadowed the API.");
            foreach (var path in new[] { "", "about/", script, "closet", "missing.js", "api/state" }) {
                using var response = await client.GetAsync(path);
                string Header(string name) => response.Headers.TryGetValues(name, out var values) ? values.Single() : "";
                var policy = Header("Content-Security-Policy");
                Check(policy.Contains("script-src 'self';") && policy.Contains("frame-ancestors 'none'") &&
                      !policy.Contains("unsafe-eval") && !policy.Contains("clerk") &&
                      Header("X-Content-Type-Options") == "nosniff" && Header("X-Frame-Options") == "DENY" &&
                      Header("Permissions-Policy").Contains("camera=(self)") && Header("Referrer-Policy") != "" &&
                      Header("Strict-Transport-Security") == "", $"Missing browser protection at /{path}.");
            }
            client.DefaultRequestHeaders.Add("X-Wardrobe", Guid.NewGuid().ToString());
            foreach (var path in new[] { "api/auth/config", "api/state", "api/unknown" }) {
                using var response = await client.GetAsync(path);
                Check(response.Headers.CacheControl is { Private: true, NoStore: true } &&
                      !response.Content.Headers.ContentEncoding.Any(), $"API response compressed or cached at {path}.");
            }
            Console.WriteLine("Passed Expo static compression, caching, security headers, default pages and API isolation.");
            client.DefaultRequestHeaders.AcceptEncoding.Clear();
            // Chat apps show the preview picture only when it has a full address.
            const string preview = "<meta property=\"og:image\" content=\"{0}/about/share.jpg\" />";
            foreach (var page in new[] { "index.html", "about/index.html" })
                await File.WriteAllTextAsync(Path.Combine(root.FullName, page), string.Format(preview, ""));
            foreach (var page in new[] { "", "about/", "wardrobe" })
                Check(await client.GetStringAsync(page) == string.Format(preview, "https://closet.example"),
                      $"No full picture address on /{page}.");
            // A share that misses the app's own worker returns to the app without its photo.
            using var share = await client.PostAsync("share", new MultipartFormDataContent { { new ByteArrayContent([1]), "photo", "a.jpg" } });
            Check(share.RequestMessage!.Method == HttpMethod.Get && share.RequestMessage.RequestUri!.Query == "?share=missed",
                  "A missed share did not return to the app.");
        } finally {
            root.Delete(recursive: true);
        }
    }

    static void Check(bool ok, string message)
    {
        if (!ok) throw new Exception(message);
    }
}
