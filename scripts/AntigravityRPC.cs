using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AntigravityRPC
{
    internal sealed class ToggleRowControl : Control
    {
        public string LabelText { get; set; }
        public bool Checked { get; set; }
        public event EventHandler Toggled;

        private bool _hovered;

        public ToggleRowControl(string label, bool initial)
        {
            LabelText = label;
            Checked = initial;
            Height = 36;
            Cursor = Cursors.Hand;
            SetStyle(
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.ResizeRedraw |
                ControlStyles.UserPaint,
                true
            );
        }

        protected override void OnMouseEnter(EventArgs e) { _hovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hovered = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnClick(EventArgs e)
        {
            Checked = !Checked;
            Invalidate();
            if (Toggled != null) Toggled(this, EventArgs.Empty);
            base.OnClick(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;

            if (_hovered)
            {
                using (SolidBrush bg = new SolidBrush(Color.FromArgb(31, 36, 48)))
                using (GraphicsPath p = DrawUtil.RoundedRect(new Rectangle(0, 0, Width - 1, Height - 1), 8))
                {
                    g.FillPath(bg, p);
                }
            }

            using (Font f = new Font("Segoe UI", 9.2f, FontStyle.Regular))
            {
                TextRenderer.DrawText(
                    g,
                    LabelText,
                    f,
                    new Rectangle(10, 0, Width - 60, Height),
                    Color.FromArgb(236, 238, 245),
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine
                );
            }

            // Pill switch (34x18)
            int sw = 34;
            int sh = 18;
            int sx = Width - sw - 10;
            int sy = (Height - sh) / 2;
            Color trackColor = Checked ? Color.FromArgb(56, 189, 248) : Color.FromArgb(45, 51, 66);
            using (SolidBrush track = new SolidBrush(trackColor))
            using (GraphicsPath tp = DrawUtil.RoundedRect(new Rectangle(sx, sy, sw, sh), 9))
            {
                g.FillPath(track, tp);
            }

            int knobSize = 14;
            int kx = Checked ? (sx + sw - knobSize - 2) : (sx + 2);
            int ky = sy + 2;
            using (SolidBrush knob = new SolidBrush(Checked ? Color.FromArgb(12, 16, 24) : Color.FromArgb(220, 226, 238)))
            {
                g.FillEllipse(knob, kx, ky, knobSize, knobSize);
            }
        }
    }

    internal sealed class FlatButtonControl : Control
    {
        public Color TextColor { get; set; }
        public Color HoverBackColor { get; set; }
        public Color RestBackColor { get; set; }
        public Color BorderColor { get; set; }
        public bool AlignLeft { get; set; }
        public bool ShowDiscordIcon { get; set; }

        private bool _hovered;

        public FlatButtonControl(string text)
        {
            Text = text;
            TextColor = Color.FromArgb(214, 220, 234);
            RestBackColor = Color.Transparent;
            HoverBackColor = Color.FromArgb(31, 36, 48);
            BorderColor = Color.Transparent;
            Cursor = Cursors.Hand;
            SetStyle(
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.ResizeRedraw |
                ControlStyles.UserPaint,
                true
            );
        }

        protected override void OnMouseEnter(EventArgs e) { _hovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hovered = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;

            Color bg = _hovered ? HoverBackColor : RestBackColor;
            if (bg.A > 0)
            {
                using (SolidBrush b = new SolidBrush(bg))
                using (GraphicsPath p = DrawUtil.RoundedRect(new Rectangle(0, 0, Width - 1, Height - 1), 7))
                {
                    g.FillPath(b, p);
                }
            }
            if (BorderColor.A > 0)
            {
                using (Pen pen = new Pen(_hovered ? Color.FromArgb(56, 189, 248) : BorderColor))
                using (GraphicsPath p = DrawUtil.RoundedRect(new Rectangle(0, 0, Width - 1, Height - 1), 7))
                {
                    g.DrawPath(pen, p);
                }
            }

            if (ShowDiscordIcon)
            {
                Size textSize = TextRenderer.MeasureText(g, Text, Font, new Size(Width, Height), TextFormatFlags.SingleLine);
                int iconW = 18;
                int gap = 7;
                int totalW = iconW + gap + textSize.Width;
                int startX = Math.Max(10, (Width - totalW) / 2);
                int iconY = (Height - 14) / 2;
                DrawDiscordLogo(g, startX, iconY, iconW, 14, Color.White);
                Rectangle tRect = new Rectangle(startX + iconW + gap, 0, Width - (startX + iconW + gap) - 6, Height);
                TextRenderer.DrawText(g, Text, Font, tRect, TextColor, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
                return;
            }

            TextFormatFlags flags = (AlignLeft ? TextFormatFlags.Left : TextFormatFlags.HorizontalCenter)
                | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine;
            Rectangle rect = AlignLeft ? new Rectangle(10, 0, Width - 20, Height) : new Rectangle(2, 0, Width - 4, Height);
            TextRenderer.DrawText(g, Text, Font, rect, TextColor, flags);
        }

        private static void DrawDiscordLogo(Graphics g, float x, float y, float w, float h, Color color)
        {
            // Clean white Discord Clyde silhouette + two eye cutouts
            using (GraphicsPath body = new GraphicsPath())
            {
                body.AddPolygon(new PointF[]
                {
                    new PointF(x + w * 0.28f, y + h * 0.08f),
                    new PointF(x + w * 0.36f, y + h * 0.16f),
                    new PointF(x + w * 0.64f, y + h * 0.16f),
                    new PointF(x + w * 0.72f, y + h * 0.08f),
                    new PointF(x + w * 0.88f, y + h * 0.20f),
                    new PointF(x + w * 0.98f, y + h * 0.76f),
                    new PointF(x + w * 0.76f, y + h * 0.94f),
                    new PointF(x + w * 0.66f, y + h * 0.78f),
                    new PointF(x + w * 0.34f, y + h * 0.78f),
                    new PointF(x + w * 0.24f, y + h * 0.94f),
                    new PointF(x + w * 0.02f, y + h * 0.76f),
                    new PointF(x + w * 0.12f, y + h * 0.20f)
                });
                using (SolidBrush b = new SolidBrush(color))
                {
                    g.FillPath(b, body);
                }
            }
            using (SolidBrush eye = new SolidBrush(Color.FromArgb(24, 28, 38)))
            {
                g.FillEllipse(eye, x + w * 0.26f, y + h * 0.40f, w * 0.17f, h * 0.22f);
                g.FillEllipse(eye, x + w * 0.57f, y + h * 0.40f, w * 0.17f, h * 0.22f);
            }
        }
    }

    internal static class DrawUtil
    {
        public static GraphicsPath RoundedRect(Rectangle bounds, int radius)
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

    internal sealed class TrayPopupForm : Form
    {
        [DllImport("dwmapi.dll", PreserveSig = true)]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        private readonly TrayAppContext _ctx;
        private readonly ToggleRowControl _rpcToggle;
        private readonly ToggleRowControl _projToggle;
        private readonly ToggleRowControl _autoUpdateToggle;
        private readonly FlatButtonControl _lbBtn;
        private readonly FlatButtonControl _dashBtn;
        private readonly FlatButtonControl _restartBtn;
        private readonly FlatButtonControl _verBtn;
        private readonly FlatButtonControl _exitBtn;

        private string _statusLabel = "Active";
        private Color _statusColor = Color.FromArgb(52, 211, 153);
        private string _activityLine = "Chillin · Gemini 4 Neon";
        private string _weeklyTokensText = "0";
        private string _totalHoursText = "0h";
        private Bitmap _brandBmp;

        public TrayPopupForm(TrayAppContext ctx, Icon appIcon)
        {
            _ctx = ctx;
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream("logo.png"))
                {
                    if (s != null) _brandBmp = new Bitmap(s);
                }
            }
            catch { }

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            Size = new Size(308, 352);
            BackColor = Color.FromArgb(18, 21, 28);
            DoubleBuffered = true;
            KeyPreview = true;

            int pad = 14;
            int innerW = Width - pad * 2;

            // Toggle rows start below header + stat tiles (y = 136)
            _rpcToggle = new ToggleRowControl("Rich Presence", !_ctx.IsPaused)
            {
                Location = new Point(pad, 136),
                Width = innerW
            };
            _rpcToggle.Toggled += delegate { _ctx.SetPaused(!_rpcToggle.Checked); RefreshData(); };

            _projToggle = new ToggleRowControl("Show Current Project", _ctx.ReadBoolConfig("showProject", true))
            {
                Location = new Point(pad, 174),
                Width = innerW
            };
            _projToggle.Toggled += delegate { _ctx.SetShowProject(_projToggle.Checked); };

            _autoUpdateToggle = new ToggleRowControl("Auto-Updates", _ctx.ReadBoolConfig("autoUpdate", true))
            {
                Location = new Point(pad, 212),
                Width = innerW
            };
            _autoUpdateToggle.Toggled += delegate { _ctx.SetAutoUpdate(_autoUpdateToggle.Checked); };

            // Leaderboard button (y = 258)
            _lbBtn = new FlatButtonControl("Join Leaderboard with Discord")
            {
                Location = new Point(pad, 258),
                Size = new Size(innerW, 34),
                Font = new Font("Segoe UI Semibold", 8.8f, FontStyle.Bold),
                RestBackColor = Color.FromArgb(24, 28, 38),
                HoverBackColor = Color.FromArgb(31, 36, 48),
                BorderColor = Color.FromArgb(42, 48, 64),
                TextColor = Color.FromArgb(236, 238, 245),
                ShowDiscordIcon = true
            };
            _lbBtn.Click += delegate
            {
                Hide();
                _ctx.HandleLeaderboardAction();
            };

            // Compact footer bar (y = 308)
            Font footFont = new Font("Segoe UI", 8.4f, FontStyle.Regular);
            _dashBtn = new FlatButtonControl("Dashboard")
            {
                Location = new Point(pad, 308),
                Size = new Size(76, 30),
                Font = footFont
            };
            _dashBtn.Click += delegate { Hide(); _ctx.OpenDashboard(); };

            _restartBtn = new FlatButtonControl("Restart")
            {
                Location = new Point(pad + 78, 308),
                Size = new Size(60, 30),
                Font = footFont
            };
            _restartBtn.Click += delegate { _ctx.RestartDaemon(); RefreshData(); };

            _verBtn = new FlatButtonControl("v" + TrayAppContext.CurrentVersion)
            {
                Location = new Point(pad + 140, 308),
                Size = new Size(66, 30),
                Font = new Font("Consolas", 8.4f, FontStyle.Regular),
                TextColor = Color.FromArgb(139, 148, 166)
            };
            _verBtn.Click += delegate { Hide(); _ctx.TriggerManualUpdateCheck(); };

            _exitBtn = new FlatButtonControl("Exit")
            {
                Location = new Point(Width - pad - 52, 308),
                Size = new Size(52, 30),
                Font = footFont,
                TextColor = Color.FromArgb(248, 113, 113)
            };
            _exitBtn.Click += delegate { Hide(); _ctx.QuitApp(); };

            Controls.Add(_rpcToggle);
            Controls.Add(_projToggle);
            Controls.Add(_autoUpdateToggle);
            Controls.Add(_lbBtn);
            Controls.Add(_dashBtn);
            Controls.Add(_restartBtn);
            Controls.Add(_verBtn);
            Controls.Add(_exitBtn);
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                int pref = 2; // DWMWCP_ROUND
                DwmSetWindowAttribute(Handle, 33, ref pref, sizeof(int));
            }
            catch { }
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Escape) Hide();
            base.OnKeyDown(e);
        }

        protected override void OnDeactivate(EventArgs e)
        {
            base.OnDeactivate(e);
            Hide();
        }

        public void ShowNearTray()
        {
            RefreshData();
            Screen screen = Screen.FromPoint(Cursor.Position);
            Rectangle wa = screen.WorkingArea;
            int x = Math.Min(Math.Max(Cursor.Position.X - Width / 2, wa.Left + 10), wa.Right - Width - 10);
            int y = wa.Bottom - Height - 10;
            Location = new Point(x, y);
            Show();
            Activate();
        }

        public void RefreshData()
        {
            _ctx.GetLivePopupData(
                out _statusLabel,
                out _statusColor,
                out _activityLine,
                out _weeklyTokensText,
                out _totalHoursText
            );
            _rpcToggle.Checked = !_ctx.IsPaused;
            _rpcToggle.Invalidate();
            _projToggle.Checked = _ctx.ReadBoolConfig("showProject", true);
            _projToggle.Invalidate();
            _autoUpdateToggle.Checked = _ctx.ReadBoolConfig("autoUpdate", true);
            _autoUpdateToggle.Invalidate();

            string lbUser = _ctx.ReadLeaderboardUsername();
            if (!string.IsNullOrEmpty(lbUser))
            {
                _lbBtn.Text = "@" + lbUser + " · Synced  (Leave)";
                _lbBtn.TextColor = Color.FromArgb(52, 211, 153);
                _lbBtn.ShowDiscordIcon = true;
            }
            else
            {
                _lbBtn.Text = "Join Leaderboard with Discord";
                _lbBtn.TextColor = Color.FromArgb(236, 238, 245);
                _lbBtn.ShowDiscordIcon = true;
            }
            _lbBtn.Invalidate();
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;

            // Outer 1px border
            using (Pen borderPen = new Pen(Color.FromArgb(38, 43, 56)))
            {
                g.DrawRectangle(borderPen, 0, 0, Width - 1, Height - 1);
            }

            int pad = 14;

            // Brand icon (30x30) clipped to rounded square
            Rectangle logoRect = new Rectangle(pad, 13, 30, 30);
            if (_brandBmp != null)
            {
                GraphicsState gs = g.Save();
                using (GraphicsPath clip = DrawUtil.RoundedRect(logoRect, 7))
                {
                    g.SetClip(clip);
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.PixelOffsetMode = PixelOffsetMode.Half;
                    g.DrawImage(_brandBmp, logoRect);
                }
                g.Restore(gs);
                using (Pen lp = new Pen(Color.FromArgb(46, 52, 68)))
                using (GraphicsPath borderPath = DrawUtil.RoundedRect(logoRect, 7))
                {
                    g.DrawPath(lp, borderPath);
                }
            }

            // Title + activity subtitle
            using (Font titleFont = new Font("Segoe UI Semibold", 10.5f, FontStyle.Bold))
            {
                TextRenderer.DrawText(
                    g,
                    "Antigravity",
                    titleFont,
                    new Rectangle(pad + 36, 12, 130, 20),
                    Color.FromArgb(236, 238, 245),
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter
                );
            }

            using (Font subFont = new Font("Segoe UI", 8.2f, FontStyle.Regular))
            {
                TextRenderer.DrawText(
                    g,
                    _activityLine,
                    subFont,
                    new Rectangle(pad + 36, 31, Width - pad * 2 - 36, 18),
                    Color.FromArgb(139, 148, 166),
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis
                );
            }

            // Status pill top-right
            Rectangle pillRect = new Rectangle(Width - pad - 76, 13, 76, 22);
            using (SolidBrush pb = new SolidBrush(Color.FromArgb(24, 28, 38)))
            using (Pen pp = new Pen(Color.FromArgb(42, 48, 64)))
            using (GraphicsPath path = DrawUtil.RoundedRect(pillRect, 11))
            {
                g.FillPath(pb, path);
                g.DrawPath(pp, path);
            }
            using (SolidBrush dot = new SolidBrush(_statusColor))
            {
                g.FillEllipse(dot, pillRect.X + 9, pillRect.Y + 7, 7, 7);
            }
            using (Font pillFont = new Font("Segoe UI Semibold", 8f, FontStyle.Bold))
            {
                TextRenderer.DrawText(
                    g,
                    _statusLabel,
                    pillFont,
                    new Rectangle(pillRect.X + 18, pillRect.Y, pillRect.Width - 22, pillRect.Height),
                    _statusColor,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter
                );
            }

            // Two elevated stat tiles (y = 60, h = 56)
            int tileGap = 10;
            int tileW = (Width - pad * 2 - tileGap) / 2;
            DrawStatTile(g, new Rectangle(pad, 60, tileW, 56), _weeklyTokensText, "tokens this week");
            DrawStatTile(g, new Rectangle(pad + tileW + tileGap, 60, tileW, 56), _totalHoursText, "total session time");

            // Dividers
            using (Pen div = new Pen(Color.FromArgb(38, 43, 56)))
            {
                g.DrawLine(div, pad, 128, Width - pad, 128);
                g.DrawLine(div, pad, 300, Width - pad, 300);
            }
        }

        private static void DrawStatTile(Graphics g, Rectangle rect, string value, string label)
        {
            using (SolidBrush bg = new SolidBrush(Color.FromArgb(24, 28, 38)))
            using (Pen border = new Pen(Color.FromArgb(38, 43, 56)))
            using (GraphicsPath path = DrawUtil.RoundedRect(rect, 9))
            {
                g.FillPath(bg, path);
                g.DrawPath(border, path);
            }
            using (Font valFont = new Font("Consolas", 12.5f, FontStyle.Bold))
            {
                TextRenderer.DrawText(
                    g,
                    value,
                    valFont,
                    new Rectangle(rect.X + 10, rect.Y + 7, rect.Width - 20, 22),
                    Color.FromArgb(236, 238, 245),
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter
                );
            }
            using (Font lblFont = new Font("Segoe UI", 7.8f, FontStyle.Regular))
            {
                TextRenderer.DrawText(
                    g,
                    label,
                    lblFont,
                    new Rectangle(rect.X + 10, rect.Y + 31, rect.Width - 20, 16),
                    Color.FromArgb(139, 148, 166),
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter
                );
            }
        }
    }

    internal sealed class TrayAppContext : ApplicationContext
    {
        public const string CurrentVersion = "1.5.2";
        private const string ReleasesApiUrl = "https://api.github.com/repos/IcecreamplayzYT/antigravity-rpc/releases/latest";

        private readonly string _homeDir;
        private readonly string _bundlePath;
        private readonly string _configPath;
        private readonly string _statePath;
        private readonly string _statsPath;
        private readonly NotifyIcon _trayIcon;
        private readonly TrayPopupForm _popup;
        private readonly System.Windows.Forms.Timer _watchTimer;
        private readonly System.Windows.Forms.Timer _updateTimer;

        private Process _daemonProc;
        private Process _loginProc;
        private bool _paused;
        private bool _checkingUpdate;

        public bool IsPaused { get { return _paused; } }

        public TrayAppContext(string homeDir, string bundlePath)
        {
            _homeDir = homeDir;
            _bundlePath = bundlePath;
            _configPath = Path.Combine(homeDir, ".gemini-rpc", "config.json");
            _statePath = Path.Combine(homeDir, ".gemini-rpc", "state.json");
            _statsPath = Path.Combine(homeDir, ".gemini-rpc", "stats.json");
            _paused = false;

            Icon appIcon = LoadEmbeddedIcon();
            _popup = new TrayPopupForm(this, appIcon);

            _trayIcon = new NotifyIcon
            {
                Icon = appIcon,
                Text = "Antigravity RPC",
                Visible = true
            };
            _trayIcon.MouseUp += OnTrayMouseUp;

            _watchTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            _watchTimer.Tick += delegate { SyncDaemonState(); };
            _watchTimer.Start();

            // Auto-update check: first run 15s after launch, then every 6 hours
            _updateTimer = new System.Windows.Forms.Timer { Interval = 15000 };
            _updateTimer.Tick += delegate
            {
                _updateTimer.Interval = 6 * 60 * 60 * 1000;
                if (ReadBoolConfig("autoUpdate", true))
                {
                    CheckAndApplyUpdateAsync(false);
                }
            };
            _updateTimer.Start();

            SyncDaemonState();
        }

        private void OnTrayMouseUp(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left || e.Button == MouseButtons.Right)
            {
                if (_popup.Visible)
                {
                    _popup.Hide();
                }
                else
                {
                    _popup.ShowNearTray();
                }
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

        public bool ReadBoolConfig(string key, bool fallback)
        {
            try
            {
                if (!File.Exists(_configPath)) return fallback;
                string raw = File.ReadAllText(_configPath);
                Match m = Regex.Match(raw, "\"" + key + "\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
                if (m.Success) return m.Groups[1].Value.Equals("true", StringComparison.OrdinalIgnoreCase);
            }
            catch { }
            return fallback;
        }

        public void SetShowProject(bool enabled)
        {
            Program.RunNodeSilent(_bundlePath, enabled ? "config --show-project" : "config --no-show-project");
        }

        public void SetAutoUpdate(bool enabled)
        {
            try
            {
                if (!File.Exists(_configPath)) return;
                string raw = File.ReadAllText(_configPath);
                string val = enabled ? "true" : "false";
                if (Regex.IsMatch(raw, "\"autoUpdate\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase))
                {
                    raw = Regex.Replace(raw, "\"autoUpdate\"\\s*:\\s*(true|false)", "\"autoUpdate\": " + val, RegexOptions.IgnoreCase);
                }
                else
                {
                    int brace = raw.LastIndexOf('}');
                    if (brace > 0)
                    {
                        raw = raw.Substring(0, brace).TrimEnd() + ",\n  \"autoUpdate\": " + val + "\n}\n";
                    }
                }
                File.WriteAllText(_configPath, raw);
            }
            catch { }
        }

        public void SetPaused(bool paused)
        {
            _paused = paused;
            if (_paused)
            {
                StopDaemon();
                _trayIcon.Text = "Antigravity RPC (Paused)";
            }
            else
            {
                SyncDaemonState();
            }
        }

        public void OpenDashboard()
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

        public void RestartDaemon()
        {
            _paused = false;
            StopDaemon();
            SyncDaemonState();
        }

        public void QuitApp()
        {
            _watchTimer.Stop();
            _updateTimer.Stop();
            StopDaemon();
            _popup.Close();
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
            ExitThread();
        }

        public void GetLivePopupData(
            out string statusLabel,
            out Color statusColor,
            out string activityLine,
            out string weeklyTokensText,
            out string totalHoursText
        )
        {
            if (_paused)
            {
                statusLabel = "Paused";
                statusColor = Color.FromArgb(148, 163, 184);
            }
            else if (Program.IsAntigravityRunning(_homeDir))
            {
                statusLabel = "Active";
                statusColor = Color.FromArgb(52, 211, 153);
            }
            else
            {
                statusLabel = "Standby";
                statusColor = Color.FromArgb(251, 191, 36);
            }

            string task = "Chillin";
            string model = "Gemini";
            try
            {
                if (File.Exists(_statePath))
                {
                    string raw = File.ReadAllText(_statePath);
                    Match tm = Regex.Match(raw, "\"task\"\\s*:\\s*\"([^\"]+)\"");
                    Match mm = Regex.Match(raw, "\"model\"\\s*:\\s*\"([^\"]+)\"");
                    if (tm.Success) task = tm.Groups[1].Value;
                    if (mm.Success) model = mm.Groups[1].Value;
                }
            }
            catch { }
            activityLine = task + " · " + model;

            long weekly = 0;
            long secs = 0;
            try
            {
                if (File.Exists(_statsPath))
                {
                    string raw = File.ReadAllText(_statsPath);
                    Match wm = Regex.Match(raw, "\"weeklyTokens\"\\s*:\\s*(\\d+)");
                    Match sm = Regex.Match(raw, "\"totalActiveSeconds\"\\s*:\\s*(\\d+)");
                    if (wm.Success) long.TryParse(wm.Groups[1].Value, out weekly);
                    if (sm.Success) long.TryParse(sm.Groups[1].Value, out secs);
                }
            }
            catch { }

            if (weekly >= 1000000000L) weeklyTokensText = (weekly / 1e9).ToString("0.#") + "B";
            else if (weekly >= 1000000L) weeklyTokensText = (weekly / 1e6).ToString("0.#") + "M";
            else if (weekly >= 1000L) weeklyTokensText = (weekly / 1000L) + "K";
            else weeklyTokensText = weekly.ToString();

            totalHoursText = (secs / 3600L) + "h";
        }

        public string ReadLeaderboardUsername()
        {
            try
            {
                if (!File.Exists(_configPath)) return null;
                string raw = File.ReadAllText(_configPath);
                int idx = raw.IndexOf("\"leaderboard\"", StringComparison.OrdinalIgnoreCase);
                if (idx < 0) return null;
                Match m = Regex.Match(raw.Substring(idx), "\"username\"\\s*:\\s*\"([^\"]+)\"");
                if (m.Success) return m.Groups[1].Value;
            }
            catch { }
            return null;
        }

        public void HandleLeaderboardAction()
        {
            string user = ReadLeaderboardUsername();
            if (!string.IsNullOrEmpty(user))
            {
                ThreadPool.QueueUserWorkItem(delegate
                {
                    Program.RunNodeSilent(_bundlePath, "logout");
                });
                return;
            }

            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    if (_loginProc != null && !_loginProc.HasExited)
                    {
                        try { _loginProc.Kill(); } catch { }
                        _loginProc = null;
                    }
                    _loginProc = Program.StartNodeSubcommand(_bundlePath, "login --no-open");
                    Thread.Sleep(450);
                    string authUrl =
                        "https://discord.com/oauth2/authorize" +
                        "?client_id=1575934186941063168" +
                        "&response_type=token" +
                        "&redirect_uri=http%3A%2F%2F127.0.0.1%3A48291%2Fcallback" +
                        "&scope=identify";
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = authUrl,
                        UseShellExecute = true
                    });
                }
                catch { }
            });
        }

        public void TriggerManualUpdateCheck()
        {
            CheckAndApplyUpdateAsync(true);
        }

        private void CheckAndApplyUpdateAsync(bool userInitiated)
        {
            if (_checkingUpdate) return;
            _checkingUpdate = true;

            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
                    using (WebClient wc = new WebClient())
                    {
                        wc.Headers.Add("User-Agent", "antigrav-rpc/" + CurrentVersion);
                        wc.Headers.Add("Accept", "application/vnd.github+json");
                        string json = wc.DownloadString(ReleasesApiUrl);

                        Match tagMatch = Regex.Match(json, "\"tag_name\"\\s*:\\s*\"([^\"]+)\"");
                        if (!tagMatch.Success) return;
                        string latest = tagMatch.Groups[1].Value.TrimStart('v', 'V');

                        if (!IsNewerVersion(latest, CurrentVersion))
                        {
                            if (userInitiated)
                            {
                                _trayIcon.ShowBalloonTip(
                                    2500,
                                    "Antigravity RPC",
                                    "You are up to date (v" + CurrentVersion + ").",
                                    ToolTipIcon.Info
                                );
                            }
                            return;
                        }

                        Match exeMatch = Regex.Match(
                            json,
                            "\"browser_download_url\"\\s*:\\s*\"([^\"]*AntigravityRPC\\.exe)\"",
                            RegexOptions.IgnoreCase
                        );
                        if (!exeMatch.Success) return;
                        string downloadUrl = exeMatch.Groups[1].Value;

                        _trayIcon.ShowBalloonTip(
                            3000,
                            "Antigravity RPC",
                            "Auto-updating to v" + latest + "...",
                            ToolTipIcon.Info
                        );

                        string tempExe = Path.Combine(Path.GetTempPath(), "AntigravityRPC-update.exe");
                        wc.DownloadFile(downloadUrl, tempExe);

                        string currentExe = Assembly.GetExecutingAssembly().Location;
                        string installedExe = Path.Combine(_homeDir, ".gemini-rpc", "AntigravityRPC.exe");
                        string cmdPath = Path.Combine(Path.GetTempPath(), "antigrav-rpc-updater.cmd");

                        string script =
                            "@echo off\r\n" +
                            "ping 127.0.0.1 -n 3 > nul\r\n" +
                            "copy /Y \"" + tempExe + "\" \"" + currentExe + "\" > nul 2>&1\r\n" +
                            "if /I not \"" + currentExe + "\"==\"" + installedExe + "\" copy /Y \"" + tempExe + "\" \"" + installedExe + "\" > nul 2>&1\r\n" +
                            "del /F /Q \"" + tempExe + "\" > nul 2>&1\r\n" +
                            "start \"\" \"" + currentExe + "\"\r\n" +
                            "del /F /Q \"%~f0\" > nul 2>&1\r\n";

                        File.WriteAllText(cmdPath, script);

                        try
                        {
                            _popup.BeginInvoke((Action)delegate
                            {
                                _watchTimer.Stop();
                                _updateTimer.Stop();
                                StopDaemon();
                                _trayIcon.Visible = false;
                                _trayIcon.Dispose();
                                Process.Start(new ProcessStartInfo
                                {
                                    FileName = "cmd.exe",
                                    Arguments = "/c \"" + cmdPath + "\"",
                                    CreateNoWindow = true,
                                    UseShellExecute = false,
                                    WindowStyle = ProcessWindowStyle.Hidden
                                });
                                ExitThread();
                            });
                        }
                        catch { }
                    }
                }
                catch
                {
                    if (userInitiated)
                    {
                        try
                        {
                            _trayIcon.ShowBalloonTip(
                                2500,
                                "Antigravity RPC",
                                "Could not reach GitHub to check for updates.",
                                ToolTipIcon.Warning
                            );
                        }
                        catch { }
                    }
                }
                finally
                {
                    _checkingUpdate = false;
                }
            });
        }

        private static bool IsNewerVersion(string latest, string current)
        {
            try
            {
                string[] a = latest.Split('.');
                string[] b = current.Split('.');
                int len = Math.Max(a.Length, b.Length);
                for (int i = 0; i < len; i++)
                {
                    int va = i < a.Length ? int.Parse(Regex.Match(a[i], "\\d+").Value) : 0;
                    int vb = i < b.Length ? int.Parse(Regex.Match(b[i], "\\d+").Value) : 0;
                    if (va > vb) return true;
                    if (va < vb) return false;
                }
            }
            catch { }
            return false;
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
                _trayIcon.Text = "Antigravity RPC (Active)";
            }
            else
            {
                StopDaemon();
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
            return StartNodeSubcommand(bundlePath, "daemon");
        }

        internal static Process StartNodeSubcommand(string bundlePath, string subcommand)
        {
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
                return Process.Start(psi);
            }
            catch
            {
                return null;
            }
        }

        internal static void RunNodeSilent(string bundlePath, string subcommand)
        {
            RunNodeWait(bundlePath, subcommand, 8000);
        }

        internal static void RunNodeWait(string bundlePath, string subcommand, int timeoutMs)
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
                    if (p != null) p.WaitForExit(timeoutMs);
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
