# Multi WatchTime Browser

A Windows desktop application built with **Electron**, **React**, **TypeScript**, and **Tailwind CSS** that lets you open and manage multiple independent embedded browser views of a single URL in a responsive grid layout.

## Follow & Subscribe
Enjoying **HighRes**? Subscribe to **KarranExplains** on YouTube for more tech fixes, AI workflows, and PC guides:

[![Subscribe on YouTube](https://img.shields.io/badge/Subscribe_on_YouTube-KarranExplains-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@KarranExplains)


## Features

- **Screen 1 — Mode Selection (Home)**
  - **View**: Auto-refreshes each window on a staggered schedule.
  - **Watch**: Keeps all windows open without auto-refreshing.
- **Screen 2 — Configuration**
  - Paste any link (automatically prepends `https://` if the protocol is omitted and validates the URL before starting).
  - Choose **2**, **4**, **6**, or **8** windows with live layout preview (`1×2`, `2×2`, `2×3`, `2×4`).
- **Screen 3 — Multi-Browser Grid View**
  - Each pane uses an Electron `<webview>` with its own isolated session partition and a realistic desktop Chrome user agent.
  - Per-window mini header with status indicator, live countdown (`Next refresh in Xs`) in View mode or static `No Auto-Refresh` badge in Watch mode, and an individual reload button.
  - Top control bar with **Stop & Back**, mode/layout badges, active URL display, and **Refresh All** (which resets all View mode countdown timers).
  - Subtle circular dark-mode loading spinner overlay inside each pane while loading or refreshing.

## Staggered Auto-Refresh Schedule (View Mode)

Formula: Window 1 = `1.0` min; Window `n` (`n ≥ 2`) = `1.0 + n * 0.1` min.

| Window | Interval |
|--------|----------|
| Window 1 | 1.0 min (60s) |
| Window 2 | 1.2 min (72s) |
| Window 3 | 1.3 min (78s) |
| Window 4 | 1.4 min (84s) |
| Window 5 | 1.5 min (90s) |
| Window 6 | 1.6 min (96s) |
| Window 7 | 1.7 min (102s) |
| Window 8 | 1.8 min (108s) |

## Commands

> **Note for Windows PowerShell:** If script execution policy blocks `npm`, use `npm.cmd` instead.

### Install Dependencies
```bash
npm install
```

### Run in Development Mode
```bash
npm run dev
```

### Type-Check & Build Source
```bash
npm run typecheck
npm run build
```

### Package Windows `.exe` Installer
```bash
npm run build:win
```

The standalone NSIS installer (`Multi Watch-Setup-1.0.0.exe`) will be generated in the `release/` folder.
