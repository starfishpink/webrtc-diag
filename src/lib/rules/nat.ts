import { ruleMessages } from './messages';
import type { Rule } from './types';

export const natRules: Rule[] = [
  // Different mapped ports for the same local port: symmetric-like behaviour.
  (run) => {
    const nat = run.nat;
    if (!nat || nat.suspectedSymmetric !== true) return null;
    const m = ruleMessages(run.locale).nat;
    return {
      id: 'nat.symmetric-suspected',
      group: 'nat',
      status: 'warn',
      title: m.symmetricTitle,
      conclusion: m.symmetricConclusion,
      advice: m.symmetricAdvice,
      evidence: {
        mappedPorts: nat.distinctMappedPorts.join(', '),
        observations: nat.observations.length,
        comparable: nat.comparable,
      },
    };
  },

  // Same mapped port every time: consistent with cone-style NAT.
  (run) => {
    const nat = run.nat;
    if (!nat || nat.suspectedSymmetric !== false) return null;
    const m = ruleMessages(run.locale).nat;
    return {
      id: 'nat.consistent-mapping',
      group: 'nat',
      status: 'pass',
      title: m.consistentTitle,
      conclusion: m.consistentConclusion,
      advice: null,
      evidence: {
        mappedPorts: nat.distinctMappedPorts.join(', '),
        observations: nat.observations.length,
      },
    };
  },

  // Not enough observations to compare mappings.
  (run) => {
    if (!run.ice || run.aborted || run.inputs.stun.length === 0) return null;
    const nat = run.nat;
    if (nat && nat.suspectedSymmetric !== null) return null;
    const m = ruleMessages(run.locale).nat;
    return {
      id: 'nat.inconclusive',
      group: 'nat',
      status: 'skip',
      title: m.inconclusiveTitle,
      conclusion: m.inconclusiveConclusion,
      advice: m.inconclusiveAdvice,
      evidence: {
        observations: nat?.observations.length ?? 0,
        comparable: false,
        timedOut: nat?.timedOut ?? false,
      },
    };
  },
];
