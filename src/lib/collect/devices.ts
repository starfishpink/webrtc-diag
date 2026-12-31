import type { MediaProbeResult, MediaResult } from '../normalize/types';

const DENIED_NAMES = new Set(['NotAllowedError', 'SecurityError', 'PermissionDeniedError']);
const NOT_FOUND_NAMES = new Set(['NotFoundError', 'DevicesNotFoundError']);

function stopTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) track.stop();
}

function probeFromError(error: unknown): MediaProbeResult {
  const name = error instanceof Error ? error.name : '';
  if (DENIED_NAMES.has(name)) {
    return { state: 'denied', inputCount: null, error: null };
  }
  if (NOT_FOUND_NAMES.has(name)) {
    return { state: 'not-found', inputCount: null, error: null };
  }
  return {
    state: 'error',
    inputCount: null,
    error: error instanceof Error ? `${name || 'Error'}: ${error.message}` : String(error),
  };
}

function countInputs(devices: MediaDeviceInfo[], kind: 'audioinput' | 'videoinput'): number {
  return devices.filter((device) => device.kind === kind).length;
}

/**
 * Asks for one kind of capture device only, stops the tracks immediately and
 * counts the listed inputs. Never throws: every failure becomes a state.
 */
async function probe(
  constraints: MediaStreamConstraints,
  kind: 'audioinput' | 'videoinput',
): Promise<MediaProbeResult> {
  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia(constraints);
    stopTracks(stream);
    stream = null;
    const devices = await navigator.mediaDevices.enumerateDevices();
    return { state: 'granted', inputCount: countInputs(devices, kind), error: null };
  } catch (error) {
    return probeFromError(error);
  } finally {
    stopTracks(stream);
  }
}

/**
 * Requests camera and microphone access only when explicitly called, then
 * stops every track immediately. Device counts are returned; labels are not.
 *
 * A combined request is tried first so a machine with both devices only shows
 * one prompt. When that request fails for any reason other than a denial, the
 * two kinds are probed separately: a machine without a camera must still be
 * able to grant microphone access and report that the microphone works.
 */
export async function collectMediaDevices(): Promise<MediaResult> {
  const unavailable: MediaProbeResult = {
    state: 'error',
    inputCount: null,
    error: 'getUserMedia is not available in this browser',
  };

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { requested: true, audio: unavailable, video: unavailable };
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    stopTracks(stream);
    stream = null;
    const devices = await navigator.mediaDevices.enumerateDevices();
    return {
      requested: true,
      audio: { state: 'granted', inputCount: countInputs(devices, 'audioinput'), error: null },
      video: { state: 'granted', inputCount: countInputs(devices, 'videoinput'), error: null },
    };
  } catch (error) {
    // A denial applies to the whole request; probing again would not prompt.
    if (DENIED_NAMES.has(error instanceof Error ? error.name : '')) {
      const denied: MediaProbeResult = { state: 'denied', inputCount: null, error: null };
      return { requested: true, audio: denied, video: denied };
    }
  } finally {
    stopTracks(stream);
  }

  const audio = await probe({ audio: true, video: false }, 'audioinput');
  const video = await probe({ audio: false, video: true }, 'videoinput');
  return { requested: true, audio, video };
}
