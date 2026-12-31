import type { Finding, MediaProbeResult, MediaResult } from '../normalize/types';
import { maskText } from '../report/mask';
import { ruleMessages, type RuleMessages } from './messages';
import type { Rule } from './types';

type ProbeKind = 'audio' | 'video';

interface KindText {
  okTitle: string;
  okConclusion: (count: number) => string;
  missingTitle: string;
  missingConclusion: string;
  missingAdvice: string;
  deniedTitle: string;
  deniedConclusion: string;
  deniedAdvice: string;
  errorTitle: string;
  errorConclusion: string;
  errorAdvice: string;
}

function kindText(m: RuleMessages['media'], kind: ProbeKind): KindText {
  return kind === 'audio'
    ? {
        okTitle: m.audioOkTitle,
        okConclusion: m.audioOkConclusion,
        missingTitle: m.audioMissingTitle,
        missingConclusion: m.audioMissingConclusion,
        missingAdvice: m.audioMissingAdvice,
        deniedTitle: m.audioDeniedTitle,
        deniedConclusion: m.audioDeniedConclusion,
        deniedAdvice: m.audioDeniedAdvice,
        errorTitle: m.audioErrorTitle,
        errorConclusion: m.audioErrorConclusion,
        errorAdvice: m.audioErrorAdvice,
      }
    : {
        okTitle: m.videoOkTitle,
        okConclusion: m.videoOkConclusion,
        missingTitle: m.videoMissingTitle,
        missingConclusion: m.videoMissingConclusion,
        missingAdvice: m.videoMissingAdvice,
        deniedTitle: m.videoDeniedTitle,
        deniedConclusion: m.videoDeniedConclusion,
        deniedAdvice: m.videoDeniedAdvice,
        errorTitle: m.videoErrorTitle,
        errorConclusion: m.videoErrorConclusion,
        errorAdvice: m.videoErrorAdvice,
      };
}

/**
 * Turns one probe result into a finding. Microphone and camera are judged
 * separately so a missing camera is reported as "no camera" rather than as a
 * permission denial or a generic failure.
 */
function probeFinding(
  kind: ProbeKind,
  probe: MediaProbeResult,
  m: RuleMessages['media'],
): Finding {
  const text = kindText(m, kind);
  const base = {
    group: 'media' as const,
    evidence: {
      requested: true,
      device: kind,
      state: probe.state,
      inputCount: probe.inputCount,
      error: probe.error ? maskText(probe.error) : null,
    },
  };

  if (probe.state === 'denied') {
    return {
      ...base,
      id: `media.${kind}`,
      status: 'skip',
      title: text.deniedTitle,
      conclusion: text.deniedConclusion,
      advice: text.deniedAdvice,
    };
  }

  if (probe.state === 'error') {
    return {
      ...base,
      id: `media.${kind}`,
      status: 'warn',
      title: text.errorTitle,
      conclusion: text.errorConclusion,
      advice: text.errorAdvice,
    };
  }

  if (probe.state === 'not-found' || probe.inputCount === 0) {
    return {
      ...base,
      id: `media.${kind}`,
      status: 'warn',
      title: text.missingTitle,
      conclusion: text.missingConclusion,
      advice: text.missingAdvice,
    };
  }

  const count = probe.inputCount ?? 0;
  return {
    ...base,
    id: `media.${kind}`,
    status: 'pass',
    title: text.okTitle,
    conclusion: text.okConclusion(count),
    advice: null,
  };
}

const mediaRule: Rule = (run): Finding | Finding[] | null => {
  const media: MediaResult | null = run.media;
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

  return [probeFinding('audio', media.audio, m), probeFinding('video', media.video, m)];
};

export const mediaRules: Rule[] = [mediaRule];
