import type { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  chromeVersion: string;
  userAgent: string;
}

declare global {
  interface Window {
    multiWatch?: {
      getAppInfo: () => Promise<AppInfo>;
      clearSharedSession: () => Promise<{ ok: boolean }>;
      platform: string;
    };
  }

  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<
        HTMLAttributes<HTMLElement> & {
          src?: string;
          partition?: string;
          useragent?: string;
          httpreferrer?: string;
          preload?: string;
          webpreferences?: string;
          allowpopups?: string;
          disablewebsecurity?: string;
        },
        HTMLElement
      >;
    }
  }
}

export {};
