using System.Text.Json;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Npgsql;

static class WardrobeApi
{
    public static async Task Initialize(NpgsqlDataSource db, ClerkSessions? clerk)
    {
        await using (var setup = db.CreateCommand("""
            create table if not exists wardrobes (owner text primary key, content jsonb not null);
            alter table wardrobes add column if not exists revision uuid;
            create table if not exists wardrobe_auth (singleton boolean primary key check (singleton), issuer text not null);
            create table if not exists wardrobe_claims (device text primary key, account text not null);
            create table if not exists photos (id uuid primary key, owner text not null, content bytea);
            """))
            await setup.ExecuteNonQueryAsync();

        // A missing key pair must not silently turn device access back on.
        if (clerk != null) {
            await using var bind = db.CreateCommand("""
                insert into wardrobe_auth(singleton, issuer) values (true,$1)
                on conflict do nothing
                """);
            bind.Parameters.AddWithValue(clerk.Issuer);
            await bind.ExecuteNonQueryAsync();
        }
        await using var check = db.CreateCommand("select issuer from wardrobe_auth where singleton");
        if ((string?)await check.ExecuteScalarAsync() != clerk?.Issuer)
            throw new InvalidOperationException("This database requires the original Clerk application.");
    }

    public static void MapWardrobes(this WebApplication app, NpgsqlDataSource db,
                                    ClerkSessions? clerk, BlobContainerClient? container)
    {
        var thumbnails = app.Services.GetRequiredService<PhotoThumbnails>();
        app.Use(async (ctx,next)=>{
            if (ctx.Request.Path.StartsWithSegments("/api")) {
                ctx.Response.Headers.CacheControl="private, no-store";
                if (ctx.Request.Path == "/api/auth/config" && HttpMethods.IsGet(ctx.Request.Method)) {
                    await ctx.Response.WriteAsJsonAsync(new {
                        enabled = clerk != null,
                        publishableKey = clerk?.PublishableKey,
                        issuer = clerk?.Issuer,
                        origins = clerk?.Origins
                    });
                    return;
                }
                string? owner;
                if (clerk != null) {
                    try {
                        owner = await clerk.Owner(ctx.Request);
                    } catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException) {
                        ctx.Response.StatusCode = 503;
                        return;
                    }
                } else {
                    owner = DeviceTransfer.LegacyOwner(ctx.Request);
                    if (owner != null && await DeviceTransfer.Consumed(db, owner)) owner = null;
                }
                if (owner is null || (ctx.Request.Headers.TryGetValue("X-Account-Scope", out var scope) && scope.ToString() != owner)) {
                    ctx.Response.StatusCode = 401;
                    return;
                }
                ctx.Items["owner"] = owner;
            }
            await next(ctx);
        });
        string Owner(HttpContext ctx)=>(string)ctx.Items["owner"]!;
        if (clerk != null) {
            app.MapGet("/api/auth/session", (HttpContext ctx) => Results.Ok(new { scope = Owner(ctx) }));
            app.MapPost("/api/auth/transfer", (HttpContext ctx, TransferRequest body) =>
                DeviceTransfer.Move(db, ctx, body));
        }
        app.MapGet("/api/state", async (HttpContext ctx)=>{
            await using var q = db.CreateCommand("select content::text,revision from wardrobes where owner=$1");
            q.Parameters.AddWithValue(Owner(ctx));
            await using var row = await q.ExecuteReaderAsync();
            if (!await row.ReadAsync()) return Results.Text("null","application/json");
            if (clerk != null) ctx.Response.Headers.ETag = $"\"{row.GetGuid(1)}\"";
            return Results.Text(row.GetString(0),"application/json");
        });
        app.MapPut("/api/state", async (HttpContext ctx,JsonElement state)=>{
            if (state.ValueKind != JsonValueKind.Object || !state.TryGetProperty("items",out var items) ||
                items.ValueKind != JsonValueKind.Array) return Results.BadRequest();
            if (clerk != null) return await SaveAccount(db, ctx, state);
            await using var q = db.CreateCommand("""
                insert into wardrobes (owner,content) values ($1,$2::jsonb)
                on conflict (owner) do update set content=excluded.content
                """);
            q.Parameters.AddWithValue(Owner(ctx));
            q.Parameters.AddWithValue(state.GetRawText());
            await q.ExecuteNonQueryAsync();
            return Results.NoContent();
        });
        async Task<IResult> SaveMedia(HttpContext ctx, string encoded, bool model)
        {
            if (string.IsNullOrEmpty(encoded)) return Results.BadRequest();
            var id = Guid.NewGuid();
            byte[] bytes;
            try { bytes = Convert.FromBase64String(encoded); }
            catch (FormatException) { return Results.BadRequest(); }
            if (model) {
                if (!GarmentModel.Valid(bytes)) return Results.BadRequest();
            } else if (ImageType(bytes) is null) return Results.BadRequest();
            if (container is null) {
                await using var q = db.CreateCommand();
                await InsertMedia(q, id, Owner(ctx), bytes);
            } else {
                await SaveBlob(db, container.GetBlobClient(id.ToString()), id, Owner(ctx), bytes, app.Logger);
            }
            return Results.Ok(new {id});
        }
        app.MapPost("/api/photos", (HttpContext ctx, Photo body) => SaveMedia(ctx, body.Image, false));
        app.MapPost("/api/models", (HttpContext ctx, GarmentUpload body) => SaveMedia(ctx, body.Model, true));

        async Task<IResult> ReadMedia(HttpContext ctx, Guid id, bool model)
        {
            var owner = Owner(ctx);
            var accept = model ? null : ctx.Request.GetTypedHeaders().Accept;
            bool Accepts(string type) => accept?.Any(a => a.Quality != 0 &&
                a.MediaType.Equals(type, StringComparison.OrdinalIgnoreCase)) == true;
            var thumb = !model && ctx.Request.Query["size"] == "thumb" && Accepts("image/webp");
            var cached = thumb ? thumbnails.Lookup(owner, id) : null;
            // Even a warm preview needs a live ownership check after deletion or transfer.
            await using var q = db.CreateCommand(cached == null
                ? "select content from photos where id=$1 and owner=$2"
                : "select 1 from photos where id=$1 and owner=$2");
            q.Parameters.AddWithValue(id);
            q.Parameters.AddWithValue(owner);
            var stop = ctx.RequestAborted;
            var value = await q.ExecuteScalarAsync(stop);
            if (value == null) {
                if (cached != null) thumbnails.Forget(owner, id);
                return Results.NotFound();
            }
            ctx.Response.Headers.XContentTypeOptions = "nosniff";
            if (!model) ctx.Response.Headers.Append("Vary", "Accept");
            if (cached != null) return Results.Bytes(cached, "image/webp");
            ReadOnlyMemory<byte> bytes;
            if (value is byte[] data) bytes = data;
            else if (value is DBNull && container != null) {
                var download = await container.GetBlobClient(id.ToString()).DownloadContentAsync(stop);
                bytes = download.Value.Content.ToMemory();
            } else return Results.NotFound();
            stop.ThrowIfCancellationRequested();
            if (bytes.Span.StartsWith("glTF"u8) != model) return Results.NotFound();
            if (model) return Results.Bytes(bytes, "model/gltf-binary");
            var mime = ImageType(bytes.Span);
            if (mime is null) return Results.NotFound();
            if (thumb && await thumbnails.Create(owner, id, bytes, stop) is byte[] preview)
                return Results.Bytes(preview, "image/webp");
            // Legacy clients send */* and expect a data URI. Only an explicit
            // request for this exact image format opts in to raw bytes.
            if (Accepts(mime)) return Results.Bytes(bytes, mime);
            return Results.Text("data:" + mime + ";base64," + Convert.ToBase64String(bytes.Span));
        }
        app.MapGet("/api/photos/{id:guid}", (HttpContext ctx, Guid id) => ReadMedia(ctx, id, false));
        app.MapGet("/api/models/{id:guid}", (HttpContext ctx, Guid id) => ReadMedia(ctx, id, true));

        app.MapDelete("/api/photos/{id:guid}", (HttpContext ctx, Guid id) =>
            RemoveMedia(db, container, thumbnails, Owner(ctx), id, ctx.RequestAborted));
    }

    static string? ImageType(ReadOnlySpan<byte> bytes) => bytes switch {
        [137, 80, 78, 71, 13, 10, 26, 10, ..] => "image/png",
        [255, 216, 255, ..] => "image/jpeg",
        _ => null
    };

    static async Task InsertMedia(NpgsqlCommand q, Guid id, string owner, byte[]? content)
    {
        q.CommandText = "insert into photos (id,owner,content) values ($1,$2,$3)";
        q.Parameters.AddWithValue(id);
        q.Parameters.AddWithValue(owner);
        q.Parameters.AddWithValue(NpgsqlTypes.NpgsqlDbType.Bytea, (object?)content ?? DBNull.Value);
        if (await q.ExecuteNonQueryAsync() != 1) throw new InvalidOperationException("Media was not saved.");
    }

    static async Task SaveBlob(NpgsqlDataSource db, BlobClient blob, Guid id, string owner,
                               byte[] bytes, ILogger logger)
    {
        // Create only. An unconfirmed upload may have raced an existing blob.
        // Keep the database connection free throughout the network upload.
        var uploaded = await blob.UploadAsync(new BinaryData(bytes));
        var committing = false;
        try {
            await using var connection = await db.OpenConnectionAsync();
            await using var transaction = await connection.BeginTransactionAsync();
            await using var q = connection.CreateCommand();
            q.Transaction = transaction;
            await InsertMedia(q, id, owner, null);
            committing = true;
            await transaction.CommitAsync();
        }
        catch when (!committing) {
            // No COMMIT was sent. Remove only the new, acknowledged version.
            // If COMMIT itself failed, ownership may already be durable.
            try {
                var version = uploaded.Value.ETag;
                if (version == default || version == Azure.ETag.All)
                    throw new InvalidOperationException("Missing upload version.");
                using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(5));
                await blob.DeleteIfExistsAsync(
                    conditions: new BlobRequestConditions { IfMatch = version },
                    cancellationToken: cleanup.Token);
            }
            catch (Exception ex) {
                logger.LogWarning("Unable to clean up an unlinked upload ({Reason})", ex.GetType().Name);
            }
            throw;
        }
    }

    // Both photos and models use this route. A delayed cleanup request from
    // another session must never remove a file that's back in the wardrobe.
    static async Task<IResult> RemoveMedia(NpgsqlDataSource db, BlobContainerClient? container,
                                            PhotoThumbnails thumbnails, string owner, Guid id, CancellationToken stop)
    {
        await using var connection = await db.OpenConnectionAsync(stop);
        await using var transaction = await connection.BeginTransactionAsync(stop);
        // Serialize against state changes. Conservatively check the whole
        // snapshot, including shopping history and older media references.
        await using var check = new NpgsqlCommand("""
            select strpos(lower(content::text), $2) > 0
              from wardrobes where owner=$1 for update
            """, connection, transaction);
        check.Parameters.AddWithValue(owner);
        check.Parameters.AddWithValue(id.ToString());
        if (await check.ExecuteScalarAsync(stop) is true) return Results.Conflict();

        await using var remove = new NpgsqlCommand("""
            delete from photos where id=$1 and owner=$2 returning content is null
            """, connection, transaction);
        remove.Parameters.AddWithValue(id);
        remove.Parameters.AddWithValue(owner);
        if (await remove.ExecuteScalarAsync(stop) is true) {
            // Keep the ownership row on failure so a later retry can finish
            // deleting the blob. Repeating an acknowledged delete is harmless.
            if (container is null) return Results.StatusCode(503);
            await container.GetBlobClient(id.ToString()).DeleteIfExistsAsync(cancellationToken: stop);
        }
        await transaction.CommitAsync(stop);
        thumbnails.Forget(owner, id);
        return Results.NoContent();
    }

    // Only a matching revision can overwrite a snapshot. Equal retries are safe
    // after lost responses. A stale first save cannot replace a transferred closet.
    static async Task<IResult> SaveAccount(NpgsqlDataSource db, HttpContext ctx, JsonElement state)
    {
        var match = ctx.Request.Headers.IfMatch.ToString();
        bool create = ctx.Request.Headers.IfNoneMatch == "*";
        Guid revision = default;
        if (create ? match != "" : match.Length != 38 || match[0] != '"' ||
            match[^1] != '"' || !Guid.TryParseExact(match[1..^1], "D", out revision))
            return Results.StatusCode(428);

        await using var q = db.CreateCommand(create ? """
            insert into wardrobes(owner,content,revision) values ($1,$2::jsonb,gen_random_uuid())
            on conflict(owner) do update set content=excluded.content
            where wardrobes.content=excluded.content
            returning revision
            """ : """
            update wardrobes set content=$2::jsonb,
                revision=case when content=$2::jsonb then revision else gen_random_uuid() end
            where owner=$1 and (revision=$3 or content=$2::jsonb)
            returning revision
            """);
        q.Parameters.AddWithValue((string)ctx.Items["owner"]!);
        q.Parameters.AddWithValue(state.GetRawText());
        if (!create) q.Parameters.AddWithValue(revision);
        if (await q.ExecuteScalarAsync() is not Guid updated) return Results.StatusCode(412);
        ctx.Response.Headers.ETag = $"\"{updated}\"";
        return Results.NoContent();
    }
}
