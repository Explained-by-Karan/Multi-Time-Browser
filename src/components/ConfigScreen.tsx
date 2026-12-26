import { useState, type FormEvent } from 'react';
import type { AppMode, WindowCount, YouTubePlayerMode } from '../types';
import {
  formatMinutesLabel,
  getGridLabel,
  getManualIntervalSeconds,
  getRefreshIntervalSeconds,
} from '../utils/schedule';
import { normalizeAndValidateUrl } from '../utils/url';

interface ConfigScreenProps {
  mode: AppMode;
  initialUrl: string;
  initialWindowCount: WindowCount;
  initialCustomMinutes: number;
  initialYouTubePlayerMode: YouTubePlayerMode;
  onBack: () => void;
  onStart: (
    url: string,
    windowCount: WindowCount,
    customMinutes: number,
    youtubePlayerMode: YouTubePlayerMode
  ) => void;
}

const WINDOW_OPTIONS: WindowCount[] = [2, 4, 6, 8];

const YOUTUBE_PLAYER_OPTIONS: {
  id: YouTubePlayerMode;
  label: string;
  icon: string;
  hint: string;
}[] = [
  {
    id: 'mobile',
    label: 'Mobile (Recommended)',
    icon: 'smartphone',
    hint: 'Uses m.youtube.com/watch — lighter and plays videos that block embedding.',
  },
  {
    id: 'standard',
    label: 'Standard',
    icon: 'desktop_windows',
    hint: 'Uses www.youtube.com/watch — standard desktop watch page.',
  },
  {
    id: 'embed',
    label: 'Embed',
    icon: 'code',
    hint: 'Uses /embed/ looping muted player (may show Error 152 if video restricts embedding).',
  },
];

function MiniGridPreview({
  count,
  active,
  mode,
}: {
  count: WindowCount;
  active: boolean;
  mode: AppMode;
}) {
  const cols = count === 2 || count === 4 ? 2 : count === 6 ? 3 : 4;
  const rows = count === 2 ? 1 : 2;
  const cells = Array.from({ length: count }, (_, idx) => idx);

  const activeColor =
    mode === 'view'
      ? 'bg-accent-blue/80'
      : mode === 'watch'
        ? 'bg-accent-emerald/80'
        : 'bg-violet-400/80';

  return (
    <div
      className="grid gap-1 w-14 h-9 mx-auto mb-2.5"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {cells.map((cell) => (
        <div
          key={cell}
          className={`rounded-[3px] transition-colors ${
            active ? activeColor : 'bg-surface-700 group-hover:bg-surface-700/80'
          }`}
        />
      ))}
    </div>
  );
}

export function ConfigScreen({
  mode,
  initialUrl,
  initialWindowCount,
  initialCustomMinutes,
  initialYouTubePlayerMode,
  onBack,
  onStart,
}: ConfigScreenProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [windowCount, setWindowCount] = useState<WindowCount>(initialWindowCount);
  const [minutesInput, setMinutesInput] = useState<string>(String(initialCustomMinutes));
  const [youtubePlayerMode, setYoutubePlayerMode] =
    useState<YouTubePlayerMode>(initialYouTubePlayerMode);
  const [error, setError] = useState<string | null>(null);
  const [minutesError, setMinutesError] = useState<string | null>(null);

  const isView = mode === 'view';
  const isWatch = mode === 'watch';
  const isManual = mode === 'manual';

  const modeTitle = isView ? 'View Mode' : isWatch ? 'Watch Mode' : 'Manual Mode';
  const modeIcon = isView ? 'autorenew' : isWatch ? 'visibility' : 'tune';

  const trimmedInput = urlInput.trim();
  const previewValidation = trimmedInput
    ? normalizeAndValidateUrl(trimmedInput, youtubePlayerMode)
    : null;
  const isYouTubeLinkDetected = Boolean(previewValidation?.isValid && previewValidation.isYouTubeVideo);
  const activePlayerHint =
    YOUTUBE_PLAYER_OPTIONS.find((opt) => opt.id === youtubePlayerMode)?.hint ?? '';
  const willAutoPrepend =
    trimmedInput.length > 0 &&
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmedInput) &&
    !trimmedInput.includes(' ');

  const parsedMinutes = Number(minutesInput);
  const hasValidMinutesPreview =
    minutesInput.trim() !== '' && Number.isFinite(parsedMinutes) && parsedMinutes >= 0.1 && parsedMinutes <= 120;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    let hasError = false;

    const result = normalizeAndValidateUrl(urlInput, youtubePlayerMode);
    if (!result.isValid) {
      setError(result.error ?? 'Please enter a valid URL.');
      hasError = true;
    } else {
      setError(null);
    }

    let finalMinutes = initialCustomMinutes;
    if (isManual) {
      const value = Number(minutesInput);
      if (minutesInput.trim() === '' || !Number.isFinite(value) || value < 0.1 || value > 120) {
        setMinutesError('Enter a refresh interval between 0.1 and 120 minutes.');
        hasError = true;
      } else {
        finalMinutes = Number(value.toFixed(2));
        setMinutesError(null);
      }
    }

    if (hasError) {
      return;
    }

    setUrlInput(result.normalizedUrl);
    onStart(result.normalizedUrl, windowCount, finalMinutes, youtubePlayerMode);
  };

  return (
    <main className="flex-1 min-h-0 overflow-auto bg-surface-950 bg-subtle-grid relative flex items-center justify-center p-6">
      {/* Subtle mode-colored ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute top-1/4 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full blur-[120px] ${
            isView
              ? 'bg-accent-blue/[0.08]'
              : isWatch
                ? 'bg-accent-emerald/[0.07]'
                : 'bg-violet-500/[0.08]'
          }`}
        />
      </div>

      <div className="relative w-full max-w-2xl rounded-2xl bg-surface-900/95 border border-white/[0.08] shadow-card p-7">
        {/* Header bar with Back button & selected mode indicator */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-750 border border-white/[0.06] text-sm font-medium text-slate-300 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            <span className="material-icons text-[18px]">arrow_back</span>
            <span>Back</span>
          </button>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium border ${
              isView
                ? 'bg-accent-blue/10 border-accent-blue/25 text-blue-300'
                : isWatch
                  ? 'bg-accent-emerald/10 border-accent-emerald/25 text-teal-300'
                  : 'bg-violet-500/10 border-violet-400/25 text-violet-300'
            }`}
          >
            <span className="material-icons text-[15px]">{modeIcon}</span>
            <span>{modeTitle}</span>
          </div>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white tracking-tight mb-1">
            Configure {modeTitle}
          </h1>
          <p className="text-sm text-slate-400">
            {isView
              ? 'Paste your link and choose how many auto-refreshing windows to open.'
              : isWatch
                ? 'Paste your link and choose how many continuous watch windows to open.'
                : 'Paste your link, pick the window count, and set a custom refresh interval.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* URL Input */}
          <div>
            <label htmlFor="target-url" className="block text-sm font-medium text-slate-200 mb-2">
              Page URL
            </label>
            <div className="relative">
              <span className="material-icons text-[20px] text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                link
              </span>
              <input
                id="target-url"
                type="text"
                value={urlInput}
                autoFocus
                placeholder="example.com or https://youtube.com/watch?v=..."
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (error) setError(null);
                }}
                className={`w-full pl-11 pr-10 py-3 rounded-xl bg-surface-950 border text-sm text-white placeholder-slate-500 transition-colors focus:outline-none select-text ${
                  error
                    ? 'border-rose-500/70 focus:border-rose-400 focus:ring-1 focus:ring-rose-400/50'
                    : isView
                      ? 'border-white/10 focus:border-accent-blue focus:ring-1 focus:ring-accent-blue/50'
                      : isWatch
                        ? 'border-white/10 focus:border-accent-emerald focus:ring-1 focus:ring-accent-emerald/50'
                        : 'border-white/10 focus:border-violet-400 focus:ring-1 focus:ring-violet-400/50'
                }`}
              />
              {urlInput ? (
                <button
                  type="button"
                  aria-label="Clear URL"
                  onClick={() => {
                    setUrlInput('');
                    setError(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-surface-800 transition-colors"
                >
                  <span className="material-icons text-[16px]">close</span>
                </button>
              ) : null}
            </div>

            {error ? (
              <p className="mt-2 text-xs text-rose-400 flex items-center gap-1.5">
                <span className="material-icons text-[15px]">error_outline</span>
                <span>{error}</span>
              </p>
            ) : isYouTubeLinkDetected && previewValidation ? (
              <div className="mt-3 rounded-xl bg-surface-950/90 border border-white/[0.08] p-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                    <span className="material-icons text-[15px] text-rose-400">smart_display</span>
                    <span>YouTube Player Mode</span>
                  </span>
                  <span
                    className="text-[11px] text-slate-500 truncate max-w-[290px]"
                    title={previewValidation.normalizedUrl}
                  >
                    {previewValidation.normalizedUrl}
                  </span>
                </div>

                <div
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-surface-900 border border-white/[0.06]"
                  role="radiogroup"
                  aria-label="YouTube player mode"
                >
                  {YOUTUBE_PLAYER_OPTIONS.map((option) => {
                    const active = youtubePlayerMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setYoutubePlayerMode(option.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent-blue ${
                          active
                            ? isView
                              ? 'bg-accent-blue text-white shadow-sm'
                              : isWatch
                                ? 'bg-teal-600 text-white shadow-sm'
                                : 'bg-violet-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-surface-800'
                        }`}
                      >
                        <span className="material-icons text-[14px] shrink-0">{option.icon}</span>
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-2 text-[11px] text-slate-400">{activePlayerHint}</p>
              </div>
            ) : willAutoPrepend && previewValidation?.isValid ? (
              <p className="mt-2 text-xs text-slate-400 flex items-center gap-1.5">
                <span className="material-icons text-[14px] text-accent-blue">auto_fix_high</span>
                <span>
                  Will open{' '}
                  <span className="text-slate-200 font-medium">
                    {previewValidation.normalizedUrl}
                  </span>
                </span>
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Missing <code className="text-slate-400">https://</code> is added automatically.
                YouTube links let you choose Mobile, Standard, or Embed playback.
              </p>
            )}
          </div>

          {/* Number of Windows */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-sm font-medium text-slate-200">Number of Windows</span>
              <span className="text-xs text-slate-500">
                Layout:{' '}
                <span className="text-slate-300 font-medium">{getGridLabel(windowCount)}</span> grid
              </span>
            </div>

            <div className="grid grid-cols-4 gap-3" role="radiogroup" aria-label="Number of windows">
              {WINDOW_OPTIONS.map((option) => {
                const isSelected = windowCount === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setWindowCount(option)}
                    className={`group rounded-xl p-3.5 border text-center transition-all focus:outline-none focus-visible:ring-2 ${
                      isSelected
                        ? isView
                          ? 'bg-accent-blue/15 border-accent-blue/60 shadow-sm focus-visible:ring-accent-blue'
                          : isWatch
                            ? 'bg-accent-emerald/15 border-accent-emerald/60 shadow-sm focus-visible:ring-accent-emerald'
                            : 'bg-violet-500/15 border-violet-400/60 shadow-sm focus-visible:ring-violet-400'
                        : 'bg-surface-950/80 border-white/[0.08] hover:border-white/20 hover:bg-surface-850 focus-visible:ring-slate-400'
                    }`}
                  >
                    <MiniGridPreview count={option} active={isSelected} mode={mode} />
                    <div className="text-base font-bold text-white leading-tight">{option}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {getGridLabel(option)} grid
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Refresh Interval (Manual mode only) */}
          {isManual ? (
            <div>
              <label
                htmlFor="custom-refresh-minutes"
                className="block text-sm font-medium text-slate-200 mb-2"
              >
                Refresh Interval (Minutes)
              </label>
              <div className="relative flex items-center">
                <span className="material-icons text-[20px] text-slate-500 absolute left-3.5 pointer-events-none">
                  timer
                </span>
                <input
                  id="custom-refresh-minutes"
                  type="number"
                  min={0.1}
                  max={120}
                  step="any"
                  value={minutesInput}
                  onChange={(e) => {
                    setMinutesInput(e.target.value);
                    if (minutesError) setMinutesError(null);
                  }}
                  placeholder="2"
                  className={`w-full pl-11 pr-24 py-2.5 rounded-xl bg-surface-950 border text-sm text-white placeholder-slate-500 transition-colors focus:outline-none select-text tabular-nums ${
                    minutesError
                      ? 'border-rose-500/70 focus:border-rose-400 focus:ring-1 focus:ring-rose-400/50'
                      : 'border-white/10 focus:border-violet-400 focus:ring-1 focus:ring-violet-400/50'
                  }`}
                />
                <span className="absolute right-3.5 text-xs text-slate-500 pointer-events-none">
                  minutes
                </span>
              </div>
              {minutesError ? (
                <p className="mt-1.5 text-xs text-rose-400 flex items-center gap-1.5">
                  <span className="material-icons text-[15px]">error_outline</span>
                  <span>{minutesError}</span>
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  Accepts decimals (e.g., <code className="text-slate-400">0.5</code> or{' '}
                  <code className="text-slate-400">1.5</code>). Range: 0.1 – 120 minutes.
                </p>
              )}
            </div>
          ) : null}

          {/* Schedule summary */}
          <div className="rounded-xl bg-surface-950/90 border border-white/[0.06] p-3.5">
            {isView ? (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-2.5">
                  <span className="material-icons text-[15px] text-accent-blue">schedule</span>
                  <span>Staggered Auto-Refresh Schedule</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: windowCount }, (_, i) => i + 1).map((num) => (
                    <span
                      key={num}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-850 border border-white/[0.06] text-[11px] text-slate-300"
                    >
                      <span className="text-slate-500 font-medium">W{num}</span>
                      <span className="text-blue-300 font-medium">
                        {getRefreshIntervalSeconds(num)}s
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : isWatch ? (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="material-icons text-[16px] text-accent-emerald">
                  pause_circle_outline
                </span>
                <span>
                  Automatic refresh timers are disabled. All {windowCount} windows stay open until
                  you manually reload or stop.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="material-icons text-[16px] text-violet-400">timer</span>
                <span>
                  {hasValidMinutesPreview ? (
                    <>
                      All {windowCount} windows will automatically refresh every{' '}
                      <span className="text-violet-300 font-medium">
                        {formatMinutesLabel(Number(parsedMinutes.toFixed(2)))}
                      </span>{' '}
                      ({getManualIntervalSeconds(parsedMinutes)}s).
                    </>
                  ) : (
                    'Enter a valid interval between 0.1 and 120 minutes to enable auto-refresh.'
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Start button */}
          <button
            type="submit"
            className={`w-full py-3.5 px-5 rounded-xl font-medium text-sm text-white flex items-center justify-center gap-2 transition-all shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-900 ${
              isView
                ? 'bg-accent-blue hover:bg-accent-blue-hover focus-visible:ring-accent-blue'
                : isWatch
                  ? 'bg-teal-600 hover:bg-teal-500 focus-visible:ring-accent-emerald'
                  : 'bg-violet-600 hover:bg-violet-500 focus-visible:ring-violet-400'
            }`}
          >
            <span className="material-icons text-[20px]">play_arrow</span>
            <span>
              Start {modeTitle} ({windowCount} Windows)
            </span>
          </button>
        </form>
      </div>
    </main>
  );
}
