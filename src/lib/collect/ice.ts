import { normalizeCandidateError, parseCandidate } from './candidate';
import type {
  CandidateErrorRecord,
  CandidateRecord,
  IceResult,
  TurnTransport,
} from '../normalize/types';
import { turnTransportOf } from './turn-url';

export interface GatherOptions {
  iceServers: RTCIceServer[];
  timeoutMs: number;
  iceTransportPolicy?: RTCIceTransportPolicy;
  signal?: AbortSignal;
}

export interface GatherOutcome {
  candidates: CandidateRecord[];
  errors: CandidateErrorRecord[];
  completed: boolean;
  timedOut: boolean;
  aborted: boolean;
  durationMs: number;
}

/**
 * Runs one ICE gathering session and resolves when gathering completes, the
 * timeout expires, or the signal aborts. The peer connection is always closed
 * before resolving.
 */
export function gatherCandidates(options: GatherOptions): Promise<GatherOutcome> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const outcome = (state: Pick<GatherOutcome, 'completed' | 'timedOut' | 'aborted'>): GatherOutcome => ({
      candidates,
      errors,
      durationMs: Date.now() - startedAt,
      ...state,
    });

    if (typeof RTCPeerConnection === 'undefined') {
      resolve(outcome({ completed: false, timedOut: false, aborted: false }));
      return;
    }
    if (options.signal?.aborted) {
      resolve(outcome({ completed: false, timedOut: false, aborted: true }));
      return;
    }

    const candidates: CandidateRecord[] = [];
    const errors: CandidateErrorRecord[] = [];
    let pc: RTCPeerConnection | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let finished = false;

    const cleanup = () => {
      if (timer !== null) clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      if (pc) {
        pc.onicecandidate = null;
        pc.onicecandidateerror = null;
        pc.onicegatheringstatechange = null;
        try {
          pc.close();
        } catch {
          /* the connection may already be closed */
        }
        pc = null;
      }
    };

    const finish = (state: Pick<GatherOutcome, 'completed' | 'timedOut' | 'aborted'>) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(outcome(state));
    };

    const onAbort = () => finish({ completed: false, timedOut: false, aborted: true });

    try {
      pc = new RTCPeerConnection({
        iceServers: options.iceServers,
        iceTransportPolicy: options.iceTransportPolicy ?? 'all',
      });
    } catch {
      finish({ completed: false, timedOut: false, aborted: false });
      return;
    }

    pc.onicecandidate = (event) => {
      // A null candidate is the end-of-candidates signal; gathering completion
      // is handled from the state change, which every browser fires as well.
      if (!event.candidate) return;
      const candidate = event.candidate as RTCIceCandidate & { url?: string | null };
      const record = parseCandidate({ candidate: candidate.candidate, url: candidate.url ?? null });
      if (record) candidates.push(record);
    };

    pc.onicecandidateerror = (event) => {
      errors.push(normalizeCandidateError(event));
    };

    pc.onicegatheringstatechange = () => {
      if (pc?.iceGatheringState === 'complete') {
        finish({ completed: true, timedOut: false, aborted: false });
      }
    };

    timer = setTimeout(() => {
      finish({
        completed: pc?.iceGatheringState === 'complete',
        timedOut: true,
        aborted: false,
      });
    }, options.timeoutMs);

    options.signal?.addEventListener('abort', onAbort, { once: true });

    // Gathering starts as soon as a local description is set; no remote
    // description is required. The data channel makes the m-line useful for
    // both STUN and TURN servers.
    try {
      pc.createDataChannel('diag');
      pc.createOffer()
        .then((offer) => pc!.setLocalDescription(offer))
        .catch(() => finish({ completed: false, timedOut: false, aborted: false }));
    } catch {
      finish({ completed: false, timedOut: false, aborted: false });
    }
  });
}

export function dedupeCandidates(candidates: CandidateRecord[]): CandidateRecord[] {
  const seen = new Set<string>();
  const out: CandidateRecord[] = [];
  for (const c of candidates) {
    const key = [c.type, c.protocol, c.address, c.port, c.url ?? ''].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

export function countCandidates(candidates: CandidateRecord[]): IceResult['counts'] {
  const counts = { host: 0, srflx: 0, prflx: 0, relay: 0 };
  for (const c of candidates) counts[c.type] += 1;
  return counts;
}

export interface CollectIceOptions {
  servers: RTCIceServer[];
  timeoutMs: number;
  signal?: AbortSignal;
}

export async function collectIce(options: CollectIceOptions): Promise<IceResult> {
  const result = await gatherCandidates({
    iceServers: options.servers,
    timeoutMs: options.timeoutMs,
    signal: options.signal,
  });
  const candidates = dedupeCandidates(result.candidates);
  return {
    timeoutMs: options.timeoutMs,
    durationMs: result.durationMs,
    completed: result.completed,
    timedOut: result.timedOut,
    candidates,
    errors: result.errors,
    counts: countCandidates(candidates),
    mdnsHostCandidates: candidates.filter(
      (c) => c.type === 'host' && c.address.toLowerCase().endsWith('.local'),
    ).length,
    serverCount: options.servers.length,
  };
}

export type { TurnTransport };
