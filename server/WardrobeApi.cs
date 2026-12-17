using System.Text.Json;
using Azure.Storage.Blobs;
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
            } else if (!(bytes.AsSpan().StartsWith(new byte[]{137,80,78,71,13,10,26,10}) ||
                         bytes.AsSpan().StartsWith(new byte[]{255,216,255})))
                return Results.BadRequest();
            if(container!=null) await container.GetBlobClient(id.ToString()).UploadAsync(new BinaryData(bytes));
            await using var q = db.CreateCommand("insert into photos (id,owner,content) values ($1,$2,$3)");
            q.Parameters.AddWithValue(id);
            q.Parameters.AddWithValue(Owner(ctx));
            q.Parameters.AddWithValue(NpgsqlTypes.NpgsqlDbType.Bytea, container==null?bytes:DBNull.Value);
            await q.ExecuteNonQueryAsync();
            return Results.Ok(new {id});
        }
        app.MapPost("/api/photos", (HttpContext ctx, Photo body) => SaveMedia(ctx, body.Image, false));
        app.MapPost("/api/models", (HttpContext ctx, GarmentUpload body) => SaveMedia(ctx, body.Model, true));

        async Task<IResult> ReadMedia(HttpContext ctx, Guid id, bool model)
        {
            await using var q = db.CreateCommand("select content from photos where id=$1 and owner=$2");
            q.Parameters.AddWithValue(id);
            q.Parameters.AddWithValue(Owner(ctx));
            var value=await q.ExecuteScalarAsync();
            if(value is null) return Results.NotFound();
            byte[] bytes;
            if(value is byte[] data) bytes=data;
            else if(container!=null) bytes=(await container.GetBlobClient(id.ToString()).DownloadContentAsync()).Value.Content.ToArray();
            else return Results.NotFound();
            if (bytes.AsSpan().StartsWith("glTF"u8) != model) return Results.NotFound();
            if (model) return Results.Bytes(bytes, "model/gltf-binary");
            var mime=bytes[0]==137?"image/png":"image/jpeg";
            return Results.Text("data:"+mime+";base64,"+Convert.ToBase64String(bytes));
        }
        app.MapGet("/api/photos/{id:guid}", (HttpContext ctx, Guid id) => ReadMedia(ctx, id, false));
        app.MapGet("/api/models/{id:guid}", (HttpContext ctx, Guid id) => ReadMedia(ctx, id, true));

        app.MapDelete("/api/photos/{id:guid}", (HttpContext ctx, Guid id) =>
            RemoveMedia(db, container, Owner(ctx), id, ctx.RequestAborted));
    }

    // Both photos and models use this route. A delayed cleanup request from
    // another session must never remove a file that's back in the wardrobe.
    static async Task<IResult> RemoveMedia(NpgsqlDataSource db, BlobContainerClient? container,
                                            string owner, Guid id, CancellationToken stop)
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
