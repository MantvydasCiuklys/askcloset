using System.Buffers.Binary;
using System.Text.Json;

record GarmentUpload(string Model);

static class GarmentModel
{
    // Private storage accepts the single, embedded mesh format the scan produces.
    // Reject links, extensions, animations, and extra resources. Treat even
    // models sent back from the review screen as untrusted uploads.
    public static bool Valid(byte[] bytes)
    {
        if (bytes.Length is < 128 or > 5242880 || !bytes.AsSpan().StartsWith("glTF"u8)) return false;
        uint Word(int offset) => BinaryPrimitives.ReadUInt32LittleEndian(bytes.AsSpan(offset, 4));
        if (Word(4) != 2 || Word(8) != bytes.Length || Word(16) != 0x4E4F534A) return false;
        var json = Word(12);
        if (json is < 2 or > 65536 || json % 4 != 0 || json + 28 >= bytes.Length) return false;
        var bin = 20 + (int)json;
        var length = Word(bin);
        if (Word(bin + 4) != 0x004E4942 || length != bytes.Length - bin - 8 || length % 4 != 0) return false;
        try {
            using var doc = JsonDocument.Parse(bytes.AsMemory(20, (int)json),
                new JsonDocumentOptions { MaxDepth = 12 });
            var root = doc.RootElement;
            if (HasLink(root) || root.GetProperty("asset").GetProperty("version").GetString() != "2.0")
                return false;
            foreach (var key in new[] { "buffers", "meshes", "nodes", "scenes", "images", "textures", "materials" })
                if (root.GetProperty(key).GetArrayLength() != 1) return false;
            var payloadSize = root.GetProperty("buffers")[0].GetProperty("byteLength").GetInt32();
            if (payloadSize < length - 3 || payloadSize > length) return false;
            var views = root.GetProperty("bufferViews");
            if (views.GetArrayLength() is < 2 or > 8) return false;
            foreach (var v in views.EnumerateArray()) {
                var start = v.TryGetProperty("byteOffset", out var from) ? from.GetInt32() : 0;
                var count = v.GetProperty("byteLength").GetInt32();
                if (v.GetProperty("buffer").GetInt32() != 0 || start < 0 ||
                    count <= 0 || (long)start + count > payloadSize) return false;
            }
            var accessors = root.GetProperty("accessors");
            if (accessors.GetArrayLength() != 4) return false;
            foreach (var a in accessors.EnumerateArray())
                if (a.GetProperty("count").GetInt32() is < 1 or > 500000) return false;
            var image = root.GetProperty("images")[0];
            var viewId = image.GetProperty("bufferView").GetInt32();
            if (image.GetProperty("mimeType").GetString() != "image/jpeg" ||
                viewId < 0 || viewId >= views.GetArrayLength()) return false;
            var imageStart = views[viewId].TryGetProperty("byteOffset", out var at) ? at.GetInt32() : 0;
            return bytes.AsSpan(bin + 8 + imageStart).StartsWith(new byte[]{255, 216, 255});
        } catch (Exception ex) when (ex is JsonException or InvalidOperationException or
                                      KeyNotFoundException or FormatException) {
            return false;
        }
    }

    private static bool HasLink(JsonElement element)
    {
        switch (element.ValueKind) {
            case JsonValueKind.Object:
                foreach (var field in element.EnumerateObject())
                    if (field.Name is "uri" or "extensions" or "animations" or "skins" or "sparse" ||
                        HasLink(field.Value)) return true;
                break;
            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                    if (HasLink(item)) return true;
                break;
        }
        return false;
    }
}
