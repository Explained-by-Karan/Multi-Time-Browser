using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Microsoft.Win32;
using MultiWatch.Helpers;

namespace MultiWatch.Services;

public readonly record struct GridSlot(int X, int Y, int Width, int Height);

public sealed class ManagedChromeWindow : IDisposable
{
    public int WindowNumber { get; }
    public string ProfileDir { get; }
    public GridSlot Slot { get; set; }
    public Process? Process { get; set; }
    public IntPtr Handle { get; set; }
    public SemaphoreSlim OpLock { get; } = new(1, 1);

    public ManagedChromeWindow(int windowNumber, string profileDir, GridSlot slot)
    {
        WindowNumber = windowNumber;
        ProfileDir = profileDir;
        Slot = slot;
    }

    public bool IsRunning
    {
        get
        {
            try
            {
                return Process is not null && !Process.HasExited;
            }
            catch
            {
                return false;
            }
        }
    }

    public void Dispose()
    {
        OpLock.Dispose();
    }
}

/// <summary>
/// Launches, tracks, tiles, refreshes, and terminates real Google Chrome Incognito windows
/// using Win32 SetWindowPos so every pane sits in its exact grid slot below the controller bar.
/// </summary>
public sealed class ChromeGridManager : IDisposable
{
    private const uint SwpNoZOrder = 0x0004;
    private const uint SwpNoActivate = 0x0010;
    private const uint SwpShowWindow = 0x0040;
    private const int SwRestore = 9;

    private readonly ConcurrentDictionary<int, ManagedChromeWindow> _windows = new();
    private readonly string _chromePath;
    private bool _disposed;

    public string ChromePath => _chromePath;

    public static string ProfilesRootDir { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MultiWatch",
        "ChromeProfiles"
    );

    public ChromeGridManager(string chromePath)
    {
        _chromePath = chromePath;
    }

    private delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetWindowPos(
        IntPtr hWnd,
        IntPtr hWndInsertAfter,
        int x,
        int y,
        int cx,
        int cy,
        uint uFlags
    );

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsZoomed(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    /// <summary>
    /// Auto-detects Google Chrome from standard Windows install locations and registry App Paths.
    /// </summary>
    public static string? FindChromeExecutable()
    {
        var candidates = new[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google", "Chrome", "Application", "chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google", "Chrome", "Application", "chrome.exe"),
        };

        foreach (var path in candidates)
        {
            if (!string.IsNullOrWhiteSpace(path) && File.Exists(path))
            {
                return path;
            }
        }

        // Registry fallback if installed in a custom directory.
        foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser })
        {
            try
            {
                using var key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe");
                var regPath = key?.GetValue(null) as string;
                if (!string.IsNullOrWhiteSpace(regPath) && File.Exists(regPath))
                {
                    return regPath;
                }
            }
            catch
            {
                // Ignore registry read issues.
            }
        }

        return null;
    }

    /// <summary>
    /// Computes exact physical-pixel grid slots within the primary monitor's WorkArea,
    /// leaving room at the top for the always-on-top Multi Watch controller bar.
    /// </summary>
    public static GridSlot[] CalculateGridSlots(
        int windowCount,
        Rect workAreaDip,
        double topReservedDip,
        double dpiScaleX,
        double dpiScaleY)
    {
        var (rows, cols) = ScheduleHelper.GetGridDimensions(windowCount);

        var startX = (int)Math.Round(workAreaDip.Left * dpiScaleX);
        var startY = (int)Math.Round((workAreaDip.Top + topReservedDip) * dpiScaleY);
        var totalWidth = (int)Math.Round(workAreaDip.Width * dpiScaleX);
        var totalHeight = Math.Max(200, (int)Math.Round((workAreaDip.Height - topReservedDip) * dpiScaleY));

        var slots = new GridSlot[windowCount];
        var baseCellWidth = totalWidth / cols;
        var baseCellHeight = totalHeight / rows;

        for (var i = 0; i < windowCount; i++)
        {
            var row = i / cols;
            var col = i % cols;

            var x = startX + col * baseCellWidth;
            var y = startY + row * baseCellHeight;
            var width = col == cols - 1 ? totalWidth - col * baseCellWidth : baseCellWidth;
            var height = row == rows - 1 ? totalHeight - row * baseCellHeight : baseCellHeight;

            slots[i] = new GridSlot(x, y, Math.Max(320, width), Math.Max(240, height));
        }

        return slots;
    }

    public async Task LaunchWindowAsync(
        int windowNumber,
        string url,
        GridSlot slot,
        CancellationToken cancellationToken)
    {
        if (_disposed) return;

        var profileDir = Path.Combine(ProfilesRootDir, $"win_{windowNumber}");
        Directory.CreateDirectory(profileDir);

        var entry = _windows.GetOrAdd(windowNumber, num => new ManagedChromeWindow(num, profileDir, slot));
        entry.Slot = slot;

        await entry.OpLock.WaitAsync(cancellationToken);
        try
        {
            if (_disposed || cancellationToken.IsCancellationRequested) return;

            TerminateProcessSafely(entry.Process);
            entry.Process = null;
            entry.Handle = IntPtr.Zero;

            var args = BuildChromeArguments(url, profileDir, slot);
            var startInfo = new ProcessStartInfo
            {
                FileName = _chromePath,
                Arguments = args,
                UseShellExecute = false
            };

            var process = Process.Start(startInfo)
                ?? throw new InvalidOperationException($"Failed to start Google Chrome for Window {windowNumber}.");

            entry.Process = process;

            // Wait for Chrome's top-level window handle and snap it to its exact slot.
            var hwnd = await WaitForWindowHandleAsync(process, TimeSpan.FromSeconds(10), cancellationToken);
            if (hwnd != IntPtr.Zero)
            {
                entry.Handle = hwnd;
                SnapWindowToSlot(hwnd, slot);

                // Re-snap briefly after startup in case Chrome restores previous geometry late.
                _ = Task.Run(async () =>
                {
                    try
                    {
                        await Task.Delay(900, cancellationToken);
                        if (!_disposed && entry.Handle == hwnd && IsWindow(hwnd))
                        {
                            SnapWindowToSlot(hwnd, entry.Slot);
                        }
                    }
                    catch
                    {
                        // Ignore canceled or exited window.
                    }
                }, cancellationToken);
            }
        }
        finally
        {
            entry.OpLock.Release();
        }
    }

    public async Task RefreshWindowAsync(
        int windowNumber,
        string url,
        CancellationToken cancellationToken)
    {
        if (_disposed) return;
        if (!_windows.TryGetValue(windowNumber, out var entry)) return;

        // Cleanly closing and relaunching the isolated Chrome Incognito window guarantees
        // reliable reloading without stealing keyboard focus or dropping F5/Ctrl+R messages.
        await entry.OpLock.WaitAsync(cancellationToken);
        try
        {
            if (_disposed || cancellationToken.IsCancellationRequested) return;

            TerminateProcessSafely(entry.Process);
            entry.Process = null;
            entry.Handle = IntPtr.Zero;

            await Task.Delay(300, cancellationToken);

            var args = BuildChromeArguments(url, entry.ProfileDir, entry.Slot);
            var process = Process.Start(new ProcessStartInfo
            {
                FileName = _chromePath,
                Arguments = args,
                UseShellExecute = false
            });

            if (process is null) return;
            entry.Process = process;

            var hwnd = await WaitForWindowHandleAsync(process, TimeSpan.FromSeconds(10), cancellationToken);
            if (hwnd != IntPtr.Zero)
            {
                entry.Handle = hwnd;
                SnapWindowToSlot(hwnd, entry.Slot);
            }
        }
        finally
        {
            entry.OpLock.Release();
        }
    }

    public void RetileAll(GridSlot[] slots)
    {
        for (var i = 0; i < slots.Length; i++)
        {
            var windowNumber = i + 1;
            if (!_windows.TryGetValue(windowNumber, out var entry)) continue;

            entry.Slot = slots[i];
            var hwnd = entry.Handle;

            if ((hwnd == IntPtr.Zero || !IsWindow(hwnd)) && entry.Process is not null)
            {
                hwnd = FindChromeWindowForPid((uint)SafeGetPid(entry.Process));
                entry.Handle = hwnd;
            }

            if (hwnd != IntPtr.Zero && IsWindow(hwnd))
            {
                SnapWindowToSlot(hwnd, entry.Slot);
            }
        }
    }

    public bool IsWindowRunning(int windowNumber) =>
        _windows.TryGetValue(windowNumber, out var entry) && entry.IsRunning;

    public void CloseAllWindows()
    {
        foreach (var entry in _windows.Values)
        {
            TerminateProcessSafely(entry.Process);
            entry.Process = null;
            entry.Handle = IntPtr.Zero;
            entry.Dispose();
        }
        _windows.Clear();
    }

    private static string BuildChromeArguments(string url, string profileDir, GridSlot slot)
    {
        var sb = new StringBuilder();
        sb.Append($"--app=\"{url}\" ");
        sb.Append("--incognito ");
        sb.Append("--mute-audio ");
        sb.Append("--autoplay-policy=no-user-gesture-required ");
        sb.Append("--no-first-run ");
        sb.Append("--no-default-browser-check ");
        sb.Append("--disable-session-crashed-bubble ");
        sb.Append($"--user-data-dir=\"{profileDir}\" ");
        sb.Append($"--window-position={slot.X},{slot.Y} ");
        sb.Append($"--window-size={slot.Width},{slot.Height}");
        return sb.ToString();
    }

    private static async Task<IntPtr> WaitForWindowHandleAsync(
        Process process,
        TimeSpan timeout,
        CancellationToken cancellationToken)
    {
        var deadline = DateTimeOffset.UtcNow + timeout;
        while (DateTimeOffset.UtcNow < deadline && !cancellationToken.IsCancellationRequested)
        {
            try
            {
                if (process.HasExited)
                {
                    return IntPtr.Zero;
                }

                process.Refresh();
                var hwnd = process.MainWindowHandle;
                if (hwnd != IntPtr.Zero && IsWindowVisible(hwnd))
                {
                    return hwnd;
                }

                var found = FindChromeWindowForPid((uint)process.Id);
                if (found != IntPtr.Zero)
                {
                    return found;
                }
            }
            catch
            {
                // Process may have exited or not initialized yet.
            }

            await Task.Delay(150, cancellationToken);
        }

        return IntPtr.Zero;
    }

    private static IntPtr FindChromeWindowForPid(uint targetPid)
    {
        if (targetPid == 0) return IntPtr.Zero;

        var result = IntPtr.Zero;
        EnumWindows((hwnd, _) =>
        {
            if (!IsWindowVisible(hwnd)) return true;
            GetWindowThreadProcessId(hwnd, out var pid);
            if (pid != targetPid) return true;

            var className = new StringBuilder(128);
            _ = GetClassName(hwnd, className, className.Capacity);
            if (className.ToString() == "Chrome_WidgetWin_1")
            {
                result = hwnd;
                return false;
            }

            return true;
        }, IntPtr.Zero);

        return result;
    }

    private static void SnapWindowToSlot(IntPtr hwnd, GridSlot slot)
    {
        try
        {
            if (IsIconic(hwnd) || IsZoomed(hwnd))
            {
                ShowWindow(hwnd, SwRestore);
            }

            SetWindowPos(
                hwnd,
                IntPtr.Zero,
                slot.X,
                slot.Y,
                slot.Width,
                slot.Height,
                SwpNoZOrder | SwpNoActivate | SwpShowWindow
            );
        }
        catch
        {
            // Ignore transient Win32 failure if window closed mid-operation.
        }
    }

    private static int SafeGetPid(Process process)
    {
        try
        {
            return process.Id;
        }
        catch
        {
            return 0;
        }
    }

    private static void TerminateProcessSafely(Process? process)
    {
        if (process is null) return;

        try
        {
            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
                process.WaitForExit(1500);
            }
        }
        catch
        {
            // Process may have already exited.
        }
        finally
        {
            try
            {
                process.Dispose();
            }
            catch
            {
                // Ignore dispose errors.
            }
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        CloseAllWindows();
    }
}
