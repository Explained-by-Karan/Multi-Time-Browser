using System;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using MultiWatch.Helpers;
using MultiWatch.Models;

namespace MultiWatch.Views;

public partial class ConfigView : UserControl
{
    private static readonly int[] WindowOptions = [2, 4, 6, 8];

    private readonly AppMode _mode;
    private int _selectedWindowCount;

    public event Action? BackRequested;
    public event Action<LaunchConfig>? StartRequested;

    public ConfigView(AppMode mode, string initialUrl, int initialWindowCount, double initialCustomMinutes)
    {
        InitializeComponent();
        _mode = mode;
        _selectedWindowCount = Array.Exists(WindowOptions, n => n == initialWindowCount) ? initialWindowCount : 4;

        ApplyModeTheme();
        UrlTextBox.Text = initialUrl;
        MinutesTextBox.Text = initialCustomMinutes.ToString("0.##", CultureInfo.InvariantCulture);

        if (mode == AppMode.Manual)
        {
            ManualIntervalPanel.Visibility = Visibility.Visible;
        }

        RenderWindowOptions();
        UpdateSummary();
        UpdateUrlHelper(showErrors: false);

        Loaded += (_, _) => UrlTextBox.Focus();
    }

    private Brush AccentBrush => _mode switch
    {
        AppMode.View => (Brush)FindResource("AccentBlue"),
        AppMode.Watch => (Brush)FindResource("AccentTeal"),
        _ => (Brush)FindResource("AccentViolet")
    };

    private Brush AccentSoftBrush => _mode switch
    {
        AppMode.View => (Brush)FindResource("AccentBlueSoft"),
        AppMode.Watch => (Brush)FindResource("AccentTealSoft"),
        _ => (Brush)FindResource("AccentVioletSoft")
    };

    private Brush AccentBorderBrush => _mode switch
    {
        AppMode.View => (Brush)FindResource("AccentBlueBorder"),
        AppMode.Watch => (Brush)FindResource("AccentTealBorder"),
        _ => (Brush)FindResource("AccentVioletBorder")
    };

    private Brush AccentTextBrush => _mode switch
    {
        AppMode.View => (Brush)FindResource("AccentBlueText"),
        AppMode.Watch => (Brush)FindResource("AccentTealText"),
        _ => (Brush)FindResource("AccentVioletText")
    };

    private void ApplyModeTheme()
    {
        var modeTitle = _mode switch
        {
            AppMode.View => "View Mode",
            AppMode.Watch => "Watch Mode",
            _ => "Manual Mode"
        };

        ModeBadge.Background = AccentSoftBrush;
        ModeBadge.BorderBrush = AccentBorderBrush;
        ModeBadgeText.Text = modeTitle;
        ModeBadgeText.Foreground = AccentTextBrush;

        HeadingText.Text = $"Configure {modeTitle}";
        SubtitleText.Text = _mode switch
        {
            AppMode.View => "Paste your link and choose how many auto-refreshing windows to open.",
            AppMode.Watch => "Paste your link and choose how many continuous watch windows to open.",
            _ => "Paste your link, pick the window count, and set a custom refresh interval."
        };

        AmbientGlow.Fill = _mode switch
        {
            AppMode.View => new SolidColorBrush(Color.FromArgb(0x16, 0x4F, 0x8C, 0xFF)),
            AppMode.Watch => new SolidColorBrush(Color.FromArgb(0x14, 0x2D, 0xD4, 0xBF)),
            _ => new SolidColorBrush(Color.FromArgb(0x16, 0x8B, 0x5C, 0xF6))
        };

        StartButton.Background = _mode switch
        {
            AppMode.View => (Brush)FindResource("AccentBlue"),
            AppMode.Watch => (Brush)FindResource("AccentTealButton"),
            _ => (Brush)FindResource("AccentVioletButton")
        };

        UpdateStartButtonText();
    }

    private void UpdateStartButtonText()
    {
        var modeTitle = _mode switch
        {
            AppMode.View => "View Mode",
            AppMode.Watch => "Watch Mode",
            _ => "Manual Mode"
        };
        StartButtonText.Text = $"Start {modeTitle} ({_selectedWindowCount} Windows)";
        LayoutHintText.Text = $"Layout: {ScheduleHelper.GetGridLabel(_selectedWindowCount)} grid";
    }

    private void RenderWindowOptions()
    {
        WindowCountGrid.Children.Clear();

        foreach (var count in WindowOptions)
        {
            var isSelected = count == _selectedWindowCount;
            var (rows, cols) = ScheduleHelper.GetGridDimensions(count);

            var previewGrid = new UniformGrid
            {
                Rows = rows,
                Columns = cols,
                Width = 54,
                Height = 34,
                HorizontalAlignment = HorizontalAlignment.Center,
                Margin = new Thickness(0, 0, 0, 10)
            };

            for (var i = 0; i < count; i++)
            {
                previewGrid.Children.Add(new Border
                {
                    Margin = new Thickness(1.5),
                    CornerRadius = new CornerRadius(2.5),
                    Background = isSelected ? AccentBrush : (Brush)FindResource("Surface700")
                });
            }

            var content = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center };
            content.Children.Add(previewGrid);
            content.Children.Add(new TextBlock
            {
                Text = count.ToString(CultureInfo.InvariantCulture),
                FontSize = 16,
                FontWeight = FontWeights.Bold,
                Foreground = Brushes.White,
                HorizontalAlignment = HorizontalAlignment.Center
            });
            content.Children.Add(new TextBlock
            {
                Text = $"{ScheduleHelper.GetGridLabel(count)} grid",
                FontSize = 11,
                Foreground = (Brush)FindResource("TextSecondary"),
                HorizontalAlignment = HorizontalAlignment.Center,
                Margin = new Thickness(0, 2, 0, 0)
            });

            var card = new Button
            {
                Content = content,
                Margin = new Thickness(count == 2 ? 0 : 5, 0, count == 8 ? 0 : 5, 0),
                Padding = new Thickness(10, 13, 10, 12),
                Cursor = Cursors.Hand,
                Background = isSelected ? AccentSoftBrush : (Brush)FindResource("Surface950"),
                BorderBrush = isSelected ? AccentBorderBrush : (Brush)FindResource("BorderSubtle"),
                BorderThickness = new Thickness(1),
                Tag = count
            };

            var template = new ControlTemplate(typeof(Button));
            var borderFactory = new FrameworkElementFactory(typeof(Border));
            borderFactory.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding("Background") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.BorderBrushProperty, new System.Windows.Data.Binding("BorderBrush") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.BorderThicknessProperty, new System.Windows.Data.Binding("BorderThickness") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.PaddingProperty, new System.Windows.Data.Binding("Padding") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetValue(Border.CornerRadiusProperty, new CornerRadius(12));
            var cpFactory = new FrameworkElementFactory(typeof(ContentPresenter));
            cpFactory.SetValue(HorizontalAlignmentProperty, HorizontalAlignment.Center);
            cpFactory.SetValue(VerticalAlignmentProperty, VerticalAlignment.Center);
            borderFactory.AppendChild(cpFactory);
            template.VisualTree = borderFactory;
            card.Template = template;

            card.Click += (_, _) =>
            {
                _selectedWindowCount = count;
                RenderWindowOptions();
                UpdateStartButtonText();
                UpdateSummary();
            };

            WindowCountGrid.Children.Add(card);
        }
    }

    private void UpdateSummary()
    {
        SummaryContainer.Children.Clear();

        if (_mode == AppMode.View)
        {
            SummaryContainer.Children.Add(new TextBlock
            {
                Text = "Staggered Auto-Refresh Schedule",
                FontSize = 12,
                FontWeight = FontWeights.Medium,
                Foreground = (Brush)FindResource("TextPrimary"),
                Margin = new Thickness(0, 0, 0, 8)
            });

            var wrap = new WrapPanel();
            for (var i = 1; i <= _selectedWindowCount; i++)
            {
                var chipContent = new StackPanel { Orientation = Orientation.Horizontal };
                chipContent.Children.Add(new TextBlock
                {
                    Text = $"W{i} ",
                    FontSize = 11,
                    FontWeight = FontWeights.Medium,
                    Foreground = (Brush)FindResource("TextMuted")
                });
                chipContent.Children.Add(new TextBlock
                {
                    Text = $"{ScheduleHelper.GetViewIntervalSeconds(i)}s",
                    FontSize = 11,
                    FontWeight = FontWeights.Medium,
                    Foreground = (Brush)FindResource("AccentBlueText")
                });

                wrap.Children.Add(new Border
                {
                    Child = chipContent,
                    Background = (Brush)FindResource("Surface850"),
                    BorderBrush = (Brush)FindResource("BorderSubtle"),
                    BorderThickness = new Thickness(1),
                    CornerRadius = new CornerRadius(6),
                    Padding = new Thickness(8, 3, 8, 3),
                    Margin = new Thickness(0, 0, 6, 4)
                });
            }

            SummaryContainer.Children.Add(wrap);
        }
        else if (_mode == AppMode.Watch)
        {
            SummaryContainer.Children.Add(new TextBlock
            {
                Text = $"Automatic refresh timers are disabled. All {_selectedWindowCount} windows stay open until you manually reload or stop.",
                FontSize = 12,
                Foreground = (Brush)FindResource("TextSecondary"),
                TextWrapping = TextWrapping.Wrap
            });
        }
        else
        {
            var hasValid = TryParseMinutes(out var mins);
            var text = hasValid
                ? $"All {_selectedWindowCount} windows will automatically refresh every {ScheduleHelper.FormatMinutesLabel(mins)} ({ScheduleHelper.GetManualIntervalSeconds(mins)}s)."
                : "Enter a valid interval between 0.1 and 120 minutes to enable auto-refresh.";

            SummaryContainer.Children.Add(new TextBlock
            {
                Text = text,
                FontSize = 12,
                Foreground = hasValid ? (Brush)FindResource("AccentVioletText") : (Brush)FindResource("TextSecondary"),
                TextWrapping = TextWrapping.Wrap
            });
        }
    }

    private bool TryParseMinutes(out double minutes)
    {
        var raw = MinutesTextBox.Text.Trim();
        if (double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed)
            && double.IsFinite(parsed)
            && parsed >= 0.1
            && parsed <= 120.0)
        {
            minutes = Math.Round(parsed, 2);
            return true;
        }

        minutes = 2.0;
        return false;
    }

    private void UpdateUrlHelper(bool showErrors)
    {
        var raw = UrlTextBox.Text;
        var trimmed = raw.Trim();
        UrlPlaceholder.Visibility = string.IsNullOrEmpty(raw) ? Visibility.Visible : Visibility.Collapsed;
        ClearUrlButton.Visibility = string.IsNullOrEmpty(raw) ? Visibility.Collapsed : Visibility.Visible;

        if (string.IsNullOrEmpty(trimmed))
        {
            if (showErrors)
            {
                UrlHelperText.Text = "Please enter a URL to continue.";
                UrlHelperText.Foreground = (Brush)FindResource("AccentRose");
            }
            else
            {
                UrlHelperText.Text = "Missing https:// is added automatically when you start.";
                UrlHelperText.Foreground = (Brush)FindResource("TextMuted");
            }
            return;
        }

        var check = UrlHelper.NormalizeAndValidate(trimmed);
        if (!check.IsValid)
        {
            if (showErrors)
            {
                UrlHelperText.Text = check.Error ?? "Enter a valid URL.";
                UrlHelperText.Foreground = (Brush)FindResource("AccentRose");
            }
            else
            {
                UrlHelperText.Text = "Missing https:// is added automatically when you start.";
                UrlHelperText.Foreground = (Brush)FindResource("TextMuted");
            }
            return;
        }

        if (!trimmed.Contains("://", StringComparison.Ordinal))
        {
            UrlHelperText.Text = $"Will open {check.NormalizedUrl}";
            UrlHelperText.Foreground = (Brush)FindResource("TextSecondary");
        }
        else
        {
            UrlHelperText.Text = "Valid link ready to launch.";
            UrlHelperText.Foreground = (Brush)FindResource("AccentEmerald");
        }
    }

    private void UrlTextBox_TextChanged(object sender, TextChangedEventArgs e) => UpdateUrlHelper(showErrors: false);

    private void MinutesTextBox_TextChanged(object sender, TextChangedEventArgs e)
    {
        if (MinutesHelperText is null) return;
        MinutesHelperText.Text = "Accepts decimals (e.g., 0.5 or 1.5). Range: 0.1 – 120 minutes.";
        MinutesHelperText.Foreground = (Brush)FindResource("TextMuted");
        UpdateSummary();
    }

    private void ClearUrlButton_Click(object sender, RoutedEventArgs e)
    {
        UrlTextBox.Text = string.Empty;
        UrlTextBox.Focus();
    }

    private void BackButton_Click(object sender, RoutedEventArgs e) => BackRequested?.Invoke();

    private void Input_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            SubmitForm();
        }
    }

    private void StartButton_Click(object sender, RoutedEventArgs e) => SubmitForm();

    private void SubmitForm()
    {
        var hasError = false;
        var urlResult = UrlHelper.NormalizeAndValidate(UrlTextBox.Text);
        if (!urlResult.IsValid)
        {
            UpdateUrlHelper(showErrors: true);
            hasError = true;
        }

        var customMinutes = 2.0;
        if (_mode == AppMode.Manual)
        {
            if (!TryParseMinutes(out customMinutes))
            {
                MinutesHelperText.Text = "Enter a refresh interval between 0.1 and 120 minutes.";
                MinutesHelperText.Foreground = (Brush)FindResource("AccentRose");
                hasError = true;
            }
        }

        if (hasError) return;

        UrlTextBox.Text = urlResult.NormalizedUrl;
        StartRequested?.Invoke(new LaunchConfig(_mode, urlResult.NormalizedUrl, _selectedWindowCount, customMinutes));
    }
}
