using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
using Microsoft.Win32;

namespace AntigravityRPC
{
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
                if (!createdNew)
                {
                    return 0; // Already running silently in background
                }

                Directory.CreateDirectory(runtimeDir);
                Directory.CreateDirectory(skillDir);
                ExtractResource("antigravity-rpc.cjs", bundlePath);
                ExtractResource("SKILL.md", skillPath);

                RegisterStartup();
                RunNodeSilent(bundlePath, "setup");

                Process daemonProc = null;

                while (true)
                {
                    bool agyActive = IsAntigravityRunning(homeDir);

                    if (agyActive)
                    {
                        if (daemonProc == null || daemonProc.HasExited)
                        {
                            if (!IsPidFileAlive())
                            {
                                daemonProc = StartNodeDaemon(bundlePath);
                            }
                        }
                    }
                    else
                    {
                        if (daemonProc != null && !daemonProc.HasExited)
                        {
                            try { daemonProc.Kill(); } catch { }
                            daemonProc = null;
                        }
                        RunNodeSilent(bundlePath, "stop");
                    }

                    Thread.Sleep(5000);
                }
            }
        }

        private static bool IsAntigravityRunning(string homeDir)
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

                // Also check if Antigravity holds an active presence lock file
                string presenceDir = Path.Combine(homeDir, ".gemini", "antigravity", "presence");
                if (Directory.Exists(presenceDir))
                {
                    foreach (string lockFile in Directory.GetFiles(presenceDir, "*.lock"))
                    {
                        try
                        {
                            using (File.Open(lockFile, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
                            {
                                // Not locked by Antigravity
                            }
                        }
                        catch (IOException)
                        {
                            // Locked by running Antigravity instance!
                            return true;
                        }
                    }
                }
            }
            catch { }
            return false;
        }

        private static bool IsPidFileAlive()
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

        private static Process StartNodeDaemon(string bundlePath)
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

        private static void RunNodeSilent(string bundlePath, string subcommand)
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
                // Copy exe to persistent ~/.gemini-rpc/AntigravityRPC.exe so user can delete Downloads copy safely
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
                    if (key != null)
                    {
                        key.SetValue(RunValueName, "\"" + exePath + "\"");
                    }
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
                    if (key != null)
                    {
                        key.DeleteValue(RunValueName, false);
                    }
                }
            }
            catch { }
        }
    }
}
