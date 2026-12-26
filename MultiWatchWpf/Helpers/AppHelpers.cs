using System;
using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;

namespace MultiWatch.Helpers;

public sealed record UrlValidationResult(
    bool IsValid,
    string NormalizedUrl,
    string? Error = null
);

public static class UrlHelper
{
    private static readonly Regex ExplicitSchemeRegex = new(@"^[a-zA-Z][a-zA-Z0-9+.-]*://", RegexOptions.Compiled);
    private static readonly Regex ColonSchemeRegex = new(@"^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+\b)", RegexOptions.Compiled);
    private static readonly Regex LocalhostPrefixRegex = new(@"^localhost(?:[:/?#]|$)", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    /// <summary>
    /// Normalizes and validates a user-entered URL.
    /// Automatically prepends https:// when the protocol is omitted (http:// for bare localhost).
    /// </summary>
    public static UrlValidationResult NormalizeAndValidate(string? rawInput)
    {
        var trimmed = (rawInput ?? string.Empty).Trim();

        if (string.IsNullOrEmpty(trimmed))
        {
            return new UrlValidationResult(false, string.Empty, "Please enter a URL to continue.");
        }

        string candidate = trimmed;

        if (ExplicitSchemeRegex.IsMatch(trimmed))
        {
            var schemeEnd = trimmed.IndexOf("://", StringComparison.Ordinal);
            var scheme = trimmed[..schemeEnd].ToLowerInvariant();
            if (scheme is not ("http" or "https"))
            {
                return new UrlValidationResult(false, trimmed, "Only http:// and https:// links are supported.");
            }
        }
        else if (LocalhostPrefixRegex.IsMatch(trimmed))
        {
            candidate = $"http://{trimmed}";
        }
        else if (ColonSchemeRegex.IsMatch(trimmed))
        {
            return new UrlValidationResult(false, trimmed, "Only http:// and https:// links are supported.");
        }
        else
        {
            candidate = $"https://{trimmed}";
        }

        if (!Uri.TryCreate(candidate, UriKind.Absolute, out var uri))
        {
            return new UrlValidationResult(
                false,
                candidate,
                "Enter a valid URL (for example, example.com or https://youtube.com/watch?v=...)."
            );
        }

        if (uri.Scheme is not ("http" or "https"))
        {
            return new UrlValidationResult(false, candidate, "Only http:// and https:// links are supported.");
        }

        var host = uri.Host;
        var isLocalhost = host.Equals("localhost", StringComparison.OrdinalIgnoreCase);
        var isIp = IPAddress.TryParse(host, out _);
        var hasDot = host.Contains('.') && !host.StartsWith('.') && !host.EndsWith('.');

        if (string.IsNullOrWhiteSpace(host) || (!isLocalhost && !isIp && !hasDot))
        {
            return new UrlValidationResult(
                false,
                candidate,
                "Enter a valid web address (for example, example.com or https://example.com)."
            );
        }

        return new UrlValidationResult(true, uri.AbsoluteUri);
    }

    public static string GetDisplayHost(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri))
        {
            var path = uri.AbsolutePath == "/" ? string.Empty : uri.AbsolutePath;
            return $"{uri.Authority}{path}{uri.Query}";
        }

        return url;
    }

    public static bool IsHttps(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == "https";
}

public static class ScheduleHelper
{
    /// <summary>
    /// Staggered View-mode refresh intervals:
    /// W1: 60s, W2: 72s, W3: 78s, W4: 84s, W5: 90s, W6: 96s, W7: 102s, W8: 108s.
    /// </summary>
    public static int GetViewIntervalSeconds(int windowNumber)
    {
        if (windowNumber <= 1)
        {
            return 60;
        }

        return (int)Math.Round((1.0 + windowNumber * 0.1) * 60.0);
    }

    public static int GetManualIntervalSeconds(double minutes)
    {
        var clamped = Math.Clamp(minutes, 0.1, 120.0);
        return Math.Max(6, (int)Math.Round(clamped * 60.0));
    }

    public static string FormatMinutesLabel(double minutes)
    {
        var rounded = Math.Round(minutes, 2);
        return $"{rounded.ToString("0.##", CultureInfo.InvariantCulture)}m";
    }

    public static string FormatCountdown(int seconds)
    {
        var safe = Math.Max(0, seconds);
        if (safe < 60)
        {
            return $"{safe}s";
        }

        var mins = safe / 60;
        var secs = safe % 60;
        return secs == 0 ? $"{mins}m" : $"{mins}m {secs}s";
    }

    public static (int Rows, int Cols) GetGridDimensions(int windowCount) => windowCount switch
    {
        2 => (1, 2),
        4 => (2, 2),
        6 => (2, 3),
        8 => (2, 4),
        _ => (2, 2)
    };

    public static string GetGridLabel(int windowCount)
    {
        var (rows, cols) = GetGridDimensions(windowCount);
        return $"{rows}×{cols}";
    }
}
