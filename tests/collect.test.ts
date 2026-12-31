import { describe, expect, it } from 'vitest';
import { normalizeCandidateError, parseCandidate, transportFromUrl } from '../src/lib/collect/candidate';
import { buildIceServers } from '../src/lib/collect';
import { iceServersForTransport } from '../src/lib/collect/turn';
import { runTurnRelayProbe, runTurnRelayTests } from '../src/lib/collect/turn-relay';
import { makeProbe } from './helpers';
import { isSupportedIceUrl, turnTransportOf } from '../src/lib/collect/turn-url';
import { isIPv4Literal, isIPv6Literal, maskAddress, maskIPv4, maskIPv6, maskText, maskUrl } from '../src/lib/report/mask';

describe('parseCandidate', () => {
  it('parses a srflx candidate line', () => {
    const record = parseCandidate({
      candidate:
        'candidate:842163049 1 udp 1677729535 203.0.113.5 51234 typ srflx raddr 192.168.1.10 rport 51234 generation 0 ufrag abcd network-cost 999',
      url: 'stun:stun.l.google.com:19302',
    });
    expect(record).toMatchObject({
      type: 'srflx',
      foundation: '842163049',
      protocol: 'udp',
      address: '203.0.113.5',
      port: 51234,
      relatedAddress: '192.168.1.10',
      relatedPort: 51234,
      url: 'stun:stun.l.google.com:19302',
      urlTransport: 'udp',
      component: 'rtp',
      priority: 1677729535,
    });
  });

  it('parses a relay candidate over tcp with rtcp component', () => {
    const record = parseCandidate({
      candidate:
        'candidate:3 2 tcp 1671430143 198.51.100.7 3478 typ relay raddr 203.0.113.5 rport 51234 tcptype active generation 0',
      url: 'turn:turn.example.com:3478?transport=tcp',
    });
    expect(record).toMatchObject({
      type: 'relay',
      protocol: 'tcp',
      component: 'rtcp',
      urlTransport: 'tcp',
      relatedPort: 51234,
    });
  });

  it('parses mdns host candidates and strips a leading a= prefix', () => {
    const record = parseCandidate({
      candidate:
        'a=candidate:1 1 udp 2122260223 4b1f2c3d-1111-2222-3333-444455556666.local 50000 typ host generation 0',
    });
    expect(record?.type).toBe('host');
    expect(record?.address).toMatch(/\.local$/);
    expect(record?.url).toBeNull();
    expect(record?.urlTransport).toBeNull();
  });

  it('returns null for malformed or unsupported input', () => {
    expect(parseCandidate({})).toBeNull();
    expect(parseCandidate({ candidate: '' })).toBeNull();
    expect(parseCandidate({ candidate: 'candidate:1 1 udp 2122260223 10.0.0.1 50000 typ bogus' })).toBeNull();
    expect(parseCandidate({ candidate: 'not a candidate' })).toBeNull();
  });
});

describe('transport classification', () => {
  it('classifies TURN URIs by transport', () => {
    expect(turnTransportOf('turn:turn.example.com:3478')).toBe('udp');
    expect(turnTransportOf('turn:turn.example.com:3478?transport=udp')).toBe('udp');
    expect(turnTransportOf('turn:turn.example.com:3478?transport=tcp')).toBe('tcp');
    expect(turnTransportOf('TURNS:turn.example.com:5349')).toBe('tls');
    expect(turnTransportOf('stun:stun.l.google.com:19302')).toBeNull();
  });

  it('reads the transport from a server URL', () => {
    expect(transportFromUrl('turns:turn.example.com:5349')).toBe('tls');
    expect(transportFromUrl('turn:turn.example.com:3478?transport=tcp')).toBe('tcp');
    expect(transportFromUrl('turn:turn.example.com:3478')).toBe('udp');
    expect(transportFromUrl('stun:stun.l.google.com:19302')).toBe('udp');
    expect(transportFromUrl('https://turn.example.com')).toBeNull();
  });

  it('recognises supported ICE URL schemes only', () => {
    expect(isSupportedIceUrl('stun:stun.l.google.com:19302')).toBe(true);
    expect(isSupportedIceUrl('turns:turn.example.com:5349')).toBe(true);
    expect(isSupportedIceUrl('http://turn.example.com')).toBe(false);
  });

  it('groups TURN ice servers by transport and keeps credentials', () => {
    const inputs = [
      {
        urls: [
          'turn:turn.example.com:3478?transport=udp',
          'turn:turn.example.com:3478?transport=tcp',
          'turns:turn.example.com:5349',
          'stun:stun.l.google.com:19302',
        ],
        username: 'user-a',
        credential: 'secret-a',
      },
    ];
    expect(iceServersForTransport(inputs, 'udp')).toEqual([
      { urls: 'turn:turn.example.com:3478?transport=udp', username: 'user-a', credential: 'secret-a' },
    ]);
    expect(iceServersForTransport(inputs, 'tcp')).toHaveLength(1);
    expect(iceServersForTransport(inputs, 'tls')).toEqual([
      { urls: 'turns:turn.example.com:5349', username: 'user-a', credential: 'secret-a' },
    ]);
  });

  it('builds the combined iceServers list for ICE gathering', () => {
    const servers = buildIceServers({
      stun: ['stun:stun.l.google.com:19302'],
      turn: [{ urls: ['turn:turn.example.com:3478?transport=udp'], username: 'u', credential: 'p' }],
    });
    expect(servers).toEqual([
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'turn:turn.example.com:3478?transport=udp', username: 'u', credential: 'p' },
    ]);
  });
});

describe('TURN relay traffic test orchestration', () => {
  const inputs = [
    {
      urls: ['turn:turn.example.com:3478?transport=udp'],
      username: 'user-a',
      credential: 'secret-a',
    },
  ];

  it('skips probes without a relay candidate or with a fatal error', async () => {
    const probes = [
      makeProbe({ relayCount: 0 }),
      makeProbe({ transport: 'tcp', urls: ['turn:turn.example.com:3478?transport=tcp'], relayCount: 1, fatalError: 'Invalid' }),
    ];
    const result = await runTurnRelayTests(probes, inputs, { timeoutMs: 100 });
    expect(result).toEqual(probes);
    expect(result.every((probe) => probe.relay === null)).toBe(true);
  });

  it('returns null when no TURN server matches the transport', async () => {
    const result = await runTurnRelayProbe('tls', inputs, { timeoutMs: 100 });
    expect(result).toBeNull();
  });
});

describe('normalizeCandidateError', () => {
  it('keeps primitive fields and tolerates missing ones', () => {
    expect(
      normalizeCandidateError({
        url: 'turn:turn.example.com:3478',
        errorCode: 401,
        errorText: 'Unauthorized',
        address: '203.0.113.50',
        port: 3478,
        hostCandidate: '192.168.1.20:50000',
      }),
    ).toEqual({
      url: 'turn:turn.example.com:3478',
      errorCode: 401,
      errorText: 'Unauthorized',
      address: '203.0.113.50',
      port: 3478,
    });
    expect(normalizeCandidateError({})).toEqual({
      url: null,
      errorCode: null,
      errorText: null,
      address: null,
      port: null,
    });
  });
});

describe('masking', () => {
  it('detects IP literals but not host names', () => {
    expect(isIPv4Literal('203.0.113.5')).toBe(true);
    expect(isIPv4Literal('999.0.0.1')).toBe(false);
    expect(isIPv4Literal('stun.l.google.com')).toBe(false);
    expect(isIPv6Literal('2001:db8::1')).toBe(true);
    expect(isIPv6Literal('turn:host:3478')).toBe(false);
  });

  it('masks IPv4 and IPv6 addresses', () => {
    expect(maskIPv4('203.0.113.5')).toBe('203.0.113.x');
    expect(maskIPv6('2001:db8:85a3::8a2e:370:7334')).toBe('2001:db8::x');
    expect(maskIPv6('::1')).toBe('::x');
    expect(maskAddress('203.0.113.5')).toBe('203.0.113.x');
    expect(maskAddress('2001:db8::1')).toBe('2001:db8::x');
    expect(maskAddress('abc-123.local')).toBe('abc-123.local');
    expect(maskAddress('turn.example.com')).toBe('turn.example.com');
  });

  it('masks IP literals inside URLs without touching host names or parameters', () => {
    expect(maskUrl('turn:203.0.113.10:3478?transport=udp')).toBe('turn:203.0.113.x:3478?transport=udp');
    expect(maskUrl('turn:turn.example.com:3478?transport=tcp')).toBe('turn:turn.example.com:3478?transport=tcp');
    expect(maskUrl('turn:[2001:db8::1]:3478')).toBe('turn:[2001:db8::x]:3478');
  });

  it('masks IP literals in free text', () => {
    expect(maskText('failed to reach 198.51.100.20:3478 from 192.168.1.4')).toBe(
      'failed to reach 198.51.100.x:3478 from 192.168.1.x',
    );
    expect(maskText('lookup error for stun.l.google.com:19302')).toBe('lookup error for stun.l.google.com:19302');
  });
});
