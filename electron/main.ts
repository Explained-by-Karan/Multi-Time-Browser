import { app, BrowserWindow, ipcMain, session, Menu } from 'electron';
import path from 'path';

const isDev = process.env.NODE_ENV === 'development' || Boolean(process.env.ELECTRON_START_URL);
const startUrl = process.env.ELECTRON_START_URL;

// Build a realistic desktop Chrome user agent matching the bundled Chromium version,
// with any "Electron/..." token stripped defensively.
const chromeVersion = process.versions.chrome || '134.0.0.0';
const CHROME_USER_AGENT =
  `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`
    .replace(/\s*Electron\/[\d.]+\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

app.userAgentFallback = CHROME_USER_AGENT;

// Chromium command-line switches for reliable muted autoplay, WebGL/codec playback,
// and reduced automation fingerprinting.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'AutomationControlled');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');

let mainWindow: BrowserWindow | null = null;

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const SHARED_PARTITION = 'persist:multiwatch-shared';
const configuredSessions = new WeakSet<Electron.Session>();

const YOUTUBE_EMBED_REQUEST_FILTER = {
  urls: [
    '*://*.youtube.com/embed/*',
    '*://*.youtube-nocookie.com/embed/*',
  ],
};

function getHeaderKey(headers: Record<string, string>, targetLower: string): string | undefined {
  return Object.keys(headers).find((key) => key.toLowerCase() === targetLower);
}

function configureSession(targetSession: Electron.Session): void {
  if (configuredSessions.has(targetSession)) {
    return;
  }
  configuredSessions.add(targetSession);

  targetSession.setUserAgent(CHROME_USER_AGENT);

  // Inject valid Referer and Origin headers ONLY on YouTube /embed/ requests so
  // normal m.youtube.com / www.youtube.com navigation keeps Chromium's real headers.
  targetSession.webRequest.onBeforeSendHeaders(
    YOUTUBE_EMBED_REQUEST_FILTER,
    (details, callback) => {
    const requestHeaders = { ...details.requestHeaders };

    const refererKey = getHeaderKey(requestHeaders, 'referer');
    const refererVal = refererKey ? requestHeaders[refererKey].trim() : '';
    if (!refererVal || refererVal.toLowerCase().startsWith('file://')) {
      if (refererKey && refererKey !== 'Referer') {
        delete requestHeaders[refererKey];
      }
      requestHeaders['Referer'] = 'https://www.youtube.com/';
    }

    const originKey = getHeaderKey(requestHeaders, 'origin');
    const originVal = originKey ? requestHeaders[originKey].trim() : '';
    if (
      !originVal ||
      originVal.toLowerCase() === 'null' ||
      originVal.toLowerCase().startsWith('file://')
    ) {
      if (originKey && originKey !== 'Origin') {
        delete requestHeaders[originKey];
      }
      requestHeaders['Origin'] = 'https://www.youtube.com';
    }

    callback({ requestHeaders });
  });

  // Keep permission requests safe while avoiding hanging prompts in embedded panes.
  targetSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write']);
    callback(allowed.has(permission));
  });
}

// Ensure every isolated <webview> partition inherits the realistic Chrome user agent.
app.on('session-created', (createdSession) => {
  configureSession(createdSession);
});

// Harden all embedded <webview> instances and ensure popups stay inside the pane.
app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    contents.setUserAgent(CHROME_USER_AGENT);

    contents.on('dom-ready', () => {
      void contents
        .executeJavaScript(
          `try { Object.defineProperty(navigator, 'webdriver', { get: () => undefined, configurable: true }); } catch {}`,
          false
        )
        .catch(() => {
          // Ignore transient execution errors during navigation or guest teardown.
        });
    });

    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeHttpUrl(url)) {
        void contents.loadURL(url);
      }
      return { action: 'deny' };
    });

    contents.on('will-navigate', (navEvent, navUrl) => {
      if (!isSafeHttpUrl(navUrl)) {
        navEvent.preventDefault();
      }
    });
  }

  contents.on('will-attach-webview', (attachEvent, webPreferences, params) => {
    // Strip preload scripts and disable Node access inside guest pages.
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.nodeIntegrationInSubFrames = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;

    if (params.src && !isSafeHttpUrl(params.src)) {
      attachEvent.preventDefault();
    }
  });
});

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    title: 'Multi Watch',
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    show: false,
    backgroundColor: '#090b10',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: process.platform === 'win32' ? 'hidden' : 'default',
    titleBarOverlay:
      process.platform === 'win32'
        ? {
            color: '#0f131a',
            symbolColor: '#cbd5e1',
            height: 36,
          }
        : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false,
    },
  });

  // Remove the default Electron application menu for a clean desktop appearance.
  Menu.setApplicationMenu(null);

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // Prevent the main shell window itself from navigating away.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const allowedOrigin = startUrl ? new URL(startUrl).origin : 'file://';
    if (!url.startsWith(allowedOrigin)) {
      event.preventDefault();
    }
  });

  if (isDev && startUrl) {
    void win.loadURL(startUrl);
  } else {
    void win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

ipcMain.handle('app:get-info', () => ({
  name: 'Multi Watch',
  version: app.getVersion(),
  platform: process.platform,
  chromeVersion,
  userAgent: CHROME_USER_AGENT,
}));

ipcMain.handle('session:clear-shared', async () => {
  const sharedSession = session.fromPartition(SHARED_PARTITION);
  await Promise.all([sharedSession.clearStorageData(), sharedSession.clearCache()]);
  return { ok: true };
});

// Single-instance lock so double-clicking the shortcut focuses the existing window.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(() => {
    configureSession(session.defaultSession);
    // Pre-configure the shared persistent partition used by all embedded panes.
    configureSession(session.fromPartition(SHARED_PARTITION));
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
