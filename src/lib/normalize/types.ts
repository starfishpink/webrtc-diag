/**
 * Core data types. Everything in `src/lib` is framework-agnostic and runs
 * without Vue or Astro; the UI only calls the pipeline and renders its output.
 */

export type CheckGroup = 'env' | 'ice' | 'nat' | 'turn' | 'loopback' | 'codec' | 'media';

/** UI and report language. Findings are generated in the language of the run. */
export type Locale = 'en' | 'zh';

export type FindingStatus = 'pass' | 'warn' | 'fail' | 'info' | 'skip';

export interface Finding {
  id: string;
  group: CheckGroup;
  status: FindingStatus;
  title: string;
  /** What was observed. One sentence. */
  conclusion: string;
  /** What to try next, or null when there is nothing to do. */
  advice: string | null;
  /** Primitive values only, keys stable per rule, safe to share. */
  evidence: Record<string, string | number | boolean | null>;
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

export interface TurnInput {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface RunInputs {
  stun: string[];
  turn: TurnInput[];
}

/* ------------------------------------------------------------------ */
/* Collected data (in memory only; raw addresses never leave the page) */
/* ------------------------------------------------------------------ */

export type IceCandidateType = 'host' | 'srflx' | 'prflx' | 'relay';

export interface CandidateRecord {
  type: IceCandidateType;
  foundation: string;
  protocol: string;
  /** Raw IP address or mDNS `.local` host name. */
  address: string;
  port: number;
  relatedAddress: string | null;
  relatedPort: number | null;
  /** Server URL that produced the candidate, when the browser exposes it. */
  url: string | null;
  /** `udp` / `tcp` taken from the candidate's server URL, when present. */
  urlTransport: string | null;
  /** `rtp` (component 1) or `rtcp` (component 2). */
  component: string | null;
  priority: number;
}

export interface CandidateErrorRecord {
  url: string | null;
  errorCode: number | null;
  errorText: string | null;
  address: string | null;
  port: number | null;
}

export interface IceResult {
  timeoutMs: number;
  durationMs: number;
  /** ICE gathering reached the `complete` state. */
  completed: boolean;
  /** The collector stopped at its timeout before gathering completed. */
  timedOut: boolean;
  candidates: CandidateRecord[];
  errors: CandidateErrorRecord[];
  counts: { host: number; srflx: number; prflx: number; relay: number };
  /** Host candidates whose address is a `.local` mDNS name. */
  mdnsHostCandidates: number;
  /** Number of servers passed to the peer connection (STUN + TURN). */
  serverCount: number;
}

export interface NatObservation {
  url: string | null;
  /** Local port of the socket that produced the mapping (srflx `relatedPort`). */
  localPort: number | null;
  mappedAddress: string | null;
  mappedPort: number | null;
}

export interface NatResult {
  timeoutMs: number;
  durationMs: number;
  completed: boolean;
  timedOut: boolean;
  observations: NatObservation[];
  /** True when at least one local port was mapped by two or more servers. */
  comparable: boolean;
  /** `true` when two mappings of the same local port used different ports. */
  suspectedSymmetric: boolean | null;
  distinctMappedPorts: number[];
}

export type TurnTransport = 'udp' | 'tcp' | 'tls';

/** Result of pushing DataChannel traffic through the TURN relay between two peer connections. */
export interface TurnRelayResult {
  ok: boolean;
  rttMs: number | null;
  messages: number;
  bytes: number;
  throughputMbps: number | null;
  /** Candidate type of the selected pair on the initiating peer (`relay` when relayed). */
  localCandidateType: string | null;
  remoteCandidateType: string | null;
  protocol: string | null;
  error: string | null;
  timedOut: boolean;
  timeoutMs: number;
  durationMs: number;
}

export interface TurnProbeResult {
  transport: TurnTransport;
  urls: string[];
  relayCount: number;
  errors: CandidateErrorRecord[];
  completed: boolean;
  timedOut: boolean;
  timeoutMs: number;
  durationMs: number;
  /** Set when the probe could not run at all (invalid URI, API error). */
  fatalError: string | null;
  /**
   * End-to-end relay traffic test, when a relay candidate was allocated and
   * the check was enabled. Null when the allocation failed or the check did
   * not run.
   */
  relay: TurnRelayResult | null;
}

export interface LoopbackResult {
  ok: boolean;
  /** Mean DataChannel round-trip time in milliseconds. */
  rttMs: number | null;
  messages: number;
  bytes: number;
  throughputMbps: number | null;
  error: string | null;
  durationMs: number;
}

export interface CapabilitiesResult {
  /** Lower-case MIME types, e.g. `video/vp8`, `audio/opus`. */
  video: string[];
  audio: string[];
}

export interface EnvironmentInfo {
  browser: string;
  platform: string;
  secureContext: boolean;
  hasRTCPeerConnection: boolean;
  hasWebRTCDataChannel: boolean;
  hasGetUserMedia: boolean;
}

export type MediaProbeState = 'granted' | 'denied' | 'not-found' | 'error';

/** Result of probing one capture kind (microphone or camera) on its own. */
export interface MediaProbeResult {
  state: MediaProbeState;
  /** Number of input devices of this kind listed once permission was granted. */
  inputCount: number | null;
  /** Raw browser error (`Name: message`) when `state` is `error`. */
  error: string | null;
}

export interface MediaResult {
  requested: boolean;
  audio: MediaProbeResult;
  video: MediaProbeResult;
}

/* ------------------------------------------------------------------ */
/* Run document                                                        */
/* ------------------------------------------------------------------ */

export interface RunDocument {
  schemaVersion: 1;
  startedAt: string;
  /** Language the findings are written in. */
  locale: Locale;
  /** True when the run stopped early because the signal was aborted. */
  aborted: boolean;
  inputs: RunInputs;
  environment: EnvironmentInfo;
  ice: IceResult | null;
  nat: NatResult | null;
  turn: TurnProbeResult[];
  loopback: LoopbackResult | null;
  capabilities: CapabilitiesResult | null;
  media: MediaResult | null;
}

/* ------------------------------------------------------------------ */
/* Report document (shareable)                                         */
/* ------------------------------------------------------------------ */

export interface ReportDocument {
  schemaVersion: 1;
  generatedAt: string;
  /** Language of the finding text stored in this report. */
  locale: Locale;
  tool: { name: string; version: string };
  environment: { browser: string; platform: string; secureContext: boolean };
  inputs: {
    stun: string[];
    turn: Array<{ urls: string; credential: 'masked' | 'absent' }>;
  };
  checks: Finding[];
  summary: { pass: number; warn: number; fail: number; info: number; skip: number };
}
