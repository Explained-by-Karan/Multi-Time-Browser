export type AppMode = 'view' | 'watch' | 'manual';

export type YouTubePlayerMode = 'mobile' | 'standard' | 'embed';

export type WindowCount = 2 | 4 | 6 | 8;

export type AppScreen = 'home' | 'config' | 'grid';

export interface AppConfig {
  mode: AppMode;
  url: string;
  windowCount: WindowCount;
}

export interface WebviewElement extends HTMLElement {
  src: string;
  partition: string;
  useragent: string;
  reload: () => void;
  reloadIgnoringCache: () => void;
  stop: () => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  loadURL: (url: string) => Promise<void>;
  getURL: () => string;
  getTitle: () => string;
  isLoading: () => boolean;
  setAudioMuted: (muted: boolean) => void;
  isAudioMuted: () => boolean;
  executeJavaScript: <T = unknown>(code: string, userGesture?: boolean) => Promise<T>;
}
