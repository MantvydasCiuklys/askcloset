using Npgsql;
using NpgsqlTypes;

// How many saved photos and 3D models one account can keep.
sealed record MediaQuota(int Files, long Bytes)
{
    const int DefaultFiles = 1000;
    const int DefaultMegabytes = 1024;

    // Rows saved before sizes were recorded still hold their bytes in PostgreSQL.
    // Older blob-backed rows have no known size and count toward the file limit only.
    const string HasRoom = """
        select count(*) < $2 and coalesce(sum(coalesce(size, octet_length(content), 0)), 0) + $3 <= $4
          from photos where owner=$1
        """;

    public static MediaQuota FromConfiguration(IConfiguration config)
    {
        static int Read(IConfiguration config, string name, int fallback) =>
            config[name] is not string value ? fallback
            : int.TryParse(value, out var limit) && limit > 0 ? limit
            : throw new InvalidOperationException($"{name} must be a positive whole number.");
        return new MediaQuota(Read(config, "FORMA_MEDIA_FILES", DefaultFiles),
                              Read(config, "FORMA_MEDIA_MB", DefaultMegabytes) * 1024L * 1024);
    }

    // An early answer that avoids a blob upload. Insert makes the final decision.
    public async Task<bool> Fits(NpgsqlDataSource db, string owner, int size)
    {
        await using var q = db.CreateCommand(HasRoom);
        AddLimits(q.Parameters, owner, size);
        return await q.ExecuteScalarAsync() is true;
    }

    // Returns false when the account is full. Runs in the caller's transaction, or
    // in the implicit one of the batch. The lock makes parallel uploads take turns,
    // and the insert then counts whatever the previous one committed.
    public async Task<bool> Insert(NpgsqlConnection connection, NpgsqlTransaction? transaction,
                                   Guid id, string owner, byte[]? content, int size)
    {
        await using var batch = new NpgsqlBatch(connection, transaction);
        var turn = new NpgsqlBatchCommand("select pg_advisory_xact_lock(hashtextextended($1, 0))");
        turn.Parameters.AddWithValue(owner);
        batch.BatchCommands.Add(turn);
        var insert = new NpgsqlBatchCommand($"""
            insert into photos (owner,size,id,content)
            select $1,$3,$5,$6 where ({HasRoom})
            """);
        AddLimits(insert.Parameters, owner, size);
        insert.Parameters.AddWithValue(id);
        insert.Parameters.AddWithValue(NpgsqlDbType.Bytea, (object?)content ?? DBNull.Value);
        batch.BatchCommands.Add(insert);
        await batch.ExecuteNonQueryAsync();
        return insert.RecordsAffected == 1;
    }

    void AddLimits(NpgsqlParameterCollection parameters, string owner, int size)
    {
        parameters.AddWithValue(owner);
        parameters.AddWithValue(Files);
        parameters.AddWithValue(size);
        parameters.AddWithValue(Bytes);
    }
}
