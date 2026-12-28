// Claude of Duty for Windows: serves the game folder to this computer only and
// opens it in a window of its own, using the browser engine Windows already has.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Claude of Duty")]
[assembly: AssemblyProduct("Claude of Duty")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Launcher
{
    // always the same port: saved progress belongs to the address
    const int Port = 47821;

    static string Browser()
    {
        foreach (string exe in new[] { "msedge.exe", "chrome.exe" })
            foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
                using (RegistryKey k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                {
                    string p = k == null ? null : k.GetValue(null) as string;
                    if (p != null && File.Exists(p.Trim('"'))) return p.Trim('"');
                }
        return null;
    }

    static string Mime(string f)
    {
        switch (Path.GetExtension(f).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js": return "text/javascript";
            case ".css": return "text/css";
            case ".json": return "application/json";
            case ".wasm": return "application/wasm";
            case ".webp": return "image/webp";
            default: return "application/octet-stream";
        }
    }

    static void Serve(HttpListener web, string root)
    {
        while (web.IsListening)
        {
            HttpListenerContext c;
            try { c = web.GetContext(); } catch { return; }
            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    string rel = Uri.UnescapeDataString(c.Request.Url.AbsolutePath).TrimStart('/');
                    string f = Path.GetFullPath(Path.Combine(root, rel == "" ? "index.html" : rel));
                    if (!f.StartsWith(root + Path.DirectorySeparatorChar) || !File.Exists(f)) c.Response.StatusCode = 404;
                    else
                    {
                        c.Response.ContentType = Mime(f);
                        c.Response.Headers["Cache-Control"] = "no-cache";
                        using (FileStream s = File.OpenRead(f)) { c.Response.ContentLength64 = s.Length; s.CopyTo(c.Response.OutputStream); }
                    }
                }
                catch { }
                try { c.Response.Close(); } catch { }
            });
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        string root = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(Assembly.GetExecutingAssembly().Location)), "game");
        string exe = Browser();
        if (!File.Exists(Path.Combine(root, "index.html"))) { MessageBox.Show("The \"game\" folder is missing. Keep it next to ClaudeOfDuty.exe.", "Claude of Duty"); return 1; }
        if (exe == null) { MessageBox.Show("Claude of Duty needs Microsoft Edge or Google Chrome.", "Claude of Duty"); return 1; }
        HttpListener web = new HttpListener();
        web.Prefixes.Add("http://localhost:" + Port + "/");
        try { web.Start(); }
        catch { MessageBox.Show("Claude of Duty is already running.", "Claude of Duty"); return 1; }
        new Thread(delegate () { Serve(web, root); }) { IsBackground = true }.Start();
        if (args.Length > 0 && args[0] == "--serve-only") { Thread.Sleep(Timeout.Infinite); }
        string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ClaudeOfDuty");
        ProcessStartInfo go = new ProcessStartInfo(exe, "--app=http://localhost:" + Port + "/ --user-data-dir=\"" + profile + "\" --start-fullscreen --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required");
        go.UseShellExecute = false;
        using (Process p = Process.Start(go)) p.WaitForExit();
        web.Stop();
        return 0;
    }
}
