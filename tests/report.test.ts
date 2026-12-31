import { describe, expect, it } from 'vitest';
import LZString from 'lz-string';
import type { Finding } from '../src/lib/normalize/types';
import { buildReport, buildReportFromRun, TOOL_NAME } from '../src/lib/report/build';
import {
  compareShareHash,
  decodeShare,
  encodeShare,
  encodeShareWithinBudget,
  isReportDocument,
  isSharedParams,
  peerHashOf,
  SHARE_BUDGET_CHARS,
  SHARE_VERSION,
  stripPeerHash,
  toSharedParams,
} from '../src/lib/report/share';
import { makeProbe, makeRelay, makeRun } from './helpers';

const FIXED_TIME = '2026-12-31T12:00:00.000Z';

function realisticRun() {
  return makeRun({
    inputs: {
      stun: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'],
      turn: [
        {
          urls: [
            'turn:turn.example.com:3478?transport=udp',
            'turn:turn.example.com:3478?transport=tcp',
            'turns:turn.example.com:5349',
          ],
          username: 'user',
          credential: 'super-secret-credential',
        },
      ],
    },
    turn: [
      makeProbe({ transport: 'udp', relayCount: 1, relay: makeRelay() }),
      makeProbe({
        transport: 'tcp',
        urls: ['turn:turn.example.com:3478?transport=tcp'],
        errors: [
          {
            url: 'turn:turn.example.com:3478?transport=tcp',
            errorCode: 401,
            errorText: 'Unauthorized',
            address: null,
            port: null,
          },
        ],
      }),
      makeProbe({ transport: 'tls', urls: ['turns:turn.example.com:5349'], completed: false, timedOut: true }),
    ],
    media: {
      requested: true,
      audio: { state: 'granted', inputCount: 2, error: null },
      video: { state: 'granted', inputCount: 1, error: null },
    },
  });
}

function payloadOf(hash: string): unknown {
  const payload = hash.split('&d=')[1];
  expect(payload, `expected a payload in ${hash.slice(0, 40)}…`).toBeDefined();
  return JSON.parse(LZString.decompressFromEncodedURIComponent(payload!)!) as unknown;
}

function compress(value: unknown): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(value));
}

function legacyLink(report: unknown): string {
  const payload = LZString.compressToEncodedURIComponent(JSON.stringify(report));
  return `#v=1&d=${payload}`;
}

describe('buildReport', () => {
  it('redacts credentials and IP literals from inputs and evidence', () => {
    const run = makeRun({
      inputs: {
        stun: ['stun:203.0.113.10:3478'],
        turn: [
          {
            urls: ['turn:203.0.113.20:3478?transport=udp'],
            username: 'user-1',
            credential: 'super-secret-credential',
          },
        ],
      },
      turn: [
        makeProbe({
          urls: ['turn:203.0.113.20:3478?transport=udp'],
          errors: [
            {
              url: 'turn:203.0.113.20:3478?transport=udp',
              errorCode: 401,
              errorText: 'Unauthorized',
              address: '203.0.113.20',
              port: 3478,
            },
          ],
        }),
      ],
    });

    const report = buildReportFromRun(run, FIXED_TIME);
    expect(report.schemaVersion).toBe(1);
    expect(report.tool.name).toBe(TOOL_NAME);
    expect(report.generatedAt).toBe(FIXED_TIME);
    expect(report.inputs.stun).toEqual(['stun:203.0.113.x:3478']);
    expect(report.inputs.turn).toEqual([{ urls: 'turn:203.0.113.x:3478?transport=udp', credential: 'masked' }]);

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain('super-secret-credential');
    expect(serialized).not.toContain('user-1');
    expect(serialized).not.toContain('203.0.113.10');
    expect(serialized).not.toContain('203.0.113.20');
    expect(serialized).not.toContain('203.0.113.7');
    expect(serialized).not.toContain('192.168.');
  });

  it('marks credentials as absent when no username or credential was given', () => {
    const run = makeRun({
      inputs: { stun: [], turn: [{ urls: ['turn:turn.example.com:3478?transport=udp'] }] },
    });
    expect(buildReportFromRun(run, FIXED_TIME).inputs.turn).toEqual([
      { urls: 'turn:turn.example.com:3478?transport=udp', credential: 'absent' },
    ]);
  });

  it('summarises the findings it was given', () => {
    const checks: Finding[] = [
      { id: 'a', group: 'env', status: 'pass', title: 'A', conclusion: 'a', advice: null, evidence: {} },
      { id: 'b', group: 'env', status: 'fail', title: 'B', conclusion: 'b', advice: 'try', evidence: {} },
      { id: 'c', group: 'env', status: 'fail', title: 'C', conclusion: 'c', advice: 'try', evidence: {} },
      { id: 'd', group: 'env', status: 'info', title: 'D', conclusion: 'd', advice: null, evidence: {} },
    ];
    const report = buildReport(makeRun(), checks, FIXED_TIME);
    expect(report.summary).toEqual({ pass: 1, warn: 0, fail: 2, info: 1, skip: 0 });
  });
});

describe('share encoding (parameters only)', () => {
  it('round-trips a typical run: the link carries parameters, not findings', () => {
    const run = makeRun();
    const report = buildReportFromRun(run, FIXED_TIME);
    const hash = encodeShare(run, FIXED_TIME);
    expect(hash.startsWith(`v=${SHARE_VERSION}&d=`)).toBe(true);

    const payload = payloadOf(hash);
    expect(Array.isArray(payload)).toBe(true);
    expect(isSharedParams(payload)).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('"checks"');
    expect(JSON.stringify(payload)).not.toContain('conclusion');

    expect(decodeShare(`#${hash}`)).toEqual({ ok: true, report });
  });

  it('keeps a realistic run inside the budget and far shorter than a v=1 report link', () => {
    const run = realisticRun();
    const report = buildReportFromRun(run, FIXED_TIME);
    expect(report.summary.fail).toBeGreaterThanOrEqual(2);

    const encoding = encodeShareWithinBudget(run, FIXED_TIME);
    expect(encoding.withinBudget, `link length ${encoding.length}`).toBe(true);
    expect(encoding.length).toBeLessThan(SHARE_BUDGET_CHARS);

    const legacy = `v=1&d=${LZString.compressToEncodedURIComponent(JSON.stringify(report))}`;
    expect(encoding.length).toBeLessThan(legacy.length / 4);

    expect(decodeShare(`#${encoding.hash}`)).toEqual({ ok: true, report });
    expect(SHARE_BUDGET_CHARS).toBe(1000);
  });

  it('never carries credentials, raw addresses or STUN mappings in the link', () => {
    const run = makeRun({
      inputs: {
        stun: ['stun:203.0.113.10:3478', 'stun:stun.example.com:3478'],
        turn: [
          {
            urls: ['turn:203.0.113.20:3478?transport=udp'],
            username: 'user-1',
            credential: 'super-secret-credential',
          },
        ],
      },
      turn: [
        makeProbe({
          urls: ['turn:203.0.113.20:3478?transport=udp'],
          errors: [
            {
              url: 'turn:203.0.113.20:3478?transport=udp',
              errorCode: 401,
              errorText: 'Unauthorized for 198.51.100.9',
              address: '203.0.113.20',
              port: 3478,
            },
          ],
        }),
      ],
    });

    const hash = encodeShare(run, FIXED_TIME);
    const json = JSON.stringify(payloadOf(hash));
    expect(json).not.toContain('super-secret-credential');
    expect(json).not.toContain('user-1');
    expect(json).not.toContain('203.0.113.10');
    expect(json).not.toContain('203.0.113.20');
    expect(json).not.toContain('198.51.100.9');
    expect(json).not.toContain('192.168.');
    expect(json).not.toContain('mappedAddress');

    const decoded = decodeShare(`#${hash}`);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.report.inputs.stun).toEqual(['stun:203.0.113.x:3478', 'stun:stun.example.com:3478']);
      expect(decoded.report.inputs.turn).toEqual([
        { urls: 'turn:203.0.113.x:3478?transport=udp', credential: 'masked' },
      ]);
      expect(JSON.stringify(decoded.report)).not.toContain('203.0.113.10');
      expect(JSON.stringify(decoded.report)).not.toContain('203.0.113.20');
    }
  });

  it('flags links over the budget without altering the payload', () => {
    const run = realisticRun();
    const encoding = encodeShareWithinBudget(run, FIXED_TIME, 50);
    expect(encoding.withinBudget).toBe(false);
    expect(decodeShare(`#${encoding.hash}`)).toEqual({ ok: true, report: buildReportFromRun(run, FIXED_TIME) });
  });

  it('keeps "+" characters intact (no form-style decoding)', () => {
    const run = makeRun();
    const hash = encodeShare(run, FIXED_TIME);
    expect(decodeShare(`#${hash}`)).toEqual({ ok: true, report: buildReportFromRun(run, FIXED_TIME) });
  });

  it('reports an empty fragment', () => {
    expect(decodeShare('')).toEqual({ ok: false, reason: 'empty' });
    expect(decodeShare('#')).toEqual({ ok: false, reason: 'empty' });
  });

  it('reports a damaged fragment', () => {
    expect(decodeShare('#v=2&d=@@@not-base64@@@')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeShare('#v=2')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeShare('#hello')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeShare('#v=2&d=AAAA')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeShare('#v=1&d=AAAA')).toEqual({ ok: false, reason: 'damaged' });
  });

  it('reports a newer format version instead of failing to parse', () => {
    const payload = compress(toSharedParams(makeRun(), FIXED_TIME));
    expect(decodeShare(`#v=${SHARE_VERSION + 1}&d=${payload}`)).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
  });

  it('rejects a payload that decompresses to an unexpected shape', () => {
    const payload = compress({ schemaVersion: 1, hello: 'world' });
    expect(decodeShare(`#v=${SHARE_VERSION}&d=${payload}`)).toEqual({ ok: false, reason: 'damaged' });
  });

  it('round-trips the TURN relay traffic test result', () => {
    const run = realisticRun();
    const report = buildReportFromRun(run, FIXED_TIME);
    const relayFinding = report.checks.find((check) => check.id === 'turn.relay-e2e-ok.udp');
    expect(relayFinding?.status).toBe('pass');
    expect(relayFinding?.evidence.rttMs).toBe(24.5);

    const decoded = decodeShare(`#${encodeShare(run, FIXED_TIME)}`);
    expect(decoded).toEqual({ ok: true, report });
  });

  it('rejects malformed shared parameters instead of throwing', () => {
    const params = toSharedParams(realisticRun(), FIXED_TIME);
    const turnProbe = (params[7] as unknown[])[0] as unknown[];
    const badRelay = [...turnProbe.slice(0, 9), ['yes', 1, 2]];
    const cases: unknown[][] = [
      params.map((slot, index) => (index === 5 ? [1, 2, 3] : slot)),
      params.map((slot, index) => (index === 1 ? 'fr' : slot)),
      params.map((slot, index) => (index === 10 ? [1, ['granted'], ['granted', 1, null]] : slot)),
      params.map((slot, index) => (index === 3 ? [['stun:x'], [['turn:x', 1]]] : slot)),
      params.map((slot, index) => (index === 7 ? [turnProbe.slice(0, 9)] : slot)),
      params.map((slot, index) => (index === 7 ? [badRelay] : slot)),
    ];
    for (const bad of cases) {
      expect(isSharedParams(bad)).toBe(false);
      expect(decodeShare(`#v=${SHARE_VERSION}&d=${compress(bad)}`)).toEqual({ ok: false, reason: 'damaged' });
    }
  });

  it('still decodes v=2 links that predate the TURN relay test slot', () => {
    const run = realisticRun();
    const v3 = toSharedParams(run, FIXED_TIME);
    const v2 = v3.map((slot, index) =>
      index === 7 ? (slot as unknown[]).map((probe) => [...(probe as unknown[])].slice(0, 9)) : slot,
    );
    const payload = compress(v2);
    const legacyRun = {
      ...run,
      turn: run.turn.map((probe) => ({ ...probe, relay: null })),
    };
    expect(decodeShare(`#v=2&d=${payload}`)).toEqual({ ok: true, report: buildReportFromRun(legacyRun, FIXED_TIME) });
  });

  it('rejects a v=3-layout payload labelled as v=2', () => {
    const payload = compress(toSharedParams(realisticRun(), FIXED_TIME));
    expect(decodeShare(`#v=2&d=${payload}`)).toEqual({ ok: false, reason: 'damaged' });
  });

  it('validates exported reports for JSON import', () => {
    const report = buildReportFromRun(realisticRun(), FIXED_TIME);
    const exported: unknown = JSON.parse(JSON.stringify(report));
    expect(isReportDocument(exported)).toBe(true);

    const base = report as unknown as Record<string, unknown>;
    expect(isReportDocument({ ...base, schemaVersion: 2 })).toBe(false);
    expect(isReportDocument({ ...base, checks: [{ ...report.checks[0], status: 'bogus' }] })).toBe(false);
    expect(isReportDocument({ ...base, checks: [{ ...report.checks[0], group: 'other' }] })).toBe(false);
    expect(isReportDocument({ ...base, checks: [{ ...report.checks[0], evidence: { bad: { nested: true } } }] })).toBe(false);
    expect(isReportDocument({ ...base, checks: [report.checks[0], report.checks[0]] })).toBe(false);
    expect(isReportDocument({ ...base, inputs: { stun: [1], turn: [] } })).toBe(false);
    expect(isReportDocument('not a report')).toBe(false);
  });

  it('rejects a truncated payload', () => {
    const hash = encodeShare(makeRun(), FIXED_TIME);
    expect(decodeShare(hash.slice(0, -24))).toEqual({ ok: false, reason: 'damaged' });
  });

  it('still decodes legacy v=1 links that stored the finished report', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    expect(decodeShare(legacyLink(report))).toEqual({ ok: true, report });
  });

  it('rejects a legacy v=1 payload with an unexpected shape', () => {
    const payload = compress({ schemaVersion: 1, hello: 'world' });
    expect(decodeShare(`#v=1&d=${payload}`)).toEqual({ ok: false, reason: 'damaged' });
  });
});

describe('localised shared runs', () => {
  it('keeps a Chinese run localised and within budget', () => {
    const run = { ...realisticRun(), locale: 'zh' as const };
    const report = buildReportFromRun(run, FIXED_TIME);
    expect(report.locale).toBe('zh');
    expect(report.checks.every((check) => /[\u4e00-\u9fff]/.test(check.title))).toBe(true);

    const encoding = encodeShareWithinBudget(run, FIXED_TIME);
    expect(encoding.withinBudget, `Chinese link length ${encoding.length}`).toBe(true);
    expect(decodeShare(`#${encoding.hash}`)).toEqual({ ok: true, report });
  });

  it('defaults legacy reports decoded without a locale field to English', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const { locale: _omitted, ...legacy } = report;
    expect(decodeShare(legacyLink(legacy))).toEqual({ ok: true, report });
  });
});

describe('viewer language for shared runs', () => {
  it('recomputes a v=3 link in the viewer language while keeping every observation', () => {
    const run = realisticRun();
    const hash = encodeShare(run, FIXED_TIME);
    const english = decodeShare(`#${hash}`, 'en');
    const chinese = decodeShare(`#${hash}`, 'zh');
    expect(english.ok && chinese.ok).toBe(true);
    if (!english.ok || !chinese.ok) return;

    expect(english.report.locale).toBe('en');
    expect(chinese.report.locale).toBe('zh');
    expect(chinese.report).toEqual(buildReportFromRun({ ...run, locale: 'zh' }, FIXED_TIME));
    expect(chinese.report.checks.map((check) => check.id)).toEqual(english.report.checks.map((check) => check.id));
    expect(chinese.report.checks.map((check) => check.status)).toEqual(
      english.report.checks.map((check) => check.status),
    );
    expect(chinese.report.checks.map((check) => check.evidence)).toEqual(
      english.report.checks.map((check) => check.evidence),
    );
    expect(chinese.report.checks.every((check) => /[\u4e00-\u9fff]/.test(check.title))).toBe(true);
    expect(chinese.report.summary).toEqual(english.report.summary);
    expect(chinese.report.generatedAt).toBe(FIXED_TIME);
    expect(chinese.report.inputs).toEqual(english.report.inputs);
  });

  it('keeps the sender language when no viewer locale is passed', () => {
    const run = { ...realisticRun(), locale: 'zh' as const };
    const hash = encodeShare(run, FIXED_TIME);
    expect(decodeShare(`#${hash}`)).toEqual({ ok: true, report: buildReportFromRun(run, FIXED_TIME) });
    const english = decodeShare(`#${hash}`, 'en');
    expect(english.ok && english.report.locale === 'en').toBe(true);
  });

  it('recomputes v=2 links in the viewer language as well', () => {
    const run = realisticRun();
    const v3 = toSharedParams(run, FIXED_TIME);
    const v2 = v3.map((slot, index) =>
      index === 7 ? (slot as unknown[]).map((probe) => [...(probe as unknown[])].slice(0, 9)) : slot,
    );
    const legacyRun = { ...run, turn: run.turn.map((probe) => ({ ...probe, relay: null })) };
    const decoded = decodeShare(`#v=2&d=${compress(v2)}`, 'zh');
    expect(decoded).toEqual({ ok: true, report: buildReportFromRun({ ...legacyRun, locale: 'zh' }, FIXED_TIME) });
  });

  it('leaves legacy v=1 reports as stored, since they only contain finished text', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    expect(decodeShare(legacyLink(report), 'zh')).toEqual({ ok: true, report });
  });
});

describe('compare links (base payload + peer payload)', () => {
  const peerTime = '2026-12-31T12:05:00.000Z';

  it('builds and takes apart a compare payload', () => {
    expect(compareShareHash('#v=3&d=aaa', 'v=3&d=bbb')).toBe('v=3&d=aaa&peer=v=3&d=bbb');
    expect(compareShareHash('v=3&d=aaa&peer=v=3&d=old', '#v=3&d=bbb')).toBe('v=3&d=aaa&peer=v=3&d=bbb');
    expect(peerHashOf('#v=3&d=aaa&peer=v=3&d=bbb')).toBe('v=3&d=bbb');
    expect(peerHashOf('#v=3&d=aaa')).toBeNull();
    expect(stripPeerHash('#v=3&d=aaa&peer=v=3&d=bbb')).toBe('v=3&d=aaa');
    expect(stripPeerHash('v=3&d=aaa')).toBe('v=3&d=aaa');
  });

  it('decodes the base report and attaches the peer report', () => {
    const baseRun = makeRun();
    const peerRun = makeRun({ locale: 'zh' });
    const baseHash = encodeShare(baseRun, FIXED_TIME);
    const peerHash = encodeShare(peerRun, peerTime);
    const decoded = decodeShare(`#${compareShareHash(baseHash, peerHash)}`);
    expect(decoded).toEqual({
      ok: true,
      report: buildReportFromRun(baseRun, FIXED_TIME),
      peer: buildReportFromRun(peerRun, peerTime),
    });
  });

  it('recomputes both sides in the viewer language', () => {
    const baseRun = makeRun({ locale: 'zh' });
    const peerRun = realisticRun();
    const decoded = decodeShare(
      `#${compareShareHash(encodeShare(baseRun, FIXED_TIME), encodeShare(peerRun, peerTime))}`,
      'en',
    );
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.report).toEqual(buildReportFromRun({ ...baseRun, locale: 'en' }, FIXED_TIME));
    expect(decoded.peer).toEqual(buildReportFromRun({ ...peerRun, locale: 'en' }, peerTime));
  });

  it('still returns the base report when the peer payload is damaged or nested', () => {
    const baseRun = makeRun();
    const baseHash = encodeShare(baseRun, FIXED_TIME);
    const base = buildReportFromRun(baseRun, FIXED_TIME);
    for (const badPeer of ['v=3&d=@@@', 'v=99&d=xxx', 'v=3&d=abc&peer=v=3&d=def', 'nonsense', '']) {
      expect(decodeShare(`#${baseHash}&peer=${badPeer}`)).toEqual({ ok: true, report: base });
    }
  });

  it('returns the base failure reason when the base payload is broken', () => {
    const peerHash = encodeShare(makeRun(), FIXED_TIME);
    expect(decodeShare(`#v=99&d=abc&peer=${peerHash}`)).toEqual({ ok: false, reason: 'unsupported-version' });
    expect(decodeShare(`#not-a-link&peer=${peerHash}`)).toEqual({ ok: false, reason: 'damaged' });
  });
});
