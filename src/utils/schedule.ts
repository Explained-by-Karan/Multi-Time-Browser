import type { WindowCount } from '../types';

/**
 * Returns the staggered auto-refresh interval in minutes for a 1-indexed window.
 * Formula:
 *   Window 1 = 1.0 min (60s)
 *   Window n (n >= 2) = 1.0 + n * 0.1 min (72s, 78s, 84s, 90s, 96s, 102s, 108s)
 */
export function getRefreshIntervalMinutes(windowNumber: number): number {
  if (windowNumber <= 1) {
    return 1.0;
  }
  return Number((1.0 + windowNumber * 0.1).toFixed(1));
}

/**
 * Returns the staggered auto-refresh interval in whole seconds for a 1-indexed window.
 */
export function getRefreshIntervalSeconds(windowNumber: number): number {
  if (windowNumber <= 1) {
    return 60;
  }
  return Math.round((1.0 + windowNumber * 0.1) * 60);
}

/**
 * Returns the repeating auto-refresh interval in whole seconds for Manual mode.
 */
export function getManualIntervalSeconds(minutes: number): number {
  const clamped = Math.min(120, Math.max(0.1, minutes));
  return Math.max(6, Math.round(clamped * 60));
}

/**
 * Formats a minute value concisely for badges (e.g., 2 -> "2m", 1.5 -> "1.5m").
 */
export function formatMinutesLabel(minutes: number): string {
  const rounded = Number(minutes.toFixed(2));
  return `${rounded}m`;
}

/**
 * Formats remaining countdown seconds for the per-window badge (e.g., "54s", "1m 45s", "2m").
 */
export function formatCountdown(seconds: number): string {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  if (safeSeconds < 60) {
    return `${safeSeconds}s`;
  }
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (secs === 0) {
    return `${mins}m`;
  }
  return `${mins}m ${secs}s`;
}

/**
 * Returns Tailwind grid layout classes matching the required matrix:
 *   2 windows -> 1×2 (1 row, 2 columns)
 *   4 windows -> 2×2 (2 rows, 2 columns)
 *   6 windows -> 2×3 (2 rows, 3 columns)
 *   8 windows -> 2×4 (2 rows, 4 columns)
 */
export function getGridLayoutClasses(count: WindowCount): string {
  switch (count) {
    case 2:
      return 'grid-cols-2 grid-rows-1';
    case 4:
      return 'grid-cols-2 grid-rows-2';
    case 6:
      return 'grid-cols-3 grid-rows-2';
    case 8:
      return 'grid-cols-4 grid-rows-2';
  }
}

export function getGridLabel(count: WindowCount): string {
  switch (count) {
    case 2:
      return '1×2';
    case 4:
      return '2×2';
    case 6:
      return '2×3';
    case 8:
      return '2×4';
  }
}
