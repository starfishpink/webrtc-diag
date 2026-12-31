import type { Finding } from '../normalize/types';
import { maskText } from '../report/mask';
import { ruleMessages } from './messages';
import type { Rule } from './types';

/** A local DataChannel round trip above this is treated as a browser-side warning. */
export const LOOPBACK_RTT_HIGH_MS = 50;

const loopbackRule: Rule = (run): Finding | Finding[] | null => {
  const m = ruleMessages(run.locale).loopback;
  const loopback = run.loopback;
  if (loopback === null) {
    return {
      id: 'loopback.not-run',
      group: 'loopback',
      status: 'skip',
      title: m.notRunTitle,
      conclusion: m.notRunConclusion,
      advice: null,
      evidence: { run: false },
    };
  }

  if (!loopback.ok) {
    const error = loopback.error && loopback.error !== 'timeout' ? maskText(loopback.error) : loopback.error;
    return {
      id: 'loopback.failed',
      group: 'loopback',
      status: 'warn',
      title: m.failedTitle,
      conclusion: m.failedConclusion,
      advice: m.failedAdvice,
      evidence: { error: error ?? 'unknown', durationMs: loopback.durationMs },
    };
  }

  const rtt = loopback.rttMs ?? 0;
  const throughput = loopback.throughputMbps;

  if (rtt > LOOPBACK_RTT_HIGH_MS) {
    return {
      id: 'loopback.rtt-high',
      group: 'loopback',
      status: 'warn',
      title: m.rttHighTitle,
      conclusion: m.rttHighConclusion(rtt, LOOPBACK_RTT_HIGH_MS),
      advice: m.rttHighAdvice,
      evidence: { rttMs: rtt, messages: loopback.messages, throughputMbps: throughput },
    };
  }

  return {
    id: 'loopback.ok',
    group: 'loopback',
    status: 'pass',
    title: m.okTitle,
    conclusion:
      throughput !== null
        ? m.okConclusionWithThroughput(rtt, throughput)
        : m.okConclusion(rtt),
    advice: null,
    evidence: {
      rttMs: rtt,
      throughputMbps: throughput,
      bytes: loopback.bytes,
      messages: loopback.messages,
    },
  };
};

export const loopbackRules: Rule[] = [loopbackRule];
