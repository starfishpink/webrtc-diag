import type { CheckGroup, Finding, FindingStatus, Locale, ReportDocument } from '../normalize/types';

export type CompareTone = 'worse' | 'better' | 'changed' | 'same' | 'only-a' | 'only-b';

export interface EvidenceChange {
  key: string;
  a: string | number | boolean | null | undefined;
  b: string | number | boolean | null | undefined;
}

export interface ComparedCheck {
  /** Stable comparison key, e.g. `turn.alloc.udp` or an exact finding id. */
  key: string;
  group: CheckGroup;
  title: string;
  statusA: FindingStatus | null;
  statusB: FindingStatus | null;
  tone: CompareTone;
  a: Finding | null;
  b: Finding | null;
  /** Evidence keys whose values differ between the two findings. */
  evidence: EvidenceChange[];
}

export interface ReportMeta {
  browser: string;
  platform: string;
  generatedAt: string;
  locale: Locale;
  stun: string[];
  turn: string[];
}

export interface ComparisonSummary {
  worse: number;
  better: number;
  changed: number;
  same: number;
  onlyA: number;
  onlyB: number;
}

export interface ReportComparison {
  a: ReportMeta;
  b: ReportMeta;
  environmentDiffers: boolean;
  inputsDiffer: boolean;
  rows: ComparedCheck[];
  summary: ComparisonSummary;
  /** Number of rows whose tone is not `same`. */
  differing: number;
}

const GROUP_ORDER: CheckGroup[] = ['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media'];

/** Lower is better: fail > warn > skip > info > pass. */
export const STATUS_RANK: Record<FindingStatus, number> = {
  pass: 0,
  info: 1,
  skip: 2,
  warn: 3,
  fail: 4,
};

/**
 * Pairs findings that represent the same logical check across two runs.
 * TURN allocation outcomes and relay traffic test outcomes differ by finding
 * id when the verdict changes (`relay-ok` vs `unreachable`), so they are
 * grouped per transport.
 */
export function compareKey(id: string): string {
  const relayTest = /^turn\.relay-e2e-(?:ok|fail)\.(udp|tcp|tls)$/.exec(id);
  if (relayTest) return `turn.relay-e2e.${relayTest[1]}`;
  const allocation = /^turn\.(?:relay-ok|auth-401|dns-error|error|unreachable)\.(udp|tcp|tls)$/.exec(id);
  if (allocation) return `turn.alloc.${allocation[1]}`;
  return id;
}

function metaOf(report: ReportDocument): ReportMeta {
  return {
    browser: report.environment.browser,
    platform: report.environment.platform,
    generatedAt: report.generatedAt,
    locale: report.locale === 'zh' ? 'zh' : 'en',
    stun: [...report.inputs.stun],
    turn: report.inputs.turn.flatMap((entry) => entry.urls.split(/\s+/).filter(Boolean)),
  };
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameEvidenceValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
}

function evidenceDiff(a: Finding | null, b: Finding | null): EvidenceChange[] {
  if (!a || !b) return [];
  const keys = new Set<string>([...Object.keys(a.evidence), ...Object.keys(b.evidence)]);
  const changes: EvidenceChange[] = [];
  for (const key of keys) {
    const av = a.evidence[key];
    const bv = b.evidence[key];
    if (sameEvidenceValue(av, bv)) continue;
    changes.push({ key, a: av, b: bv });
  }
  return changes;
}

/**
 * Compares two reports (A = base report, B = imported peer report). Pure and
 * deterministic: identical inputs always produce the same comparison.
 */
export function compareReports(a: ReportDocument, b: ReportDocument): ReportComparison {
  const aByKey = new Map<string, Finding>();
  for (const finding of a.checks) aByKey.set(compareKey(finding.id), finding);
  const bByKey = new Map<string, Finding>();
  for (const finding of b.checks) bByKey.set(compareKey(finding.id), finding);

  const orderedKeys: string[] = [];
  for (const finding of a.checks) {
    const key = compareKey(finding.id);
    if (!orderedKeys.includes(key)) orderedKeys.push(key);
  }
  for (const finding of b.checks) {
    const key = compareKey(finding.id);
    if (!orderedKeys.includes(key)) orderedKeys.push(key);
  }
  const groupOf = (key: string): number => {
    const finding = aByKey.get(key) ?? bByKey.get(key);
    return finding ? GROUP_ORDER.indexOf(finding.group) : GROUP_ORDER.length;
  };
  orderedKeys.sort((x, y) => groupOf(x) - groupOf(y));

  const rows: ComparedCheck[] = orderedKeys.map((key) => {
    const fa = aByKey.get(key) ?? null;
    const fb = bByKey.get(key) ?? null;
    const changes = evidenceDiff(fa, fb);
    let tone: CompareTone;
    if (fa && !fb) {
      tone = 'only-a';
    } else if (!fa && fb) {
      tone = 'only-b';
    } else {
      const sa = fa!.status;
      const sb = fb!.status;
      if (sa === sb) tone = changes.length > 0 ? 'changed' : 'same';
      else tone = STATUS_RANK[sb] > STATUS_RANK[sa] ? 'worse' : 'better';
    }
    const base = fa ?? fb!;
    return {
      key,
      group: base.group,
      title: fa?.title ?? fb!.title,
      statusA: fa?.status ?? null,
      statusB: fb?.status ?? null,
      tone,
      a: fa,
      b: fb,
      evidence: changes,
    };
  });

  const summary: ComparisonSummary = { worse: 0, better: 0, changed: 0, same: 0, onlyA: 0, onlyB: 0 };
  for (const row of rows) {
    if (row.tone === 'worse') summary.worse += 1;
    else if (row.tone === 'better') summary.better += 1;
    else if (row.tone === 'changed') summary.changed += 1;
    else if (row.tone === 'same') summary.same += 1;
    else if (row.tone === 'only-a') summary.onlyA += 1;
    else summary.onlyB += 1;
  }

  const metaA = metaOf(a);
  const metaB = metaOf(b);
  return {
    a: metaA,
    b: metaB,
    environmentDiffers: metaA.browser !== metaB.browser || metaA.platform !== metaB.platform,
    inputsDiffer: !sameList(metaA.stun, metaB.stun) || !sameList(metaA.turn, metaB.turn),
    rows,
    summary,
    differing: rows.filter((row) => row.tone !== 'same').length,
  };
}
