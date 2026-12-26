import { useEffect, useState } from 'react';
import { ConfigScreen } from './components/ConfigScreen';
import { ModeSelectionScreen } from './components/ModeSelectionScreen';
import { MultiGridScreen } from './components/MultiGridScreen';
import { TitleBar } from './components/TitleBar';
import type { AppMode, AppScreen, WindowCount, YouTubePlayerMode } from './types';
import { formatMinutesLabel } from './utils/schedule';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [mode, setMode] = useState<AppMode>('view');
  const [url, setUrl] = useState<string>('');
  const [windowCount, setWindowCount] = useState<WindowCount>(4);
  const [customMinutes, setCustomMinutes] = useState<number>(2);
  const [youtubePlayerMode, setYoutubePlayerMode] = useState<YouTubePlayerMode>('mobile');
  const [sessionKey, setSessionKey] = useState<number>(0);
  const [userAgent, setUserAgent] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const api = window.multiWatch;
    if (api?.getAppInfo) {
      void api
        .getAppInfo()
        .then((info) => {
          if (active) {
            setUserAgent(info.userAgent);
          }
        })
        .catch(() => {
          // Electron main process already enforces the Chrome user agent on all sessions.
        });
    }
    return () => {
      active = false;
    };
  }, []);

  const handleSelectMode = (selectedMode: AppMode) => {
    setMode(selectedMode);
    setScreen('config');
  };

  const handleStart = (
    targetUrl: string,
    count: WindowCount,
    minutes: number,
    playerMode: YouTubePlayerMode
  ) => {
    setUrl(targetUrl);
    setWindowCount(count);
    setCustomMinutes(minutes);
    setYoutubePlayerMode(playerMode);
    setSessionKey((prev) => prev + 1);
    setScreen('grid');
  };

  const handleStopToConfig = () => {
    setScreen('config');
  };

  const modeLabel =
    mode === 'view' ? 'View' : mode === 'watch' ? 'Watch' : `Manual (${formatMinutesLabel(customMinutes)})`;

  const titleSubtitle =
    screen === 'config'
      ? mode === 'view'
        ? 'View Mode Setup'
        : mode === 'watch'
          ? 'Watch Mode Setup'
          : 'Manual Mode Setup'
      : screen === 'grid'
        ? `${modeLabel} · ${windowCount} Windows`
        : undefined;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-surface-950 text-slate-100">
      <TitleBar subtitle={titleSubtitle} />

      {screen === 'home' ? (
        <ModeSelectionScreen onSelectMode={handleSelectMode} />
      ) : screen === 'config' ? (
        <ConfigScreen
          mode={mode}
          initialUrl={url}
          initialWindowCount={windowCount}
          initialCustomMinutes={customMinutes}
          initialYouTubePlayerMode={youtubePlayerMode}
          onBack={() => setScreen('home')}
          onStart={handleStart}
        />
      ) : (
        <MultiGridScreen
          mode={mode}
          url={url}
          windowCount={windowCount}
          customMinutes={customMinutes}
          sessionKey={sessionKey}
          userAgent={userAgent}
          onStop={handleStopToConfig}
        />
      )}
    </div>
  );
}
