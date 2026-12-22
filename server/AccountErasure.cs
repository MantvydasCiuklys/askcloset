using Azure.Storage.Blobs;
using Npgsql;

// Permanently removes everything stored for one signed-in account. Safe to repeat,
// so the app can retry after a lost response or a storage failure.
static class AccountErasure
{
    static readonly TimeSpan BlobDeadline = TimeSpan.FromSeconds(30);
    const int ParallelBlobs = 8;
    // An upload that was already running can still add a photo in the meantime.
    const int Passes = 3;

    public static async Task<IResult> Erase(NpgsqlDataSource db, BlobContainerClient? container,
                                            PhotoThumbnails thumbnails, HttpContext ctx, ILogger logger)
    {
        // The middleware already compared this header with the session. Requiring it
        // here means a deletion always names the account it was confirmed for.
        if (!ctx.Request.Headers.ContainsKey("X-Account-Scope")) return Results.BadRequest();
        var owner = (string)ctx.Items["owner"]!;

        // Do not stop halfway because the browser tab was closed after confirming.
        foreach (var id in await RemoveRows(db, owner)) thumbnails.Forget(owner, id);
        try {
            await RemoveBlobs(db, container, thumbnails, owner);
        }
        catch (Exception ex) when (ex is Azure.RequestFailedException or OperationCanceledException or
                                         InvalidOperationException or IOException or AggregateException) {
            // Rows of the remaining blobs are still there, so a retry can find them.
            logger.LogError("Account media could not be erased completely ({Reason})", ex.GetType().Name);
            return Results.StatusCode(503);
        }
        return Results.NoContent();
    }

    static async Task<List<Guid>> RemoveRows(NpgsqlDataSource db, string owner)
    {
        await using var connection = await db.OpenConnectionAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        foreach (var sql in new[] {
            "delete from wardrobes where owner=$1", "delete from wardrobe_claims where account=$1"
        }) {
            await using var remove = new NpgsqlCommand(sql, connection, transaction);
            remove.Parameters.AddWithValue(owner);
            await remove.ExecuteNonQueryAsync();
        }
        await using var photos = new NpgsqlCommand(
            "delete from photos where owner=$1 and content is not null returning id", connection, transaction);
        photos.Parameters.AddWithValue(owner);
        var removed = await ReadIds(photos);
        await transaction.CommitAsync();
        return removed;
    }

    static async Task RemoveBlobs(NpgsqlDataSource db, BlobContainerClient? container,
                                  PhotoThumbnails thumbnails, string owner)
    {
        using var deadline = new CancellationTokenSource(BlobDeadline);
        for (var pass = 0; ; pass++) {
            await using var remaining = db.CreateCommand("select id from photos where owner=$1");
            remaining.Parameters.AddWithValue(owner);
            var ids = await ReadIds(remaining);
            if (ids.Count == 0) return;
            // Never report success while a file is still there. A retry can finish the rest.
            if (container is null || pass == Passes) throw new InvalidOperationException("Photos were added during the deletion.");
            await RemoveBlobs(db, container, thumbnails, owner, ids, deadline.Token);
        }
    }

    static async Task RemoveBlobs(NpgsqlDataSource db, BlobContainerClient container, PhotoThumbnails thumbnails,
                                  string owner, List<Guid> ids, CancellationToken deadline)
    {
        var options = new ParallelOptions {
            MaxDegreeOfParallelism = ParallelBlobs, CancellationToken = deadline
        };
        await Parallel.ForEachAsync(ids, options, async (id, stop) => {
            await container.GetBlobClient(id.ToString()).DeleteIfExistsAsync(cancellationToken: stop);
            await using var forget = db.CreateCommand("delete from photos where id=$1 and owner=$2");
            forget.Parameters.AddWithValue(id);
            forget.Parameters.AddWithValue(owner);
            await forget.ExecuteNonQueryAsync(stop);
            thumbnails.Forget(owner, id);
        });
    }

    static async Task<List<Guid>> ReadIds(NpgsqlCommand command)
    {
        var ids = new List<Guid>();
        await using var rows = await command.ExecuteReaderAsync();
        while (await rows.ReadAsync()) ids.Add(rows.GetGuid(0));
        return ids;
    }
}
