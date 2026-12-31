import type { NatObservation, NatResult } from '../normalize/types';
import { gatherCandidates } from './ice';

export interface NatCollectorOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  /** Upper bound on STUN servers used for the comparison. */
  maxServers?: number;
}

/**
 * Infers NAT behaviour from the mapped addresses two or more STUN servers
 * report for the same local port. This is an inference, not an RFC 5780
 * classification: the browser does not send change-request probes.
 */
export async function collectNat(
  stunServers: string[],
  options: NatCollectorOptions,
): Promise<NatResult | null> {
  const servers = stunServers.filter((url) => url.trim().length > 0).slice(0, options.maxServers ?? 3);
  if (servers.length === 0) return null;

  const outcome = await gatherCandidates({
    iceServers: servers.map((urls) => ({ urls })),
    timeoutMs: options.timeoutMs,
    signal: options.signal,
  });

  // One observation per (server, local port, mapped endpoint). Without the
  // server URL a duplicate cannot be attributed, so it is merged.
  const observations: NatObservation[] = [];
  const seen = new Set<string>();
  for (const candidate of outcome.candidates) {
    if (candidate.type !== 'srflx') continue;
    const key = `${candidate.url ?? ''}|${candidate.relatedPort ?? ''}|${candidate.address}|${candidate.port}`;
    if (seen.has(key)) continue;
    seen.add(key);
    observations.push({
      url: candidate.url,
      localPort: candidate.relatedPort,
      mappedAddress: candidate.address,
      mappedPort: candidate.port,
    });
  }

  const byLocalPort = new Map<number, number[]>();
  for (const observation of observations) {
    if (observation.localPort === null || observation.mappedPort === null) continue;
    const ports = byLocalPort.get(observation.localPort) ?? [];
    ports.push(observation.mappedPort);
    byLocalPort.set(observation.localPort, ports);
  }

  let comparable = false;
  let anyDiffer = false;
  const distinctMappedPorts = new Set<number>();
  for (const ports of byLocalPort.values()) {
    for (const port of ports) distinctMappedPorts.add(port);
    const unique = new Set(ports);
    if (unique.size >= 2) {
      comparable = true;
      anyDiffer = true;
    } else if (ports.length >= 2) {
      // Two servers, same wrapped port: consistent cone-like mapping.
      comparable = true;
    }
  }

  return {
    timeoutMs: options.timeoutMs,
    durationMs: outcome.durationMs,
    completed: outcome.completed,
    timedOut: outcome.timedOut,
    observations,
    comparable,
    suspectedSymmetric: comparable ? anyDiffer : null,
    distinctMappedPorts: [...distinctMappedPorts],
  };
}
