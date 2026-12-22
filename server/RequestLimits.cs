using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

// Per-account request limits. They run after the ownership check, so an anonymous
// caller is already rejected and one account cannot use up another's allowance.
// Counters live in memory. With several server instances each keeps its own.
static class RequestLimits
{
    public const string Photos = "photos";
    public const string Scans = "scans";
    public const string Uploads = "uploads";
    public const string Stylist = "stylist";
    public const string Lookups = "lookups";

    // Marks requests that occupy one of the few photo workers.
    sealed class PhotoWork;

    public static TBuilder UsesPhotoWorker<TBuilder>(this TBuilder route, string policy)
        where TBuilder : IEndpointConventionBuilder =>
        route.WithMetadata(new PhotoWork()).RequireRateLimiting(policy);

    static string? Owner(HttpContext ctx) => ctx.Items["owner"] as string;

    // Refills in small steps, so an import over the limit only has to wait a few
    // seconds at a time. src/rateLimit.ts waits for up to ten.
    static readonly TimeSpan Step = TimeSpan.FromSeconds(6);

    static RateLimitPartition<string> Bucket(HttpContext ctx, int burst, int perMinute) =>
        RateLimitPartition.GetTokenBucketLimiter(Owner(ctx) ?? "", _ => new TokenBucketRateLimiterOptions {
            TokenLimit = burst, TokensPerPeriod = perMinute / 10, ReplenishmentPeriod = Step,
            AutoReplenishment = true, QueueLimit = 0
        });

    static RateLimitPartition<string> AtOnce(string key, int running, int waiting) =>
        RateLimitPartition.GetConcurrencyLimiter(key, _ => new ConcurrencyLimiterOptions {
            PermitLimit = running, QueueLimit = waiting, QueueProcessingOrder = QueueProcessingOrder.OldestFirst
        });

    // Slow or large requests of one account take turns.
    static RateLimitPartition<string> Turns(HttpContext ctx)
    {
        if (Owner(ctx) is not string owner || HttpMethods.IsGet(ctx.Request.Method))
            return RateLimitPartition.GetNoLimiter("");
        // The app checks photos one by one. Keep a worker free for everyone else.
        return ctx.GetEndpoint()?.Metadata.GetMetadata<PhotoWork>() is not null
            ? AtOnce("photo " + owner, 1, 2)
            // Uploads and saves hold several megabytes and a database connection. Waiting
            // ones hold neither, and a cancelled import removes all its photos at once.
            : AtOnce("write " + owner, 4, 200);
    }

    static RateLimitPartition<string> Window(HttpContext ctx, int count, TimeSpan window) =>
        RateLimitPartition.GetSlidingWindowLimiter(Owner(ctx) ?? "", _ => new SlidingWindowRateLimiterOptions {
            PermitLimit = count, Window = window, SegmentsPerWindow = 6, AutoReplenishment = true, QueueLimit = 0
        });

    public static IServiceCollection AddRequestLimits(this IServiceCollection services) =>
        services.AddRateLimiter(options => {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = (rejected, _) => {
                if (rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                    rejected.HttpContext.Response.Headers.RetryAfter =
                        Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                return ValueTask.CompletedTask;
            };
            options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                // A large wardrobe loads many thumbnails while scrolling.
                PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
                    Owner(ctx) is null ? RateLimitPartition.GetNoLimiter("") : Bucket(ctx, 900, 600)),
                PartitionedRateLimiter.Create<HttpContext, string>(Turns));
            options.AddPolicy(Photos, ctx => Bucket(ctx, 60, 30));
            options.AddPolicy(Scans, ctx => Window(ctx, 30, TimeSpan.FromHours(1)));
            options.AddPolicy(Uploads, ctx => Bucket(ctx, 90, 60));
            // Each call can cost money at the AI provider.
            options.AddPolicy(Stylist, ctx => Window(ctx, 60, TimeSpan.FromHours(1)));
            options.AddPolicy(Lookups, ctx => Bucket(ctx, 30, 20));
        });
}
