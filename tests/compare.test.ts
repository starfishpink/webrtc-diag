import { describe, expect, it } from 'vitest';
import LZString from 'lz-string';
import { compareKey, compareReports } from '../src/lib/compare/compare';
import { parsePeerReport, shareHashOf } from '../src/lib/compare/import';
import { compareShareHash } from '../src/lib/report/share';
import type { Finding, ReportDocument } from '../src/lib/normalize/types';
import { buildReportFromRun } from '../src/lib/report/build';
import { encodeShare, SHARE_VERSION } from '../src/lib/report/share';
import { makeProbe, makeRelay, makeRun } from './helpers';

const FIXED_TIME = '2026-12-31T12:00:00.000Z';

function finding(partial: Partial<Finding> & Pick<Finding, 'id'>): Finding {
  return {
    group: 'env',
    status: 'pass',
    title: partial.id,
    conclusion: 'conclusion',
    advice: null,
    evidence: {},
    ...partial,
  };
}

function reportOf(checks: Finding[], overrides: Partial<ReportDocument> = {}): ReportDocument {
  const summary = { pass: 0, warn: 0, fail: 0, info: 0, skip: 0 };
  for (const check of checks) summary[check.status] += 1;
  return {
    schemaVersion: 1,
    generatedAt: FIXED_TIME,
    locale: 'en',
    tool: { name: 'webrtc-diag', version: '0.1.0' },
    environment: { browser: 'Chrome 140', platform: 'Windows', secureContext: true },
    inputs: { stun: ['stun:stun.l.google.com:19302'], turn: [] },
    checks,
    summary,
    ...overrides,
  };
}

describe('compareKey', () => {
  it('pairs TURN allocation outcomes per transport', () => {
    expect(compareKey('turn.relay-ok.udp')).toBe('turn.alloc.udp');
    expect(compareKey('turn.auth-401.udp')).toBe('turn.alloc.udp');
    expect(compareKey('turn.unreachable.tls')).toBe('turn.alloc.tls');
    expect(compareKey('turn.relay-e2e-ok.udp')).toBe('turn.relay-e2e.udp');
    expect(compareKey('turn.relay-e2e-fail.udp')).toBe('turn.relay-e2e.udp');
  });

  it('keeps every other finding id unchanged', () => {
    expect(compareKey('nat.symmetric-suspected')).toBe('nat.symmetric-suspected');
    expect(compareKey('media.audio')).toBe('media.audio');
    expect(compareKey('ice.srflx-ok')).toBe('ice.srflx-ok');
  });
});

describe('compareReports', () => {
  it('marks identical reports as entirely unchanged', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const comparison = compareReports(report, report);
    expect(comparison.differing).toBe(0);
    expect(comparison.summary.same).toBe(report.checks.length);
    expect(comparison.summary.worse).toBe(0);
    expect(comparison.summary.better).toBe(0);
    expect(comparison.environmentDiffers).toBe(false);
    expect(comparison.inputsDiffer).toBe(false);
    expect(comparison.rows).toHaveLength(report.checks.length);
  });

  it('detects a worse status and pairs TURN allocation outcomes in one row', () => {
    const a = reportOf([
      finding({ id: 'turn.relay-ok.udp', group: 'turn', status: 'pass', title: 'TURN allocation works over UDP' }),
    ]);
    const b = reportOf([
      finding({
        id: 'turn.unreachable.udp',
        group: 'turn',
        status: 'fail',
        title: 'No response from the TURN server over UDP',
        evidence: { transport: 'udp' },
      }),
    ]);
    const comparison = compareReports(a, b);
    expect(comparison.rows).toHaveLength(1);
    const row = comparison.rows[0]!;
    expect(row.key).toBe('turn.alloc.udp');
    expect(row.statusA).toBe('pass');
    expect(row.statusB).toBe('fail');
    expect(row.tone).toBe('worse');
    expect(row.a?.id).toBe('turn.relay-ok.udp');
    expect(row.b?.id).toBe('turn.unreachable.udp');
    expect(comparison.summary).toEqual({ worse: 1, better: 0, changed: 0, same: 0, onlyA: 0, onlyB: 0 });
    expect(comparison.differing).toBe(1);
  });

  it('pairs the TURN relay traffic test outcomes and flags improvements', () => {
    const a = reportOf([
      finding({
        id: 'turn.relay-e2e-fail.udp',
        group: 'turn',
        status: 'fail',
        title: 'TURN relay could not forward traffic over UDP',
        advice: 'check server',
      }),
      finding({ id: 'nat.symmetric-suspected', group: 'nat', status: 'warn', title: 'NAT looks symmetric' }),
    ]);
    const b = reportOf([
      finding({ id: 'turn.relay-e2e-ok.udp', group: 'turn', status: 'pass', title: 'TURN relay forwarded traffic over UDP' }),
      finding({ id: 'nat.consistent-mapping', group: 'nat', status: 'pass', title: 'NAT mapping looks consistent' }),
    ]);
    const comparison = compareReports(a, b);
    const relayRow = comparison.rows.find((row) => row.key === 'turn.relay-e2e.udp');
    expect(relayRow?.statusA).toBe('fail');
    expect(relayRow?.statusB).toBe('pass');
    expect(relayRow?.tone).toBe('better');
    // Different finding ids for a different NAT verdict are reported as one-sided rows.
    expect(comparison.rows.some((row) => row.tone === 'only-a')).toBe(true);
    expect(comparison.rows.some((row) => row.tone === 'only-b')).toBe(true);
  });

  it('reports evidence-only differences as changed', () => {
    const a = reportOf([
      finding({ id: 'turn.relay-e2e-ok.udp', group: 'turn', status: 'pass', evidence: { rttMs: 20, throughputMbps: 10 } }),
    ]);
    const b = reportOf([
      finding({ id: 'turn.relay-e2e-ok.udp', group: 'turn', status: 'pass', evidence: { rttMs: 45, throughputMbps: 10 } }),
    ]);
    const comparison = compareReports(a, b);
    expect(comparison.rows[0]?.tone).toBe('changed');
    expect(comparison.rows[0]?.evidence).toEqual([{ key: 'rttMs', a: 20, b: 45 }]);
    expect(comparison.summary.changed).toBe(1);
  });

  it('keeps group order and lists rows only present on one side', () => {
    const a = reportOf([
      finding({ id: 'env.secure-context', group: 'env' }),
      finding({ id: 'media.not-run', group: 'media', status: 'skip' }),
    ]);
    const b = reportOf([
      finding({ id: 'env.secure-context', group: 'env' }),
      finding({ id: 'media.audio', group: 'media', status: 'pass' }),
      finding({ id: 'media.video', group: 'media', status: 'warn' }),
    ]);
    const comparison = compareReports(a, b);
    expect(comparison.rows.map((row) => row.key)).toEqual(['env.secure-context', 'media.not-run', 'media.audio', 'media.video']);
    expect(comparison.summary.onlyA).toBe(1);
    expect(comparison.summary.onlyB).toBe(2);
    expect(comparison.summary.same).toBe(1);
  });

  it('reports environment and input differences and keeps metadata', () => {
    const a = reportOf([]);
    const b = reportOf([], {
      locale: 'zh',
      environment: { browser: 'Safari 18', platform: 'iOS', secureContext: true },
      inputs: { stun: ['stun:stun.cloudflare.com:3478'], turn: [{ urls: 'turn:turn.example.com:3478', credential: 'masked' }] },
    });
    const comparison = compareReports(a, b);
    expect(comparison.environmentDiffers).toBe(true);
    expect(comparison.inputsDiffer).toBe(true);
    expect(comparison.b.browser).toBe('Safari 18');
    expect(comparison.b.locale).toBe('zh');
    expect(comparison.b.turn).toEqual(['turn:turn.example.com:3478']);
  });

  it('splits space-joined TURN URLs into separate metadata entries', () => {
    const a = reportOf([]);
    const b = reportOf([], {
      inputs: {
        stun: [],
        turn: [
          {
            urls: 'turn:turn.example.com:3478?transport=udp turn:turn.example.com:3478?transport=tcp',
            credential: 'absent',
          },
        ],
      },
    });
    const comparison = compareReports(a, b);
    expect(comparison.b.turn).toEqual([
      'turn:turn.example.com:3478?transport=udp',
      'turn:turn.example.com:3478?transport=tcp',
    ]);
    expect(comparison.inputsDiffer).toBe(true);
  });

  it('compares realistic reports with TURN relay results', () => {
    const run = makeRun({
      inputs: {
        stun: ['stun:stun.l.google.com:19302'],
        turn: [{ urls: ['turn:turn.example.com:3478?transport=udp'], username: 'u', credential: 'p' }],
      },
      turn: [makeProbe({ relayCount: 1, relay: makeRelay() })],
    });
    const other = {
      ...run,
      turn: [makeProbe({ relayCount: 1, relay: makeRelay({ ok: false, rttMs: null, throughputMbps: null, error: 'timeout', timedOut: true }) })],
    };
    const a = buildReportFromRun(run, FIXED_TIME);
    const b = buildReportFromRun(other, FIXED_TIME);
    const comparison = compareReports(a, b);
    const relayRow = comparison.rows.find((row) => row.key === 'turn.relay-e2e.udp');
    expect(relayRow?.tone).toBe('worse');
    expect(relayRow?.evidence.map((change) => change.key)).toContain('rttMs');
    expect(relayRow?.evidence.map((change) => change.key)).toContain('timedOut');
  });
});

describe('parsePeerReport', () => {
  it('imports a report exported with Download JSON', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const exported = JSON.stringify(report, null, 2);
    const result = parsePeerReport(exported);
    expect(result).toEqual({ ok: true, report, source: 'json' });
  });

  it('defaults an old exported report without a locale to English', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const { locale: _omitted, ...legacy } = report;
    const result = parsePeerReport(JSON.stringify(legacy));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.report.locale).toBe('en');
  });

  it('imports a share link with or without the leading hash', () => {
    const run = makeRun();
    const report = buildReportFromRun(run, FIXED_TIME);
    const hash = encodeShare(run, FIXED_TIME);
    expect(parsePeerReport(`https://starfishpink.github.io/webrtc-diag/report#${hash}`)).toEqual({
      ok: true,
      report,
      source: 'link',
    });
    expect(parsePeerReport(`#${hash}`)).toEqual({ ok: true, report, source: 'link' });
    expect(parsePeerReport(hash)).toEqual({ ok: true, report, source: 'link' });
  });

  it('rejects empty, malformed and unrelated input with a specific reason', () => {
    expect(parsePeerReport('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(parsePeerReport('{ "schemaVersion": 1, ')).toEqual({ ok: false, reason: 'invalid-json' });
    expect(parsePeerReport('{"schemaVersion":1,"hello":"world"}')).toEqual({ ok: false, reason: 'not-report' });
    expect(parsePeerReport('just some text')).toEqual({ ok: false, reason: 'not-report' });
    expect(parsePeerReport('#v=1&d=AAAA')).toEqual({ ok: false, reason: 'damaged-link' });
    expect(parsePeerReport(`${'https://example.com/report#v=99&d='}${LZString.compressToEncodedURIComponent('[]')}`)).toEqual({
      ok: false,
      reason: 'unsupported-link-version',
    });
  });

  it('accepts links from the current share version and rejects a newer one', () => {
    const hash = encodeShare(makeRun(), FIXED_TIME);
    expect(hash.startsWith(`v=${SHARE_VERSION}&d=`)).toBe(true);
    const newer = hash.replace(`v=${SHARE_VERSION}`, `v=${SHARE_VERSION + 1}`);
    expect(parsePeerReport(`#${newer}`)).toEqual({ ok: false, reason: 'unsupported-link-version' });
  });
});

describe('peer links in the viewer language', () => {
  it('recomputes an imported share link in the viewer language', () => {
    const run = makeRun();
    const hash = encodeShare(run, FIXED_TIME);
    const zh = parsePeerReport(`https://starfishpink.github.io/webrtc-diag/report#${hash}`, 'zh');
    expect(zh.ok).toBe(true);
    if (!zh.ok) return;
    expect(zh.source).toBe('link');
    expect(zh.report.locale).toBe('zh');
    expect(zh.report).toEqual(buildReportFromRun({ ...run, locale: 'zh' }, FIXED_TIME));
    expect(parsePeerReport(`#${hash}`)).toEqual({ ok: true, report: buildReportFromRun(run, FIXED_TIME), source: 'link' });
  });

  it('keeps the language of a JSON export even when a viewer locale is given', () => {
    const report = { ...buildReportFromRun(makeRun(), FIXED_TIME), locale: 'zh' as const };
    const result = parsePeerReport(JSON.stringify(report), 'en');
    expect(result).toEqual({ ok: true, report, source: 'json' });
  });

  it('accepts a compare link as a peer and imports its base report', () => {
    const baseRun = makeRun();
    const peerRun = { ...makeRun(), locale: 'zh' as const };
    const baseHash = encodeShare(baseRun, FIXED_TIME);
    const peerHash = encodeShare(peerRun, FIXED_TIME);
    const link = `#${compareShareHash(baseHash, peerHash)}`;
    expect(parsePeerReport(link)).toEqual({
      ok: true,
      report: buildReportFromRun(baseRun, FIXED_TIME),
      source: 'link',
    });
  });

  it('extracts the base share hash from links and rejects JSON or plain text', () => {
    const hash = encodeShare(makeRun(), FIXED_TIME);
    expect(shareHashOf(`https://starfishpink.github.io/webrtc-diag/report#${hash}`)).toBe(hash);
    expect(shareHashOf(`#${hash}`)).toBe(hash);
    expect(shareHashOf(hash)).toBe(hash);
    expect(shareHashOf(`https://x/report#${compareShareHash(hash, hash)}`)).toBe(hash);
    expect(shareHashOf('{"schemaVersion":1}')).toBeNull();
    expect(shareHashOf('just some text')).toBeNull();
    expect(shareHashOf('')).toBeNull();
  });
});
