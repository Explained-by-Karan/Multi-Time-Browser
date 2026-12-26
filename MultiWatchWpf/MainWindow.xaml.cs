using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using MultiWatch.Models;
using MultiWatch.Services;
using MultiWatch.Views;

namespace MultiWatch;

public partial class MainWindow : Window
{
    private const int DwmwaUseImmersiveDarkMode = 20;
    private const int DwmwaUseImmersiveDarkModeFallback = 19;

    private AppMode _selectedMode = AppMode.View;
    private string _savedUrl = string.Empty;
    private int _savedWindowCount = 4;
    private double _savedCustomMinutes = 2.0;

    private MultiGridView? _activeGridView;
    private bool _isControllerMode;

    public MainWindow()
    {
        InitializeComponent();
        SourceInitialized += MainWindow_SourceInitialized;
        ShowHomeScreen();
    }

    [DllImport("dwmapi.dll", PreserveSig = true)]
    private static extern int DwmSetWindowAttribute(
        IntPtr hwnd,
        int attr,
        ref int attrValue,
        int attrSize
    );

    private void MainWindow_SourceInitialized(object? sender, EventArgs e)
    {
        try
        {
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            var useDark = 1;
            var result = DwmSetWindowAttribute(hwnd, DwmwaUseImmersiveDarkMode, ref useDark, sizeof(int));
            if (result != 0)
            {
                _ = DwmSetWindowAttribute(hwnd, DwmwaUseImmersiveDarkModeFallback, ref useDark, sizeof(int));
            }
        }
        catch
        {
            // Ignore on older Windows builds without DWM dark-mode attribute support.
        }
    }

    private void DisposeActiveGrid()
    {
        if (_activeGridView is not null)
        {
            _activeGridView.DisposeAllPanes();
            _activeGridView = null;
        }
    }

    private void EnterFullWindowMode()
    {
        if (!_isControllerMode) return;
        _isControllerMode = false;

        Topmost = false;
        ResizeMode = ResizeMode.CanResize;
        MinWidth = 1024;
        MinHeight = 768;
        WindowState = WindowState.Maximized;
    }

    private void EnterControllerBarMode()
    {
        _isControllerMode = true;

        var wa = SystemParameters.WorkArea;
        WindowState = WindowState.Normal;
        MinWidth = 860;
        MinHeight = MultiGridView.ControllerBarHeightDip;
        Left = wa.Left;
        Top = wa.Top;
        Width = wa.Width;
        Height = MultiGridView.ControllerBarHeightDip + 34; // Accommodates native title bar height.
        ResizeMode = ResizeMode.CanMinimize;
        Topmost = true;
    }

    private void ShowHomeScreen()
    {
        DisposeActiveGrid();
        EnterFullWindowMode();
        Title = "Multi Watch";

        var homeView = new ModeSelectionView();
        homeView.ModeSelected += mode =>
        {
            _selectedMode = mode;
            ShowConfigScreen();
        };

        ScreenHost.Content = homeView;
    }

    private void ShowConfigScreen()
    {
        DisposeActiveGrid();
        EnterFullWindowMode();
        var modeTitle = _selectedMode switch
        {
            AppMode.View => "View Mode Setup",
            AppMode.Watch => "Watch Mode Setup",
            _ => "Manual Mode Setup"
        };
        Title = $"Multi Watch — {modeTitle}";

        var configView = new ConfigView(_selectedMode, _savedUrl, _savedWindowCount, _savedCustomMinutes);
        configView.BackRequested += ShowHomeScreen;
        configView.StartRequested += config =>
        {
            _savedUrl = config.Url;
            _savedWindowCount = config.WindowCount;
            _savedCustomMinutes = config.CustomMinutes;

            var chromePath = ChromeGridManager.FindChromeExecutable();
            if (string.IsNullOrEmpty(chromePath))
            {
                MessageBox.Show(
                    this,
                    "Google Chrome was not found on this computer.\n\n" +
                    "Please install Google Chrome from https://www.google.com/chrome/ and try again.\n\n" +
                    "Checked standard paths in Program Files, Program Files (x86), and LocalAppData.",
                    "Google Chrome Required — Multi Watch",
                    MessageBoxButton.OK,
                    MessageBoxImage.Warning
                );
                return;
            }

            ShowGridScreen(config, chromePath);
        };

        ScreenHost.Content = configView;
    }

    private void ShowGridScreen(LaunchConfig config, string chromePath)
    {
        DisposeActiveGrid();
        EnterControllerBarMode();

        var modeLabel = config.Mode switch
        {
            AppMode.View => "View",
            AppMode.Watch => "Watch",
            _ => $"Manual ({Helpers.ScheduleHelper.FormatMinutesLabel(config.CustomMinutes)})"
        };
        Title = $"Multi Watch Controller — {modeLabel} · {config.WindowCount} Chrome Windows";

        var gridView = new MultiGridView(config, chromePath);
        gridView.StopRequested += ShowConfigScreen;
        _activeGridView = gridView;

        ScreenHost.Content = gridView;
    }

    private void MainWindow_Closing(object? sender, CancelEventArgs e)
    {
        DisposeActiveGrid();
    }
}
