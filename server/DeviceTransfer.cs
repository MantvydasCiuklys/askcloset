using System.Security.Cryptography;
using System.Text.Json;
using Npgsql;

record TransferRequest(bool Consent, JsonElement? Local, bool Pending);

static class DeviceTransfer
{
    // Match the exact UUID byte order and uppercase digest used by the original API.
    public static string? LegacyOwner(HttpRequest request) =>
        Guid.TryParseExact(request.Headers["X-Wardrobe"], "D", out var device) && device != Guid.Empty
            ? Convert.ToHexString(SHA256.HashData(device.ToByteArray())) : null;

    public static async Task<bool> Consumed(NpgsqlDataSource db, string source)
    {
        await using var q = db.CreateCommand("select 1 from wardrobe_claims where device=$1 union all select 1 from wardrobe_auth");
        q.Parameters.AddWithValue(source);
        return await q.ExecuteScalarAsync() != null;
    }

    public static async Task<IResult> Move(NpgsqlDataSource db, HttpContext ctx, TransferRequest body)
    {
        var source = LegacyOwner(ctx.Request);
        if (source is null || !body.Consent || !ctx.Request.Headers.ContainsKey("Origin"))
            return Results.BadRequest();

        if (body.Local is JsonElement local &&
            (local.ValueKind != JsonValueKind.Object || !local.TryGetProperty("items", out var items) ||
             items.ValueKind != JsonValueKind.Array)) return Results.BadRequest();
        if (body.Pending && body.Local is null) return Results.BadRequest();

        var target = (string)ctx.Items["owner"]!;
        await using var connection = await db.OpenConnectionAsync(ctx.RequestAborted);
        await using var transaction = await connection.BeginTransactionAsync(ctx.RequestAborted);

        // A unique claim serializes two browsers holding the same key. All early returns
        // roll back, including a destination conflict. A retry by the same account is safe.
        await using var claim = new NpgsqlCommand("""
            insert into wardrobe_claims(device,account) values ($1,$2)
            on conflict (device) do nothing
            """, connection, transaction);
        claim.Parameters.AddWithValue(source);
        claim.Parameters.AddWithValue(target);
        if (await claim.ExecuteNonQueryAsync() == 0) {
            await using var previous = new NpgsqlCommand(
                "select account from wardrobe_claims where device=$1", connection, transaction);
            previous.Parameters.AddWithValue(source);
            return (string?)await previous.ExecuteScalarAsync() == target
                ? Results.NoContent() : Results.Conflict();
        }

        await using var old = new NpgsqlCommand(
            "delete from wardrobes where owner=$1 returning content::text", connection, transaction);
        old.Parameters.AddWithValue(source);
        var cloud = (string?)await old.ExecuteScalarAsync();
        var snapshot = body.Pending ? body.Local?.GetRawText() : cloud ?? body.Local?.GetRawText();
        if (snapshot is null) return Results.NotFound();

        await using var copy = new NpgsqlCommand("""
            insert into wardrobes(owner,content,revision) values ($1,$2::jsonb,gen_random_uuid()) on conflict (owner) do nothing
            """, connection, transaction);
        copy.Parameters.AddWithValue(target);
        copy.Parameters.AddWithValue(snapshot);
        if (await copy.ExecuteNonQueryAsync() != 1) return Results.Conflict();

        // Blob-backed photos use their UUID as their object name. Only SQL owns access.
        await using var photos = new NpgsqlCommand(
            "update photos set owner=$1 where owner=$2", connection, transaction);
        photos.Parameters.AddWithValue(target);
        photos.Parameters.AddWithValue(source);
        await photos.ExecuteNonQueryAsync();
        await transaction.CommitAsync(ctx.RequestAborted);
        return Results.NoContent();
    }
}
