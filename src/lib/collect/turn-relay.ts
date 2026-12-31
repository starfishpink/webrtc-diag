import type { TurnInput, TurnProbeResult, TurnRelayResult } from '../normalize/types';
import { runPeerEcho } from './loopback';
import { iceServersForTransport } from './turn';

export interface TurnRelayOptions {
  timeoutMs: number;
  rttSamples?: number;
  payloadBytes?: number;
  signal?: AbortSignal;
}

/**
 * End-to-end relay check for one transport: both peer connections use the
 * same TURN servers with `iceTransportPolicy: 'relay'`, so the DataChannel can
 * only open if the TURN server actually forwards traffic between the two
 * allocations. Allocation success alone does not prove this.
 */
export async function runTurnRelayProbe(
  transport: TurnProbeResult['transport'],
  inputs: TurnInput[],
  options: TurnRelayOptions,
): Promise<TurnRelayResult | null> {
  const servers = iceServersForTransport(inputs, transport);
  if (servers.length === 0) return null;

  try {
    const echo = await runPeerEcho({
      iceServers: servers,
      iceTransportPolicy: 'relay',
      timeoutMs: options.timeoutMs,
      rttSamples: options.rttSamples,
      payloadBytes: options.payloadBytes,
      signal: options.signal,
    });
    return {
      ok: echo.ok,
      rttMs: echo.rttMs,
      messages: echo.messages,
      bytes: echo.bytes,
      throughputMbps: echo.throughputMbps,
      localCandidateType: echo.localCandidateType,
      remoteCandidateType: echo.remoteCandidateType,
      protocol: echo.protocol,
      error: echo.error,
      timedOut: echo.timedOut,
      timeoutMs: options.timeoutMs,
      durationMs: echo.durationMs,
    };
  } catch (error) {
    return {
      ok: false,
      rttMs: null,
      messages: 0,
      bytes: 0,
      throughputMbps: null,
      localCandidateType: null,
      remoteCandidateType: null,
      protocol: null,
      error: error instanceof Error ? error.message : String(error),
      timedOut: false,
      timeoutMs: options.timeoutMs,
      durationMs: 0,
    };
  }
}

/**
 * Runs the relay traffic test for every transport whose probe gathered at
 * least one relay candidate. Probes without a relay candidate are returned
 * untouched with `relay: null`.
 */
export async function runTurnRelayTests(
  probes: TurnProbeResult[],
  inputs: TurnInput[],
  options: TurnRelayOptions,
): Promise<TurnProbeResult[]> {
  return Promise.all(
    probes.map(async (probe) => {
      if (probe.relayCount <= 0 || probe.fatalError !== null) return probe;
      if (options.signal?.aborted) return probe;
      const relay = await runTurnRelayProbe(probe.transport, inputs, options);
      return relay ? { ...probe, relay } : probe;
    }),
  );
}
