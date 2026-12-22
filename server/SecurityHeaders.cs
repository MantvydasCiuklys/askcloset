// Browser protections for pages, static files and API responses, including refusals.
static class SecurityHeaders
{
    // Clerk's published requirements for its hosted scripts, avatars and bot checks.
    // https://clerk.com/docs/guides/secure/best-practices/csp-headers
    const string ClerkChecks = "https://challenges.cloudflare.com https://*.protect.clerk.com";

    public static string Policy(string? issuer)
    {
        var scripts = issuer is null ? "" : $" {issuer} {ClerkChecks}";
        var connections = issuer is null ? "" : $" {issuer} https://*.protect.clerk.com:*";
        var images = issuer is null ? "" : " https://img.clerk.com";
        var frames = issuer is null ? "'none'" : $"'self' {ClerkChecks}";
        return string.Join("; ", [
            "default-src 'self'",
            $"script-src 'self'{scripts}",
            // React Native Web and Clerk both insert their styles at runtime.
            "style-src 'self' 'unsafe-inline'",
            // Photos, cutouts, recorded clips and 3D models stay in memory until saved.
            $"img-src 'self' data: blob:{images}",
            "media-src 'self' data: blob:",
            "font-src 'self' data:",
            $"connect-src 'self' data: blob:{connections}",
            "worker-src 'self' blob:",
            $"frame-src {frames}",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
            "frame-ancestors 'none'"
        ]);
    }

    public static void UseSecurityHeaders(this WebApplication app, ClerkSessions? clerk)
    {
        var policy = Policy(clerk?.Issuer);
        // A proxy terminates TLS, so rely on the configured origin and not on the request scheme.
        var https = clerk?.Origins.All(o => o.StartsWith("https://", StringComparison.Ordinal)) == true;
        app.Use((ctx, next) => {
            // Exception handling clears earlier headers. Set them as the response starts.
            ctx.Response.OnStarting(() => {
                var headers = ctx.Response.Headers;
                headers.ContentSecurityPolicy = policy;
                headers.XContentTypeOptions = "nosniff";
                headers.XFrameOptions = "DENY";
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()";
                if (https) headers.StrictTransportSecurity = "max-age=31536000";
                return Task.CompletedTask;
            });
            return next(ctx);
        });
    }
}
