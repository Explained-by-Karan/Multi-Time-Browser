# Multi Watch (.NET 8 WPF Chrome Controller)

Native Windows **Multi Watch** controller built with **C# (.NET 8) WPF** that launches, tiles, mutes, tracks, and auto-refreshes **real Google Chrome Incognito windows** in an exact desktop grid.

## Features

- **Automatic Chrome Detection**: Finds `chrome.exe` in `Program Files`, `Program Files (x86)`, `LocalAppData`, or the Windows App Paths registry key.
- **Screen 1 — Mode Selection**: Dark-mode Material-style cards for **View** (staggered 60s–108s), **Watch** (no auto-refresh), and **Manual** (custom interval in minutes, decimals supported, default `2`).
- **Screen 2 — Configuration**: URL input (auto-prepends `https://`, validates HTTP/HTTPS, `http://` for bare `localhost`), window count selector (**2**, **4**, **6**, **8**), and custom **Refresh Interval (Minutes)** in Manual mode.
- **Screen 3 — Always-On-Top Controller Bar + Tiled Chrome Grid**:
  - Docks cleanly across the top of `SystemParameters.WorkArea` without overlapping the Chrome windows below it.
  - Launches each window staggered by `1.5s` (`index * 1500ms`) with:
    `--app="<URL>"`, `--incognito`, `--mute-audio`, `--autoplay-policy=no-user-gesture-required`, `--user-data-dir="%LocalAppData%\MultiWatch\ChromeProfiles\win_<i>"`, `--window-position`, and `--window-size`.
  - Uses Win32 `SetWindowPos` to snap windows precisely into `1×2`, `2×2`, `2×3`, or `2×4` slots.
  - Live per-window status/countdown cards (`W1: 54s`, `W2: 68s`, …) with individual reload buttons.
  - **Re-Tile**, **Refresh All** (resets all countdown timers), and **Stop & Close All** (cleanly terminates all spawned Chrome processes).

## Build & Publish Standalone `.exe`

```powershell
& "$env:LocalAppData\Microsoft\dotnet\dotnet.exe" publish MultiWatchWpf\MultiWatch.csproj `
  -c Release `
  -r win-x64 `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -o release
```

Output: `release\MultiWatch.exe`.
