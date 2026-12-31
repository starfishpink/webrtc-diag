import type { CapabilitiesResult } from '../normalize/types';

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** Reads which codecs this browser can send. Never throws. */
export function collectCapabilities(): CapabilitiesResult {
  const video: string[] = [];
  const audio: string[] = [];
  if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpSender.getCapabilities !== 'function') {
    return { video, audio };
  }

  try {
    for (const codec of RTCRtpSender.getCapabilities('video')?.codecs ?? []) {
      video.push(codec.mimeType.toLowerCase());
    }
  } catch {
    /* capability lookup is best-effort */
  }
  try {
    for (const codec of RTCRtpSender.getCapabilities('audio')?.codecs ?? []) {
      audio.push(codec.mimeType.toLowerCase());
    }
  } catch {
    /* capability lookup is best-effort */
  }
  return { video: unique(video), audio: unique(audio) };
}
