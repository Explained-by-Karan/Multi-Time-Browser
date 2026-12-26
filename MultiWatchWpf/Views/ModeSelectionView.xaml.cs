using System;
using System.Windows;
using System.Windows.Controls;
using MultiWatch.Models;

namespace MultiWatch.Views;

public partial class ModeSelectionView : UserControl
{
    public event Action<AppMode>? ModeSelected;

    public ModeSelectionView()
    {
        InitializeComponent();
    }

    private void ViewCard_Click(object sender, RoutedEventArgs e) => ModeSelected?.Invoke(AppMode.View);

    private void WatchCard_Click(object sender, RoutedEventArgs e) => ModeSelected?.Invoke(AppMode.Watch);

    private void ManualCard_Click(object sender, RoutedEventArgs e) => ModeSelected?.Invoke(AppMode.Manual);
}
