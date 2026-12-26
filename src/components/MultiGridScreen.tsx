import { useState } from 'react';
import type { AppMode, WindowCount } from '../types';
import { formatMinutesLabel, getGridLabel, getGridLayoutClasses } from '../utils/schedule';
import { getDisplayHost } from '../utils/url';
import { BrowserPane } from './BrowserPane';

interface MultiGridScreenProps {
  mode: AppMode;
  url: string;
  windowCount: WindowCount;
  customMinutes: number;
  sessionKey: number;
  userAgent?: string;
  onStop: () => void;
}

export function MultiGridScreen({
  mode,
  url,
  windowCount,
  customMinutes,
  sessionKey,
  userAgent,
  onStop,
}: MultiGridScreenProps) {
  const [refreshAllSignal, setRefreshAllSignal] = useState(0);
  const [gridResetKey, setGridResetKey] = useState(0);
  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [isClearingSession, setIsClearingSession] = useState(false);
  const [clearedFeedback, setClearedFeedback] = useState(false);

  const isView = mode === 'view';
  const isWatch = mode === 'watch';
  const hasAutoRefresh = mode === 'view' || mode === 'manual';
  const windows = Array.from({ length: windowCount }, (_, index) => index + 1);
  const displayUrl = getDisplayHost(url);

  const modeBadgeLabel = isView
    ? 'View'
    : isWatch
      ? 'Watch'
      : `Manual (${formatMinutesLabel(customMinutes)})`;
  const modeBadgeIcon = isView ? 'autorenew' : isWatch ? 'visibility' : 'timer';
  const modeBadgeClasses = isView
    ? 'bg-accent-blue/15 border-accent-blue/30 text-blue-300'
    : isWatch
      ? 'bg-accent-emerald/15 border-accent-emerald/30 text-teal-300'
      : 'bg-violet-500/15 border-violet-400/30 text-violet-300';

  const handleRefreshAll = () => {
    setRefreshAllSignal((prev) => prev + 1);
    setIsRefreshingAll(true);
    window.setTimeout(() => setIsRefreshingAll(false), 550);
  };

  const handleClearCookies = async () => {
    if (isClearingSession) return;
    setIsClearingSession(true);
    try {
      await window.multiWatch?.clearSharedSession();
      // Remount all panes cleanly so retry counters, pause states, and timers reset completely.
      setGridResetKey((prev) => prev + 1);
      setClearedFeedback(true);
      window.setTimeout(() => setClearedFeedback(false), 1800);
    } catch {
      // Ignore unexpected IPC failure and re-enable button.
    } finally {
      setIsClearingSession(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface-950">
      {/* Top Control Bar */}
      <div className="h-[52px] shrink-0 px-3.5 bg-surface-900 border-b border-white/[0.08] flex items-center justify-between gap-3">
        {/* Left: Back / Stop button */}
        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-xs font-medium text-slate-200 hover:text-rose-200 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          <span className="material-icons text-[16px]">arrow_back</span>
          <span>Stop &amp; Back</span>
        </button>

        {/* Center: Mode badge + layout pill + active URL */}
        <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${modeBadgeClasses}`}
          >
            <span className="material-icons text-[14px]">{modeBadgeIcon}</span>
            <span>{modeBadgeLabel}</span>
          </span>

          <span className="inline-flex items-center px-2 py-1 rounded-md bg-surface-800 border border-white/[0.06] text-[11px] font-medium text-slate-400 shrink-0">
            {windowCount} ({getGridLabel(windowCount)})
          </span>

          <div
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-surface-950 border border-white/[0.07] max-w-[460px] min-w-0"
            title={url}
          >
            <span
              className={`material-icons text-[14px] shrink-0 ${
                url.startsWith('https://') ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {url.startsWith('https://') ? 'lock' : 'public'}
            </span>
            <span className="text-xs text-slate-300 truncate select-text">{displayUrl}</span>
          </div>
        </div>

        {/* Right: Clear Cookies + Manual Refresh All buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleClearCookies()}
            disabled={isClearingSession}
            title="Clear shared session cookies/cache, reset retry counters, and reload all windows"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60 ${
              clearedFeedback
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-surface-800 hover:bg-amber-500/15 border-white/[0.08] hover:border-amber-400/40 text-slate-200 hover:text-amber-200'
            }`}
          >
            <span className="material-icons text-[15px]">
              {clearedFeedback
                ? 'check'
                : isClearingSession
                  ? 'hourglass_top'
                  : 'cleaning_services'}
            </span>
            <span>
              {clearedFeedback
                ? 'Cleared'
                : isClearingSession
                  ? 'Clearing…'
                  : 'Clear Cookies'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRefreshAll}
            title={
              hasAutoRefresh
                ? 'Reload all windows immediately and reset all countdown timers'
                : 'Reload all windows immediately'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent-blue hover:bg-accent-blue-hover text-xs font-medium text-white transition-colors shrink-0 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            <span
              className={`material-icons text-[16px] ${isRefreshingAll ? 'animate-spin-once' : ''}`}
            >
              refresh
            </span>
            <span>Refresh All</span>
          </button>
        </div>
      </div>

      {/* Responsive Multi-Browser Grid */}
      <div className="flex-1 min-h-0 p-2 bg-surface-950">
        <div className={`grid gap-2 h-full w-full ${getGridLayoutClasses(windowCount)}`}>
          {windows.map((windowNumber, index) => (
            <BrowserPane
              key={`${sessionKey}-${gridResetKey}-${windowNumber}`}
              windowNumber={windowNumber}
              initialDelayMs={index * 2500}
              url={url}
              mode={mode}
              customMinutes={customMinutes}
              refreshAllSignal={refreshAllSignal}
              userAgent={userAgent}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
