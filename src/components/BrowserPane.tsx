import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppMode, WebviewElement } from '../types';
import {
  formatCountdown,
  getManualIntervalSeconds,
  getRefreshIntervalSeconds,
} from '../utils/schedule';
import { isYouTubeEmbedUrl } from '../utils/url';

interface BrowserPaneProps {
  windowNumber: number;
  initialDelayMs?: number;
  url: string;
  mode: AppMode;
  customMinutes: number;
  refreshAllSignal: number;
  userAgent?: string;
}

const ERROR_CHECK_INTERVAL_MS = 4500;
const AUTO_RETRY_DELAYS_MS = [10000, 20000] as const;
const MAX_CONSECUTIVE_RETRIES = 2;
const HEALTHY_RESET_MS = 15000;

interface InPageErrorResult {
  kind: 'bot-check' | 'transient';
  reason: string;
}

/**
 * Executed inside each embedded <webview> after dom-ready and did-finish-load
 * to detect YouTube bot-check prompts (non-retryable) and transient errors.
 */
const IN_PAGE_ERROR_CHECK_SCRIPT = `(() => {
  try {
    const rawText = (document.body && document.body.innerText ? document.body.innerText : '').toLowerCase();
    const normalizedText = rawText.replace(/[\\u2018\\u2019]/g, "'");

    // 1. Check non-retryable YouTube bot-check prompts FIRST so they are never hammered with retries.
    const botCheckPhrases = [
      "sign in to confirm that you're not a bot",
      "sign in to confirm you're not a bot",
    ];
    for (const phrase of botCheckPhrases) {
      if (normalizedText.includes(phrase)) {
        return { kind: 'bot-check', reason: phrase };
      }
    }

    const isVisible = (el) => {
      if (!el) return false;
      const style = window.getComputedStyle(el);
      if (!style || style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    // 2. Check visible YouTube error containers.
    const ytSelectors = ['#error-screen', '.ytp-error', '.ytp-error-content-wrap-reason'];
    for (const sel of ytSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (isVisible(node)) {
          const text = (node.textContent || '').replace(/\\s+/g, ' ').trim();
          const lowerText = text.toLowerCase().replace(/[\\u2018\\u2019]/g, "'");
          if (lowerText.includes('confirm') && lowerText.includes('not a bot')) {
            return { kind: 'bot-check', reason: text.slice(0, 120) };
          }
          if (text.length > 0 || sel === '.ytp-error') {
            return {
              kind: 'transient',
              reason: text.slice(0, 120) || 'YouTube player error detected',
            };
          }
        }
      }
    }

    // 3. Check transient error phrases.
    const errorPhrases = [
      'something went wrong. refresh or try again later',
      'error code: 152',
      'this video is unavailable',
      'error 153',
      'video player configuration error',
      "this site can't be reached",
      'err_connection',
      'playback error',
    ];
    for (const phrase of errorPhrases) {
      if (normalizedText.includes(phrase)) {
        return { kind: 'transient', reason: phrase };
      }
    }

    return null;
  } catch {
    return null;
  }
})()`;

function formatErrorReason(reason: string): string {
  const lower = reason.toLowerCase();
  if (lower.includes('error code: 152') || lower.includes('this video is unavailable')) {
    return 'YouTube Error 152 (video unavailable or embed restricted).';
  }
  if (lower.includes('error 153') || lower.includes('video player configuration error')) {
    return 'YouTube Error 153 (player configuration error).';
  }
  if (lower.includes('something went wrong')) {
    return 'YouTube returned "Something went wrong."';
  }
  if (lower.includes("this site can't be reached")) {
    return "This site can't be reached.";
  }
  if (lower.includes('err_connection')) {
    return 'Connection error detected.';
  }
  if (lower.includes('playback error')) {
    return 'Playback error detected.';
  }
  return reason;
}

export function BrowserPane({
  windowNumber,
  initialDelayMs = 0,
  url,
  mode,
  customMinutes,
  refreshAllSignal,
  userAgent,
}: BrowserPaneProps) {
  const hasAutoRefresh = mode === 'view' || mode === 'manual';
  const isManual = mode === 'manual';
  const intervalSeconds = isManual
    ? getManualIntervalSeconds(customMinutes)
    : getRefreshIntervalSeconds(windowNumber);

  const webviewRef = useRef<WebviewElement | null>(null);
  const nextRefreshAtRef = useRef<number>(Date.now() + intervalSeconds * 1000);
  const previousSignalRef = useRef<number>(refreshAllSignal);
  const isMountedRef = useRef<boolean>(true);
  const isMutedRef = useRef<boolean>(true);
  const isCheckingErrorRef = useRef<boolean>(false);
  const consecutiveRetriesRef = useRef<number>(0);
  const retryLimitReachedRef = useRef<boolean>(false);
  const botCheckDetectedRef = useRef<boolean>(false);

  const errorCheckIntervalRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const healthyResetTimerRef = useRef<number | null>(null);
  const spinTimerRef = useRef<number | null>(null);
  const staggerTimerRef = useRef<number | null>(null);

  const [hasStartedLoading, setHasStartedLoading] = useState<boolean>(initialDelayMs <= 0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [retryLimitReached, setRetryLimitReached] = useState<boolean>(false);
  const [botCheckDetected, setBotCheckDetected] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(intervalSeconds);
  const [isSpinningIcon, setIsSpinningIcon] = useState<boolean>(false);

  const clearErrorCheckInterval = useCallback(() => {
    if (errorCheckIntervalRef.current !== null) {
      window.clearInterval(errorCheckIntervalRef.current);
      errorCheckIntervalRef.current = null;
    }
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const clearHealthyResetTimer = useCallback(() => {
    if (healthyResetTimerRef.current !== null) {
      window.clearTimeout(healthyResetTimerRef.current);
      healthyResetTimerRef.current = null;
    }
  }, []);

  const applyMuteState = useCallback((muted: boolean) => {
    const view = webviewRef.current;
    if (!view) return;
    try {
      view.setAudioMuted(muted);
    } catch {
      // Ignore if guest webContents is not attached yet.
    }
  }, []);

  const resetCountdown = useCallback(() => {
    if (!hasAutoRefresh) return;
    nextRefreshAtRef.current = Date.now() + intervalSeconds * 1000;
    setRemainingSeconds(intervalSeconds);
  }, [hasAutoRefresh, intervalSeconds]);

  const performReload = useCallback(
    (isManualTrigger: boolean) => {
      if (isManualTrigger) {
        consecutiveRetriesRef.current = 0;
        retryLimitReachedRef.current = false;
        botCheckDetectedRef.current = false;
        setBotCheckDetected(false);
        setRetryLimitReached(false);
        setRetryStatus(null);
      }

      clearRetryTimer();
      clearErrorCheckInterval();
      clearHealthyResetTimer();

      setHasStartedLoading(true);
      setLoadError(null);
      setIsLoading(true);
      setIsSpinningIcon(true);

      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
      spinTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setIsSpinningIcon(false);
        }
      }, 550);

      const view = webviewRef.current;
      if (view) {
        try {
          view.reload();
        } catch {
          try {
            view.src = url;
          } catch {
            // Ignore transient attach error.
          }
        }
      }

      resetCountdown();
    },
    [clearErrorCheckInterval, clearHealthyResetTimer, clearRetryTimer, resetCountdown, url]
  );

  const scheduleAutoRetry = useCallback(
    (reason: string, showFullErrorOnLimit: boolean) => {
      if (!isMountedRef.current) return;

      clearHealthyResetTimer();
      clearErrorCheckInterval();

      // Avoid queuing duplicate retries if one is already pending.
      if (retryTimerRef.current !== null) {
        return;
      }

      const formattedReason = formatErrorReason(reason);

      if (consecutiveRetriesRef.current >= MAX_CONSECUTIVE_RETRIES) {
        retryLimitReachedRef.current = true;
        setRetryLimitReached(true);
        setRetryStatus('Error — auto-refresh paused');
        if (showFullErrorOnLimit) {
          setLoadError(formattedReason);
        }
        return;
      }

      const delayMs = AUTO_RETRY_DELAYS_MS[consecutiveRetriesRef.current] ?? 20000;
      const attempt = consecutiveRetriesRef.current + 1;
      consecutiveRetriesRef.current = attempt;
      retryLimitReachedRef.current = false;
      setRetryLimitReached(false);
      setRetryStatus(`Retrying (${attempt}/${MAX_CONSECUTIVE_RETRIES}) in ${delayMs / 1000}s…`);
      if (showFullErrorOnLimit) {
        setLoadError(formattedReason);
      }

      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        if (isMountedRef.current) {
          performReload(false);
        }
      }, delayMs);
    },
    [clearErrorCheckInterval, clearHealthyResetTimer, performReload]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    applyMuteState(nextMuted);
  }, [applyMuteState]);

  // Track mount lifetime and clean up all timers on unmount.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearErrorCheckInterval();
      clearRetryTimer();
      clearHealthyResetTimer();
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      if (staggerTimerRef.current !== null) {
        window.clearTimeout(staggerTimerRef.current);
        staggerTimerRef.current = null;
      }
    };
  }, [clearErrorCheckInterval, clearHealthyResetTimer, clearRetryTimer]);

  // Stagger initial <webview> mount so YouTube isn't hit simultaneously by every pane.
  useEffect(() => {
    if (hasStartedLoading || initialDelayMs <= 0) {
      return undefined;
    }

    staggerTimerRef.current = window.setTimeout(() => {
      staggerTimerRef.current = null;
      if (isMountedRef.current) {
        setHasStartedLoading(true);
      }
    }, initialDelayMs);

    return () => {
      if (staggerTimerRef.current !== null) {
        window.clearTimeout(staggerTimerRef.current);
        staggerTimerRef.current = null;
      }
    };
  }, [hasStartedLoading, initialDelayMs]);

  // Attach Electron <webview> lifecycle listeners, mute guards, and in-page error checks.
  useEffect(() => {
    if (!hasStartedLoading) return undefined;
    const view = webviewRef.current;
    if (!view) return undefined;

    const runInPageErrorCheck = async () => {
      if (!isMountedRef.current || isCheckingErrorRef.current || retryTimerRef.current !== null) {
        return;
      }
      const activeView = webviewRef.current;
      if (!activeView) return;

      isCheckingErrorRef.current = true;
      try {
        const result = await activeView.executeJavaScript<InPageErrorResult | null>(
          IN_PAGE_ERROR_CHECK_SCRIPT,
          false
        );
        if (!isMountedRef.current) return;

        if (result?.kind === 'bot-check') {
          // Never auto-retry on YouTube's bot check; hammering worsens the IP flag.
          clearRetryTimer();
          clearHealthyResetTimer();
          botCheckDetectedRef.current = true;
          retryLimitReachedRef.current = false;
          setBotCheckDetected(true);
          setRetryLimitReached(false);
          setRetryStatus(null);
          return;
        }

        if (result?.kind === 'transient') {
          botCheckDetectedRef.current = false;
          setBotCheckDetected(false);
          scheduleAutoRetry(result.reason, false);
          return;
        }

        if (botCheckDetectedRef.current) {
          botCheckDetectedRef.current = false;
          setBotCheckDetected(false);
          scheduleHealthyReset();
        }
      } catch {
        // Ignore transient execution errors during navigation or guest shutdown.
      } finally {
        isCheckingErrorRef.current = false;
      }
    };

    const startErrorMonitoring = () => {
      // Avoid resetting an already-active interval between dom-ready and did-finish-load.
      if (errorCheckIntervalRef.current !== null || retryTimerRef.current !== null) {
        return;
      }
      errorCheckIntervalRef.current = window.setInterval(() => {
        void runInPageErrorCheck();
      }, ERROR_CHECK_INTERVAL_MS);
    };

    const scheduleHealthyReset = () => {
      clearHealthyResetTimer();
      healthyResetTimerRef.current = window.setTimeout(() => {
        healthyResetTimerRef.current = null;
        if (isMountedRef.current && retryTimerRef.current === null && !botCheckDetectedRef.current) {
          const wasPaused = retryLimitReachedRef.current;
          consecutiveRetriesRef.current = 0;
          retryLimitReachedRef.current = false;
          setRetryLimitReached(false);
          setRetryStatus(null);
          if (wasPaused) {
            resetCountdown();
          }
        }
      }, HEALTHY_RESET_MS);
    };

    const handleStartLoading = () => {
      clearErrorCheckInterval();
      clearHealthyResetTimer();
      setIsLoading(true);
      setLoadError(null);
    };

    const handleStopLoading = () => {
      setIsLoading(false);
    };

    const handleDomReady = () => {
      applyMuteState(isMutedRef.current);
      setIsLoading(false);
      // Start periodic error monitoring as soon as DOM is ready (catches early YouTube errors).
      startErrorMonitoring();
    };

    const handleDidFinishLoad = () => {
      applyMuteState(isMutedRef.current);
      setIsLoading(false);
      // Ensure monitoring is active after full load and reset retries after ~10s clean.
      startErrorMonitoring();
      scheduleHealthyReset();
    };

    const handleMediaStartedPlaying = () => {
      applyMuteState(isMutedRef.current);
    };

    const handleFailLoad = (event: Event) => {
      const failEvent = event as Event & {
        errorCode?: number;
        errorDescription?: string;
        isMainFrame?: boolean;
      };
      // Ignore subframe failures and ERR_ABORTED (-3), which happens normally on reloads/redirects.
      if (failEvent.isMainFrame === false || failEvent.errorCode === -3) {
        return;
      }
      setIsLoading(false);
      const description = failEvent.errorDescription || 'Unable to load this page.';
      scheduleAutoRetry(description, true);
    };

    const handleRenderProcessGone = (event: Event) => {
      const goneEvent = event as Event & {
        details?: { reason?: string };
      };
      const reason = goneEvent.details?.reason
        ? `Page process stopped (${goneEvent.details.reason}).`
        : 'Page process crashed unexpectedly.';
      setIsLoading(false);
      scheduleAutoRetry(reason, true);
    };

    view.addEventListener('did-start-loading', handleStartLoading);
    view.addEventListener('did-stop-loading', handleStopLoading);
    view.addEventListener('dom-ready', handleDomReady);
    view.addEventListener('did-finish-load', handleDidFinishLoad);
    view.addEventListener('media-started-playing', handleMediaStartedPlaying);
    view.addEventListener('did-fail-load', handleFailLoad);
    view.addEventListener('render-process-gone', handleRenderProcessGone);

    return () => {
      clearErrorCheckInterval();
      clearHealthyResetTimer();
      view.removeEventListener('did-start-loading', handleStartLoading);
      view.removeEventListener('did-stop-loading', handleStopLoading);
      view.removeEventListener('dom-ready', handleDomReady);
      view.removeEventListener('did-finish-load', handleDidFinishLoad);
      view.removeEventListener('media-started-playing', handleMediaStartedPlaying);
      view.removeEventListener('did-fail-load', handleFailLoad);
      view.removeEventListener('render-process-gone', handleRenderProcessGone);
    };
  }, [
    applyMuteState,
    clearErrorCheckInterval,
    clearHealthyResetTimer,
    hasStartedLoading,
    resetCountdown,
    scheduleAutoRetry,
  ]);

  // Independent repeating auto-refresh interval in View and Manual modes.
  useEffect(() => {
    if (!hasAutoRefresh) {
      return undefined;
    }

    nextRefreshAtRef.current = Date.now() + intervalSeconds * 1000;
    setRemainingSeconds(intervalSeconds);

    const timerId = window.setInterval(() => {
      // Pause scheduled reloads while waiting on backoff retry, retry limit reached, or bot check.
      if (
        botCheckDetectedRef.current ||
        retryLimitReachedRef.current ||
        retryTimerRef.current !== null
      ) {
        return;
      }
      const msLeft = nextRefreshAtRef.current - Date.now();
      if (msLeft <= 0) {
        performReload(false);
      } else {
        const secsLeft = Math.ceil(msLeft / 1000);
        setRemainingSeconds((prev) => (prev === secsLeft ? prev : secsLeft));
      }
    }, 250);

    return () => {
      window.clearInterval(timerId);
    };
  }, [hasAutoRefresh, intervalSeconds, performReload]);

  // Respond to "Manual Refresh All" clicks from the top control bar.
  useEffect(() => {
    if (previousSignalRef.current === refreshAllSignal) {
      return;
    }
    previousSignalRef.current = refreshAllSignal;
    performReload(true);
  }, [performReload, refreshAllSignal]);

  const isRefreshImminent = hasAutoRefresh && remainingSeconds <= 5;
  const countdownClasses = isRefreshImminent
    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
    : isManual
      ? 'bg-violet-500/10 border-violet-400/25 text-violet-300'
      : 'bg-accent-blue/10 border-accent-blue/20 text-blue-300';

  return (
    <section
      className="flex flex-col min-w-0 min-h-0 rounded-xl bg-surface-900 border border-white/[0.08] overflow-hidden shadow-sm"
      aria-label={`Window ${windowNumber}`}
    >
      {/* Compact per-window mini header */}
      <div className="h-[34px] shrink-0 px-2.5 bg-surface-850 border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
              loadError || retryLimitReached
                ? 'bg-rose-400'
                : botCheckDetected
                  ? 'bg-orange-400'
                  : retryStatus
                    ? 'bg-amber-400 animate-pulse'
                    : isLoading
                      ? 'bg-accent-blue animate-pulse'
                      : isManual
                        ? 'bg-violet-400'
                        : mode === 'view'
                          ? 'bg-emerald-400'
                          : 'bg-accent-emerald'
            }`}
          />
          <span className="text-xs font-medium text-slate-200 truncate">
            Window {windowNumber}
          </span>
          {botCheckDetected ? (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 bg-orange-500/15 border-orange-400/35 text-orange-300"
              title="YouTube asked to verify you are not a bot. Auto-retry is paused so you can sign in once (shared across all panes) or wait."
            >
              <span className="material-icons text-[11px]">warning_amber</span>
              <span>Bot check — sign in or wait</span>
            </span>
          ) : retryStatus ? (
            <span className="inline-flex items-center gap-1 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                  retryLimitReached
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                }`}
                title={
                  retryLimitReached
                    ? 'Auto-refresh paused after 2 consecutive errors. Click Retry or Clear Cookies to reset.'
                    : 'Transient error detected — backing off before retrying this pane'
                }
              >
                <span className="material-icons text-[11px]">
                  {retryLimitReached ? 'pause_circle' : 'autorenew'}
                </span>
                <span>{retryStatus}</span>
              </span>
              {retryLimitReached ? (
                <button
                  type="button"
                  onClick={() => performReload(true)}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-surface-750 hover:bg-surface-700 border border-white/15 text-slate-100 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-blue"
                >
                  <span className="material-icons text-[11px]">refresh</span>
                  <span>Retry</span>
                </button>
              ) : null}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasAutoRefresh ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums border transition-colors ${countdownClasses}`}
              title={`Refreshes every ${intervalSeconds}s`}
            >
              <span className="material-icons text-[12px]">
                {isManual ? 'timer' : 'schedule'}
              </span>
              <span>Next refresh in {formatCountdown(remainingSeconds)}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-800 border border-white/[0.06] text-slate-400">
              <span className="material-icons text-[12px] text-accent-emerald">
                pause_circle_outline
              </span>
              <span>No Auto-Refresh</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            title={isMuted ? `Unmute Window ${windowNumber}` : `Mute Window ${windowNumber}`}
            aria-label={isMuted ? `Unmute Window ${windowNumber}` : `Mute Window ${windowNumber}`}
            aria-pressed={isMuted}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-blue ${
              isMuted
                ? 'text-slate-400 hover:text-white hover:bg-surface-750'
                : 'text-teal-300 bg-accent-emerald/15 hover:bg-accent-emerald/25'
            }`}
          >
            <span className="material-icons text-[15px]">
              {isMuted ? 'volume_off' : 'volume_up'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => performReload(true)}
            title={`Reload Window ${windowNumber}`}
            aria-label={`Reload Window ${windowNumber}`}
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-surface-750 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-blue"
          >
            <span
              className={`material-icons text-[15px] ${isSpinningIcon ? 'animate-spin-once' : ''}`}
            >
              refresh
            </span>
          </button>
        </div>
      </div>

      {/* Embedded Electron <webview> surface */}
      <div className="relative flex-1 min-h-0 min-w-0 bg-[#0c0f15]">
        {hasStartedLoading ? (
          <webview
            ref={(el) => {
              webviewRef.current = el as WebviewElement | null;
            }}
            src={url}
            partition="persist:multiwatch-shared"
            useragent={userAgent}
            httpreferrer={isYouTubeEmbedUrl(url) ? 'https://www.youtube.com/' : undefined}
            style={{ width: '100%', height: '100%', display: 'flex' }}
          />
        ) : null}

        {/* Subtle circular dark-mode loading spinner overlay */}
        {isLoading ? (
          <div className="pointer-events-none absolute inset-0 bg-surface-950/60 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 z-10 transition-opacity">
            <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-accent-blue animate-spin" />
            <span className="text-[11px] text-slate-300/90 font-medium tracking-wide">
              {hasStartedLoading
                ? `Loading Window ${windowNumber}…`
                : `Starting Window ${windowNumber}…`}
            </span>
          </div>
        ) : null}

        {/* Clean dark error state if main frame fails or crashes */}
        {loadError && !isLoading ? (
          <div className="absolute inset-0 bg-surface-950/92 flex flex-col items-center justify-center p-4 text-center z-20">
            <span className="material-icons text-[28px] text-rose-400 mb-2">wifi_off</span>
            <p className="text-xs font-medium text-slate-200 mb-1">
              {retryLimitReached ? 'Error — auto-refresh paused' : 'Failed to load page'}
            </p>
            <p className="text-[11px] text-slate-400 mb-3 max-w-[260px] truncate" title={loadError}>
              {loadError}
            </p>
            {retryStatus && !retryLimitReached ? (
              <p className="text-[11px] text-amber-300 mb-3">{retryStatus}</p>
            ) : null}
            <button
              type="button"
              onClick={() => performReload(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-750 border border-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              <span className="material-icons text-[14px]">refresh</span>
              <span>Retry</span>
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
