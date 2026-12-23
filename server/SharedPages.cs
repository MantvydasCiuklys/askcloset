using System.Text;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Primitives;

// Chat apps ignore a link preview whose picture has no full address. The address differs
// between staging and production, so it is filled in here rather than during the build.
sealed class SharedPages(IFileProvider files, string origin) : IFileProvider
{
    const string Picture = "property=\"og:image\" content=\"";

    public IFileInfo GetFileInfo(string path)
    {
        var file = files.GetFileInfo(path);
        return file.Exists && file.Name == "index.html" ? new Page(file, origin) : file;
    }

    public IDirectoryContents GetDirectoryContents(string path) => files.GetDirectoryContents(path);
    public IChangeToken Watch(string filter) => files.Watch(filter);

    sealed class Page : IFileInfo
    {
        readonly byte[] html;

        public Page(IFileInfo file, string origin)
        {
            using var reader = new StreamReader(file.CreateReadStream());
            html = Encoding.UTF8.GetBytes(reader.ReadToEnd().Replace(Picture + "/", Picture + origin + "/"));
            (Name, LastModified) = (file.Name, file.LastModified);
        }

        public bool Exists => true;
        public bool IsDirectory => false;
        public string Name { get; }
        public DateTimeOffset LastModified { get; }
        public long Length => html.Length;
        // The file on disk still has the short address, so it must not be sent directly.
        public string? PhysicalPath => null;
        public Stream CreateReadStream() => new MemoryStream(html, writable: false);
    }
}
