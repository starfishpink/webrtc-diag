import type { Finding } from '../normalize/types';
import { maskText } from '../report/mask';
import { ruleMessages } from './messages';
import type { Rule } from './types';

const mediaRule: Rule = (run): Finding | Finding[] | null => {
  const media = run.media;
  const m = ruleMessages(run.locale).media;
  if (!media || !media.requested) {
    return {
      id: 'media.not-run',
      group: 'media',
      status: 'skip',
      title: m.notRunTitle,
      conclusion: m.notRunConclusion,
      advice: m.notRunAdvice,
      evidence: { requested: false },
    };
  }

  if (media.state === 'denied') {
    return {
      id: 'media.permission-denied',
      group: 'media',
      status: 'skip',
      title: m.deniedTitle,
      conclusion: m.deniedConclusion,
      advice: m.deniedAdvice,
      evidence: { requested: true, state: 'denied' },
    };
  }

  if (media.state === 'error') {
    return {
      id: 'media.error',
      group: 'media',
      status: 'warn',
      title: m.errorTitle,
      conclusion: m.errorConclusion,
      advice: m.errorAdvice,
      evidence: { requested: true, state: 'error', error: media.error ? maskText(media.error) : null },
    };
  }

  if (media.state === 'granted') {
    const audio = media.audioInputs ?? 0;
    const video = media.videoInputs ?? 0;
    if (audio === 0 && video === 0) {
      return {
        id: 'media.no-devices',
        group: 'media',
        status: 'warn',
        title: m.noDevicesTitle,
        conclusion: m.noDevicesConclusion,
        advice: m.noDevicesAdvice,
        evidence: { requested: true, state: 'granted', audioInputs: audio, videoInputs: video },
      };
    }
    return {
      id: 'media.devices-ok',
      group: 'media',
      status: 'pass',
      title: m.devicesOkTitle,
      conclusion: m.devicesOkConclusion,
      advice: null,
      evidence: { requested: true, state: 'granted', audioInputs: audio, videoInputs: video },
    };
  }

  return null;
};

export const mediaRules: Rule[] = [mediaRule];
