import { describe, expect, it } from 'vitest';
import { compareReports } from '../src/lib/compare/compare';
import {
  buildCompareExport,
  buildCompareMarkdown,
  type CompareMarkdownLabels,
} from '../src/lib/compare/export';
import type { Finding, ReportDocument } from '../src/lib/normalize/types';

const FIXED_TIME = '2026-12-31T12:00:00.000Z';
const EXPORTED_AT = '2026-12-31T12:30:00.000Z';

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

const baseReport = reportOf([
  finding({ id: 'env.secure-context', status: 'pass', title: 'Secure context', conclusion: 'Page is HTTPS' }),
  finding({
    id: 'turn.relay-ok.udp',
    group: 'turn',
    status: 'pass',
    title: 'Relay UDP works',
    conclusion: 'Allocated relay candidate',
    evidence: { relayCount: 1 },
  }),
  finding({ id: 'ice.mdns-host', group: 'ice', status: 'info', title: 'mDNS host', conclusion: 'Hidden' }),
  finding({
    id: 'loopback.ok',
    group: 'loopback',
    status: 'pass',
    title: 'Loopback ok',
    conclusion: 'RTT within threshold',
    evidence: { rttMs: 8 },
  }),
]);

const peerReport = reportOf(
  [
    finding({ id: 'env.secure-context', status: 'pass', title: 'Secure context', conclusion: 'Page is HTTPS' }),
    finding({
      id: 'turn.unreachable.udp',
      group: 'turn',
      status: 'fail',
      title: 'UDP unreachable',
      conclusion: 'No relay candidate before timeout',
      advice: 'Open UDP 3478',
      evidence: { relayCount: 0 },
    }),
    finding({
      id: 'codec.vp8-missing',
      group: 'codec',
      status: 'warn',
      title: 'VP8 missing',
      conclusion: 'VP8 not in send capabilities',
      evidence: { video: 'none' },
    }),
    finding({
      id: 'loopback.ok',
      group: 'loopback',
      status: 'pass',
      title: 'Loopback ok',
      conclusion: 'RTT within threshold',
      evidence: { rttMs: 42 },
    }),
  ],
  {
    generatedAt: '2026-12-31T12:05:00.000Z',
    locale: 'zh',
    environment: { browser: 'Firefox 141', platform: 'macOS', secureContext: true },
  },
);

const labels: CompareMarkdownLabels = {
  title: 'Compare with another report',
  base: 'This report',
  peer: 'Imported',
  browser: 'Browser',
  generated: 'Generated',
  stun: 'STUN',
  turn: 'TURN',
  none: 'none',
  same: 'same',
  different: 'differs',
  check: 'Check',
  change: 'Change',
  evidenceChanges: 'Evidence',
  summaryLine: (differing, total) => `${total} checks · ${differing} differ`,
  allSame: 'Both reports match on every check and evidence value',
  summary: {
    worse: 'worse',
    better: 'improved',
    changed: 'evidence changed',
    onlyA: 'only here',
    onlyB: 'only imported',
    same: 'same',
  },
  tone: {
    worse: 'Worse',
    better: 'Improved',
    changed: 'Changed',
    same: 'Same',
    'only-a': 'Only here',
    'only-b': 'Only imported',
  },
  groups: {
    env: 'Environment',
    ice: 'ICE gathering',
    nat: 'NAT behaviour',
    turn: 'TURN relay',
    loopback: 'Loopback baseline',
    codec: 'Codecs',
    media: 'Devices',
  },
  statuses: { pass: 'Passed', warn: 'Warning', fail: 'Failed', info: 'Info', skip: 'Skipped' },
};

describe('buildCompareExport', () => {
  it('writes a self-contained document with both sides, summary and every row', () => {
    const comparison = compareReports(baseReport, peerReport);
    const doc = buildCompareExport(comparison, 'zh', EXPORTED_AT);

    expect(doc.schemaVersion).toBe(1);
    expect(doc.exportedAt).toBe(EXPORTED_AT);
    expect(doc.locale).toBe('zh');
    expect(doc.tool).toEqual({ name: 'webrtc-diag', version: '0.1.0' });
    expect(doc.a).toEqual(comparison.a);
    expect(doc.b).toEqual(comparison.b);
    expect(doc.environmentDiffers).toBe(true);
    expect(doc.inputsDiffer).toBe(false);
    expect(doc.summary).toEqual(comparison.summary);
    expect(doc.differing).toBe(comparison.differing);
    expect(doc.rows).toHaveLength(comparison.rows.length);

    const turnRow = doc.rows.find((row) => row.key === 'turn.alloc.udp');
    expect(turnRow).toMatchObject({
      group: 'turn',
      title: 'Relay UDP works',
      statusA: 'pass',
      statusB: 'fail',
      tone: 'worse',
    });
    expect(turnRow?.a).toMatchObject({ id: 'turn.relay-ok.udp', status: 'pass', title: 'Relay UDP works' });
    expect(turnRow?.b).toMatchObject({ id: 'turn.unreachable.udp', status: 'fail', title: 'UDP unreachable' });
    expect(turnRow?.evidence).toEqual([
      { key: 'relayCount', a: 1, b: 0 },
      // Titles are not evidence; only evidence keys whose values differ appear.
    ]);

    const onlyA = doc.rows.find((row) => row.key === 'ice.mdns-host');
    expect(onlyA).toMatchObject({ tone: 'only-a', statusB: null });
    expect(onlyA?.b).toBeNull();
    const onlyB = doc.rows.find((row) => row.key === 'codec.vp8-missing');
    expect(onlyB).toMatchObject({ tone: 'only-b', statusA: null });
    expect(onlyB?.a).toBeNull();
  });

  it('is JSON-serialisable and decoupled from the live comparison object', () => {
    const comparison = compareReports(baseReport, peerReport);
    const doc = buildCompareExport(comparison, 'en', EXPORTED_AT);
    expect(JSON.parse(JSON.stringify(doc))).toEqual(doc);

    const first = doc.rows[0]!;
    first.evidence.push({ key: 'mutated', a: 1, b: 2 });
    const original = comparison.rows.find((row) => row.key === first.key)!;
    expect(original.evidence.some((change) => change.key === 'mutated')).toBe(false);
  });

  it('follows the swapped direction when the caller compares peer → base', () => {
    const forward = buildCompareExport(compareReports(baseReport, peerReport), 'en', EXPORTED_AT);
    const reversed = buildCompareExport(compareReports(peerReport, baseReport), 'en', EXPORTED_AT);
    const before = forward.rows.find((row) => row.key === 'turn.alloc.udp')!;
    const after = reversed.rows.find((row) => row.key === 'turn.alloc.udp')!;
    expect(before.tone).toBe('worse');
    expect(after.tone).toBe('better');
    expect(after.a).toMatchObject({ id: 'turn.unreachable.udp' });
    expect(after.b).toMatchObject({ id: 'turn.relay-ok.udp' });
    expect(reversed.rows.find((row) => row.key === 'ice.mdns-host')?.tone).toBe('only-b');
  });
});

describe('buildCompareMarkdown', () => {
  it('summarises a differing comparison with metadata, a table and evidence lines', () => {
    const md = buildCompareMarkdown(compareReports(baseReport, peerReport), labels);
    const lines = md.split('\n');

    expect(lines[0]).toBe('### Compare with another report');
    expect(md).toContain('- **This report**: Chrome 140 · Windows · 2026-12-31T12:00:00.000Z · STUN: stun:stun.l.google.com:19302 · TURN: none');
    expect(md).toContain('- **Imported**: Firefox 141 · macOS · 2026-12-31T12:05:00.000Z');
    expect(md).toContain('5 checks · 4 differ');
    expect(md).toContain('(1 worse · 1 evidence changed · 1 only here · 1 only imported)');
    expect(md).toContain('| Check | This report | Imported | Change |');
    expect(md).toContain('| --- | --- | --- | --- |');

    // Differing rows only; the identical environment check stays out of the table.
    expect(md).toContain('| TURN relay · Relay UDP works | Passed | Failed | Worse |');
    expect(md).toContain('| Loopback baseline · Loopback ok | Passed | Passed | Changed |');
    expect(md).toContain('| ICE gathering · mDNS host | Info | — | Only here |');
    expect(md).toContain('| Codecs · VP8 missing | — | Warning | Only imported |');
    expect(md).not.toContain('Environment · Secure context');

    expect(md).toContain('**Evidence**');
    expect(md).toContain('- TURN relay · Relay UDP works · `relayCount`: `1` → `0`');
    expect(md).toContain('- Loopback baseline · Loopback ok · `rttMs`: `8` → `42`');
    expect(md).not.toContain('`video`');
  });

  it('prints only the headline when both reports match', () => {
    const md = buildCompareMarkdown(compareReports(baseReport, baseReport), labels);
    expect(md).toBe(
      [
        '### Compare with another report',
        '',
        '- **This report**: Chrome 140 · Windows · 2026-12-31T12:00:00.000Z · STUN: stun:stun.l.google.com:19302 · TURN: none',
        '- **Imported**: Chrome 140 · Windows · 2026-12-31T12:00:00.000Z · STUN: stun:stun.l.google.com:19302 · TURN: none',
        '',
        'Both reports match on every check and evidence value',
      ].join('\n'),
    );
    expect(md).not.toContain('| Check |');
  });

  it('uses the labels it is given, so the same comparison can be rendered in either language', () => {
    const zhLabels: CompareMarkdownLabels = {
      ...labels,
      title: '与另一份报告对比',
      base: '本报告',
      peer: '导入',
      summaryLine: (differing, total) => `共 ${total} 项检查 · ${differing} 项有差异`,
      summary: { worse: '变差', better: '改善', changed: '证据变化', onlyA: '仅本报告', onlyB: '仅导入', same: '一致' },
      tone: { worse: '变差', better: '改善', changed: '变化', same: '一致', 'only-a': '仅本报告', 'only-b': '仅导入' },
      groups: { ...labels.groups, turn: 'TURN 中继', loopback: '回环基线' },
      statuses: { pass: '通过', warn: '警告', fail: '失败', info: '信息', skip: '跳过' },
    };
    const md = buildCompareMarkdown(compareReports(baseReport, peerReport), zhLabels);
    expect(md).toContain('### 与另一份报告对比');
    expect(md).toContain('| TURN 中继 · Relay UDP works | 通过 | 失败 | 变差 |');
    expect(md).toContain('共 5 项检查 · 4 项有差异');
  });

  it('escapes pipes in titles and formats missing evidence values', () => {
    const left = reportOf([finding({ id: 'codec.summary', group: 'codec', status: 'info', title: 'A | B', evidence: { video: 'vp8' } })]);
    const right = reportOf([
      finding({ id: 'codec.summary', group: 'codec', status: 'info', title: 'A | B', evidence: { video: null } }),
    ]);
    const md = buildCompareMarkdown(compareReports(left, right), labels);
    expect(md).toContain('| Codecs · A \\| B | Info | Info | Changed |');
    expect(md).toContain('- Codecs · A | B · `video`: `vp8` → `—`');
  });
});
