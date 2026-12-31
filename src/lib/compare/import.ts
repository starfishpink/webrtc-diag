import type { ReportDocument } from '../normalize/types';
import { decodeShare, isReportDocument } from '../report/share';

export type PeerImportFailure =
  | 'empty'
  | 'invalid-json'
  | 'not-report'
  | 'damaged-link'
  | 'unsupported-link-version';

export type PeerImportResult =
  | { ok: true; report: ReportDocument; source: 'json' | 'link' }
  | { ok: false; reason: PeerImportFailure };

function normalizeReport(report: ReportDocument): ReportDocument {
  return { ...report, locale: report.locale === 'zh' ? 'zh' : 'en' };
}

/**
 * Parses what the other person sent: either the JSON file produced by
 * "Download JSON" (report document) or a share link (`#v=3&d=…`, or just the
 * `v=3&d=…` fragment). Everything happens locally in the browser.
 */
export function parsePeerReport(input: string): PeerImportResult {
  const trimmed = input.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { ok: false, reason: 'empty' };

  if (trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { ok: false, reason: 'invalid-json' };
    }
    if (!isReportDocument(parsed)) return { ok: false, reason: 'not-report' };
    return { ok: true, report: normalizeReport(parsed), source: 'json' };
  }

  let fragment: string | null = null;
  const hashIndex = trimmed.lastIndexOf('#');
  if (hashIndex >= 0) fragment = trimmed.slice(hashIndex);
  else if (/^v=\d+&d=/.test(trimmed)) fragment = `#${trimmed}`;

  if (fragment) {
    const decoded = decodeShare(fragment);
    if (decoded.ok) return { ok: true, report: normalizeReport(decoded.report), source: 'link' };
    if (decoded.reason === 'unsupported-version') return { ok: false, reason: 'unsupported-link-version' };
    if (decoded.reason === 'empty') return { ok: false, reason: 'empty' };
    return { ok: false, reason: 'damaged-link' };
  }

  return { ok: false, reason: 'not-report' };
}
