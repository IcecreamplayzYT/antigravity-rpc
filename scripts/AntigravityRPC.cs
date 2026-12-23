using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AntigravityRPC
{
    /// <summary>
    /// Clean, dark Epic Games Launcher-style tray menu renderer.
    /// </summary>
    internal sealed class DarkTrayColorTable : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground { get { return Color.FromArgb(20, 20, 24); } }
        public override Color ImageMarginGradientBegin { get { return Color.FromArgb(20, 20, 24); } }
        public override Color ImageMarginGradientMiddle { get { return Color.FromArgb(20, 20, 24); } }
        public override Color ImageMarginGradientEnd { get { return Color.FromArgb(20, 20, 24); } }
        public override Color MenuBorder { get { return Color.FromArgb(46, 46, 56); } }
        public override Color MenuItemBorder { get { return Color.Transparent; } }
        public override Color MenuItemSelected { get { return Color.FromArgb(38, 38, 48); } }
        public override Color MenuItemSelectedGradientBegin { get { return Color.FromArgb(38, 38, 48); } }
        public override Color MenuItemSelectedGradientEnd { get { return Color.FromArgb(38, 38, 48); } }
        public override Color SeparatorDark { get { return Color.FromArgb(40, 40, 50); } }
        public override Color SeparatorLight { get { return Color.FromArgb(40, 40, 50); } }
    }

    internal sealed class EpicTrayRenderer : ToolStripProfessionalRenderer
    {
        public EpicTrayRenderer() : base(new DarkTrayColorTable())
        {
            RoundedEdges = false;
        }

        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            // Don't highlight the non-clickable status header
            if (e.Item.Tag != null && e.Item.Tag.Equals("header")) return;
            Rectangle rect = new Rectangle(6, 1, e.Item.Width - 12, e.Item.Height - 2);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            if (e.Item.Selected && e.Item.Enabled)
            {
                using (SolidBrush b = new SolidBrush(Color.FromArgb(42, 43, 54)))
                using (GraphicsPath path = RoundedRect(rect, 6))
                {
                    e.Graphics.FillPath(b, path);
                }
            }
        }

        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            // Center text vertically inside the exact item height so highlight & text align cleanly
            Rectangle textRect = new Rectangle(
                e.TextRectangle.X,
                0,
                e.Item.Width - e.TextRectangle.X - 10,
                e.Item.Height
            );
            TextRenderer.DrawText(
                e.Graphics,
                e.Text,
                e.TextFont,
                textRect,
                e.Item.ForeColor,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine
            );
        }

        protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            int y = (e.Item.Height - 14) / 2;
            Rectangle box = new Rectangle(11, y, 14, 14);
            using (SolidBrush bg = new SolidBrush(Color.FromArgb(56, 189, 248)))
            using (GraphicsPath path = RoundedRect(box, 4))
            {
                e.Graphics.FillPath(bg, path);
            }
            using (Pen pen = new Pen(Color.FromArgb(13, 17, 23), 2f))
            {
                e.Graphics.DrawLines(pen, new Point[]
                {
                    new Point(box.X + 3, box.Y + 7),
                    new Point(box.X + 6, box.Y + 10),
                    new Point(box.X + 11, box.Y + 4)
                });
            }
        }

        protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
        {
            int y = e.Item.Height / 2;
            using (Pen pen = new Pen(Color.FromArgb(42, 43, 54)))
            {
                e.Graphics.DrawLine(pen, 12, y, e.Item.Width - 12, y);
            }
        }

        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e)
        {
            using (Pen pen = new Pen(Color.FromArgb(52, 54, 66)))
            {
                e.Graphics.DrawRectangle(pen, 0, 0, e.AffectedBounds.Width - 1, e.AffectedBounds.Height - 1);
            }
        }

        private static GraphicsPath RoundedRect(Rectangle bounds, int radius)
        {
            int d = radius * 2;
            GraphicsPath path = new GraphicsPath();
            path.AddArc(bounds.X, bounds.Y, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Y, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.X, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    internal sealed class TrayAppContext : ApplicationContext
    {
        private readonly string _homeDir;
        private readonly string _bundlePath;
        private readonly string _configPath;
        private readonly NotifyIcon _trayIcon;
        private readonly ContextMenuStrip _menu;
        private readonly ToolStripMenuItem _statusItem;
        private readonly ToolStripMenuItem _toggleItem;
        private readonly ToolStripMenuItem _showProjectItem;
        private readonly System.Windows.Forms.Timer _watchTimer;

        [DllImport("dwmapi.dll", PreserveSig = true)]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        private Process _daemonProc;
        private bool _paused;

        public TrayAppContext(string homeDir, string bundlePath)
        {
            _homeDir = homeDir;
            _bundlePath = bundlePath;
            _configPath = Path.Combine(homeDir, ".gemini-rpc", "config.json");
            _paused = false;

            Font uiFont = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            Font boldFont = new Font("Segoe UI Semibold", 9.5f, FontStyle.Bold);

            _statusItem = new ToolStripMenuItem("●  Antigravity  ·  Active")
            {
                Tag = "header",
                Font = boldFont,
                ForeColor = Color.FromArgb(52, 211, 153),
                AutoSize = false,
                Size = new Size(216, 30)
            };

            _toggleItem = MakeItem("Turn Off RPC", uiFont, OnTogglePause);
            _showProjectItem = MakeItem("Show Current Project", uiFont, OnToggleShowProject);
            _showProjectItem.Checked = ReadShowProjectSetting();

            ToolStripMenuItem dashboardItem = MakeItem("Open Web Dashboard", uiFont, OnOpenDashboard);
            ToolStripMenuItem restartItem = MakeItem("Restart RPC", uiFont, OnRestart);
            ToolStripMenuItem quitItem = MakeItem("Exit", uiFont, OnQuit);
            quitItem.ForeColor = Color.FromArgb(248, 113, 113);

            _menu = new ContextMenuStrip
            {
                Renderer = new EpicTrayRenderer(),
                ShowImageMargin = true,
                ShowCheckMargin = true,
                BackColor = Color.FromArgb(20, 20, 24),
                ForeColor = Color.FromArgb(236, 238, 245),
                Font = uiFont,
                Padding = new Padding(4, 6, 4, 6),
                MinimumSize = new Size(220, 0)
            };
            _menu.HandleCreated += delegate
            {
                try
                {
                    int pref = 2; // DWMWCP_ROUND (Windows 11 smooth rounded corners)
                    DwmSetWindowAttribute(_menu.Handle, 33, ref pref, sizeof(int));
                }
                catch { }
            };

            _menu.Items.Add(_statusItem);
            _menu.Items.Add(new ToolStripSeparator());
            _menu.Items.Add(_toggleItem);
            _menu.Items.Add(_showProjectItem);
            _menu.Items.Add(dashboardItem);
            _menu.Items.Add(restartItem);
            _menu.Items.Add(new ToolStripSeparator());
            _menu.Items.Add(quitItem);

            _trayIcon = new NotifyIcon
            {
                Icon = LoadEmbeddedIcon(),
                Text = "Antigravity RPC",
                ContextMenuStrip = _menu,
                Visible = true
            };
            _trayIcon.MouseUp += OnTrayMouseUp;

            _watchTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            _watchTimer.Tick += delegate { SyncDaemonState(); };
            _watchTimer.Start();

            SyncDaemonState();
        }

        private static ToolStripMenuItem MakeItem(string text, Font font, EventHandler onClick)
        {
            return new ToolStripMenuItem(text, null, onClick)
            {
                Font = font,
                ForeColor = Color.FromArgb(236, 238, 245),
                AutoSize = false,
                Size = new Size(216, 30)
            };
        }

        private void OnTrayMouseUp(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                // Left-click also opens the sleek dark menu just like Epic Games Launcher
                MethodInfo mi = typeof(NotifyIcon).GetMethod(
                    "ShowContextMenu",
                    BindingFlags.Instance | BindingFlags.NonPublic
                );
                if (mi != null) mi.Invoke(_trayIcon, null);
            }
        }

        private static Icon LoadEmbeddedIcon()
        {
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream("icon.ico"))
                {
                    if (s != null) return new Icon(s);
                }
            }
            catch { }
            return SystemIcons.Application;
        }

        private bool ReadShowProjectSetting()
        {
            try
            {
                if (!File.Exists(_configPath)) return true;
                string raw = File.ReadAllText(_configPath);
                Match m = Regex.Match(raw, "\"showProject\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
                if (m.Success) return m.Groups[1].Value.Equals("true", StringComparison.OrdinalIgnoreCase);
            }
            catch { }
            return true;
        }

        private void OnOpenDashboard(object sender, EventArgs e)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "https://icecreamplayzyt.github.io/antigravity-rpc/",
                    UseShellExecute = true
                });
            }
            catch { }
        }

        private void OnToggleShowProject(object sender, EventArgs e)
        {
            bool next = !_showProjectItem.Checked;
            _showProjectItem.Checked = next;
            Program.RunNodeSilent(_bundlePath, next ? "config --show-project" : "config --no-show-project");
        }

        private void OnTogglePause(object sender, EventArgs e)
        {
            _paused = !_paused;
            if (_paused)
            {
                StopDaemon();
                _toggleItem.Text = "Turn On RPC";
                _statusItem.Text = "●  Antigravity  ·  Off";
                _statusItem.ForeColor = Color.FromArgb(148, 163, 184);
                _trayIcon.Text = "Antigravity RPC (Off)";
            }
            else
            {
                _toggleItem.Text = "Turn Off RPC";
                SyncDaemonState();
            }
        }

        private void OnRestart(object sender, EventArgs e)
        {
            _paused = false;
            _toggleItem.Text = "Turn Off RPC";
            StopDaemon();
            SyncDaemonState();
        }

        private void OnQuit(object sender, EventArgs e)
        {
            _watchTimer.Stop();
            StopDaemon();
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
            ExitThread();
        }

        private void SyncDaemonState()
        {
            if (_paused) return;

            bool agyActive = Program.IsAntigravityRunning(_homeDir);
            if (agyActive)
            {
                if (_daemonProc == null || _daemonProc.HasExited)
                {
                    if (!Program.IsPidFileAlive())
                    {
                        _daemonProc = Program.StartNodeDaemon(_bundlePath);
                    }
                }
                _statusItem.Text = "●  Antigravity  ·  Active";
                _statusItem.ForeColor = Color.FromArgb(52, 211, 153);
                _trayIcon.Text = "Antigravity RPC (Active)";
            }
            else
            {
                StopDaemon();
                _statusItem.Text = "●  Antigravity  ·  Standby";
                _statusItem.ForeColor = Color.FromArgb(251, 191, 36);
                _trayIcon.Text = "Antigravity RPC (Standby)";
            }
        }

        private void StopDaemon()
        {
            if (_daemonProc != null && !_daemonProc.HasExited)
            {
                try { _daemonProc.Kill(); } catch { }
                _daemonProc = null;
            }
            Program.RunNodeSilent(_bundlePath, "stop");
        }
    }

    internal static class Program
    {
        private const string MutexName = "Local\\AntigravityRPCBackgroundWatcher";
        private const string RunRegistryKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
        private const string RunValueName = "AntigravityRPC";

        [STAThread]
        private static int Main(string[] args)
        {
            string homeDir = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string runtimeDir = Path.Combine(homeDir, ".gemini-rpc", "runtime");
            string bundlePath = Path.Combine(runtimeDir, "antigravity-rpc.cjs");
            string skillDir = Path.Combine(runtimeDir, ".agents", "skills", "gemini-rpc");
            string skillPath = Path.Combine(skillDir, "SKILL.md");

            if (args.Length > 0 && args[0].Equals("--uninstall", StringComparison.OrdinalIgnoreCase))
            {
                UnregisterStartup();
                RunNodeSilent(bundlePath, "stop");
                return 0;
            }

            bool createdNew;
            using (Mutex mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew) return 0;

                Directory.CreateDirectory(runtimeDir);
                Directory.CreateDirectory(skillDir);
                ExtractResource("antigravity-rpc.cjs", bundlePath);
                ExtractResource("SKILL.md", skillPath);

                RegisterStartup();
                RunNodeSilent(bundlePath, "setup --no-start");

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new TrayAppContext(homeDir, bundlePath));
                return 0;
            }
        }

        internal static bool IsAntigravityRunning(string homeDir)
        {
            try
            {
                foreach (Process p in Process.GetProcesses())
                {
                    try
                    {
                        string name = p.ProcessName;
                        if (name.IndexOf("antigravity", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            return true;
                        }
                    }
                    catch { }
                    finally
                    {
                        p.Dispose();
                    }
                }

                string presenceDir = Path.Combine(homeDir, ".gemini", "antigravity", "presence");
                if (Directory.Exists(presenceDir))
                {
                    foreach (string lockFile in Directory.GetFiles(presenceDir, "*.lock"))
                    {
                        try
                        {
                            using (File.Open(lockFile, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { }
                        }
                        catch (IOException)
                        {
                            return true;
                        }
                    }
                }
            }
            catch { }
            return false;
        }

        internal static bool IsPidFileAlive()
        {
            try
            {
                string pidFile = Path.Combine(Path.GetTempPath(), "gemini-rpc", "daemon.pid");
                if (!File.Exists(pidFile)) return false;
                int pid;
                if (!int.TryParse(File.ReadAllText(pidFile).Trim(), out pid) || pid <= 0) return false;
                using (Process p = Process.GetProcessById(pid))
                {
                    return !p.HasExited;
                }
            }
            catch
            {
                return false;
            }
        }

        private static string ResolveNodeExe()
        {
            string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string standard = Path.Combine(programFiles, "nodejs", "node.exe");
            if (File.Exists(standard)) return standard;
            return "node.exe";
        }

        internal static Process StartNodeDaemon(string bundlePath)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = ResolveNodeExe(),
                    Arguments = "\"" + bundlePath + "\" daemon",
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                return Process.Start(psi);
            }
            catch
            {
                return null;
            }
        }

        internal static void RunNodeSilent(string bundlePath, string subcommand)
        {
            if (!File.Exists(bundlePath)) return;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = ResolveNodeExe(),
                    Arguments = "\"" + bundlePath + "\" " + subcommand,
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                using (Process p = Process.Start(psi))
                {
                    if (p != null) p.WaitForExit(8000);
                }
            }
            catch { }
        }

        private static void ExtractResource(string resourceName, string destPath)
        {
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream(resourceName))
                {
                    if (s == null) return;
                    using (FileStream fs = new FileStream(destPath, FileMode.Create, FileAccess.Write))
                    {
                        s.CopyTo(fs);
                    }
                }
            }
            catch { }
        }

        private static void RegisterStartup()
        {
            try
            {
                string exePath = Assembly.GetExecutingAssembly().Location;
                string homeDir = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                string installedExe = Path.Combine(homeDir, ".gemini-rpc", "AntigravityRPC.exe");
                if (!string.Equals(Path.GetFullPath(exePath), Path.GetFullPath(installedExe), StringComparison.OrdinalIgnoreCase))
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(installedExe));
                    File.Copy(exePath, installedExe, true);
                    exePath = installedExe;
                }

                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunRegistryKey, true))
                {
                    if (key != null) key.SetValue(RunValueName, "\"" + exePath + "\"");
                }
            }
            catch { }
        }

        private static void UnregisterStartup()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunRegistryKey, true))
                {
                    if (key != null) key.DeleteValue(RunValueName, false);
                }
            }
            catch { }
        }
    }
}
