import { contextBridge, ipcRenderer } from 'electron';

// Mask navigator.webdriver inside the renderer context.
try {
  Object.defineProperty(navigator, 'webdriver', {
    get: () => undefined,
    configurable: true,
  });
} catch {
  // Ignore if property is non-configurable in this runtime.
}

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  chromeVersion: string;
  userAgent: string;
}

contextBridge.exposeInMainWorld('multiWatch', {
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:get-info'),
  clearSharedSession: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('session:clear-shared'),
  platform: process.platform,
});
