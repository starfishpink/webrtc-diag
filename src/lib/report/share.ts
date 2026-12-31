import LZString from 'lz-string';
import type { ReportDocument } from '../normalize/types';
import { SCHEMA_VERSION } from './build';

/**
 * Size budget for the `v=…&d=…` fragment, in characters. Measured on typical
 * runs: 12 checks (STUN + three TURN transports + device check) ≈ 3.2 KB in
 * English and ≈ 3.3 KB in Chinese. Reports above the budget drop per-check
 * evidence first.
 */
export const SHARE_BUDGET_CHARS = 3600;

export type ShareDecodeFailureReason = 'empty' | 'unsupported-version' | 'damaged';

export type DecodeResult =
  | { ok: true; report: ReportDocument }
  | { ok: false; reason: ShareDecodeFailureReason };

export interface ShareEncoding {
  /** Fragment without the leading `#`, e.g. `v=1&d=BYUw…`. */
  hash: string;
  length: number;
  trimmed: boolean;
  withinBudget: boolean;
}

/** Encodes a report into the `v=1&d=…` URL fragment payload. */
export function encodeReport(report: ReportDocument): string {
  const payload = LZString.compressToEncodedURIComponent(JSON.stringify(report));
  return `v=${report.schemaVersion}&d=${payload}`;
}

/** Encodes a report and keeps the result within the size budget when possible. */
export function encodeReportWithinBudget(
  report: ReportDocument,
  budget: number = SHARE_BUDGET_CHARS,
): ShareEncoding {
  let current = report;
  let hash = encodeReport(current);
  let trimmed = false;

  // Trim order defined in docs/report-schema.md: per-check evidence first.
  if (hash.length > budget) {
    trimmed = true;
    current = {
      ...current,
      checks: current.checks.map((check) => ({ ...check, evidence: {} })),
    };
    hash = encodeReport(current);
  }

  return { hash, length: hash.length, trimmed, withinBudget: hash.length <= budget };
}

export function decodeReport(fragment: string): DecodeResult {
  const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (!raw) return { ok: false, reason: 'empty' };

  // The lz-string URI-safe alphabet contains "+", which URLSearchParams would
  // turn into a space, so the fragment is parsed without form decoding.
  const match = /^v=(\d+)&d=([A-Za-z0-9+\-$]+)$/.exec(raw);
  if (!match) return { ok: false, reason: 'damaged' };

  const version = Number(match[1]);
  if (version > SCHEMA_VERSION) return { ok: false, reason: 'unsupported-version' };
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
  if (!isReportDocument(parsed)) return { ok: false, reason: 'damaged' };
  // Reports generated before the locale field existed default to English.
  const report = parsed.locale === 'zh' ? parsed : { ...parsed, locale: 'en' as const };
  return { ok: true, report };
}

/** Structural guard for reports decoded from a URL someone else produced. */
export function isReportDocument(value: unknown): value is ReportDocument {
  if (!value || typeof value !== 'object') return false;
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
  if (!report.inputs || !Array.isArray(report.inputs.stun) || !Array.isArray(report.inputs.turn)) return false;
  if (!Array.isArray(report.checks)) return false;
  if (!report.summary || typeof report.summary !== 'object') return false;

  for (const check of report.checks) {
    if (!check || typeof check !== 'object') return false;
    const finding = check as unknown as Record<string, unknown>;
    if (typeof finding.id !== 'string' || typeof finding.status !== 'string') return false;
    if (typeof finding.title !== 'string' || typeof finding.conclusion !== 'string') return false;
    if (finding.advice !== null && typeof finding.advice !== 'string') return false;
    if (!finding.evidence || typeof finding.evidence !== 'object') return false;
  }
  return true;
}
