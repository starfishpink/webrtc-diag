import type { CandidateErrorRecord, CandidateRecord, IceCandidateType } from '../normalize/types';

const CANDIDATE_TYPES: IceCandidateType[] = ['host', 'srflx', 'prflx', 'relay'];

export interface RawCandidateLike {
  candidate?: string;
  url?: string | null;
}

/**
 * Parses an SDP candidate line (the `candidate:` attribute string) into a
 * plain record. The candidate string is the only field every browser exposes,
 * so everything except the server URL is derived from it.
 *
 * Example:
 *   candidate:842163049 1 udp 1677729535 203.0.113.5 51234 typ srflx
 *     raddr 192.168.1.10 rport 51234 generation 0 ufrag abcd network-cost 999
 */
export function parseCandidate(input: RawCandidateLike): CandidateRecord | null {
  const raw = input.candidate?.trim();
  if (!raw) return null;

  const body = raw.startsWith('a=') ? raw.slice(2) : raw;
  const tokens = body.split(/\s+/);
  if (tokens.length < 8) return null;

  // tokens[0] is "candidate:<foundation>"
  const foundation = tokens[0]!.startsWith('candidate:') ? tokens[0]!.slice('candidate:'.length) : tokens[0]!;
  const componentId = tokens[1];
  const protocol = tokens[2]?.toLowerCase() ?? '';
  const priority = Number(tokens[3]);
  const address = tokens[4] ?? '';
  const port = Number(tokens[5]);
  const typIndex = tokens.indexOf('typ');
  const typeToken = typIndex >= 0 ? tokens[typIndex + 1]?.toLowerCase() : undefined;

  if (!CANDIDATE_TYPES.includes(typeToken as IceCandidateType)) return null;
  if (!address || !Number.isFinite(port)) return null;

  const raddr = valueAfter(tokens, 'raddr');
  const rport = valueAfter(tokens, 'rport');
  const url = input.url ?? null;

  return {
    type: typeToken as IceCandidateType,
    foundation,
    protocol,
    address,
    port,
    relatedAddress: raddr ?? null,
    relatedPort: rport !== undefined ? Number(rport) : null,
    url,
    urlTransport: url ? transportFromUrl(url) : null,
    component: componentId === '1' ? 'rtp' : componentId === '2' ? 'rtcp' : null,
    priority: Number.isFinite(priority) ? priority : 0,
  };
}

function valueAfter(tokens: string[], key: string): string | undefined {
  const index = tokens.indexOf(key);
  if (index < 0) return undefined;
  return tokens[index + 1];
}

/**
 * Reads the transport a candidate's server URL uses: `turns:` / `stuns:` are
 * TLS, `turn:` / `stun:` default to UDP unless `?transport=tcp` is given.
 */
export function transportFromUrl(url: string): 'udp' | 'tcp' | 'tls' | null {
  const lower = url.toLowerCase();
  if (lower.startsWith('turns:') || lower.startsWith('stuns:')) return 'tls';
  const match = /[?&]transport=([a-z]+)/.exec(lower);
  if (match) {
    const value = match[1];
    if (value === 'udp' || value === 'tcp' || value === 'tls') return value;
  }
  if (lower.startsWith('turn:') || lower.startsWith('stun:')) return 'udp';
  return null;
}

/** Normalises `RTCIceCandidateErrorEvent` (or any object) into a plain record. */
export function normalizeCandidateError(event: unknown): CandidateErrorRecord {
  const e = (event ?? {}) as Record<string, unknown>;
  const code = typeof e.errorCode === 'number' && Number.isFinite(e.errorCode) ? e.errorCode : null;
  const port = typeof e.port === 'number' && Number.isFinite(e.port) ? e.port : null;
  return {
    url: typeof e.url === 'string' && e.url ? e.url : null,
    errorCode: code,
    errorText: typeof e.errorText === 'string' ? e.errorText : null,
    address: typeof e.address === 'string' ? e.address : null,
    port,
  };
}
