import type { CheckGroup, Finding, FindingStatus, Locale } from '../normalize/types';
import { TOOL_NAME, TOOL_VERSION } from '../report/build';
import type { CompareTone, EvidenceChange, ReportComparison } from './compare';

export interface CompareExportFinding {
  id: string;
  status: FindingStatus;
  title: string;
  conclusion: string;
  advice: string | null;
  evidence: Record<string, string | number | boolean | null>;
}

export interface CompareExportRow {
  key: string;
  group: CheckGroup;
  title: string;
  statusA: FindingStatus | null;
  statusB: FindingStatus | null;
  tone: CompareTone;
  evidence: EvidenceChange[];
  a: CompareExportFinding | null;
  b: CompareExportFinding | null;
}

/** Machine-readable snapshot of a comparison, written by "Download comparison JSON". */
export interface CompareExport {
  schemaVersion: 1;
  exportedAt: string;
  locale: Locale;
  tool: { name: string; version: string };
  a: ReportComparison['a'];
  b: ReportComparison['b'];
  environmentDiffers: boolean;
  inputsDiffer: boolean;
  summary: ReportComparison['summary'];
  differing: number;
  rows: CompareExportRow[];
}

function exportFinding(finding: Finding | null): CompareExportFinding | null {
  if (!finding) return null;
  return {
    id: finding.id,
    status: finding.status,
    title: finding.title,
    conclusion: finding.conclusion,
    advice: finding.advice,
    evidence: { ...finding.evidence },
  };
}

/**
 * Builds the downloadable comparison document. `a` is the left-hand report
 * (the base report, or the imported one while the sides are swapped) and `b`
 * the right-hand one, matching what the comparison panel currently shows.
 */
export function buildCompareExport(comparison: ReportComparison, locale: Locale, exportedAt: string): CompareExport {
  return {
    schemaVersion: 1,
    exportedAt,
    locale: locale === 'zh' ? 'zh' : 'en',
    tool: { name: TOOL_NAME, version: TOOL_VERSION },
    a: comparison.a,
    b: comparison.b,
    environmentDiffers: comparison.environmentDiffers,
    inputsDiffer: comparison.inputsDiffer,
    summary: comparison.summary,
    differing: comparison.differing,
    rows: comparison.rows.map((row) => ({
      key: row.key,
      group: row.group,
      title: row.title,
      statusA: row.statusA,
      statusB: row.statusB,
      tone: row.tone,
      evidence: row.evidence.map((change) => ({ ...change })),
      a: exportFinding(row.a),
      b: exportFinding(row.b),
    })),
  };
}

/** Localised strings needed to render the Markdown summary. */
export interface CompareMarkdownLabels {
  title: string;
  base: string;
  peer: string;
  browser: string;
  generated: string;
  stun: string;
  turn: string;
  none: string;
  same: string;
  different: string;
  check: string;
  change: string;
  evidenceChanges: string;
  summaryLine: (differing: number, total: number) => string;
  allSame: string;
  summary: Record<'worse' | 'better' | 'changed' | 'onlyA' | 'onlyB' | 'same', string>;
  tone: Record<CompareTone, string>;
  groups: Record<CheckGroup, string>;
  statuses: Record<FindingStatus, string>;
}

function formatValue(value: EvidenceChange['a']): string {
  if (value === null || value === undefined) return '—';
  return String(value);
}

function metaLine(label: string, meta: ReportComparison['a'], labels: CompareMarkdownLabels): string {
  const stun = meta.stun.length ? meta.stun.join(', ') : labels.none;
  const turn = meta.turn.length ? meta.turn.join(' ') : labels.none;
  return `- **${label}**: ${meta.browser} · ${meta.platform} · ${meta.generatedAt} · ${labels.stun}: ${stun} · ${labels.turn}: ${turn}`;
}

/**
 * Renders a compact Markdown summary of a comparison (headline, metadata, a
 * table of differing checks and the evidence deltas) for pasting into a ticket
 * or issue. Returns only the heading and "all same" line when nothing differs.
 */
export function buildCompareMarkdown(comparison: ReportComparison, labels: CompareMarkdownLabels): string {
  const lines: string[] = [`### ${labels.title}`, ''];
  lines.push(metaLine(labels.base, comparison.a, labels));
  lines.push(metaLine(labels.peer, comparison.b, labels));
  lines.push('');

  const differing = comparison.rows.filter((row) => row.tone !== 'same');
  if (differing.length === 0) {
    lines.push(labels.allSame);
    return lines.join('\n');
  }

  lines.push(labels.summaryLine(comparison.differing, comparison.rows.length));
  const parts: string[] = [];
  const s = comparison.summary;
  if (s.worse) parts.push(`${s.worse} ${labels.summary.worse}`);
  if (s.better) parts.push(`${s.better} ${labels.summary.better}`);
  if (s.changed) parts.push(`${s.changed} ${labels.summary.changed}`);
  if (s.onlyA) parts.push(`${s.onlyA} ${labels.summary.onlyA}`);
  if (s.onlyB) parts.push(`${s.onlyB} ${labels.summary.onlyB}`);
  if (parts.length) lines.push(`(${parts.join(' · ')})`);
  lines.push('');

  lines.push(`| ${labels.check} | ${labels.base} | ${labels.peer} | ${labels.change} |`);
  lines.push('| --- | --- | --- | --- |');
  for (const row of differing) {
    const statusA = row.a ? labels.statuses[row.a.status] : '—';
    const statusB = row.b ? labels.statuses[row.b.status] : '—';
    const title = `${labels.groups[row.group]} · ${row.title}`.replace(/\|/g, '\\|');
    lines.push(`| ${title} | ${statusA} | ${statusB} | ${labels.tone[row.tone]} |`);
  }

  const withEvidence = differing.filter((row) => row.evidence.length > 0);
  if (withEvidence.length > 0) {
    lines.push('', `**${labels.evidenceChanges}**`, '');
    for (const row of withEvidence) {
      const title = `${labels.groups[row.group]} · ${row.title}`;
      for (const change of row.evidence) {
        lines.push(`- ${title} · \`${change.key}\`: \`${formatValue(change.a)}\` → \`${formatValue(change.b)}\``);
      }
    }
  }

  return lines.join('\n');
}
