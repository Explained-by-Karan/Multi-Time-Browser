using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;
using MultiWatch.Helpers;
using MultiWatch.Models;
using MultiWatch.Services;

namespace MultiWatch.Views;

public partial class MultiGridView : UserControl
{
    public const double ControllerBarHeightDip = 104.0;
    private const int InitialStaggerMs = 1500;

    private sealed class WindowSlotState
    {
        public int WindowNumber { get; init; }
        public int IntervalSeconds { get; init; }
        public DateTimeOffset NextRefreshUtc { get; set; }
        public bool IsBusy { get; set; }
        public bool HasStarted { get; set; }
        public string? CustomStatus { get; set; }
        public Ellipse StatusDot { get; init; } = null!;
        public TextBlock CountdownText { get; init; } = null!;
        public Border CardBorder { get; init; } = null!;
    }

    private readonly LaunchConfig _config;
    private readonly ChromeGridManager _chromeManager;
    private readonly List<WindowSlotState> _states = new();
    private readonly CancellationTokenSource _cts = new();

    private DispatcherTimer? _tickerTimer;
    private GridSlot[] _currentSlots = [];
    private bool _isDisposed;
    private bool _isRefreshingAll;

    public event Action? StopRequested;

    public MultiGridView(LaunchConfig config, string chromePath)
    {
        InitializeComponent();
        _config = config;
        _chromeManager = new ChromeGridManager(chromePath);

        ConfigureHeader();
        BuildWindowCards();

        Loaded += MultiGridView_Loaded;
    }

    private bool HasAutoRefresh => _config.Mode is AppMode.View or AppMode.Manual;

    private void ConfigureHeader()
    {
        var (badgeText, softKey, borderKey, textKey) = _config.Mode switch
        {
            AppMode.View => ("View", "AccentBlueSoft", "AccentBlueBorder", "AccentBlueText"),
            AppMode.Watch => ("Watch", "AccentTealSoft", "AccentTealBorder", "AccentTealText"),
            _ => ($"Manual ({ScheduleHelper.FormatMinutesLabel(_config.CustomMinutes)})", "AccentVioletSoft", "AccentVioletBorder", "AccentVioletText")
        };

        ModeBadge.Background = (Brush)FindResource(softKey);
        ModeBadge.BorderBrush = (Brush)FindResource(borderKey);
        ModeBadgeText.Foreground = (Brush)FindResource(textKey);
        ModeBadgeText.Text = badgeText;

        GridBadgeText.Text = $"{_config.WindowCount} ({ScheduleHelper.GetGridLabel(_config.WindowCount)})";
        UrlPreviewText.Text = UrlHelper.GetDisplayHost(_config.Url);
        UrlPreviewText.ToolTip = _config.Url;
        UrlLockIcon.Fill = UrlHelper.IsHttps(_config.Url)
            ? (Brush)FindResource("AccentEmerald")
            : (Brush)FindResource("AccentAmber");
    }

    private void BuildWindowCards()
    {
        WindowBadgesGrid.Children.Clear();
        _states.Clear();
        var now = DateTimeOffset.UtcNow;

        for (var i = 0; i < _config.WindowCount; i++)
        {
            var windowNumber = i + 1;
            var intervalSeconds = _config.Mode switch
            {
                AppMode.View => ScheduleHelper.GetViewIntervalSeconds(windowNumber),
                AppMode.Manual => ScheduleHelper.GetManualIntervalSeconds(_config.CustomMinutes),
                _ => 0
            };

            var statusDot = new Ellipse
            {
                Width = 7,
                Height = 7,
                Fill = (Brush)FindResource("AccentBlue"),
                Margin = new Thickness(0, 0, 6, 0),
                VerticalAlignment = VerticalAlignment.Center
            };

            var titleText = new TextBlock
            {
                Text = $"W{windowNumber}:",
                FontSize = 11.5,
                FontWeight = FontWeights.SemiBold,
                Foreground = (Brush)FindResource("TextPrimary"),
                VerticalAlignment = VerticalAlignment.Center,
                Margin = new Thickness(0, 0, 4, 0)
            };

            var countdownText = new TextBlock
            {
                Text = "Queued",
                FontSize = 11.5,
                FontWeight = FontWeights.Medium,
                Foreground = (Brush)FindResource("TextSecondary"),
                VerticalAlignment = VerticalAlignment.Center,
                TextTrimming = TextTrimming.CharacterEllipsis
            };

            var reloadBtn = new Button
            {
                Style = (Style)FindResource("IconButton"),
                Width = 22,
                Height = 22,
                Margin = new Thickness(4, 0, 0, 0),
                ToolTip = $"Refresh Window {windowNumber}",
                Content = new Viewbox
                {
                    Width = 12,
                    Height = 12,
                    Child = new Path
                    {
                        Fill = (Brush)FindResource("TextSecondary"),
                        Data = Geometry.Parse("M17.65,6.35 C16.2,4.9 14.21,4 12,4 C7.58,4 4.01,7.58 4.01,12 C4.01,16.42 7.58,20 12,20 C15.73,20 18.84,17.45 19.73,14 H17.65 C16.83,16.33 14.61,18 12,18 C8.69,18 6,15.31 6,12 C6,8.69 8.69,6 12,6 C13.66,6 15.14,6.69 16.22,7.78 L13,11 H20 V4 Z")
                    }
                }
            };

            var rowGrid = new Grid();
            rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            Grid.SetColumn(statusDot, 0);
            Grid.SetColumn(titleText, 1);
            Grid.SetColumn(countdownText, 2);
            Grid.SetColumn(reloadBtn, 3);

            rowGrid.Children.Add(statusDot);
            rowGrid.Children.Add(titleText);
            rowGrid.Children.Add(countdownText);
            rowGrid.Children.Add(reloadBtn);

            var cardBorder = new Border
            {
                Background = (Brush)FindResource("Surface850"),
                BorderBrush = (Brush)FindResource("BorderSubtle"),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(8),
                Padding = new Thickness(8, 3, 5, 3),
                Margin = new Thickness(3, 0, 3, 0),
                Child = rowGrid,
                ToolTip = HasAutoRefresh
                    ? $"Window {windowNumber} · auto-refreshes every {intervalSeconds}s"
                    : $"Window {windowNumber} · no auto-refresh"
            };

            var state = new WindowSlotState
            {
                WindowNumber = windowNumber,
                IntervalSeconds = intervalSeconds,
                NextRefreshUtc = now.AddSeconds(intervalSeconds),
                StatusDot = statusDot,
                CountdownText = countdownText,
                CardBorder = cardBorder
            };

            reloadBtn.Click += (_, _) => _ = RefreshSingleWindowAsync(state, resetTimer: true);

            _states.Add(state);
            WindowBadgesGrid.Children.Add(cardBorder);
        }
    }

    private async void MultiGridView_Loaded(object sender, RoutedEventArgs e)
    {
        Loaded -= MultiGridView_Loaded;

        ComputeSlots();
        StartTickerTimer();
        await LaunchAllStaggeredAsync();
    }

    private void ComputeSlots()
    {
        var workArea = SystemParameters.WorkArea;
        var (dpiX, dpiY) = GetDpiScales();
        var window = Window.GetWindow(this);
        var topReservedDip = window is not null && window.ActualHeight > ControllerBarHeightDip
            ? window.ActualHeight
            : ControllerBarHeightDip + 34.0;

        _currentSlots = ChromeGridManager.CalculateGridSlots(
            _config.WindowCount,
            workArea,
            topReservedDip,
            dpiX,
            dpiY
        );
    }

    private (double DpiX, double DpiY) GetDpiScales()
    {
        var window = Window.GetWindow(this);
        var source = window is not null ? PresentationSource.FromVisual(window) : null;
        if (source?.CompositionTarget is not null)
        {
            var m = source.CompositionTarget.TransformToDevice;
            return (m.M11, m.M22);
        }
        return (1.0, 1.0);
    }

    private async Task LaunchAllStaggeredAsync()
    {
        var tasks = new List<Task>();

        for (var i = 0; i < _states.Count; i++)
        {
            if (_isDisposed || _cts.IsCancellationRequested) break;

            var state = _states[i];
            var slot = _currentSlots[i];
            var delayMs = i * InitialStaggerMs;

            tasks.Add(LaunchSingleWithDelayAsync(state, slot, delayMs));
        }

        await Task.WhenAll(tasks);
    }

    private async Task LaunchSingleWithDelayAsync(WindowSlotState state, GridSlot slot, int delayMs)
    {
        try
        {
            if (delayMs > 0)
            {
                await Task.Delay(delayMs, _cts.Token);
            }

            if (_isDisposed || _cts.IsCancellationRequested) return;

            state.IsBusy = true;
            state.CustomStatus = "Starting…";
            UpdateCardVisual(state);

            await _chromeManager.LaunchWindowAsync(state.WindowNumber, _config.Url, slot, _cts.Token);

            state.HasStarted = true;
            state.CustomStatus = null;
            state.NextRefreshUtc = DateTimeOffset.UtcNow.AddSeconds(state.IntervalSeconds);
        }
        catch (OperationCanceledException)
        {
            // Stopped while waiting in launch queue.
        }
        catch
        {
            state.CustomStatus = "Error";
        }
        finally
        {
            state.IsBusy = false;
            if (!_isDisposed)
            {
                UpdateCardVisual(state);
            }
        }
    }

    private void StartTickerTimer()
    {
        _tickerTimer = new DispatcherTimer(DispatcherPriority.Normal, Dispatcher)
        {
            Interval = TimeSpan.FromMilliseconds(250)
        };
        _tickerTimer.Tick += TickerTimer_Tick;
        _tickerTimer.Start();
    }

    private void TickerTimer_Tick(object? sender, EventArgs e)
    {
        if (_isDisposed) return;

        var now = DateTimeOffset.UtcNow;
        foreach (var state in _states)
        {
            if (HasAutoRefresh && state.HasStarted && !state.IsBusy)
            {
                var remaining = state.NextRefreshUtc - now;
                if (remaining <= TimeSpan.Zero)
                {
                    _ = RefreshSingleWindowAsync(state, resetTimer: true);
                    continue;
                }
            }

            UpdateCardVisual(state);
        }
    }

    private async Task RefreshSingleWindowAsync(WindowSlotState state, bool resetTimer)
    {
        if (_isDisposed || _cts.IsCancellationRequested || state.IsBusy) return;

        state.IsBusy = true;
        state.CustomStatus = "Reloading…";
        UpdateCardVisual(state);

        try
        {
            if (!state.HasStarted)
            {
                ComputeSlots();
                await _chromeManager.LaunchWindowAsync(
                    state.WindowNumber,
                    _config.Url,
                    _currentSlots[state.WindowNumber - 1],
                    _cts.Token
                );
                state.HasStarted = true;
            }
            else
            {
                await _chromeManager.RefreshWindowAsync(state.WindowNumber, _config.Url, _cts.Token);
            }

            state.CustomStatus = null;
            if (resetTimer && HasAutoRefresh)
            {
                state.NextRefreshUtc = DateTimeOffset.UtcNow.AddSeconds(state.IntervalSeconds);
            }
        }
        catch (OperationCanceledException)
        {
            // Stopped mid-refresh.
        }
        catch
        {
            state.CustomStatus = "Error";
        }
        finally
        {
            state.IsBusy = false;
            if (!_isDisposed)
            {
                UpdateCardVisual(state);
            }
        }
    }

    private void UpdateCardVisual(WindowSlotState state)
    {
        if (state.CustomStatus is not null)
        {
            state.CountdownText.Text = state.CustomStatus;
            state.CountdownText.Foreground = state.CustomStatus == "Error"
                ? (Brush)FindResource("AccentRose")
                : (Brush)FindResource("AccentBlueText");
            state.StatusDot.Fill = state.CustomStatus == "Error"
                ? (Brush)FindResource("AccentRose")
                : (Brush)FindResource("AccentBlue");
            state.CardBorder.BorderBrush = (Brush)FindResource("BorderSubtle");
            return;
        }

        if (!state.HasStarted)
        {
            state.CountdownText.Text = "Queued";
            state.CountdownText.Foreground = (Brush)FindResource("TextMuted");
            state.StatusDot.Fill = (Brush)FindResource("AccentBlue");
            state.CardBorder.BorderBrush = (Brush)FindResource("BorderSubtle");
            return;
        }

        if (!_chromeManager.IsWindowRunning(state.WindowNumber))
        {
            state.CountdownText.Text = "Closed";
            state.CountdownText.Foreground = (Brush)FindResource("AccentAmberText");
            state.StatusDot.Fill = (Brush)FindResource("AccentAmber");
            state.CardBorder.BorderBrush = (Brush)FindResource("AccentAmberBorder");
            return;
        }

        if (!HasAutoRefresh)
        {
            state.CountdownText.Text = "No Auto-Refresh";
            state.CountdownText.Foreground = (Brush)FindResource("TextSecondary");
            state.StatusDot.Fill = (Brush)FindResource("AccentTeal");
            state.CardBorder.BorderBrush = (Brush)FindResource("BorderSubtle");
            return;
        }

        var secsLeft = (int)Math.Max(0, Math.Ceiling((state.NextRefreshUtc - DateTimeOffset.UtcNow).TotalSeconds));
        var isImminent = secsLeft <= 5;
        state.CountdownText.Text = ScheduleHelper.FormatCountdown(secsLeft);

        if (isImminent)
        {
            state.CountdownText.Foreground = (Brush)FindResource("AccentAmberText");
            state.StatusDot.Fill = (Brush)FindResource("AccentAmber");
            state.CardBorder.BorderBrush = (Brush)FindResource("AccentAmberBorder");
        }
        else if (_config.Mode == AppMode.Manual)
        {
            state.CountdownText.Foreground = (Brush)FindResource("AccentVioletText");
            state.StatusDot.Fill = (Brush)FindResource("AccentViolet");
            state.CardBorder.BorderBrush = (Brush)FindResource("BorderSubtle");
        }
        else
        {
            state.CountdownText.Foreground = (Brush)FindResource("AccentBlueText");
            state.StatusDot.Fill = (Brush)FindResource("AccentEmerald");
            state.CardBorder.BorderBrush = (Brush)FindResource("BorderSubtle");
        }
    }

    private void RetileButton_Click(object sender, RoutedEventArgs e)
    {
        ComputeSlots();
        _chromeManager.RetileAll(_currentSlots);
    }

    private async void RefreshAllButton_Click(object sender, RoutedEventArgs e)
    {
        if (_isRefreshingAll || _isDisposed) return;
        _isRefreshingAll = true;
        RefreshAllButton.IsEnabled = false;

        try
        {
            var now = DateTimeOffset.UtcNow;
            var tasks = new List<Task>();

            foreach (var state in _states)
            {
                if (HasAutoRefresh)
                {
                    state.NextRefreshUtc = now.AddSeconds(state.IntervalSeconds);
                }

                tasks.Add(RefreshSingleWindowAsync(state, resetTimer: true));
                await Task.Delay(250, _cts.Token);
            }

            await Task.WhenAll(tasks);
        }
        catch (OperationCanceledException)
        {
            // Stopped during Refresh All.
        }
        finally
        {
            if (!_isDisposed)
            {
                RefreshAllButton.IsEnabled = true;
            }
            _isRefreshingAll = false;
        }
    }

    private void StopButton_Click(object sender, RoutedEventArgs e)
    {
        DisposeAllPanes();
        StopRequested?.Invoke();
    }

    public void DisposeAllPanes()
    {
        if (_isDisposed) return;
        _isDisposed = true;

        _cts.Cancel();
        _cts.Dispose();

        if (_tickerTimer is not null)
        {
            _tickerTimer.Stop();
            _tickerTimer.Tick -= TickerTimer_Tick;
            _tickerTimer = null;
        }

        _chromeManager.Dispose();
    }
}
