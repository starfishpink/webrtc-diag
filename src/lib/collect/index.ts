import type { Locale, RunDocument, RunInputs, TurnInput } from '../normalize/types';
import { collectCapabilities } from './capabilities';
import { collectMediaDevices } from './devices';
import { collectEnvironment } from './env';
import { collectIce } from './ice';
import { runLoopback } from './loopback';
import { collectNat } from './nat';
import { runTurnProbes } from './turn';
import { runTurnRelayTests } from './turn-relay';

export type Stage =
  | 'env'
  | 'ice'
  | 'nat'
  | 'turn'
  | 'turnRelay'
  | 'capabilities'
  | 'loopback'
  | 'media'
  | 'done';

export interface ProgressEvent {
  stage: Stage;
  status: 'start' | 'done' | 'skipped';
}

export interface RunTimeouts {
  iceMs: number;
  natMs: number;
  turnMs: number;
  turnRelayMs: number;
  loopbackMs: number;
}

export interface RunOptions {
  stun: string[];
  turn: TurnInput[];
  /** Run the in-page loopback baseline (default true). */
  loopback?: boolean;
  /** Push DataChannel traffic through a working TURN relay (default true). */
  turnRelay?: boolean;
  /** Ask for camera/microphone permission (default false; requires a user gesture). */
  devices?: boolean;
  timeouts?: Partial<RunTimeouts>;
  /** Language for the finding text (default `en`). */
  locale?: Locale;
  signal?: AbortSignal;
  onProgress?: (event: ProgressEvent) => void;
}

export const DEFAULT_TIMEOUTS: RunTimeouts = {
  iceMs: 8000,
  natMs: 8000,
  turnMs: 10000,
  turnRelayMs: 12000,
  loopbackMs: 15000,
};

/** Builds the RTCPeerConnection `iceServers` list from the run inputs. */
export function buildIceServers(inputs: RunInputs): RTCIceServer[] {
  const servers: RTCIceServer[] = [];
  for (const url of inputs.stun) {
    if (url.trim()) servers.push({ urls: url.trim() });
  }
  for (const turn of inputs.turn) {
    for (const url of turn.urls) {
      if (!url.trim()) continue;
      servers.push({ urls: url.trim(), username: turn.username ?? '', credential: turn.credential ?? '' });
    }
  }
  return servers;
}

/**
 * Runs every collector in order and folds the results into one RunDocument.
 * The document still contains raw addresses (in memory only); redaction
 * happens in `report/build` when the shareable report is created.
 */
export async function runDiagnostics(options: RunOptions): Promise<RunDocument> {
  const timeouts: RunTimeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts };
  const emit = (stage: Stage, status: ProgressEvent['status']) => options.onProgress?.({ stage, status });
  const aborted = () => options.signal?.aborted === true;

  const inputs: RunInputs = {
    stun: options.stun.map((url) => url.trim()).filter(Boolean),
    turn: options.turn.map((turn) => ({
      urls: turn.urls.map((url) => url.trim()).filter(Boolean),
      username: turn.username,
      credential: turn.credential,
    })),
  };

  const doc: RunDocument = {
    schemaVersion: 1,
    startedAt: new Date().toISOString(),
    locale: options.locale === 'zh' ? 'zh' : 'en',
    aborted: false,
    inputs,
    environment: collectEnvironment(),
    ice: null,
    nat: null,
    turn: [],
    loopback: null,
    capabilities: null,
    media: null,
  };

  emit('env', 'done');

  // Without a secure context or RTCPeerConnection the remaining checks cannot
  // observe anything; the env rules explain why.
  if (!doc.environment.secureContext || !doc.environment.hasRTCPeerConnection) {
    for (const stage of ['ice', 'nat', 'turn', 'turnRelay', 'capabilities', 'loopback', 'media'] as Stage[]) {
      emit(stage, 'skipped');
    }
    doc.aborted = aborted();
    emit('done', 'done');
    return doc;
  }

  // 1. ICE candidates + candidate errors (STUN and TURN servers combined).
  emit('ice', 'start');
  doc.ice = await collectIce({
    servers: buildIceServers(inputs),
    timeoutMs: timeouts.iceMs,
    signal: options.signal,
  });
  emit('ice', 'done');

  // 2. NAT inference from two STUN lookups on the same local port.
  if (!aborted() && inputs.stun.length > 0) {
    emit('nat', 'start');
    doc.nat = await collectNat(inputs.stun, { timeoutMs: timeouts.natMs, signal: options.signal });
    emit('nat', 'done');
  } else {
    emit('nat', 'skipped');
  }

  // 3. TURN relay allocation per transport.
  if (!aborted() && inputs.turn.length > 0) {
    emit('turn', 'start');
    doc.turn = await runTurnProbes(inputs.turn, { timeoutMs: timeouts.turnMs, signal: options.signal });
    emit('turn', 'done');
  } else {
    emit('turn', 'skipped');
  }

  // 3b. End-to-end relay traffic test for transports that allocated a relay.
  const relayCandidates = doc.turn.filter((probe) => probe.relayCount > 0 && probe.fatalError === null);
  if (options.turnRelay !== false && !aborted() && relayCandidates.length > 0) {
    emit('turnRelay', 'start');
    doc.turn = await runTurnRelayTests(doc.turn, inputs.turn, {
      timeoutMs: timeouts.turnRelayMs,
      signal: options.signal,
    });
    emit('turnRelay', 'done');
  } else {
    emit('turnRelay', 'skipped');
  }

  // 4. Codec capabilities (cheap, synchronous).
  doc.capabilities = collectCapabilities();
  emit('capabilities', 'done');

  // 5. Browser-stack loopback baseline.
  if (options.loopback !== false && !aborted()) {
    emit('loopback', 'start');
    doc.loopback = await runLoopback({ timeoutMs: timeouts.loopbackMs, signal: options.signal });
    emit('loopback', 'done');
  } else {
    emit('loopback', 'skipped');
  }

  // 6. Optional device check (prompts for permission).
  if (options.devices === true && !aborted()) {
    emit('media', 'start');
    doc.media = await collectMediaDevices();
    emit('media', 'done');
  } else {
    emit('media', 'skipped');
  }

  doc.aborted = aborted();
  emit('done', 'done');
  return doc;
}
