import type { TurnInput, TurnProbeResult, TurnTransport } from '../normalize/types';
import { gatherCandidates } from './ice';
import { isSupportedIceUrl, turnTransportOf } from './turn-url';

const TRANSPORTS: TurnTransport[] = ['udp', 'tcp', 'tls'];

export interface TurnCollectorOptions {
  timeoutMs: number;
  signal?: AbortSignal;
}

/** Collects the TURN URLs (with their credentials) that belong to one transport. */
export function iceServersForTransport(inputs: TurnInput[], transport: TurnTransport): RTCIceServer[] {
  const servers: RTCIceServer[] = [];
  for (const input of inputs) {
    for (const url of input.urls) {
      if (!isSupportedIceUrl(url)) continue;
      if (turnTransportOf(url) !== transport) continue;
      servers.push({
        urls: url,
        username: input.username ?? '',
        credential: input.credential ?? '',
      });
    }
  }
  return servers;
}

/**
 * Tests each configured TURN transport independently with a relay-only
 * policy. A failure on one transport never prevents the others from running.
 * Transports without a configured URL are omitted from the result.
 */
export async function runTurnProbes(
  inputs: TurnInput[],
  options: TurnCollectorOptions,
): Promise<TurnProbeResult[]> {
  const jobs = TRANSPORTS.map(async (transport): Promise<TurnProbeResult | null> => {
    const servers = iceServersForTransport(inputs, transport);
    if (servers.length === 0) return null;

    const urls = servers.map((server) =>
      Array.isArray(server.urls) ? server.urls[0]! : server.urls,
    );

    try {
      const outcome = await gatherCandidates({
        iceServers: servers,
        timeoutMs: options.timeoutMs,
        iceTransportPolicy: 'relay',
        signal: options.signal,
      });
      const relayCount = outcome.candidates.filter((c) => c.type === 'relay').length;
      return {
        transport,
        urls,
        relayCount,
        errors: outcome.errors,
        completed: outcome.completed,
        timedOut: outcome.timedOut,
        timeoutMs: options.timeoutMs,
        durationMs: outcome.durationMs,
        fatalError: null,
        relay: null,
      };
    } catch (error) {
      return {
        transport,
        urls,
        relayCount: 0,
        errors: [],
        completed: false,
        timedOut: false,
        timeoutMs: options.timeoutMs,
        durationMs: 0,
        fatalError: error instanceof Error ? error.message : String(error),
        relay: null,
      };
    }
  });

  const settled = await Promise.all(jobs);
  return settled.filter((probe): probe is TurnProbeResult => probe !== null);
}
