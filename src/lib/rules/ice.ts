import type { IceResult } from '../normalize/types';
import { ruleMessages } from './messages';
import type { Rule } from './types';

function gatheredCount(ice: IceResult): number {
  const { host, srflx, prflx, relay } = ice.counts;
  return host + srflx + prflx + relay;
}

export const iceRules: Rule[] = [
  // Public (srflx) address discovered through STUN.
  (run) => {
    const ice = run.ice;
    if (!ice || run.inputs.stun.length === 0 || ice.counts.srflx === 0) return null;
    const m = ruleMessages(run.locale).ice;
    return {
      id: 'ice.srflx-ok',
      group: 'ice',
      status: 'pass',
      title: m.srflxOkTitle,
      conclusion: m.srflxOkConclusion,
      advice: null,
      evidence: {
        srflxCandidates: ice.counts.srflx,
        stunServersConfigured: run.inputs.stun.length,
        relayCandidates: ice.counts.relay,
      },
    };
  },

  // Gathering produced no srflx candidate even though STUN servers were configured.
  (run) => {
    const ice = run.ice;
    if (!ice || run.aborted || run.inputs.stun.length === 0 || ice.counts.srflx > 0) return null;
    const m = ruleMessages(run.locale).ice;
    return {
      id: 'ice.no-srflx',
      group: 'ice',
      status: 'fail',
      title: m.noSrflxTitle,
      conclusion: m.noSrflxConclusion,
      advice: m.noSrflxAdvice,
      evidence: {
        stunServersConfigured: run.inputs.stun.length,
        srflxCandidates: 0,
        gatheredCandidates: gatheredCount(ice),
        gatheringCompleted: ice.completed,
        timedOut: ice.timedOut,
      },
    };
  },

  // Host candidates hidden behind mDNS names: normal browser privacy behaviour.
  (run) => {
    const ice = run.ice;
    if (!ice) return null;
    const host = ice.counts.host;
    const mdns = ice.mdnsHostCandidates;
    if (host === 0 || mdns === 0) return null;
    const all = mdns === host;
    const m = ruleMessages(run.locale).ice;
    return {
      id: 'ice.mdns-host',
      group: 'ice',
      status: 'info',
      title: m.mdnsTitle,
      conclusion: all ? m.mdnsConclusionAll : m.mdnsConclusionSome,
      advice: null,
      evidence: { hostCandidates: host, mdnsHostCandidates: mdns },
    };
  },

  // Gathering hit the timeout before reaching the complete state.
  (run) => {
    const ice = run.ice;
    if (!ice?.timedOut || run.aborted) return null;
    const m = ruleMessages(run.locale).ice;
    return {
      id: 'ice.gathering-timeout',
      group: 'ice',
      status: 'warn',
      title: m.gatheringTimeoutTitle,
      conclusion: m.gatheringTimeoutConclusion,
      advice: m.gatheringTimeoutAdvice,
      evidence: {
        timeoutMs: ice.timeoutMs,
        durationMs: ice.durationMs,
        gatheredCandidates: gatheredCount(ice),
      },
    };
  },

  // Relay candidates exist but no srflx: media can only flow through TURN.
  (run) => {
    const ice = run.ice;
    if (!ice || run.aborted || ice.counts.relay === 0 || ice.counts.srflx > 0) return null;
    const m = ruleMessages(run.locale).ice;
    return {
      id: 'ice.relay-only',
      group: 'ice',
      status: 'warn',
      title: m.relayOnlyTitle,
      conclusion: m.relayOnlyConclusion,
      advice: m.relayOnlyAdvice,
      evidence: {
        relayCandidates: ice.counts.relay,
        srflxCandidates: 0,
        hostCandidates: ice.counts.host,
      },
    };
  },
];
