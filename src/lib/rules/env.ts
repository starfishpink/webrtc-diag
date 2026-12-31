import { ruleMessages } from './messages';
import type { Rule } from './types';

export const envRules: Rule[] = [
  (run) => {
    const m = ruleMessages(run.locale).env;
    const ok = run.environment.secureContext;
    return {
      id: 'env.secure-context',
      group: 'env',
      status: ok ? 'pass' : 'fail',
      title: ok ? m.secureOkTitle : m.secureFailTitle,
      conclusion: ok ? m.secureOkConclusion : m.secureFailConclusion,
      advice: ok ? null : m.secureFailAdvice,
      evidence: { secureContext: ok },
    };
  },

  (run) => {
    const m = ruleMessages(run.locale).env;
    const ok = run.environment.hasRTCPeerConnection;
    return {
      id: 'env.webrtc-missing',
      group: 'env',
      status: ok ? 'pass' : 'fail',
      title: ok ? m.webrtcOkTitle : m.webrtcFailTitle,
      conclusion: ok ? m.webrtcOkConclusion : m.webrtcFailConclusion,
      advice: ok ? null : m.webrtcFailAdvice,
      evidence: { hasRTCPeerConnection: ok, hasWebRTCDataChannel: run.environment.hasWebRTCDataChannel },
    };
  },

  (run) => {
    const m = ruleMessages(run.locale).env;
    const ok = run.environment.hasGetUserMedia;
    return {
      id: 'env.media-api',
      group: 'env',
      status: ok ? 'pass' : 'warn',
      title: ok ? m.mediaApiOkTitle : m.mediaApiFailTitle,
      conclusion: ok ? m.mediaApiOkConclusion : m.mediaApiFailConclusion,
      advice: ok ? null : m.mediaApiFailAdvice,
      evidence: { hasGetUserMedia: ok },
    };
  },
];
