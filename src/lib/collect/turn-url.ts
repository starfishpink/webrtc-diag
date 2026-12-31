import type { TurnTransport } from '../normalize/types';

/**
 * Classifies a TURN URI by transport. `turns:` is TLS; `turn:` defaults to UDP
 * unless an explicit `?transport=tcp` parameter is present. STUN URIs return
 * null because they never carry relay allocations.
 */
export function turnTransportOf(url: string): TurnTransport | null {
  const lower = url.trim().toLowerCase();
  const isTurns = lower.startsWith('turns:');
  const isTurn = lower.startsWith('turn:');
  if (!isTurns && !isTurn) return null;
  if (isTurns) return 'tls';
  const match = /[?&]transport=([a-z]+)/.exec(lower);
  const value = match?.[1];
  if (value === 'tcp') return 'tcp';
  if (value === 'tls') return 'tls';
  return 'udp';
}

/** Returns true for URLs a browser understands as an ICE server URI. */
export function isSupportedIceUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.startsWith('stun:') || lower.startsWith('stuns:') || lower.startsWith('turn:') || lower.startsWith('turns:');
}
