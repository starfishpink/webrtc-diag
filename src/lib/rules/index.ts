import type { CheckGroup, Finding, FindingStatus, ReportDocument, RunDocument } from '../normalize/types';
import { codecRules } from './codec';
import { envRules } from './env';
import { iceRules } from './ice';
import { loopbackRules } from './loopback';
import { mediaRules } from './media';
import { natRules } from './nat';
import { turnRules } from './turn';
import type { Rule } from './types';

export const GROUP_ORDER: CheckGroup[] = ['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media'];

export const GROUP_LABEL: Record<CheckGroup, string> = {
  env: 'Environment',
  ice: 'ICE gathering',
  nat: 'NAT behaviour',
  turn: 'TURN relay',
  loopback: 'Loopback baseline',
  codec: 'Codecs',
  media: 'Devices',
};

export const STATUS_ORDER: FindingStatus[] = ['fail', 'warn', 'skip', 'info', 'pass'];

export const rules: Rule[] = [
  ...envRules,
  ...iceRules,
  ...natRules,
  ...turnRules,
  ...loopbackRules,
  ...codecRules,
  ...mediaRules,
];

/**
 * Runs every rule and returns findings ordered by group, preserving rule
 * order inside a group. Pure: the same run always gives the same findings.
 */
export function evaluateRules(run: RunDocument): Finding[] {
  const collected: Finding[] = [];
  for (const rule of rules) {
    const result = rule(run);
    if (!result) continue;
    if (Array.isArray(result)) collected.push(...result);
    else collected.push(result);
  }
  return collected
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => {
      const groupDelta = GROUP_ORDER.indexOf(a.finding.group) - GROUP_ORDER.indexOf(b.finding.group);
      return groupDelta !== 0 ? groupDelta : a.index - b.index;
    })
    .map((entry) => entry.finding);
}

export function summarize(findings: Finding[]): ReportDocument['summary'] {
  const summary = { pass: 0, warn: 0, fail: 0, info: 0, skip: 0 };
  for (const finding of findings) summary[finding.status] += 1;
  return summary;
}

/**
 * Checks the invariants every rule set must satisfy. Returns a list of
 * human-readable problems; an empty list means the findings are valid.
 */
export function validateFindings(findings: Finding[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const finding of findings) {
    if (!finding.id) problems.push('finding with empty id');
    if (seen.has(finding.id)) problems.push(`duplicate id: ${finding.id}`);
    seen.add(finding.id);
    if (!GROUP_ORDER.includes(finding.group)) problems.push(`invalid group on ${finding.id}: ${finding.group}`);
    if (!STATUS_ORDER.includes(finding.status)) problems.push(`invalid status on ${finding.id}: ${finding.status}`);
    if (!finding.title.trim()) problems.push(`empty title on ${finding.id}`);
    if (!finding.conclusion.trim()) problems.push(`empty conclusion on ${finding.id}`);
    if (finding.advice !== null && !finding.advice.trim()) problems.push(`blank advice on ${finding.id}`);
    if (finding.status === 'fail' && finding.advice === null) problems.push(`fail without advice on ${finding.id}`);
    for (const [key, value] of Object.entries(finding.evidence)) {
      const type = typeof value;
      if (value !== null && type !== 'string' && type !== 'number' && type !== 'boolean') {
        problems.push(`non-primitive evidence ${finding.id}.${key}`);
      }
      if (typeof value === 'number' && !Number.isFinite(value)) {
        problems.push(`non-finite evidence ${finding.id}.${key}`);
      }
    }
  }
  return problems;
}
