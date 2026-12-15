using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

// Only the configured Clerk instance selects the issuer, scripts and key set.
// Never follow an issuer or key URL supplied by an incoming token.
sealed class ClerkSessions
{
    readonly HttpClient http;
    readonly JsonWebTokenHandler tokens = new() { MaximumTokenSizeInBytes = 16_384 };
    readonly SemaphoreSlim refresh = new(1, 1);
    DateTimeOffset fetchedAt;
    SecurityKey[] keys = [];
    public string PublishableKey { get; }
    public string Issuer { get; }
    public HashSet<string> Origins { get; }

    public static ClerkSessions? FromConfiguration(IConfiguration config, HttpClient? client = null)
    {
        var key = config["CLERK_PUBLISHABLE_KEY"];
        var origins = config["CLERK_ALLOWED_ORIGINS"];
        if (key is null && origins is null) return null;
        return new ClerkSessions(key ?? "", origins ?? "", client);
    }

    ClerkSessions(string key, string origins, HttpClient? client)
    {
        http = client ?? new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) {
            Timeout = TimeSpan.FromSeconds(6), MaxResponseContentBufferSize = 256 * 1024
        };
        if (key.Length > 256 || !Regex.IsMatch(key, @"^pk_test_[A-Za-z0-9+/_-]+={0,2}\z"))
            throw new InvalidOperationException("Set a Clerk development publishable key.");
        var host = Base64UrlEncoder.Decode(key.Split('_', 3)[2].TrimEnd('='));
        if (!Regex.IsMatch(host, @"^[a-z0-9][a-z0-9-]{0,62}\.clerk\.accounts\.dev\$\z"))
            throw new InvalidOperationException("Invalid Clerk domain.");
        Issuer = "https://" + host[..^1];
        PublishableKey = key;
        Origins = origins.Split(',', StringSplitOptions.TrimEntries).ToHashSet(StringComparer.Ordinal);
        if (Origins.Count != 1) throw new InvalidOperationException("Configure one origin per environment.");
        foreach (var value in Origins)
            if (!Uri.TryCreate(value, UriKind.Absolute, out var u) ||
                !(u.Scheme == "https" || (u.Scheme == "http" && u.IsLoopback)) ||
                value != u.GetLeftPart(UriPartial.Authority) || u.UserInfo.Length != 0)
                throw new InvalidOperationException("Set CLERK_ALLOWED_ORIGINS to exact HTTPS origins.");
    }

    async Task<SecurityKey?> KeyFor(string id, CancellationToken stop)
    {
        await refresh.WaitAsync(stop);
        try {
            var age = DateTimeOffset.UtcNow - fetchedAt;
            if (age >= TimeSpan.FromMinutes(10) ||
                (age >= TimeSpan.FromSeconds(30) && !keys.Any(k => k.KeyId == id))) {
                var raw = await http.GetStringAsync(Issuer + "/.well-known/jwks.json", stop);
                keys = new JsonWebKeySet(raw).Keys
                    .Where(k => k.Kty == "RSA" && (k.Use is null or "sig") && (k.Alg is null or "RS256"))
                    .Cast<SecurityKey>().ToArray();
                fetchedAt = DateTimeOffset.UtcNow;
            }
            return keys.FirstOrDefault(k => k.KeyId == id);
        } finally { refresh.Release(); }
    }

    public async Task<string?> Owner(HttpRequest request)
    {
        if (!AuthenticationHeaderValue.TryParse(request.Headers.Authorization.ToString(), out var h) ||
            !h.Scheme.Equals("Bearer", StringComparison.OrdinalIgnoreCase) ||
            h.Parameter is not string encoded || !tokens.CanReadToken(encoded)) return null;
        try {
            var jwt = tokens.ReadJsonWebToken(encoded);
            if (jwt.Alg != SecurityAlgorithms.RsaSha256 || string.IsNullOrEmpty(jwt.Kid) ||
                jwt.Issuer != Issuer || jwt.IsEncrypted) return null;
            var key = await KeyFor(jwt.Kid, request.HttpContext.RequestAborted);
            if (key is null) return null;
            var result = await tokens.ValidateTokenAsync(jwt, new TokenValidationParameters {
                ValidateIssuer = true, ValidIssuer = Issuer,
                ValidateIssuerSigningKey = true, IssuerSigningKey = key, RequireSignedTokens = true,
                ValidAlgorithms = [SecurityAlgorithms.RsaSha256],
                ValidateLifetime = true, RequireExpirationTime = true, ClockSkew = TimeSpan.Zero,
                // Clerk session JWTs normally have no aud. Always require the signed azp instead.
                ValidateAudience = false
            });
            // Clerk omits sts on ordinary sessions. Never accept pending tasks or impersonation.
            if (!result.IsValid || jwt.Claims.Any(c => c.Type == "act") ||
                !jwt.TryGetPayloadValue<long>("nbf", out var from) || from <= 0 ||
                !jwt.TryGetPayloadValue<long>("exp", out var expires) ||
                !jwt.TryGetPayloadValue<long>("iat", out var issued) || issued <= 0 ||
                issued > DateTimeOffset.UtcNow.ToUnixTimeSeconds() || expires <= issued ||
                !Regex.IsMatch(jwt.Subject ?? "", @"^user_[A-Za-z0-9_-]+\z") ||
                !jwt.TryGetPayloadValue<string>("sid", out var sid) ||
                !Regex.IsMatch(sid ?? "", @"^sess_[A-Za-z0-9_-]+\z") ||
                !jwt.TryGetPayloadValue<string>("azp", out var party) || !Origins.Contains(party) ||
                (jwt.Claims.Any(c => c.Type == "sts") && (!jwt.TryGetPayloadValue<string>("sts", out var status) || status != "active")) ||
                (jwt.Audiences.Any() && !jwt.Audiences.Contains(party)) ||
                (request.Headers.ContainsKey("Origin") && request.Headers.Origin.ToString() != party))
                return null;
            // Bind the owner to this Clerk instance. Never use an email or client-supplied user id.
            return "clerk:" + Convert.ToHexString(SHA256.HashData(
                Encoding.UTF8.GetBytes(Issuer + "\n" + jwt.Subject)));
        } catch (Exception ex) when (ex is SecurityTokenException or ArgumentException or FormatException
                                     or System.Text.Json.JsonException or InvalidOperationException or OverflowException) {
            return null;
        }
    }
}
