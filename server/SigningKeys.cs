using Microsoft.IdentityModel.Tokens;

// The public signing keys of one Clerk instance. If a refresh fails, keep using
// the last verified set for a while, so a network problem between this server and
// Clerk does not reject people whose session tokens are still valid.
sealed class SigningKeys(HttpClient http, string address, TimeProvider clock)
{
    static readonly TimeSpan Fresh = TimeSpan.FromMinutes(10);
    static readonly TimeSpan RetryAfter = TimeSpan.FromSeconds(30);
    // Bounds how long a key that Clerk has withdrawn could still be accepted.
    static readonly TimeSpan Usable = TimeSpan.FromHours(6);

    sealed record KeySet(SecurityKey[] Keys, DateTimeOffset FetchedAt);
    readonly SemaphoreSlim refresh = new(1, 1);
    volatile KeySet current = new([], DateTimeOffset.MinValue);
    DateTimeOffset failedAt = DateTimeOffset.MinValue;

    // Null means that Clerk does not publish this key. An HttpRequestException
    // means that we cannot tell, so the caller must not treat it as a bad token.
    public async Task<SecurityKey?> Find(string id, CancellationToken stop)
    {
        var (key, age) = Lookup(id);
        if (key != null && age < Fresh) return key;
        // Never queue behind a slow refresh when a usable key is at hand.
        if (key != null && age < Usable) {
            if (!await refresh.WaitAsync(0, stop)) return key;
        } else await refresh.WaitAsync(stop);
        try {
            // Someone else may have refreshed the keys while this request waited.
            (key, age) = Lookup(id);
            if (key != null ? age < Fresh : age < RetryAfter) return key;
            if (age >= Usable) key = null;
            if (clock.GetUtcNow() - failedAt < RetryAfter)
                return key ?? throw new HttpRequestException("Signing keys are unavailable.");
            try {
                // The result serves everyone, so a caller that hangs up must not cancel it.
                current = new KeySet(await Fetch(), clock.GetUtcNow());
                return Lookup(id).Key;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) {
                failedAt = clock.GetUtcNow();
                if (key == null) throw;
                return key;
            }
        } finally { refresh.Release(); }
    }

    (SecurityKey? Key, TimeSpan Age) Lookup(string id)
    {
        var set = current;
        return (set.Keys.FirstOrDefault(k => k.KeyId == id), clock.GetUtcNow() - set.FetchedAt);
    }

    // Bounded by the timeout of the client.
    async Task<SecurityKey[]> Fetch()
    {
        var raw = await http.GetStringAsync(address);
        SecurityKey[] keys;
        try {
            keys = new JsonWebKeySet(raw).Keys
                .Where(k => k.Kty == "RSA" && (k.Use is null or "sig") && (k.Alg is null or "RS256"))
                .Cast<SecurityKey>().ToArray();
        }
        catch (Exception ex) when (ex is ArgumentException or System.Text.Json.JsonException) {
            throw new HttpRequestException("Unreadable signing keys.", ex);
        }
        // An error page or an empty set must not replace keys that still work.
        return keys.Length > 0 ? keys : throw new HttpRequestException("No signing keys published.");
    }
}
