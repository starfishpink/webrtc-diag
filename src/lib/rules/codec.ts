import type { Finding } from '../normalize/types';
import { ruleMessages } from './messages';
import type { Rule } from './types';

export const codecRules: Rule[] = [
  (run): Finding | null => {
    const capabilities = run.capabilities;
    if (!capabilities) return null;
    const m = ruleMessages(run.locale).codec;
    const { video, audio } = capabilities;

    if (video.length === 0 && audio.length === 0) {
      return {
        id: 'codec.unavailable',
        group: 'codec',
        status: 'skip',
        title: m.unavailableTitle,
        conclusion: m.unavailableConclusion,
        advice: m.unavailableAdvice,
        evidence: { videoCodecs: 0, audioCodecs: 0 },
      };
    }

    return {
      id: 'codec.summary',
      group: 'codec',
      status: 'info',
      title: m.summaryTitle,
      conclusion: m.summaryConclusion(video.length, audio.length),
      advice: null,
      evidence: { video: video.join(', '), audio: audio.join(', ') },
    };
  },

  (run) => {
    const video = run.capabilities?.video ?? [];
    if (video.length === 0 || video.includes('video/vp8')) return null;
    const m = ruleMessages(run.locale).codec;
    return {
      id: 'codec.vp8-missing',
      group: 'codec',
      status: 'warn',
      title: m.vp8MissingTitle,
      conclusion: m.vp8MissingConclusion,
      advice: m.vp8MissingAdvice,
      evidence: { videoCodecs: video.join(', ') },
    };
  },

  (run) => {
    const audio = run.capabilities?.audio ?? [];
    if (audio.length === 0 || audio.includes('audio/opus')) return null;
    const m = ruleMessages(run.locale).codec;
    return {
      id: 'codec.opus-missing',
      group: 'codec',
      status: 'warn',
      title: m.opusMissingTitle,
      conclusion: m.opusMissingConclusion,
      advice: m.opusMissingAdvice,
      evidence: { audioCodecs: audio.join(', ') },
    };
  },
];
