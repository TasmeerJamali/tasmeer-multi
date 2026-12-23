# Runs one program in Windows' own invisible terminal (ConPTY) and passes on what it prints (Dec 24, 2026; src/cloud.js).
# `claude --cloud` refuses a pipe, so it needs a real terminal. TM_PTY_CMD: the command line, TM_PTY_MS: at most this long.
# What the app writes to stdin is typed into the terminal. ASCII only: PowerShell 5.1 reads a script without a mark as ANSI.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading; using Microsoft.Win32.SafeHandles;
public static class TmPty {
  [StructLayout(LayoutKind.Sequential)] struct COORD { public short X; public short Y; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public IntPtr r1; public IntPtr desk; public IntPtr title; public int x, y, xs, ys, xc, yc, fill, flags; public short show, cb2; public IntPtr r2, hin, hout, herr; }
  [StructLayout(LayoutKind.Sequential)] struct SIEX { public SI si; public IntPtr attrs; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr hp, ht; public int pid, tid; }
  [DllImport("kernel32.dll")] static extern int CreatePseudoConsole(COORD size, IntPtr hin, IntPtr hout, uint flags, out IntPtr pc);
  [DllImport("kernel32.dll")] static extern void ClosePseudoConsole(IntPtr pc);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CreatePipe(out IntPtr r, out IntPtr w, IntPtr sa, int size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr l, int n, int f, ref IntPtr size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr l, uint f, IntPtr a, IntPtr v, IntPtr cb, IntPtr p, IntPtr r);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcessW(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inh, uint flags, IntPtr env, string cwd, ref SIEX si, out PI pi);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint code);
  [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr h, uint code);
  public static int Run(string cmd, string cwd, int ms) {
    IntPtr inR, inW, outR, outW, pc; if (!CreatePipe(out inR, out inW, IntPtr.Zero, 0) || !CreatePipe(out outR, out outW, IntPtr.Zero, 0)) return 901;
    COORD c; c.X = 220; c.Y = 60; if (CreatePseudoConsole(c, inR, outW, 0, out pc) != 0) return 902; CloseHandle(inR); CloseHandle(outW);
    IntPtr size = IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size); IntPtr list = Marshal.AllocHGlobal(size); if (!InitializeProcThreadAttributeList(list, 1, 0, ref size)) return 903;
    if (!UpdateProcThreadAttribute(list, 0, (IntPtr)0x00020016, pc, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero)) return 904;
    SIEX si = new SIEX(); si.si.cb = Marshal.SizeOf(typeof(SIEX)); si.attrs = list; si.si.flags = 0x100; /* our own pipes must not be handed on: the program is to see the terminal */ PI pi; if (!CreateProcessW(null, new StringBuilder(cmd), IntPtr.Zero, IntPtr.Zero, false, 0x00080000, IntPtr.Zero, cwd, ref si, out pi)) return 905;
    // what the app types. When the app is gone its pipe ends: the program must not go on without anyone (Dec 24, 2026)
    Stream k = Console.OpenStandardInput(); Thread kt = new Thread(() => { try { using (FileStream w = new FileStream(new SafeFileHandle(inW, true), FileAccess.Write, 1, false)) { byte[] b = new byte[256]; int n; while ((n = k.Read(b, 0, b.Length)) > 0) { w.Write(b, 0, n); w.Flush(); } TerminateProcess(pi.hp, 907); } } catch { } }); kt.IsBackground = true; kt.Start();
    Stream o = Console.OpenStandardOutput(); Thread t = new Thread(() => { try { using (FileStream f = new FileStream(new SafeFileHandle(outR, true), FileAccess.Read, 4096, false)) { byte[] b = new byte[4096]; int n; while ((n = f.Read(b, 0, b.Length)) > 0) { o.Write(b, 0, n); o.Flush(); } } } catch { } }); t.IsBackground = true; t.Start();
    uint code = 906; if (WaitForSingleObject(pi.hp, (uint)ms) != 0) { TerminateProcess(pi.hp, 906); } else { GetExitCodeProcess(pi.hp, out code); }
    ClosePseudoConsole(pc); t.Join(3000); CloseHandle(pi.hp); CloseHandle(pi.ht); return (int)code;
  }
}
'@
$cmd = $env:TM_PTY_CMD; Remove-Item Env:TM_PTY_CMD; $ms = [int]$env:TM_PTY_MS; Remove-Item Env:TM_PTY_MS
# the folder as Windows has it: Get-Location trips over names with [ ] in them
exit [TmPty]::Run($cmd, [Environment]::CurrentDirectory, $ms)
