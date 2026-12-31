import type {
  CandidateErrorRecord,
  Finding,
  TurnProbeResult,
  TurnTransport,
} from '../normalize/types';
import { maskText, maskUrl } from '../report/mask';
import { ruleMessages, type RuleMessages } from './messages';
import type { Rule } from './types';

const LABEL: Record<TurnTransport, string> = { udp: 'UDP', tcp: 'TCP', tls: 'TLS' };

function isAuthError(error: CandidateErrorRecord): boolean {
  return error.errorCode === 401 || error.errorCode === 438;
}

function isDnsError(error: CandidateErrorRecord): boolean {
  if (error.errorCode === 700 || error.errorCode === 701) return true;
  return /resolv|lookup|dns|name_not_resolved|getaddrinfo/i.test(error.errorText ?? '');
}

function evaluateProbe(probe: TurnProbeResult, m: RuleMessages['turn']): Finding {
  const transport = probe.transport;
  const label = LABEL[transport];
  const urls = probe.urls.map(maskUrl).join(' ');
  const baseEvidence = { transport, url: urls };

  if (probe.fatalError) {
    const detail = maskText(probe.fatalError);
    return {
      id: `turn.error.${transport}`,
      group: 'turn',
      status: 'fail',
      title: m.fatalTitle(label),
      conclusion: m.fatalConclusion(label, detail),
      advice: m.fatalAdvice,
      evidence: { ...baseEvidence, errorCode: null, fatalError: detail },
    };
  }

  // A relay candidate means the allocation and authentication both worked.
  if (probe.relayCount > 0) {
    return {
      id: `turn.relay-ok.${transport}`,
      group: 'turn',
      status: 'pass',
      title: m.relayOkTitle(label),
      conclusion: m.relayOkConclusion(label),
      advice: null,
      evidence: { ...baseEvidence, errorCode: null, relayCandidates: probe.relayCount },
    };
  }

  const authError = probe.errors.find(isAuthError);
  if (authError) {
    const code = authError.errorCode as 401 | 438;
    return {
      id: `turn.auth-401.${transport}`,
      group: 'turn',
      status: 'fail',
      title: m.authTitle(label, code),
      conclusion: m.authConclusion(label, code),
      advice: m.credentialsAdvice,
      evidence: { ...baseEvidence, errorCode: code },
    };
  }

  const dnsError = probe.errors.find(isDnsError);
  if (dnsError) {
    const code = dnsError.errorCode;
    return {
      id: `turn.dns-error.${transport}`,
      group: 'turn',
      status: 'fail',
      title: m.dnsTitle(label),
      conclusion: m.dnsConclusion(label, code),
      advice: m.dnsAdvice,
      evidence: { ...baseEvidence, errorCode: code },
    };
  }

  if (probe.errors.length > 0) {
    const first = probe.errors[0]!;
    const code = first.errorCode;
    return {
      id: `turn.error.${transport}`,
      group: 'turn',
      status: 'fail',
      title: m.errorTitle(label),
      conclusion: m.errorConclusion(label, code),
      advice: m.errorAdvice,
      evidence: { ...baseEvidence, errorCode: code },
    };
  }

  // No relay, no error reported: the server never answered usefully.
  return {
    id: `turn.unreachable.${transport}`,
    group: 'turn',
    status: 'fail',
    title: m.unreachableTitle(label),
    conclusion: probe.timedOut ? m.unreachableTimeoutConclusion(label) : m.unreachableNoRelayConclusion(label),
    advice: m.unreachableAdvice,
    evidence: {
      ...baseEvidence,
      errorCode: null,
      timedOut: probe.timedOut,
      completed: probe.completed,
      relayCandidates: 0,
    },
  };
}

/** End-to-end relay evidence, present when a relay candidate was actually tested. */
function evaluateRelay(probe: TurnProbeResult, m: RuleMessages['turn']): Finding | null {
  const relay = probe.relay;
  if (!relay) return null;

  const transport = probe.transport;
  const label = LABEL[transport];
  const url = probe.urls.map(maskUrl).join(' ');
  const baseEvidence = { transport, url };

  if (relay.ok) {
    return {
      id: `turn.relay-e2e-ok.${transport}`,
      group: 'turn',
      status: 'pass',
      title: m.relayTestOkTitle(label),
      conclusion: m.relayTestOkConclusion(label, relay.rttMs ?? 0, relay.throughputMbps ?? 0),
      advice: null,
      evidence: {
        ...baseEvidence,
        rttMs: relay.rttMs,
        messages: relay.messages,
        bytes: relay.bytes,
        throughputMbps: relay.throughputMbps,
        localCandidate: relay.localCandidateType,
        remoteCandidate: relay.remoteCandidateType,
        protocol: relay.protocol,
      },
    };
  }

  const detail = relay.timedOut ? null : maskText(relay.error ?? 'unknown error');
  return {
    id: `turn.relay-e2e-fail.${transport}`,
    group: 'turn',
    status: 'fail',
    title: m.relayTestFailTitle(label),
    conclusion:
      detail === null ? m.relayTestTimeoutConclusion(label) : m.relayTestFailConclusion(label, detail),
    advice: m.relayTestFailAdvice,
    evidence: {
      ...baseEvidence,
      timedOut: relay.timedOut,
      error: detail,
      localCandidate: relay.localCandidateType,
      remoteCandidate: relay.remoteCandidateType,
      protocol: relay.protocol,
    },
  };
}

export const turnRules: Rule[] = [
  (run): Finding | Finding[] | null => {
    // Nothing was probed when the environment cannot run WebRTC at all.
    if (!run.environment.secureContext || !run.environment.hasRTCPeerConnection) return null;
    const m = ruleMessages(run.locale).turn;
    if (run.aborted) {
      return {
        id: 'turn.aborted',
        group: 'turn',
        status: 'skip',
        title: m.abortedTitle,
        conclusion: m.abortedConclusion,
        advice: m.abortedAdvice,
        evidence: { aborted: true },
      };
    }
    if (run.inputs.turn.length === 0) {
      return {
        id: 'turn.not-configured',
        group: 'turn',
        status: 'info',
        title: m.notConfiguredTitle,
        conclusion: m.notConfiguredConclusion,
        advice: m.notConfiguredAdvice,
        evidence: { configured: false },
      };
    }

    const findings: Finding[] = [];
    for (const probe of run.turn) {
      findings.push(evaluateProbe(probe, m));
      const relayFinding = evaluateRelay(probe, m);
      if (relayFinding) findings.push(relayFinding);
    }
    if (findings.length === 0) {
      findings.push({
        id: 'turn.no-valid-url',
        group: 'turn',
        status: 'fail',
        title: m.noValidUrlTitle,
        conclusion: m.noValidUrlConclusion,
        advice: m.noValidUrlAdvice,
        evidence: { configuredEntries: run.inputs.turn.length },
      });
    }
    return findings;
  },
];
