import LZString from 'lz-string';
import type {
  CandidateErrorRecord,
  CapabilitiesResult,
  EnvironmentInfo,
  IceResult,
  Locale,
  LoopbackResult,
  MediaProbeResult,
  NatResult,
  ReportDocument,
  RunDocument,
  TurnProbeResult,
} from '../normalize/types';
import { buildReportFromRun, SCHEMA_VERSION } from './build';
import { maskText, maskUrl } from './mask';

/**
 * Fragment format version.
 * - v=1 stored a finished report (kept readable for links shared earlier).
 * - v=2 stored only the collected run parameters in a compact tuple form.
 * - v=3 adds the TURN relay traffic test result to each TURN probe slot.
 * In every version the share page recomputes the findings with the
 * deterministic rules (or reuses the stored report for v=1).
 */
export const SHARE_VERSION = 3;

/**
 * Size budget for the `v=2&d=…` fragment, in characters. Typical runs (STUN +
 * three TURN transports + device check) encode to roughly 600 characters;
 * 1000 leaves headroom for extra TURN servers while still flagging outliers.
 */
export const SHARE_BUDGET_CHARS = 1000;

export type ShareDecodeFailureReason = 'empty' | 'unsupported-version' | 'damaged';

export type DecodeResult =
  | { ok: true; report: ReportDocument; /** Second report carried by a compare link, if any. */ peer?: ReportDocument }
  | { ok: false; reason: ShareDecodeFailureReason };

/** Separator that appends a peer's share payload to a base share payload. */
const PEER_SEPARATOR = '&peer=';

export interface ShareEncoding {
  /** Fragment without the leading `#`, e.g. `v=2&d=BYUw…`. */
  hash: string;
  length: number;
  withinBudget: boolean;
}

/* ------------------------------------------------------------------ */
/* Compact wire format (what actually travels in the URL)              */
/* ------------------------------------------------------------------ */

/** 0 = false, 1 = true. */
type Flag = 0 | 1;
type ProbeState = MediaProbeResult['state'];

/** `[state, inputCount, error]` */
type ProbeWire = [state: ProbeState, inputCount: number | null, error: string | null];

/** `[ok, rttMs, messages, bytes, throughputMbps, localCandidate, remoteCandidate, protocol, error, timedOut, timeoutMs, durationMs]` */
type RelayWire = [
  ok: Flag,
  rttMs: number | null,
  messages: number,
  bytes: number,
  throughputMbps: number | null,
  localCandidateType: string | null,
  remoteCandidateType: string | null,
  protocol: string | null,
  error: string | null,
  timedOut: Flag,
  timeoutMs: number,
  durationMs: number,
];

/** `[transport, urls, relayCount, completed, timedOut, timeoutMs, durationMs, fatalError, errors, relay]` */
type TurnWire = [
  transport: TurnProbeResult['transport'],
  urls: string[],
  relayCount: number,
  completed: Flag,
  timedOut: Flag,
  timeoutMs: number,
  durationMs: number,
  fatalError: string | null,
  errors: Array<[errorCode: number | null, errorText: string | null]>,
  relay: RelayWire | null,
];

/**
 * Positional encoding of the run parameters a report depends on. Its layout is
 * documented in `docs/report-schema.md`; decoding validates every slot.
 *
 * Dropped on purpose: raw candidate addresses and ports, STUN mapped
 * addresses/ports, TURN usernames/credentials and per-rule derived text.
 */
export type SharedParams = [
  generatedAt: string,
  locale: Locale,
  aborted: Flag,
  inputs: [stun: string[], turn: Array<[urls: string[], credential: Flag]>],
  environment: [
    browser: string,
    platform: string,
    secureContext: Flag,
    hasRTCPeerConnection: Flag,
    hasWebRTCDataChannel: Flag,
    hasGetUserMedia: Flag,
  ],
  ice: [
    timeoutMs: number,
    durationMs: number,
    completed: Flag,
    timedOut: Flag,
    host: number,
    srflx: number,
    prflx: number,
    relay: number,
    mdnsHostCandidates: number,
    serverCount: number,
  ] | null,
  nat: [
    timeoutMs: number,
    durationMs: number,
    completed: Flag,
    timedOut: Flag,
    observationCount: number,
    comparable: Flag,
    suspectedSymmetric: Flag | null,
    distinctMappedPorts: number[],
  ] | null,
  turn: TurnWire[],
  loopback: [
    ok: Flag,
    rttMs: number | null,
    messages: number,
    bytes: number,
    throughputMbps: number | null,
    error: string | null,
    durationMs: number,
  ] | null,
  capabilities: [video: string[], audio: string[]] | null,
  media: [requested: Flag, audio: ProbeWire, video: ProbeWire] | null,
];

function flag(value: boolean): Flag {
  return value ? 1 : 0;
}

function probeToWire(probe: MediaProbeResult): ProbeWire {
  return [probe.state, probe.inputCount, probe.error === null ? null : maskText(probe.error)];
}

function probeFromWire(probe: ProbeWire): MediaProbeResult {
  return { state: probe[0], inputCount: probe[1], error: probe[2] };
}

/**
 * Projects a run document onto the parameters a report needs. URLs and
 * free-text errors are masked before they are stored.
 */
export function toSharedParams(run: RunDocument, generatedAt: string): SharedParams {
  const env = run.environment;
  return [
    generatedAt,
    run.locale === 'zh' ? 'zh' : 'en',
    flag(run.aborted),
    [
      run.inputs.stun.map(maskUrl),
      run.inputs.turn.map((entry) => [entry.urls.map(maskUrl), flag(Boolean(entry.username || entry.credential))]),
    ],
    [
      env.browser,
      env.platform,
      flag(env.secureContext),
      flag(env.hasRTCPeerConnection),
      flag(env.hasWebRTCDataChannel),
      flag(env.hasGetUserMedia),
    ],
    run.ice
      ? [
          run.ice.timeoutMs,
          run.ice.durationMs,
          flag(run.ice.completed),
          flag(run.ice.timedOut),
          run.ice.counts.host,
          run.ice.counts.srflx,
          run.ice.counts.prflx,
          run.ice.counts.relay,
          run.ice.mdnsHostCandidates,
          run.ice.serverCount,
        ]
      : null,
    run.nat
      ? [
          run.nat.timeoutMs,
          run.nat.durationMs,
          flag(run.nat.completed),
          flag(run.nat.timedOut),
          run.nat.observations.length,
          flag(run.nat.comparable),
          run.nat.suspectedSymmetric === null ? null : flag(run.nat.suspectedSymmetric),
          [...run.nat.distinctMappedPorts],
        ]
      : null,
    run.turn.map((probe): TurnWire => [
      probe.transport,
      probe.urls.map(maskUrl),
      probe.relayCount,
      flag(probe.completed),
      flag(probe.timedOut),
      probe.timeoutMs,
      probe.durationMs,
      probe.fatalError === null ? null : maskText(probe.fatalError),
      probe.errors.map((error) => [
        error.errorCode,
        error.errorText === null ? null : maskText(error.errorText),
      ]),
      probe.relay
        ? [
            flag(probe.relay.ok),
            probe.relay.rttMs,
            probe.relay.messages,
            probe.relay.bytes,
            probe.relay.throughputMbps,
            probe.relay.localCandidateType,
            probe.relay.remoteCandidateType,
            probe.relay.protocol,
            probe.relay.error === null ? null : maskText(probe.relay.error),
            flag(probe.relay.timedOut),
            probe.relay.timeoutMs,
            probe.relay.durationMs,
          ]
        : null,
    ]),
    run.loopback
      ? [
          flag(run.loopback.ok),
          run.loopback.rttMs,
          run.loopback.messages,
          run.loopback.bytes,
          run.loopback.throughputMbps,
          run.loopback.error === null ? null : maskText(run.loopback.error),
          run.loopback.durationMs,
        ]
      : null,
    run.capabilities ? [[...run.capabilities.video], [...run.capabilities.audio]] : null,
    run.media ? [flag(run.media.requested), probeToWire(run.media.audio), probeToWire(run.media.video)] : null,
  ];
}

/** Placeholder credential so the rebuilt report still marks credentials as masked. */
const MASKED_CREDENTIAL = 'masked';

/**
 * Rebuilds a run document from shared parameters. Fields that are not
 * transmitted (candidate lists, STUN mappings, TURN credentials) are restored
 * as empty placeholders; no rule reads them, because rules only use the counts
 * and verdicts carried in the parameter set.
 */
export function fromSharedParams(params: SharedParams): RunDocument {
  const [generatedAt, locale, aborted, inputs, env, ice, nat, turn, loopback, capabilities, media] = params;
  return {
    schemaVersion: SCHEMA_VERSION,
    startedAt: generatedAt,
    locale: locale === 'zh' ? 'zh' : 'en',
    aborted: aborted === 1,
    inputs: {
      stun: [...inputs[0]],
      turn: inputs[1].map(([urls, credential]) => ({
        urls: [...urls],
        ...(credential === 1 ? { credential: MASKED_CREDENTIAL } : {}),
      })),
    },
    environment: {
      browser: env[0],
      platform: env[1],
      secureContext: env[2] === 1,
      hasRTCPeerConnection: env[3] === 1,
      hasWebRTCDataChannel: env[4] === 1,
      hasGetUserMedia: env[5] === 1,
    },
    ice: ice
      ? {
          timeoutMs: ice[0],
          durationMs: ice[1],
          completed: ice[2] === 1,
          timedOut: ice[3] === 1,
          counts: { host: ice[4], srflx: ice[5], prflx: ice[6], relay: ice[7] },
          mdnsHostCandidates: ice[8],
          serverCount: ice[9],
          candidates: [],
          errors: [],
        }
      : null,
    nat: nat
      ? {
          timeoutMs: nat[0],
          durationMs: nat[1],
          completed: nat[2] === 1,
          timedOut: nat[3] === 1,
          observations: Array.from({ length: nat[4] }, () => ({
            url: null,
            localPort: null,
            mappedAddress: null,
            mappedPort: null,
          })),
          comparable: nat[5] === 1,
          suspectedSymmetric: nat[6] === null ? null : nat[6] === 1,
          distinctMappedPorts: [...nat[7]],
        }
      : null,
    turn: turn.map((probe) => ({
      transport: probe[0],
      urls: [...probe[1]],
      relayCount: probe[2],
      completed: probe[3] === 1,
      timedOut: probe[4] === 1,
      timeoutMs: probe[5],
      durationMs: probe[6],
      fatalError: probe[7],
      errors: probe[8].map(
        ([errorCode, errorText]): CandidateErrorRecord => ({
          url: null,
          errorCode,
          errorText,
          address: null,
          port: null,
        }),
      ),
      relay: probe[9]
        ? {
            ok: probe[9][0] === 1,
            rttMs: probe[9][1],
            messages: probe[9][2],
            bytes: probe[9][3],
            throughputMbps: probe[9][4],
            localCandidateType: probe[9][5],
            remoteCandidateType: probe[9][6],
            protocol: probe[9][7],
            error: probe[9][8],
            timedOut: probe[9][9] === 1,
            timeoutMs: probe[9][10],
            durationMs: probe[9][11],
          }
        : null,
    })),
    loopback: loopback
      ? {
          ok: loopback[0] === 1,
          rttMs: loopback[1],
          messages: loopback[2],
          bytes: loopback[3],
          throughputMbps: loopback[4],
          error: loopback[5],
          durationMs: loopback[6],
        }
      : null,
    capabilities: capabilities ? { video: [...capabilities[0]], audio: [...capabilities[1]] } : null,
    media: media
      ? {
          requested: media[0] === 1,
          audio: probeFromWire(media[1]),
          video: probeFromWire(media[2]),
        }
      : null,
  };
}

/** Recomputes a report from shared parameters. Deterministic, no AI involved. */
export function rebuildReport(params: SharedParams): ReportDocument {
  return buildReportFromRun(fromSharedParams(params), params[0]);
}

/* ------------------------------------------------------------------ */
/* Encoding / decoding                                                 */
/* ------------------------------------------------------------------ */

/** Encodes run parameters into the `v=2&d=…` URL fragment payload. */
export function encodeShare(run: RunDocument, generatedAt: string): string {
  const payload = LZString.compressToEncodedURIComponent(JSON.stringify(toSharedParams(run, generatedAt)));
  return `v=${SHARE_VERSION}&d=${payload}`;
}

/** Encodes run parameters and reports whether the link fits the size budget. */
export function encodeShareWithinBudget(
  run: RunDocument,
  generatedAt: string,
  budget: number = SHARE_BUDGET_CHARS,
): ShareEncoding {
  const hash = encodeShare(run, generatedAt);
  return { hash, length: hash.length, withinBudget: hash.length <= budget };
}

/** Share payload (`v=…&d=…`, with or without `#`) of the peer in a compare link. */
export function peerHashOf(fragment: string): string | null {
  const raw = fragment.replace(/^#/, '');
  const at = raw.indexOf(PEER_SEPARATOR);
  return at >= 0 ? raw.slice(at + PEER_SEPARATOR.length) : null;
}

/** Share payload of the base report: a compare link with the `&peer=` part removed. */
export function stripPeerHash(fragment: string): string {
  const raw = fragment.replace(/^#/, '');
  const at = raw.indexOf(PEER_SEPARATOR);
  return at >= 0 ? raw.slice(0, at) : raw;
}

/** Builds the fragment of a compare link: base payload followed by the peer payload. */
export function compareShareHash(baseHash: string, peerHash: string): string {
  return `${stripPeerHash(baseHash)}${PEER_SEPARATOR}${peerHash.replace(/^#/, '')}`;
}

/**
 * Decodes a share link. Parameter links (v=2, v=3) are recomputed from their
 * parameters, so passing `viewerLocale` produces the same findings in the
 * reader's language instead of the sender's. Legacy v=1 links already store
 * finished finding text and are returned as stored.
 *
 * A compare link (`#v=3&d=…&peer=v=3&d=…`) decodes its base report and, when
 * the peer payload is a valid share link, attaches it as `peer`.
 */
export function decodeShare(fragment: string, viewerLocale?: Locale): DecodeResult {
  const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (!raw) return { ok: false, reason: 'empty' };

  const peerAt = raw.indexOf(PEER_SEPARATOR);
  if (peerAt < 0) return decodeSingle(raw, viewerLocale);

  const base = decodeSingle(raw.slice(0, peerAt), viewerLocale);
  if (!base.ok) return base;
  const peerRaw = raw.slice(peerAt + PEER_SEPARATOR.length);
  // Only one peer level: nested compare links are ignored, not recursed into.
  if (!/^v=\d+&d=[A-Za-z0-9+\-$]+$/.test(peerRaw)) return base;
  const peer = decodeSingle(peerRaw, viewerLocale);
  return peer.ok ? { ...base, peer: peer.report } : base;
}

function decodeSingle(raw: string, viewerLocale?: Locale): DecodeResult {
  if (!raw) return { ok: false, reason: 'empty' };

  // The lz-string URI-safe alphabet contains "+", which URLSearchParams would
  // turn into a space, so the fragment is parsed without form decoding.
  const match = /^v=(\d+)&d=([A-Za-z0-9+\-$]+)$/.exec(raw);
  if (!match) return { ok: false, reason: 'damaged' };

  const version = Number(match[1]);
  if (version > SHARE_VERSION) return { ok: false, reason: 'unsupported-version' };
  if (version < 1) return { ok: false, reason: 'damaged' };

  let json: string | null = null;
  try {
    json = LZString.decompressFromEncodedURIComponent(match[2]!);
  } catch {
    json = null;
  }
  if (!json) return { ok: false, reason: 'damaged' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'damaged' };
  }

  // Legacy links (v=1) stored the finished report itself.
  if (version === 1) {
    if (!isReportDocument(parsed)) return { ok: false, reason: 'damaged' };
    return {
      ok: true,
      report: { ...parsed, locale: parsed.locale === 'zh' ? 'zh' : 'en' },
    };
  }

  // v=2 links predate the TURN relay result slot; upgrade them by appending
  // `relay: null` to each TURN probe, which reproduces their original findings.
  if (version === 2) {
    if (!isValidSharedParams(parsed, 9)) return { ok: false, reason: 'damaged' };
    const params = (parsed as unknown[]).slice();
    params[7] = (params[7] as unknown[]).map((probe) => [...(probe as unknown[]), null]);
    if (viewerLocale) params[1] = viewerLocale;
    return { ok: true, report: rebuildReport(params as SharedParams) };
  }

  if (!isSharedParams(parsed)) return { ok: false, reason: 'damaged' };
  if (!viewerLocale) return { ok: true, report: rebuildReport(parsed) };
  const params: SharedParams = [...parsed] as SharedParams;
  params[1] = viewerLocale;
  return { ok: true, report: rebuildReport(params) };
}

/* ------------------------------------------------------------------ */
/* Structural guards                                                   */
/* ------------------------------------------------------------------ */

function isFlag(value: unknown): value is Flag {
  return value === 0 || value === 1;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableFiniteNumber(value: unknown): boolean {
  return value === null || isFiniteNumber(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

const PROBE_STATES: ReadonlySet<string> = new Set(['granted', 'denied', 'not-found', 'error']);

function isProbeWire(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 3) return false;
  return (
    typeof value[0] === 'string' &&
    PROBE_STATES.has(value[0]) &&
    isNullableFiniteNumber(value[1]) &&
    isNullableString(value[2])
  );
}

/** Structural guard for the current shared parameter payload (v=3). */
export function isSharedParams(value: unknown): value is SharedParams {
  return isValidSharedParams(value, 10);
}

/** Validates the shared parameter tuple; `probeSlots` is 9 for v=2 and 10 for v=3. */
function isValidSharedParams(value: unknown, probeSlots: 9 | 10): boolean {
  if (!Array.isArray(value) || value.length !== 11) return false;
  const [generatedAt, locale, aborted, inputs, environment, ice, nat, turn, loopback, capabilities, media] = value;

  if (typeof generatedAt !== 'string') return false;
  if (locale !== 'en' && locale !== 'zh') return false;
  if (!isFlag(aborted)) return false;

  if (!Array.isArray(inputs) || inputs.length !== 2) return false;
  if (!isStringArray(inputs[0]) || !Array.isArray(inputs[1])) return false;
  for (const entry of inputs[1]) {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    if (!isStringArray(entry[0]) || !isFlag(entry[1])) return false;
  }

  if (!Array.isArray(environment) || environment.length !== 6) return false;
  if (typeof environment[0] !== 'string' || typeof environment[1] !== 'string') return false;
  if (!environment.slice(2).every(isFlag)) return false;

  if (ice !== null) {
    if (!Array.isArray(ice) || ice.length !== 10) return false;
    if (!isFiniteNumber(ice[0]) || !isFiniteNumber(ice[1]) || !isFlag(ice[2]) || !isFlag(ice[3])) return false;
    if (!ice.slice(4).every(isFiniteNumber)) return false;
  }

  if (nat !== null) {
    if (!Array.isArray(nat) || nat.length !== 8) return false;
    if (!isFiniteNumber(nat[0]) || !isFiniteNumber(nat[1]) || !isFlag(nat[2]) || !isFlag(nat[3])) return false;
    if (!isFiniteNumber(nat[4]) || nat[4] < 0 || nat[4] > 64) return false;
    if (!isFlag(nat[5])) return false;
    if (nat[6] !== null && !isFlag(nat[6])) return false;
    if (!Array.isArray(nat[7]) || !nat[7].every(isFiniteNumber)) return false;
  }

  if (!Array.isArray(turn)) return false;
  for (const probe of turn) {
    if (!Array.isArray(probe) || probe.length !== probeSlots) return false;
    const [transport, urls, relayCount, completed, timedOut, timeoutMs, durationMs, fatalError, errors] = probe;
    if (transport !== 'udp' && transport !== 'tcp' && transport !== 'tls') return false;
    if (!isStringArray(urls) || !isFiniteNumber(relayCount)) return false;
    if (!isFlag(completed) || !isFlag(timedOut)) return false;
    if (!isFiniteNumber(timeoutMs) || !isFiniteNumber(durationMs)) return false;
    if (!isNullableString(fatalError) || !Array.isArray(errors)) return false;
    for (const error of errors) {
      if (!Array.isArray(error) || error.length !== 2) return false;
      if (!isNullableFiniteNumber(error[0]) || !isNullableString(error[1])) return false;
    }
    if (probeSlots === 10) {
      const relay: unknown = probe[9];
      if (relay !== null) {
        if (!Array.isArray(relay) || relay.length !== 12) return false;
        if (!isFlag(relay[0]) || !isNullableFiniteNumber(relay[1])) return false;
        if (!isFiniteNumber(relay[2]) || !isFiniteNumber(relay[3]) || !isNullableFiniteNumber(relay[4])) return false;
        if (!isNullableString(relay[5]) || !isNullableString(relay[6]) || !isNullableString(relay[7])) return false;
        if (!isNullableString(relay[8]) || !isFlag(relay[9])) return false;
        if (!isFiniteNumber(relay[10]) || !isFiniteNumber(relay[11])) return false;
      }
    }
  }

  if (loopback !== null) {
    if (!Array.isArray(loopback) || loopback.length !== 7) return false;
    if (!isFlag(loopback[0]) || !isNullableFiniteNumber(loopback[1])) return false;
    if (!isFiniteNumber(loopback[2]) || !isFiniteNumber(loopback[3])) return false;
    if (!isNullableFiniteNumber(loopback[4]) || !isNullableString(loopback[5])) return false;
    if (!isFiniteNumber(loopback[6])) return false;
  }

  if (capabilities !== null) {
    if (!Array.isArray(capabilities) || capabilities.length !== 2) return false;
    if (!isStringArray(capabilities[0]) || !isStringArray(capabilities[1])) return false;
  }

  if (media !== null) {
    if (!Array.isArray(media) || media.length !== 3) return false;
    if (!isFlag(media[0]) || !isProbeWire(media[1]) || !isProbeWire(media[2])) return false;
  }

  return true;
}

const REPORT_GROUPS: ReadonlySet<string> = new Set(['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media']);
const REPORT_STATUSES: ReadonlySet<string> = new Set(['pass', 'warn', 'fail', 'info', 'skip']);

/** Structural guard for reports (used by legacy v=1 links and JSON import). */
export function isReportDocument(value: unknown): value is ReportDocument {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const report = value as Partial<ReportDocument>;
  if (report.schemaVersion !== SCHEMA_VERSION) return false;
  if (!report.generatedAt || typeof report.generatedAt !== 'string') return false;
  if (report.locale !== undefined && report.locale !== 'en' && report.locale !== 'zh') return false;
  if (!report.tool || typeof report.tool.name !== 'string' || typeof report.tool.version !== 'string') return false;
  if (
    !report.environment ||
    typeof report.environment.browser !== 'string' ||
    typeof report.environment.platform !== 'string'
  ) {
    return false;
  }
  if (report.environment.secureContext !== undefined && typeof report.environment.secureContext !== 'boolean') {
    return false;
  }
  if (!report.inputs || !isStringArray(report.inputs.stun) || !Array.isArray(report.inputs.turn)) return false;
  for (const entry of report.inputs.turn) {
    if (!entry || typeof entry !== 'object') return false;
    const turnEntry = entry as { urls?: unknown; credential?: unknown };
    if (typeof turnEntry.urls !== 'string') return false;
    if (turnEntry.credential !== undefined && turnEntry.credential !== 'masked' && turnEntry.credential !== 'absent') {
      return false;
    }
  }
  if (!Array.isArray(report.checks)) return false;
  if (!report.summary || typeof report.summary !== 'object') return false;
  for (const key of ['pass', 'warn', 'fail', 'info', 'skip'] as const) {
    const count = (report.summary as unknown as Record<string, unknown>)[key];
    if (count !== undefined && !isFiniteNumber(count)) return false;
  }

  const seen = new Set<string>();
  for (const check of report.checks) {
    if (!check || typeof check !== 'object') return false;
    const finding = check as unknown as Record<string, unknown>;
    if (typeof finding.id !== 'string' || !finding.id || seen.has(finding.id)) return false;
    seen.add(finding.id);
    if (typeof finding.group !== 'string' || !REPORT_GROUPS.has(finding.group)) return false;
    if (typeof finding.status !== 'string' || !REPORT_STATUSES.has(finding.status)) return false;
    if (typeof finding.title !== 'string' || typeof finding.conclusion !== 'string') return false;
    if (finding.advice !== null && typeof finding.advice !== 'string') return false;
    if (!finding.evidence || typeof finding.evidence !== 'object' || Array.isArray(finding.evidence)) return false;
    for (const item of Object.values(finding.evidence as Record<string, unknown>)) {
      const type = typeof item;
      if (item !== null && type !== 'string' && type !== 'number' && type !== 'boolean') return false;
      if (type === 'number' && !Number.isFinite(item)) return false;
    }
  }
  return true;
}
