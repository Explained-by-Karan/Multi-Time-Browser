using System;

namespace MultiWatch.Models;

public enum AppMode
{
    View,
    Watch,
    Manual
}

public enum AppScreen
{
    Home,
    Config,
    Grid
}

public sealed record LaunchConfig(
    AppMode Mode,
    string Url,
    int WindowCount,
    double CustomMinutes
);
