import type { Locale, ReportDocument } from '../normalize/types';
import { decodeShare, isReportDocument, stripPeerHash } from '../report/share';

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
 *
 * A share link is recomputed in `viewerLocale` when given, so the diff is shown
 * in the reader's language; a JSON export already contains finished text and
 * keeps the language it was generated in.
 */
export function parsePeerReport(input: string, viewerLocale?: Locale): PeerImportResult {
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
    const decoded = decodeShare(fragment, viewerLocale);
    if (decoded.ok) return { ok: true, report: normalizeReport(decoded.report), source: 'link' };
    if (decoded.reason === 'unsupported-version') return { ok: false, reason: 'unsupported-link-version' };
    if (decoded.reason === 'empty') return { ok: false, reason: 'empty' };
    return { ok: false, reason: 'damaged-link' };
  }

  return { ok: false, reason: 'not-report' };
}

/**
 * Returns the base share payload (`v=…&d=…`, no `#`) when the input is a share
 * link or a compare link. JSON text and unrecognised input return null. Used
 * to build a compare link for a peer that arrived as a link.
 */
export function shareHashOf(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.startsWith('{')) return null;
  let fragment: string | null = null;
  const hashIndex = trimmed.lastIndexOf('#');
  if (hashIndex >= 0) fragment = trimmed.slice(hashIndex + 1);
  else if (/^v=\d+&d=/.test(trimmed)) fragment = trimmed;
  if (!fragment) return null;
  const base = stripPeerHash(fragment);
  return /^v=\d+&d=[A-Za-z0-9+\-$]+$/.test(base) ? base : null;
}
