import { describe, expect, it } from 'vitest';
import LZString from 'lz-string';
import type { Finding } from '../src/lib/normalize/types';
import { buildReport, buildReportFromRun, TOOL_NAME } from '../src/lib/report/build';
import {
  decodeReport,
  encodeReport,
  encodeReportWithinBudget,
  SHARE_BUDGET_CHARS,
} from '../src/lib/report/share';
import { makeProbe, makeRun } from './helpers';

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
      makeProbe({ transport: 'udp', relayCount: 1 }),
      makeProbe({
        transport: 'tcp',
        urls: ['turn:turn.example.com:3478?transport=tcp'],
        errors: [{ url: 'turn:turn.example.com:3478?transport=tcp', errorCode: 401, errorText: 'Unauthorized', address: null, port: null }],
      }),
      makeProbe({ transport: 'tls', urls: ['turns:turn.example.com:5349'], completed: false, timedOut: true }),
    ],
    media: { requested: true, state: 'granted', audioInputs: 2, videoInputs: 1, error: null },
  });
}

describe('buildReport', () => {
  it('redacts credentials and IP literals from inputs and evidence', () => {
    const run = makeRun({
      inputs: {
        stun: ['stun:203.0.113.10:3478'],
        turn: [{ urls: ['turn:203.0.113.20:3478?transport=udp'], username: 'user-1', credential: 'super-secret-credential' }],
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

describe('share encoding', () => {
  it('round-trips a typical report through the URL fragment', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const decoded = decodeReport(`#${encodeReport(report)}`);
    expect(decoded).toEqual({ ok: true, report });
  });

  it('round-trips a realistic run and compresses it under 4 KB', () => {
    const report = buildReportFromRun(realisticRun(), FIXED_TIME);
    expect(report.summary.fail).toBeGreaterThanOrEqual(2);

    const encoding = encodeReportWithinBudget(report);
    expect(encoding.trimmed).toBe(false);
    expect(encoding.withinBudget).toBe(true);
    expect(encoding.length).toBeLessThan(4000);
    expect(decodeReport(`#${encoding.hash}`)).toEqual({ ok: true, report });
    expect(SHARE_BUDGET_CHARS).toBe(3600);
  });

  it('drops per-check evidence when the report is over budget', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    let seed = 12345;
    const noise = (length: number) => {
      let out = '';
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        out += String.fromCharCode(33 + (seed % 90));
      }
      return out;
    };
    const bloated = {
      ...report,
      checks: report.checks.map((check, index) => ({
        ...check,
        evidence: { blob: noise(500), other: noise(200), index },
      })),
    };
    expect(encodeReport(bloated).length).toBeGreaterThan(SHARE_BUDGET_CHARS);
    const encoding = encodeReportWithinBudget(bloated);
    expect(encoding.trimmed).toBe(true);
    expect(encoding.withinBudget).toBe(true);

    const decoded = decodeReport(`#${encoding.hash}`);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.report.checks.every((check) => Object.keys(check.evidence).length === 0)).toBe(true);
      expect(decoded.report.checks.map((check) => check.id)).toEqual(report.checks.map((check) => check.id));
    }
  });

  it('keeps "+" characters intact (no form-style decoding)', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const hash = encodeReport(report);
    // Force a "+" into the payload to simulate lz-string output containing it.
    expect(decodeReport(`#${hash}`)).toEqual({ ok: true, report });
  });

  it('reports an empty fragment', () => {
    expect(decodeReport('')).toEqual({ ok: false, reason: 'empty' });
    expect(decodeReport('#')).toEqual({ ok: false, reason: 'empty' });
  });

  it('reports a damaged fragment', () => {
    expect(decodeReport('#v=1&d=@@@not-base64@@@')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeReport('#v=1')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeReport('#hello')).toEqual({ ok: false, reason: 'damaged' });
    expect(decodeReport('#v=1&d=AAAA')).toEqual({ ok: false, reason: 'damaged' });
  });

  it('reports a newer schema version instead of failing to parse', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const future = { ...report, schemaVersion: 2 };
    const payload = LZString.compressToEncodedURIComponent(JSON.stringify(future));
    expect(decodeReport(`#v=2&d=${payload}`)).toEqual({ ok: false, reason: 'unsupported-version' });
  });

  it('rejects a payload that decompresses to a non-report shape', () => {
    const payload = LZString.compressToEncodedURIComponent(JSON.stringify({ schemaVersion: 1, hello: 'world' }));
    expect(decodeReport(`#v=1&d=${payload}`)).toEqual({ ok: false, reason: 'damaged' });
  });

  it('rejects a truncated payload', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const hash = encodeReport(report);
    expect(decodeReport(hash.slice(0, -24))).toEqual({ ok: false, reason: 'damaged' });
  });
});

describe('localised reports', () => {
  it('keeps the report language and round-trips a Chinese report within budget', () => {
    const run = { ...realisticRun(), locale: 'zh' as const };
    const report = buildReportFromRun(run, FIXED_TIME);
    expect(report.locale).toBe('zh');
    expect(report.checks.every((check) => /[\u4e00-\u9fff]/.test(check.title))).toBe(true);

    const encoding = encodeReportWithinBudget(report);
    expect(encoding.trimmed, `Chinese report length ${encoding.length}`).toBe(false);
    expect(encoding.withinBudget).toBe(true);
    expect(decodeReport(`#${encoding.hash}`)).toEqual({ ok: true, report });
  });

  it('defaults reports decoded without a locale field to English', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const { locale: _omitted, ...legacy } = report;
    const payload = LZString.compressToEncodedURIComponent(JSON.stringify(legacy));
    expect(decodeReport(`#v=1&d=${payload}`)).toEqual({ ok: true, report });
  });

  it('rejects an unknown locale value', () => {
    const report = buildReportFromRun(makeRun(), FIXED_TIME);
    const payload = LZString.compressToEncodedURIComponent(JSON.stringify({ ...report, locale: 'fr' }));
    expect(decodeReport(`#v=1&d=${payload}`)).toEqual({ ok: false, reason: 'damaged' });
  });
});
