import type { Finding, ReportDocument, RunDocument } from '../normalize/types';
import { evaluateRules, summarize } from '../rules';
import { maskUrl } from './mask';

export const TOOL_NAME = 'webrtc-diag';
export const TOOL_VERSION = '0.1.0';
export const SCHEMA_VERSION = 1 as const;

/**
 * Builds the shareable report: drops credentials, masks IP literals in input
 * URLs, and never copies raw candidate addresses out of the run document.
 */
export function buildReport(
  run: RunDocument,
  checks: Finding[],
  generatedAt: string = new Date().toISOString(),
): ReportDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt,
    locale: run.locale === 'zh' ? 'zh' : 'en',
    tool: { name: TOOL_NAME, version: TOOL_VERSION },
    environment: {
      browser: run.environment.browser,
      platform: run.environment.platform,
      secureContext: run.environment.secureContext,
    },
    inputs: {
      stun: run.inputs.stun.map(maskUrl),
      turn: run.inputs.turn.map((entry) => ({
        urls: entry.urls.map(maskUrl).join(' '),
        credential: entry.username || entry.credential ? 'masked' : 'absent',
      })),
    },
    checks,
    summary: summarize(checks),
  };
}

/** Convenience: evaluate the rules for a run and wrap the findings in a report. */
export function buildReportFromRun(run: RunDocument, generatedAt?: string): ReportDocument {
  return buildReport(run, evaluateRules(run), generatedAt);
}
