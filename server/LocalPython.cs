// The interpreter that runs the photo workers. Virtual environments use a
// different layout on Windows.
static class LocalPython
{
    public static string Find(IConfiguration config, string root) =>
        config["FORMA_PYTHON"] ?? Path.Combine(root,
            OperatingSystem.IsWindows() ? ".venv/Scripts/python.exe" : ".venv/bin/python");
}
