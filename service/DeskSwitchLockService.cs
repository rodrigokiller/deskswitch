// DeskSwitch lock screen input: the one piece of DeskSwitch that runs with the system account.
//
// Windows keeps every program of the user away from the screen that asks for the password, so keyboard and mouse sent
// from a paired computer stop there. The supported way in is a service installed by an administrator. This one is kept
// as small as the job allows:
// - It acts only while the session of the user who turned the option on is locked. A helper is started in that
//   session when it locks and leaves when it unlocks, so nothing here reaches administrator prompts or windows.
// - It never listens on the network. The helper serves one local pipe, open to that user only, and takes nothing from
//   it but fixed-size keyboard and mouse records, each checked before it is played.
// - It takes no file, path or command from the user's side. The only thing the user's side can ask without an
//   administrator is for the service to remove itself (a flag in that user's registry), which is the safe direction.
// - It lives under Program Files, where only administrators write, and removes itself when the app is gone.
//
// Written for the C# 5 compiler that ships with Windows (.NET Framework 4), so building it installs nothing.
// The version below must match lockServiceVersion in src/shared/lockService.ts.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.ServiceProcess;
using System.Text;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("DeskSwitch lock screen input")]
[assembly: AssemblyProduct("DeskSwitch")]
[assembly: AssemblyVersion("1.0.1.0")]
[assembly: AssemblyFileVersion("1.0.1.0")]

namespace DeskSwitch.LockService
{
    internal static class Info
    {
        public const string Version = "1.0.1";
        public const byte Protocol = 1;
        public const string ServiceName = "DeskSwitchLockService";
        public const string DisplayName = "DeskSwitch Lock Screen Input";
        public const string Description = "Lets keyboard and mouse sent by a paired DeskSwitch computer reach this computer's lock screen. Acts only while the session is locked. Turn it off in DeskSwitch, Settings, Keyboard and mouse.";
        public const string MachineKey = @"SOFTWARE\DeskSwitch\LockService";
        public const string UserKey = @"Software\DeskSwitch\LockService";
        public const string ExeName = "DeskSwitchLockService.exe";
        public const int RecordSize = 12;

        public static string InstallDir
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "DeskSwitch", "LockService"); }
        }
        public static string InstalledExe
        {
            get { return Path.Combine(InstallDir, ExeName); }
        }
        public static string PipeName(int session)
        {
            return "DeskSwitchLock." + session;
        }
    }

    internal static class Native
    {
        public const int WTSSessionInfoEx = 25;
        public const int TokenSessionId = 12;
        public const uint MaximumAllowed = 0x02000000;
        public const uint CreateNoWindow = 0x08000000;
        public const uint ProcessQueryLimited = 0x1000;
        public const uint ScManagerAllAccess = 0xF003F;
        public const uint ServiceAllAccess = 0xF01FF;
        public const uint ServiceNoChange = 0xFFFFFFFF;
        public const uint InputMouse = 0, InputKeyboard = 1;

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct STARTUPINFO
        {
            public int cb;
            public string lpReserved, lpDesktop, lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2;
            public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }
        [StructLayout(LayoutKind.Sequential)]
        public struct PROCESS_INFORMATION
        {
            public IntPtr hProcess, hThread;
            public int dwProcessId, dwThreadId;
        }
        [StructLayout(LayoutKind.Sequential)]
        public struct MOUSEINPUT
        {
            public int dx, dy;
            public uint mouseData, dwFlags, time;
            public IntPtr dwExtraInfo;
        }
        [StructLayout(LayoutKind.Sequential)]
        public struct KEYBDINPUT
        {
            public ushort wVk, wScan;
            public uint dwFlags, time;
            public IntPtr dwExtraInfo;
        }
        [StructLayout(LayoutKind.Explicit)]
        public struct InputUnion
        {
            [FieldOffset(0)]
            public MOUSEINPUT mi;
            [FieldOffset(0)]
            public KEYBDINPUT ki;
        }
        [StructLayout(LayoutKind.Sequential)]
        public struct INPUT
        {
            public uint type;
            public InputUnion u;
        }
        [StructLayout(LayoutKind.Sequential)]
        public struct SERVICE_DESCRIPTION
        {
            [MarshalAs(UnmanagedType.LPWStr)]
            public string lpDescription;
        }

        [DllImport("wtsapi32.dll", SetLastError = true)]
        public static extern bool WTSQuerySessionInformation(IntPtr server, int sessionId, int infoClass, out IntPtr buffer, out int bytes);
        [DllImport("wtsapi32.dll")]
        public static extern void WTSFreeMemory(IntPtr memory);
        [DllImport("wtsapi32.dll", SetLastError = true)]
        public static extern bool WTSQueryUserToken(int sessionId, out IntPtr token);
        [DllImport("kernel32.dll")]
        public static extern int WTSGetActiveConsoleSessionId();
        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll")]
        public static extern IntPtr GetCurrentProcess();
        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern IntPtr OpenProcess(uint access, bool inherit, uint processId);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder name, ref uint size);
        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool ProcessIdToSessionId(uint processId, out uint sessionId);
        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool GetNamedPipeClientProcessId(IntPtr pipe, out uint processId);
        [DllImport("advapi32.dll", SetLastError = true)]
        public static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
        [DllImport("advapi32.dll", SetLastError = true)]
        public static extern bool DuplicateTokenEx(IntPtr token, uint access, IntPtr attributes, int impersonationLevel, int tokenType, out IntPtr duplicate);
        [DllImport("advapi32.dll", SetLastError = true)]
        public static extern bool SetTokenInformation(IntPtr token, int infoClass, ref int value, int length);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern bool CreateProcessAsUser(IntPtr token, string application, StringBuilder commandLine, IntPtr processAttributes, IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string directory, ref STARTUPINFO startup, out PROCESS_INFORMATION info);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern IntPtr OpenSCManager(string machine, string database, uint access);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern IntPtr CreateService(IntPtr manager, string name, string display, uint access, uint type, uint start, uint error, string path, string group, IntPtr tag, string dependencies, string account, string password);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern IntPtr OpenService(IntPtr manager, string name, uint access);
        [DllImport("advapi32.dll", SetLastError = true)]
        public static extern bool DeleteService(IntPtr service);
        [DllImport("advapi32.dll", SetLastError = true)]
        public static extern bool CloseServiceHandle(IntPtr handle);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern bool ChangeServiceConfig2(IntPtr service, uint level, ref SERVICE_DESCRIPTION info);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern bool ChangeServiceConfig(IntPtr service, uint type, uint start, uint error, string path, string group, IntPtr tag, string dependencies, string account, string password, string display);
        [DllImport("user32.dll", SetLastError = true)]
        public static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetThreadDesktop(IntPtr desktop);
        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool CloseDesktop(IntPtr desktop);
        [DllImport("user32.dll", SetLastError = true)]
        public static extern uint SendInput(uint count, INPUT[] inputs, int size);
    }

    // What happened and when, never what was typed. Beside the installed service only, where users read but do not
    // write: a log in a folder the user controls would let a planted link aim the system account's writes elsewhere.
    internal static class Log
    {
        private static readonly object gate = new object();

        public static void Write(string line)
        {
            try
            {
                string self = Assembly.GetExecutingAssembly().Location;
                if (!string.Equals(self, Info.InstalledExe, StringComparison.OrdinalIgnoreCase)) return;
                string file = Path.Combine(Info.InstallDir, "service.log");
                lock (gate)
                {
                    FileInfo info = new FileInfo(file);
                    if (info.Exists && info.Length > 256 * 1024)
                    {
                        string old = file + ".old";
                        File.Delete(old);
                        File.Move(file, old);
                    }
                    File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " [" + Process.GetCurrentProcess().Id + "] " + line + Environment.NewLine);
                }
            }
            catch
            {
            }
        }
    }

    internal sealed class Config
    {
        public string UserSid;
        public string AppPath;

        public static Config Load()
        {
            try
            {
                using (RegistryKey key = Registry.LocalMachine.OpenSubKey(Info.MachineKey))
                {
                    if (key == null) return null;
                    Config config = new Config();
                    config.UserSid = key.GetValue("UserSid") as string;
                    config.AppPath = key.GetValue("AppPath") as string;
                    return Setup.AccountSid(config.UserSid) && !string.IsNullOrEmpty(config.AppPath) ? config : null;
                }
            }
            catch
            {
                return null;
            }
        }
    }

    internal static class Sessions
    {
        /// <summary>True only when Windows says the session is locked: not knowing counts as not locked.</summary>
        public static bool Locked(int session)
        {
            IntPtr buffer;
            int bytes;
            if (!Native.WTSQuerySessionInformation(IntPtr.Zero, session, Native.WTSSessionInfoEx, out buffer, out bytes)) return false;
            try
            {
                // WTSINFOEX: Level, then (aligned to 8) SessionId, SessionState, SessionFlags. 0 is locked, 1 unlocked.
                return bytes >= 20 && Marshal.ReadInt32(buffer, 0) == 1 && Marshal.ReadInt32(buffer, 16) == 0;
            }
            finally
            {
                Native.WTSFreeMemory(buffer);
            }
        }

        public static string UserSid(int session)
        {
            IntPtr token;
            if (!Native.WTSQueryUserToken(session, out token)) return null;
            try
            {
                using (WindowsIdentity identity = new WindowsIdentity(token))
                {
                    return identity.User == null ? null : identity.User.Value;
                }
            }
            catch
            {
                return null;
            }
            finally
            {
                Native.CloseHandle(token);
            }
        }
    }

    internal static class Program
    {
        private static int Main(string[] args)
        {
            try
            {
                string mode = args.Length > 0 ? args[0] : "";
                if (mode == "--service")
                {
                    ServiceBase.Run(new Service());
                    return 0;
                }
                if (mode == "--helper" && args.Length == 3) return Helper.Run(int.Parse(args[1]), int.Parse(args[2]));
                if (mode == "--install" && args.Length == 5 && args[1] == "--sid" && args[3] == "--app") return Setup.Install(args[2], args[4]);
                if (mode == "--uninstall") return Setup.Uninstall();
                if (mode == "--dry" && args.Length == 3) return Helper.Dry(args[1], args[2]);
                return 2;
            }
            catch (Exception error)
            {
                Log.Write("failed: " + error.GetType().Name + ": " + error.Message);
                return 1;
            }
        }
    }

    internal static class Setup
    {
        /// <summary>The SID of one account, local, of a domain or of Entra ID: never a group such as Everyone or Users.</summary>
        public static bool AccountSid(string value)
        {
            if (string.IsNullOrEmpty(value) || value.Length > 184) return false;
            if (!value.StartsWith("S-1-5-21-", StringComparison.Ordinal) && !value.StartsWith("S-1-12-1-", StringComparison.Ordinal)) return false;
            try
            {
                return new SecurityIdentifier(value).Value == value;
            }
            catch
            {
                return false;
            }
        }

        private static bool Administrator()
        {
            using (WindowsIdentity identity = WindowsIdentity.GetCurrent())
            {
                return identity.IsSystem || new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator);
            }
        }

        public static int Install(string sid, string app)
        {
            if (!Administrator()) return 5;
            if (!AccountSid(sid)) return 87;
            if (!Path.IsPathRooted(app) || !app.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || !File.Exists(app)) return 87;
            string self = Assembly.GetExecutingAssembly().Location;
            StopService();
            Directory.CreateDirectory(Info.InstallDir);
            if (!string.Equals(self, Info.InstalledExe, StringComparison.OrdinalIgnoreCase))
            {
                // The old copy may take a moment to let go after the service stops.
                for (int attempt = 0; ; attempt++)
                {
                    try
                    {
                        File.Copy(self, Info.InstalledExe, true);
                        break;
                    }
                    catch (IOException)
                    {
                        if (attempt >= 20) throw;
                        Thread.Sleep(500);
                    }
                }
            }
            using (RegistryKey key = Registry.LocalMachine.CreateSubKey(Info.MachineKey))
            {
                key.SetValue("UserSid", sid, RegistryValueKind.String);
                key.SetValue("AppPath", app, RegistryValueKind.String);
                key.SetValue("Version", Info.Version, RegistryValueKind.String);
            }
            ClearRemoval(sid);
            IntPtr manager = Native.OpenSCManager(null, null, Native.ScManagerAllAccess);
            if (manager == IntPtr.Zero) return Marshal.GetLastWin32Error();
            try
            {
                // The path is quoted: an unquoted path with a space would let Windows run C:\Program.exe instead.
                string path = "\"" + Info.InstalledExe + "\" --service";
                IntPtr service = Native.OpenService(manager, Info.ServiceName, Native.ServiceAllAccess);
                if (service == IntPtr.Zero)
                {
                    service = Native.CreateService(manager, Info.ServiceName, Info.DisplayName, Native.ServiceAllAccess, 0x10, 2, 1, path, null, IntPtr.Zero, null, null, null);
                    if (service == IntPtr.Zero) return Marshal.GetLastWin32Error();
                }
                // A registration left from before points here again, whatever it pointed to.
                else Native.ChangeServiceConfig(service, Native.ServiceNoChange, Native.ServiceNoChange, Native.ServiceNoChange, path, null, IntPtr.Zero, null, null, null, null);
                try
                {
                    Native.SERVICE_DESCRIPTION description = new Native.SERVICE_DESCRIPTION();
                    description.lpDescription = Info.Description;
                    Native.ChangeServiceConfig2(service, 1, ref description);
                }
                finally
                {
                    Native.CloseServiceHandle(service);
                }
            }
            finally
            {
                Native.CloseServiceHandle(manager);
            }
            // A service that does not start is not left behind, registered and stopped: everything goes, and the
            // app learns why from the exit code.
            int started = Start();
            if (started != 0)
            {
                Forget(null);
                DeleteFiles();
                return started;
            }
            Log.Write("installed " + Info.Version);
            return 0;
        }

        /// <summary>Starts the service and waits for it: 0, or the Windows error that kept it from running. 2 is the
        /// file gone right after the copy, which is what security software does to a new program that would run as the
        /// system account.</summary>
        private static int Start()
        {
            if (!File.Exists(Info.InstalledExe)) return 2;
            try
            {
                using (ServiceController controller = new ServiceController(Info.ServiceName))
                {
                    if (controller.Status != ServiceControllerStatus.Running) controller.Start();
                    controller.WaitForStatus(ServiceControllerStatus.Running, TimeSpan.FromSeconds(20));
                }
                return 0;
            }
            catch (InvalidOperationException error)
            {
                Win32Exception cause = error.InnerException as Win32Exception;
                return !File.Exists(Info.InstalledExe) ? 2 : cause != null ? cause.NativeErrorCode : 1053;
            }
            catch (System.ServiceProcess.TimeoutException)
            {
                return 1053;
            }
        }

        /// <summary>The installed files, from a copy that is not one of them.</summary>
        private static void DeleteFiles()
        {
            for (int attempt = 0; attempt < 20; attempt++)
            {
                try
                {
                    if (Directory.Exists(Info.InstallDir)) Directory.Delete(Info.InstallDir, true);
                    break;
                }
                catch (IOException)
                {
                    Thread.Sleep(500);
                }
                catch (UnauthorizedAccessException)
                {
                    Thread.Sleep(500);
                }
            }
            try
            {
                Directory.Delete(Path.GetDirectoryName(Info.InstallDir), false);
            }
            catch
            {
            }
        }

        /// <summary>Run by an administrator from the app's own copy: the service, its settings and its files go.</summary>
        public static int Uninstall()
        {
            if (!Administrator()) return 5;
            Config config = Config.Load();
            StopService();
            Forget(config);
            string self = Assembly.GetExecutingAssembly().Location;
            if (string.Equals(self, Info.InstalledExe, StringComparison.OrdinalIgnoreCase)) DeleteLater();
            else DeleteFiles();
            return 0;
        }

        /// <summary>The registration and the settings go; the files are another step, since one of them may be running.</summary>
        public static void Forget(Config config)
        {
            IntPtr manager = Native.OpenSCManager(null, null, Native.ScManagerAllAccess);
            if (manager != IntPtr.Zero)
            {
                try
                {
                    IntPtr service = Native.OpenService(manager, Info.ServiceName, Native.ServiceAllAccess);
                    if (service != IntPtr.Zero)
                    {
                        Native.DeleteService(service);
                        Native.CloseServiceHandle(service);
                    }
                }
                finally
                {
                    Native.CloseServiceHandle(manager);
                }
            }
            try
            {
                Registry.LocalMachine.DeleteSubKeyTree(Info.MachineKey, false);
                using (RegistryKey parent = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\DeskSwitch", true))
                {
                    if (parent != null && parent.SubKeyCount == 0 && parent.ValueCount == 0) Registry.LocalMachine.DeleteSubKey(@"SOFTWARE\DeskSwitch", false);
                }
            }
            catch
            {
            }
            if (config != null) ClearRemoval(config.UserSid);
        }

        /// <summary>A program cannot delete its own running file: a command of fixed text does it a few seconds later.
        /// Only if no service is registered by then: turning the option off and on again quickly installs a new one
        /// in the same folder, and its file must stay.</summary>
        public static void DeleteLater()
        {
            try
            {
                ProcessStartInfo start = new ProcessStartInfo();
                start.FileName = Path.Combine(Environment.SystemDirectory, "cmd.exe");
                string sc = Path.Combine(Environment.SystemDirectory, "sc.exe");
                start.Arguments = "/c ping -n 8 127.0.0.1 >nul & \"" + sc + "\" query " + Info.ServiceName + " >nul 2>&1 || (rmdir /s /q \"" + Info.InstallDir + "\" & rmdir \"" + Path.GetDirectoryName(Info.InstallDir) + "\")";
                start.UseShellExecute = false;
                start.CreateNoWindow = true;
                start.WorkingDirectory = Environment.SystemDirectory;
                Process.Start(start);
            }
            catch
            {
            }
        }

        /// <summary>The user's request to remove the service, when there is one.</summary>
        public static bool RemovalAsked(string sid)
        {
            try
            {
                using (RegistryKey key = Registry.Users.OpenSubKey(sid + @"\" + Info.UserKey))
                {
                    if (key == null) return false;
                    object value = key.GetValue("Remove");
                    return value is int && (int)value == 1;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void ClearRemoval(string sid)
        {
            try
            {
                using (RegistryKey key = Registry.Users.OpenSubKey(sid + @"\" + Info.UserKey, true))
                {
                    if (key != null) key.DeleteValue("Remove", false);
                }
            }
            catch
            {
            }
        }

        private static void StopService()
        {
            try
            {
                using (ServiceController controller = new ServiceController(Info.ServiceName))
                {
                    if (controller.Status == ServiceControllerStatus.Stopped) return;
                    if (controller.Status != ServiceControllerStatus.StopPending) controller.Stop();
                    controller.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(20));
                }
            }
            catch
            {
                // Not installed, or already gone.
            }
        }
    }

    internal sealed class Service : ServiceBase
    {
        private readonly object gate = new object();
        private readonly Dictionary<int, Process> helpers = new Dictionary<int, Process>();
        private Timer timer;
        private Config config;
        private int ticks;
        private int missing;
        private bool removing;

        public Service()
        {
            ServiceName = Info.ServiceName;
            CanStop = true;
            CanShutdown = true;
            CanHandleSessionChangeEvent = true;
            AutoLog = false;
        }

        protected override void OnStart(string[] args)
        {
            config = Config.Load();
            Log.Write("started " + Info.Version + (config == null ? " without settings" : ""));
            // The service may start with the session already locked (a restart of the service, a late start).
            int console = Native.WTSGetActiveConsoleSessionId();
            if (console > 0 && Sessions.Locked(console)) StartHelper(console);
            timer = new Timer(Tick, null, 3000, 3000);
        }

        protected override void OnStop()
        {
            if (timer != null) timer.Dispose();
            timer = null;
            List<int> sessions;
            lock (gate) sessions = new List<int>(helpers.Keys);
            foreach (int session in sessions) StopHelper(session, 0);
            Log.Write("stopped");
        }

        protected override void OnShutdown()
        {
            OnStop();
        }

        protected override void OnSessionChange(SessionChangeDescription change)
        {
            int session = change.SessionId;
            if (change.Reason == SessionChangeReason.SessionLock) StartHelper(session);
            else if (change.Reason == SessionChangeReason.SessionUnlock || change.Reason == SessionChangeReason.SessionLogoff)
                // The helper leaves by itself on unlock, releasing what it held; it is ended only if it lingers.
                ThreadPool.QueueUserWorkItem(delegate { StopHelper(session, 3000); });
        }

        private void StartHelper(int session)
        {
            if (config == null || removing) return;
            lock (gate)
            {
                Process running;
                if (helpers.TryGetValue(session, out running))
                {
                    if (!running.HasExited) return;
                    running.Dispose();
                    helpers.Remove(session);
                }
                // Only the session of the user who turned the option on is ever served.
                string user = Sessions.UserSid(session);
                if (!string.Equals(user, config.UserSid, StringComparison.OrdinalIgnoreCase)) return;
                IntPtr own = IntPtr.Zero, copy = IntPtr.Zero;
                Native.PROCESS_INFORMATION info = new Native.PROCESS_INFORMATION();
                try
                {
                    // This service's own token, moved to the user's session: the helper must be the system account
                    // to stand on the desktop of the lock screen, and in that session to reach its keyboard and mouse.
                    if (!Native.OpenProcessToken(Native.GetCurrentProcess(), Native.MaximumAllowed, out own)) throw new InvalidOperationException("token " + Marshal.GetLastWin32Error());
                    if (!Native.DuplicateTokenEx(own, Native.MaximumAllowed, IntPtr.Zero, 2, 1, out copy)) throw new InvalidOperationException("copy " + Marshal.GetLastWin32Error());
                    if (!Native.SetTokenInformation(copy, Native.TokenSessionId, ref session, 4)) throw new InvalidOperationException("session " + Marshal.GetLastWin32Error());
                    Native.STARTUPINFO startup = new Native.STARTUPINFO();
                    startup.cb = Marshal.SizeOf(typeof(Native.STARTUPINFO));
                    startup.lpDesktop = @"winsta0\Winlogon";
                    string exe = Assembly.GetExecutingAssembly().Location;
                    StringBuilder command = new StringBuilder("\"" + exe + "\" --helper " + session + " " + Process.GetCurrentProcess().Id);
                    if (!Native.CreateProcessAsUser(copy, exe, command, IntPtr.Zero, IntPtr.Zero, false, Native.CreateNoWindow, IntPtr.Zero, Path.GetDirectoryName(exe), ref startup, out info))
                        throw new InvalidOperationException("start " + Marshal.GetLastWin32Error());
                    helpers[session] = Process.GetProcessById(info.dwProcessId);
                    Log.Write("locked: helper " + info.dwProcessId + " in session " + session);
                }
                catch (Exception error)
                {
                    Log.Write("helper not started: " + error.Message);
                }
                finally
                {
                    if (info.hThread != IntPtr.Zero) Native.CloseHandle(info.hThread);
                    if (info.hProcess != IntPtr.Zero) Native.CloseHandle(info.hProcess);
                    if (copy != IntPtr.Zero) Native.CloseHandle(copy);
                    if (own != IntPtr.Zero) Native.CloseHandle(own);
                }
            }
        }

        private void StopHelper(int session, int graceMs)
        {
            Process helper;
            lock (gate)
            {
                if (!helpers.TryGetValue(session, out helper)) return;
                helpers.Remove(session);
            }
            try
            {
                if (!helper.WaitForExit(graceMs)) helper.Kill();
            }
            catch
            {
            }
            helper.Dispose();
        }

        private void Tick(object state)
        {
            if (removing || config == null) return;
            try
            {
                // Asked by the user in DeskSwitch (turning the option off, or uninstalling the app).
                bool remove = Setup.RemovalAsked(config.UserSid);
                // Every half hour: the app this service belongs to is gone. Twice in a row, since an update swaps
                // the app's folder for a moment.
                if (!remove && ++ticks % 600 == 0)
                {
                    missing = File.Exists(config.AppPath) ? 0 : missing + 1;
                    remove = missing >= 2;
                }
                if (!remove) return;
                removing = true;
                Log.Write("removing itself");
                Setup.Forget(config);
                Setup.DeleteLater();
                Stop();
            }
            catch (Exception error)
            {
                Log.Write("tick: " + error.Message);
            }
        }
    }

    /// <summary>One keyboard or mouse record from the pipe, checked. Twelve bytes, little-endian:
    /// kind (1 move, 2 button, 3 wheel, 4 key), flags, a 16-bit code, then two 32-bit numbers.</summary>
    internal struct Record
    {
        public bool Valid;
        public byte Kind;
        public bool Down, Extended, Horizontal;
        public int Code, A, B;

        public static Record Parse(byte[] bytes)
        {
            Record record = new Record();
            record.Kind = bytes[0];
            byte flags = bytes[1];
            record.Code = BitConverter.ToUInt16(bytes, 2);
            record.A = BitConverter.ToInt32(bytes, 4);
            record.B = BitConverter.ToInt32(bytes, 8);
            record.Down = (flags & 1) != 0;
            switch (record.Kind)
            {
                case 1: // Where the cursor goes, over the whole desktop, 0 to 65535 each way.
                    record.Valid = flags == 0 && record.Code == 0 && record.A >= 0 && record.A <= 65535 && record.B >= 0 && record.B <= 65535;
                    break;
                case 2: // A button: left, right, middle, x1, x2.
                    record.Valid = flags <= 1 && record.Code <= 4 && record.A == 0 && record.B == 0;
                    break;
                case 3:
                    record.Horizontal = record.Down;
                    record.Valid = flags <= 1 && record.Code == 0 && record.A >= -12000 && record.A <= 12000 && record.B == 0;
                    break;
                case 4: // A key: its virtual key and, when there is one, its scan code.
                    record.Extended = (flags & 2) != 0;
                    record.Valid = flags <= 3 && record.Code >= 1 && record.Code <= 254 && record.A >= 0 && record.A <= 0x1ff && record.B == 0;
                    break;
            }
            return record;
        }

        public override string ToString()
        {
            switch (Kind)
            {
                case 1: return "move " + A + " " + B;
                case 2: return "button " + Code + (Down ? " down" : " up");
                case 3: return "wheel " + A + (Horizontal ? " horizontal" : " vertical");
                case 4: return "key " + Code + " " + A + (Extended ? " extended" : "") + (Down ? " down" : " up");
                default: return "unknown";
            }
        }
    }

    /// <summary>Plays checked records and remembers what is held down, so leaving never leaves a key stuck.</summary>
    internal sealed class Injector
    {
        private static readonly uint[] press = { 0x2, 0x8, 0x20, 0x80, 0x80 };
        private static readonly uint[] release = { 0x4, 0x10, 0x40, 0x100, 0x100 };
        private static readonly uint[] data = { 0, 0, 0, 1, 2 };
        private readonly object gate = new object();
        private readonly Dictionary<int, Record> keys = new Dictionary<int, Record>();
        private readonly bool[] buttons = new bool[5];

        public void Play(Record record)
        {
            lock (gate)
            {
                if (record.Kind == 2) buttons[record.Code] = record.Down;
                else if (record.Kind == 4)
                {
                    int id = (record.Code << 12) | (record.A << 1) | (record.Extended ? 1 : 0);
                    if (record.Down) keys[id] = record;
                    else keys.Remove(id);
                }
                Send(record);
            }
        }

        public void ReleaseAll()
        {
            lock (gate)
            {
                foreach (Record held in keys.Values)
                {
                    Record up = held;
                    up.Down = false;
                    Send(up);
                }
                keys.Clear();
                for (int index = 0; index < buttons.Length; index++)
                {
                    if (!buttons[index]) continue;
                    Record up = new Record();
                    up.Kind = 2;
                    up.Code = index;
                    Send(up);
                    buttons[index] = false;
                }
            }
        }

        private static void Send(Record record)
        {
            Native.INPUT input = new Native.INPUT();
            if (record.Kind == 4)
            {
                bool byScan = record.A > 0;
                input.type = Native.InputKeyboard;
                input.u.ki.wVk = (ushort)(byScan ? 0 : record.Code);
                input.u.ki.wScan = (ushort)(byScan ? record.A : 0);
                input.u.ki.dwFlags = (byScan ? 0x8u : 0u) | (record.Extended ? 0x1u : 0u) | (record.Down ? 0u : 0x2u);
            }
            else
            {
                input.type = Native.InputMouse;
                if (record.Kind == 1)
                {
                    input.u.mi.dx = record.A;
                    input.u.mi.dy = record.B;
                    input.u.mi.dwFlags = 0x1 | 0x8000 | 0x4000;
                }
                else if (record.Kind == 2)
                {
                    input.u.mi.mouseData = data[record.Code];
                    input.u.mi.dwFlags = record.Down ? press[record.Code] : release[record.Code];
                }
                else
                {
                    input.u.mi.mouseData = unchecked((uint)record.A);
                    input.u.mi.dwFlags = record.Horizontal ? 0x1000u : 0x800u;
                }
            }
            Native.INPUT[] inputs = { input };
            if (Native.SendInput(1, inputs, Marshal.SizeOf(typeof(Native.INPUT))) == 1) return;
            // Windows moved to another desktop of its own: follow it once and try again.
            Desktop.Follow();
            Native.SendInput(1, inputs, Marshal.SizeOf(typeof(Native.INPUT)));
        }
    }

    internal static class Desktop
    {
        [ThreadStatic]
        private static IntPtr current;

        /// <summary>Puts this thread on the desktop that takes keyboard and mouse now.</summary>
        public static void Follow()
        {
            IntPtr desktop = Native.OpenInputDesktop(0, false, 0x10000000);
            if (desktop == IntPtr.Zero) return;
            if (!Native.SetThreadDesktop(desktop))
            {
                Native.CloseDesktop(desktop);
                return;
            }
            if (current != IntPtr.Zero) Native.CloseDesktop(current);
            current = desktop;
        }
    }

    internal static class Helper
    {
        /// <summary>In the locked session, as the system account: one pipe, one client, records played one by one.</summary>
        public static int Run(int session, int servicePid)
        {
            using (WindowsIdentity identity = WindowsIdentity.GetCurrent())
            {
                if (!identity.IsSystem) return 5;
            }
            Config config = Config.Load();
            if (config == null || Process.GetCurrentProcess().SessionId != session) return 87;
            Process service = Process.GetProcessById(servicePid);
            Injector injector = new Injector();
            Stopwatch age = Stopwatch.StartNew();
            bool[] locked = { false };
            // Leaves as soon as the session is not locked any more, or the service is gone. Windows may take a moment
            // to report the lock that started this helper, so the first seconds only wait.
            Thread watch = new Thread(delegate()
            {
                while (true)
                {
                    bool now = Sessions.Locked(session);
                    locked[0] = now;
                    if ((!now && age.ElapsedMilliseconds > 3000) || service.HasExited)
                    {
                        injector.ReleaseAll();
                        Log.Write("helper leaving session " + session);
                        Environment.Exit(0);
                    }
                    Thread.Sleep(250);
                }
            });
            watch.IsBackground = true;
            watch.Start();
            Desktop.Follow();
            using (NamedPipeServerStream pipe = Open(Info.PipeName(session), new SecurityIdentifier(config.UserSid)))
            {
                while (true)
                {
                    pipe.WaitForConnection();
                    try
                    {
                        string refusal = Refusal(pipe, session, config.AppPath);
                        if (refusal != null) Log.Write("client refused: " + refusal);
                        else
                        {
                            Log.Write("client connected");
                            pipe.Write(new byte[] { 0x44, 0x53, Info.Protocol, 0 }, 0, 4);
                            byte[] bytes = new byte[Info.RecordSize];
                            while (Fill(pipe, bytes))
                            {
                                Record record = Record.Parse(bytes);
                                if (!record.Valid)
                                {
                                    Log.Write("client sent a record out of shape");
                                    break;
                                }
                                // Only while locked: this is what keeps the service away from everything else.
                                if (locked[0]) injector.Play(record);
                            }
                        }
                    }
                    catch (IOException)
                    {
                    }
                    injector.ReleaseAll();
                    try
                    {
                        pipe.Disconnect();
                    }
                    catch
                    {
                    }
                }
            }
        }

        /// <summary>The same pipe and the same checks on the records, played nowhere: each one is written to a file.
        /// For testing the app's side as an ordinary user. It injects nothing and needs no rights.</summary>
        public static int Dry(string name, string output)
        {
            using (WindowsIdentity identity = WindowsIdentity.GetCurrent())
            using (NamedPipeServerStream pipe = Open(name, identity.User))
            {
                IAsyncResult wait = pipe.BeginWaitForConnection(null, null);
                if (!wait.AsyncWaitHandle.WaitOne(15000)) return 258;
                pipe.EndWaitForConnection(wait);
                List<string> lines = new List<string>();
                pipe.Write(new byte[] { 0x44, 0x53, Info.Protocol, 0 }, 0, 4);
                byte[] bytes = new byte[Info.RecordSize];
                try
                {
                    while (Fill(pipe, bytes))
                    {
                        Record record = Record.Parse(bytes);
                        lines.Add(record.Valid ? record.ToString() : "refused");
                        if (!record.Valid) break;
                    }
                }
                catch (IOException)
                {
                }
                File.WriteAllLines(output, lines.ToArray());
                return 0;
            }
        }

        private static NamedPipeServerStream Open(string name, SecurityIdentifier user)
        {
            PipeSecurity security = new PipeSecurity();
            // Named pipes answer over the network by default: never this one.
            security.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null), PipeAccessRights.FullControl, AccessControlType.Deny));
            security.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
            // Opening a pipe for writing asks for the right to create an instance as well. One instance is all there
            // ever is, kept for as long as this process lives, so that right gives the user nothing more.
            security.AddAccessRule(new PipeAccessRule(user, PipeAccessRights.ReadWrite | PipeAccessRights.CreateNewInstance, AccessControlType.Allow));
            return new NamedPipeServerStream(name, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 256, 256, security);
        }

        /// <summary>Why this client is not served, or null: it must be the DeskSwitch app of this session.</summary>
        private static string Refusal(NamedPipeServerStream pipe, int session, string app)
        {
            uint pid, clientSession;
            if (!Native.GetNamedPipeClientProcessId(pipe.SafePipeHandle.DangerousGetHandle(), out pid)) return "unknown process";
            if (!Native.ProcessIdToSessionId(pid, out clientSession) || clientSession != (uint)session) return "another session";
            IntPtr process = Native.OpenProcess(Native.ProcessQueryLimited, false, pid);
            if (process == IntPtr.Zero) return "process out of reach";
            try
            {
                StringBuilder path = new StringBuilder(1024);
                uint size = (uint)path.Capacity;
                if (!Native.QueryFullProcessImageName(process, 0, path, ref size)) return "unknown program";
                return string.Equals(path.ToString(), app, StringComparison.OrdinalIgnoreCase) ? null : "not the DeskSwitch app";
            }
            finally
            {
                Native.CloseHandle(process);
            }
        }

        private static bool Fill(Stream stream, byte[] bytes)
        {
            int have = 0;
            while (have < bytes.Length)
            {
                int read = stream.Read(bytes, have, bytes.Length - have);
                if (read <= 0) return false;
                have += read;
            }
            return true;
        }
    }
}
