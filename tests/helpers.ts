import type {
  CandidateRecord,
  IceResult,
  NatResult,
  RunDocument,
  TurnProbeResult,
} from '../src/lib/normalize/types';

export function makeCandidate(overrides: Partial<CandidateRecord> = {}): CandidateRecord {
  return {
    type: 'host',
    foundation: '1',
    protocol: 'udp',
    address: 'a1b2c3d4-0000.local',
    port: 50000,
    relatedAddress: null,
    relatedPort: null,
    url: null,
    urlTransport: null,
    component: 'rtp',
    priority: 2122260223,
    ...overrides,
  };
}

function countCandidates(candidates: CandidateRecord[]): IceResult['counts'] {
  const counts = { host: 0, srflx: 0, prflx: 0, relay: 0 };
  for (const candidate of candidates) counts[candidate.type] += 1;
  return counts;
}

export function makeIce(overrides: Partial<IceResult> = {}): IceResult {
  const candidates =
    overrides.candidates ??
    [
      makeCandidate(),
      makeCandidate({ foundation: '2', port: 50001 }),
      makeCandidate({
        type: 'srflx',
        address: '203.0.113.7',
        port: 40000,
        relatedAddress: '192.168.1.20',
        relatedPort: 50000,
        url: 'stun:stun.l.google.com:19302',
        urlTransport: 'udp',
      }),
    ];
  return {
    timeoutMs: 8000,
    durationMs: 1200,
    completed: true,
    timedOut: false,
    errors: [],
    serverCount: 2,
    ...overrides,
    candidates,
    counts: overrides.counts ?? countCandidates(candidates),
    mdnsHostCandidates:
      overrides.mdnsHostCandidates ??
      candidates.filter((c) => c.type === 'host' && c.address.toLowerCase().endsWith('.local')).length,
  };
}

export function makeNat(overrides: Partial<NatResult> = {}): NatResult {
  const observations = overrides.observations ?? [
    {
      url: 'stun:stun.l.google.com:19302',
      localPort: 50000,
      mappedAddress: '203.0.113.7',
      mappedPort: 40000,
    },
    {
      url: 'stun:stun.cloudflare.com:3478',
      localPort: 50000,
      mappedAddress: '203.0.113.7',
      mappedPort: 40000,
    },
  ];
  return {
    timeoutMs: 8000,
    durationMs: 900,
    completed: true,
    timedOut: false,
    comparable: true,
    suspectedSymmetric: false,
    distinctMappedPorts: [40000],
    ...overrides,
    observations,
  };
}

export function makeRelay(overrides: Partial<NonNullable<TurnProbeResult['relay']>> = {}): NonNullable<TurnProbeResult['relay']> {
  return {
    ok: true,
    rttMs: 24.5,
    messages: 10,
    bytes: 524288,
    throughputMbps: 18.2,
    localCandidateType: 'relay',
    remoteCandidateType: 'relay',
    protocol: 'udp',
    error: null,
    timedOut: false,
    timeoutMs: 12000,
    durationMs: 1800,
    ...overrides,
  };
}

export function makeProbe(overrides: Partial<TurnProbeResult> = {}): TurnProbeResult {
  return {
    transport: 'udp',
    urls: ['turn:turn.example.com:3478?transport=udp'],
    relayCount: 0,
    errors: [],
    completed: true,
    timedOut: false,
    timeoutMs: 10000,
    durationMs: 1500,
    fatalError: null,
    relay: null,
    ...overrides,
  };
}

export function makeRun(overrides: Partial<RunDocument> = {}): RunDocument {
  return {
    schemaVersion: 1,
    startedAt: '2026-12-31T12:00:00.000Z',
    locale: 'en',
    aborted: false,
    inputs: {
      stun: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'],
      turn: [],
    },
    environment: {
      browser: 'Chrome 140',
      platform: 'Windows',
      secureContext: true,
      hasRTCPeerConnection: true,
      hasWebRTCDataChannel: true,
      hasGetUserMedia: true,
    },
    ice: makeIce(),
    nat: makeNat(),
    turn: [],
    loopback: {
      ok: true,
      rttMs: 2.5,
      messages: 10,
      bytes: 524288,
      throughputMbps: 220.5,
      error: null,
      durationMs: 300,
    },
    capabilities: {
      video: ['video/vp8', 'video/vp9', 'video/h264', 'video/av1'],
      audio: ['audio/opus', 'audio/pcmu'],
    },
    media: null,
    ...overrides,
  };
}
