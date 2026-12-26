import type { YouTubePlayerMode } from '../types';

export interface UrlValidationResult {
  isValid: boolean;
  normalizedUrl: string;
  originalUrl?: string;
  isYouTubeVideo?: boolean;
  youtubeVideoId?: string;
  youtubePlayerMode?: YouTubePlayerMode;
  error?: string;
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{6,15}$/;

/**
 * Extracts a YouTube video ID from standard watch, short link, or Shorts URLs.
 * Returns null for non-YouTube URLs or URLs that are already /embed/ URLs.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^(?:www\.|m\.|music\.)/, '');

    let videoId: string | null = null;

    if (host === 'youtu.be') {
      const firstSegment = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      videoId = firstSegment || null;
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const pathParts = parsed.pathname.split('/').filter(Boolean);
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (pathParts[0] === 'shorts' && pathParts[1]) {
        videoId = pathParts[1];
      }
    }

    if (videoId && YOUTUBE_VIDEO_ID_PATTERN.test(videoId)) {
      return videoId;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the URL is a YouTube /embed/ player URL.
 */
export function isYouTubeEmbedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isYtHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');
    return isYtHost && parsed.pathname.startsWith('/embed/');
  } catch {
    return false;
  }
}

/**
 * Formats a YouTube watch/short/Shorts URL according to the chosen player mode.
 * Non-YouTube URLs and existing /embed/ URLs are returned unchanged.
 */
export function formatYouTubeUrl(
  url: string,
  playerMode: YouTubePlayerMode = 'mobile'
): { url: string; videoId: string | null } {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    return { url, videoId: null };
  }

  switch (playerMode) {
    case 'mobile':
      return {
        url: `https://m.youtube.com/watch?v=${videoId}`,
        videoId,
      };
    case 'standard':
      return {
        url: `https://www.youtube.com/watch?v=${videoId}`,
        videoId,
      };
    case 'embed':
      return {
        url: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}&rel=0&modestbranding=1`,
        videoId,
      };
  }
}

/**
 * Normalizes and validates a user-entered URL.
 * Automatically prepends `https://` when the protocol scheme is omitted
 * (`http://` for bare `localhost` addresses), and formats standard YouTube
 * video links using the selected player mode (defaults to `'mobile'`).
 */
export function normalizeAndValidateUrl(
  rawInput: string,
  youtubePlayerMode: YouTubePlayerMode = 'mobile'
): UrlValidationResult {
  const trimmed = rawInput.trim();

  if (!trimmed) {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'Please enter a URL to continue.',
    };
  }

  // Reject dangerous or non-web schemes explicitly.
  const explicitSchemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  const colonSchemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):(?!\d+\b)/);

  let candidate = trimmed;

  if (explicitSchemeMatch) {
    const scheme = explicitSchemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return {
        isValid: false,
        normalizedUrl: trimmed,
        error: 'Only http:// and https:// links are supported.',
      };
    }
  } else if (/^localhost(?:[:/?#]|$)/i.test(trimmed)) {
    candidate = `http://${trimmed}`;
  } else if (colonSchemeMatch) {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      error: 'Only http:// and https:// links are supported.',
    };
  } else {
    // Default to https:// when the user forgets the protocol.
    candidate = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(candidate);

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        isValid: false,
        normalizedUrl: candidate,
        error: 'Only http:// and https:// links are supported.',
      };
    }

    const hostname = parsed.hostname;
    const isLocalhost = hostname === 'localhost';
    const isIpv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
    const hasDot = hostname.includes('.') && !hostname.startsWith('.') && !hostname.endsWith('.');

    if (!hostname || (!isLocalhost && !isIpv4 && !hasDot)) {
      return {
        isValid: false,
        normalizedUrl: candidate,
        error: 'Enter a valid web address (for example, example.com or https://example.com).',
      };
    }

    if (isIpv4) {
      const octets = hostname.split('.').map(Number);
      if (octets.some((num) => num < 0 || num > 255)) {
        return {
          isValid: false,
          normalizedUrl: candidate,
          error: 'Enter a valid IP address.',
        };
      }
    }

    const rawNormalized = parsed.toString();
    const ytResult = formatYouTubeUrl(rawNormalized, youtubePlayerMode);

    return {
      isValid: true,
      normalizedUrl: ytResult.url,
      originalUrl: rawNormalized,
      isYouTubeVideo: ytResult.videoId !== null,
      youtubeVideoId: ytResult.videoId ?? undefined,
      youtubePlayerMode: ytResult.videoId !== null ? youtubePlayerMode : undefined,
    };
  } catch {
    return {
      isValid: false,
      normalizedUrl: candidate,
      error: 'Enter a valid URL (for example, example.com or https://example.com).',
    };
  }
}

export function getDisplayHost(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}
