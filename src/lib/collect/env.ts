import type { EnvironmentInfo } from '../normalize/types';

interface UserAgentDataLike {
  platform?: string;
  brands?: Array<{ brand: string; version: string }>;
  mobile?: boolean;
}

function detectBrowser(ua: string, uaData?: UserAgentDataLike): string {
  // User-Agent Client Hints first (Chromium-based browsers).
  const brands = uaData?.brands?.filter((b) => !/not[; )]?a[; )]?brand/i.test(b.brand)) ?? [];
  const preferred = brands.find((b) => /^(Google Chrome|Microsoft Edge|Opera|Brave|Chromium)$/i.test(b.brand));
  if (preferred) return `${preferred.brand} ${preferred.version.split('.')[0]}`;

  const patterns: Array<[RegExp, string]> = [
    [/Edg\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/Firefox\/(\d+)/, 'Firefox'],
    [/Chrome\/(\d+)/, 'Chrome'],
    [/Version\/(\d+).*Safari\//, 'Safari'],
  ];
  for (const [pattern, name] of patterns) {
    const match = pattern.exec(ua);
    if (match) return `${name} ${match[1]}`;
  }
  return 'Unknown browser';
}

function detectPlatform(ua: string, uaData?: UserAgentDataLike): string {
  if (uaData?.platform) return uaData.platform;
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Unknown platform';
}

export function collectEnvironment(): EnvironmentInfo {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const ua = nav?.userAgent ?? '';
  const uaData = (nav as (Navigator & { userAgentData?: UserAgentDataLike }) | undefined)?.userAgentData;

  return {
    browser: detectBrowser(ua, uaData),
    platform: detectPlatform(ua, uaData),
    secureContext: typeof window !== 'undefined' ? window.isSecureContext === true : false,
    hasRTCPeerConnection: typeof RTCPeerConnection !== 'undefined',
    hasWebRTCDataChannel: typeof RTCDataChannel !== 'undefined',
    hasGetUserMedia: typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function',
  };
}
