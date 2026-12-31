import type { Locale } from '../lib/normalize/types';

/**
 * Copy for the landing page. Kept deliberately short: the layout, icons and
 * interactions carry the message; strings here are labels, not explanations.
 */
export type CheckIcon = 'ice' | 'alert' | 'nat' | 'turn' | 'loop' | 'codec' | 'device';
export type PrivacyIcon = 'upload' | 'key' | 'mask' | 'link' | 'eye' | 'cookie';

export interface LandingContent {
  meta: { title: string; description: string };
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryCta: string;
    secondaryCta: string;
    chips: string[];
    preview: {
      label: string;
      items: Array<{ name: string; state: 'pass' | 'warn' | 'info' }>;
    };
  };
  run: { title: string };
  what: {
    title: string;
    rows: Array<{ icon: CheckIcon; check: string; tag: string; tells: string }>;
  };
  how: {
    title: string;
    steps: Array<{ title: string; body: string }>;
  };
  privacy: {
    title: string;
    items: Array<{ icon: PrivacyIcon; strong: string; body: string }>;
  };
  faq: { title: string; items: Array<{ question: string; answer: string }> };
}

const en: LandingContent = {
  meta: {
    title: 'WebRTC Diag — find out why your WebRTC connection fails',
    description:
      'Run STUN, NAT, TURN (UDP/TCP/TLS), codec and loopback checks in your browser and get one shareable diagnostic report. No account, no backend, no upload.',
  },
  hero: {
    eyebrow: 'Open-source WebRTC diagnostics · in your browser',
    title: 'Find out why your WebRTC connection fails',
    lead: 'STUN, NAT, TURN relay and forwarding, codecs and loopback — one run, one report you can send to a colleague or your TURN provider.',
    primaryCta: 'Run the diagnostic',
    secondaryCta: 'See what it checks',
    chips: ['Nothing uploaded', 'No account', 'MIT licensed'],
    preview: {
      label: 'Sample report',
      items: [
        { name: 'ICE candidates', state: 'pass' },
        { name: 'NAT behaviour', state: 'warn' },
        { name: 'TURN relay', state: 'pass' },
        { name: 'Loopback baseline', state: 'pass' },
        { name: 'Codecs', state: 'info' },
      ],
    },
  },
  run: {
    title: 'Run a diagnostic',
  },
  what: {
    title: 'What it checks',
    rows: [
      {
        icon: 'ice',
        check: 'ICE candidate gathering',
        tag: 'STUN',
        tells: 'Host, srflx and relay candidates, and which STUN servers answered',
      },
      {
        icon: 'alert',
        check: 'Candidate errors',
        tag: 'ICE',
        tells: 'Error codes such as 401, 438 and 701 from the ICE stack',
      },
      {
        icon: 'nat',
        check: 'NAT behaviour',
        tag: 'STUN',
        tells: 'Cone-like or symmetric-ish, from two STUN mappings of one port',
      },
      {
        icon: 'turn',
        check: 'TURN reachability',
        tag: 'TURN',
        tells: 'Relay allocation over UDP / TCP / TLS plus a relayed DataChannel test',
      },
      {
        icon: 'loop',
        check: 'Loopback baseline',
        tag: 'Baseline',
        tells: 'RTT and throughput between two peer connections in this page',
      },
      {
        icon: 'codec',
        check: 'Codec capabilities',
        tag: 'Codec',
        tells: 'Send support for VP8, VP9, AV1, Opus and friends',
      },
      {
        icon: 'device',
        check: 'Device check',
        tag: 'Optional',
        tells: 'Camera and microphone, only after you allow access',
      },
    ],
  },
  how: {
    title: 'How the report is built',
    steps: [
      { title: 'Collect', body: 'Standard browser APIs only, every check with a hard timeout.' },
      { title: 'Normalise', body: 'Events fold into one typed document; credentials stay in memory.' },
      { title: 'Evaluate', body: 'Deterministic rules emit status, conclusion, advice and evidence.' },
      { title: 'Share', body: 'PDF, JSON or a parameter link that rebuilds the report locally.' },
    ],
  },
  privacy: {
    title: 'Privacy by default',
    items: [
      { icon: 'upload', strong: 'Nothing is uploaded', body: 'Collection, rules and rendering run locally.' },
      { icon: 'key', strong: 'Credentials are never kept', body: 'Used for one probe, never written to the report.' },
      { icon: 'mask', strong: 'IPs are masked', body: 'stun:203.0.113.10 → stun:203.0.113.x' },
      { icon: 'link', strong: 'Links carry no report data', body: 'Masked parameters live in the URL fragment.' },
      { icon: 'eye', strong: 'Device check is off by default', body: 'Runs only when you allow it, stops right after.' },
      { icon: 'cookie', strong: 'No analytics, cookies or accounts', body: 'Nothing to sign up for, nothing to track.' },
    ],
  },
  faq: {
    title: 'Questions',
    items: [
      {
        question: 'How is this different from the Trickle ICE sample or chrome://webrtc-internals?',
        answer:
          'Those show raw candidates or raw stats to the person sitting at the browser. This tool interprets the same signals with a fixed rule table and produces a report someone else can read: status, conclusion, next step, and the evidence behind each finding.',
      },
      {
        question: 'Is there AI in the diagnosis?',
        answer:
          'No. Findings come from deterministic rules, so they are reproducible and testable — and no TURN endpoint or public IP has to be sent to a third-party model for the tool to work.',
      },
      {
        question: 'Does the loopback test measure my internet speed?',
        answer:
          'No. It connects two peer connections inside the same page and reports a browser-stack baseline. A real call also crosses the network at both ends.',
      },
      {
        question: 'Is my report uploaded when I share the link?',
        answer:
          "No. The link's fragment carries only the masked run parameters — never credentials or raw IP addresses — and the report page recomputes the findings from them. Nothing is trimmed, so the shared report matches the original.",
      },
      {
        question: 'Which browsers are supported?',
        answer:
          'Current Chrome, Edge, Firefox and Safari on a secure context (HTTPS or localhost). Some fields depend on what each browser exposes; missing values are reported as not observed rather than guessed.',
      },
      {
        question: 'Can it find the problem on the other side of the call?',
        answer:
          'No single-sided run can see the peer. It reports what this browser and network observed, and each finding states what that does — and does not — prove.',
      },
    ],
  },
};

const zh: LandingContent = {
  meta: {
    title: 'WebRTC Diag — 找出 WebRTC 连接失败的原因',
    description:
      '在浏览器中运行 STUN、NAT、TURN（UDP/TCP/TLS）、编解码器与回环检查，生成一份可分享的诊断报告。无需账号、无后端、不上传任何数据。',
  },
  hero: {
    eyebrow: '开源 WebRTC 诊断 · 浏览器内运行',
    title: '找出 WebRTC 连不上的原因',
    lead: 'STUN、NAT、TURN 中继与转发、编解码器、回环基线——一次运行，生成一份能直接发给同事或 TURN 服务商的报告。',
    primaryCta: '运行诊断',
    secondaryCta: '查看检查内容',
    chips: ['不上传数据', '无需账号', 'MIT 开源'],
    preview: {
      label: '示例报告',
      items: [
        { name: 'ICE 候选', state: 'pass' },
        { name: 'NAT 行为', state: 'warn' },
        { name: 'TURN 中继', state: 'pass' },
        { name: '回环基线', state: 'pass' },
        { name: '编解码器', state: 'info' },
      ],
    },
  },
  run: {
    title: '运行诊断',
  },
  what: {
    title: '检查内容',
    rows: [
      {
        icon: 'ice',
        check: 'ICE 候选收集',
        tag: 'STUN',
        tells: 'host、srflx、relay 候选，以及哪些 STUN 服务器有响应',
      },
      {
        icon: 'alert',
        check: '候选错误',
        tag: 'ICE',
        tells: '401、438、701 等 onicecandidateerror 错误码',
      },
      {
        icon: 'nat',
        check: 'NAT 行为',
        tag: 'STUN',
        tells: '同一端口的两次 STUN 映射，推断锥型或对称型',
      },
      {
        icon: 'turn',
        check: 'TURN 可达性',
        tag: 'TURN',
        tells: 'UDP / TCP / TLS 中继分配，外加经中继的 DataChannel 实测',
      },
      {
        icon: 'loop',
        check: '回环基线',
        tag: '基线',
        tells: '页内两个对等连接之间的往返时延与吞吐',
      },
      {
        icon: 'codec',
        check: '编解码器能力',
        tag: 'Codec',
        tells: 'VP8、VP9、AV1、Opus 等发送能力',
      },
      {
        icon: 'device',
        check: '设备检查',
        tag: '可选',
        tells: '麦克风与摄像头可用性，需你授权后运行',
      },
    ],
  },
  how: {
    title: '报告如何生成',
    steps: [
      { title: '采集', body: '只用标准浏览器 API，每项检查都有硬超时。' },
      { title: '归一化', body: '原始事件折叠成一份类型化文档，凭据只留在内存。' },
      { title: '判定', body: '确定性规则输出状态、结论、建议与证据。' },
      { title: '分享', body: 'PDF、JSON 或参数化链接，分享页在本地重算。' },
    ],
  },
  privacy: {
    title: '默认保护隐私',
    items: [
      { icon: 'upload', strong: '不上传任何内容', body: '采集、判定与渲染全部在本机完成。' },
      { icon: 'key', strong: '凭据不留存', body: '只用于一次探测，不会写进报告。' },
      { icon: 'mask', strong: 'IP 自动打码', body: 'stun:203.0.113.10 → stun:203.0.113.x' },
      { icon: 'link', strong: '链接不携带报告数据', body: '打码后的参数只放在 URL fragment 里。' },
      { icon: 'eye', strong: '设备检查默认关闭', body: '授权后才运行，结束即停止轨道。' },
      { icon: 'cookie', strong: '无统计、无 Cookie、无账号', body: '没有需要注册的东西，也没有追踪。' },
    ],
  },
  faq: {
    title: '常见问题',
    items: [
      {
        question: '它和 Trickle ICE 示例或 chrome://webrtc-internals 有什么区别？',
        answer:
          '它们只是把原始候选或原始统计展示给坐在浏览器前的人。本工具用固定的规则表解读这些信号，并生成一份别人也能读懂的报告：状态、结论、下一步建议，以及每条结论背后的证据。',
      },
      {
        question: '诊断里用了 AI 吗？',
        answer:
          '没有。所有结论都来自确定性规则，可复现、可测试，也不需要把任何 TURN 端点或公网 IP 发给第三方模型。',
      },
      {
        question: '回环测试是在测我的网速吗？',
        answer:
          '不是。它连接的是同一页面中的两个对等连接，报告的只是浏览器协议栈的基线。真实通话两端还要经过网络。',
      },
      {
        question: '分享链接时会上传我的报告吗？',
        answer:
          '不会。链接的 fragment 只携带打码后的运行参数——不含凭据和原始 IP 地址——分享页会在本地用这些参数重算检查结论。参数不会被精简，因此分享页看到的报告与原始报告完全一致。',
      },
      {
        question: '支持哪些浏览器？',
        answer:
          '安全上下文（HTTPS 或 localhost）下较新的 Chrome、Edge、Firefox 和 Safari。部分字段取决于各浏览器暴露的信息；缺失的值会报告为“未观测到”，而不是猜测。',
      },
      {
        question: '它能找出通话另一端的问题吗？',
        answer:
          '不能。单端运行看不到对端。它只报告当前浏览器和网络观测到的情况，每条结论也会说明它能证明什么、不能证明什么。',
      },
    ],
  },
};

export const LANDING: Record<Locale, LandingContent> = { en, zh };

export function landingContent(locale: Locale): LandingContent {
  return LANDING[locale] ?? LANDING.en;
}
