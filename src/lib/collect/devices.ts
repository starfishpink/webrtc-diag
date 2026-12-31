import type { MediaResult } from '../normalize/types';

/**
 * Requests camera and microphone access only when explicitly called, then
 * stops every track immediately. Device counts are returned; labels are not.
 */
export async function collectMediaDevices(): Promise<MediaResult> {
  const base = { requested: true, audioInputs: null, videoInputs: null, error: null } as const;

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { ...base, state: 'error', error: 'getUserMedia is not available in this browser' };
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    for (const track of stream.getTracks()) track.stop();
    stream = null;

    const devices = await navigator.mediaDevices.enumerateDevices();
    return {
      ...base,
      state: 'granted',
      audioInputs: devices.filter((d) => d.kind === 'audioinput').length,
      videoInputs: devices.filter((d) => d.kind === 'videoinput').length,
    };
  } catch (error) {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    const name = error instanceof Error ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return { ...base, state: 'denied' };
    }
    return {
      ...base,
      state: 'error',
      error: error instanceof Error ? `${name || 'Error'}: ${error.message}` : String(error),
    };
  }
}
