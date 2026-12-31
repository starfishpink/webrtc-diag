import type { Locale } from '../lib/normalize/types';

/**
 * Copy for the landing page. A few strings contain trusted `<code>` markup
 * written here in source (never user input) and are rendered with `set:html`.
 */
export interface LandingContent {
  meta: { title: string; description: string };
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryCta: string;
    secondaryCta: string;
    note: string;
  };
  run: { title: string; lead: string };
  what: {
    title: string;
    lead: string;
    columns: [string, string];
    rows: Array<{ check: string; tells: string }>;
  };
  how: {
    title: string;
    lead: string;
    steps: Array<{ title: string; body: string }>;
    callout: { title: string; items: string[] };
  };
  privacy: {
    title: string;
    lead: string;
    items: Array<{ strong: string; body?: string }>;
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
    eyebrow: 'Open-source WebRTC diagnostics · runs in your browser',
    title: 'Find out why your WebRTC connection fails',
    lead: 'Run the checks a support engineer would run by hand — STUN, NAT behaviour, TURN allocation and relay traffic over UDP, TCP and TLS, codecs and a loopback baseline — and get one readable report you can send to a colleague, a support team, or your TURN provider, or compare against another report.',
    primaryCta: 'Run the diagnostic',
    secondaryCta: 'See what it checks',
    note: 'No account, no install, no upload. The report is built in this tab.',
  },
  run: {
    title: 'Run a diagnostic',
    lead: 'Enter the STUN servers you use, and TURN credentials if you want relay checks. Nothing you type is sent anywhere except to those servers as part of the probe itself.',
  },
  what: {
    title: 'What it checks',
    lead: 'Every check maps to a rule with a fixed status, conclusion and next step. Missing inputs are reported as not measured — never as a guessed pass or fail.',
    columns: ['Check', 'What it tells you'],
    rows: [
      {
        check: 'ICE candidate gathering',
        tells: 'Whether host, srflx and relay candidates appear, and which STUN servers answered.',
      },
      {
        check: 'Candidate errors',
        tells:
          '<code>onicecandidateerror</code> codes such as 401 / 438 (TURN credentials), 701 (name resolution) and timeouts.',
      },
      {
        check: 'NAT behaviour',
        tells:
          'Whether the network looks cone-like or symmetric-ish, inferred by comparing the mapped ports two STUN lookups report for the same local port.',
      },
      {
        check: 'TURN reachability',
        tells:
          'Relay allocation over UDP, TCP and TLS, plus an end-to-end DataChannel traffic test through the relay, with separate verdicts for auth failure, unreachable server, DNS problems and other errors.',
      },
      {
        check: 'Loopback baseline',
        tells:
          'DataChannel round-trip time and throughput between two peer connections in the same page — a browser-stack baseline, not internet speed.',
      },
      {
        check: 'Codec capabilities',
        tells: 'What this browser can send: VP8, VP9, AV1, Opus, and friends.',
      },
      {
        check: 'Device check (optional)',
        tells: 'Camera and microphone availability, only after you allow access.',
      },
    ],
  },
  how: {
    title: 'How the report is built',
    lead: 'Collection, evaluation and rendering are separate stages. The rule engine is a pure function over one typed document, so every finding can be traced back to an observed value.',
    steps: [
      {
        title: 'Collect',
        body: 'Standard browser APIs only: <code>RTCPeerConnection</code>, <code>onicecandidateerror</code>, <code>RTCRtpSender.getCapabilities</code>, and <code>getUserMedia</code> if you opt in. Every check has a hard timeout.',
      },
      {
        title: 'Normalise',
        body: 'Raw events fold into one typed JSON document. Credentials stay in memory and are dropped before a report exists.',
      },
      {
        title: 'Evaluate',
        body: 'A deterministic rule table turns the run into findings: status, conclusion, advice, and the evidence that supports it. No model, no guesswork.',
      },
      {
        title: 'Render & share',
        body: 'The report prints to PDF, downloads as JSON, or travels as a compact link fragment that never touches a server. The same JSON or share link from another device can be imported to compare two reports side by side.',
      },
    ],
    callout: {
      title: 'Honest wording is part of the product',
      items: [
        'NAT type is always an inference — “looks symmetric”, never “is symmetric”.',
        'Loopback results are labelled a browser baseline, never “internet speed”.',
        'If a value was not observed, the report says so; a likely cause goes in the advice, not the conclusion.',
      ],
    },
  },
  privacy: {
    title: 'Privacy by default',
    lead: 'These are hard requirements of the design, not settings you have to find.',
    items: [
      {
        strong: 'Nothing is uploaded.',
        body: 'Collection, rules and rendering all run client-side; there is no backend in this release.',
      },
      {
        strong: 'TURN credentials never leave memory.',
        body: 'They are used for the probe only — never stored, logged, or included in a report or share link.',
      },
      {
        strong: 'IP addresses are masked before a report exists.',
        body: 'Inputs such as <code>stun:203.0.113.10</code> become <code>stun:203.0.113.x</code>, and candidate addresses are not copied into findings.',
      },
      {
        strong: 'Share links carry only masked parameters in the URL fragment.',
        body: 'The report page rebuilds the findings from them locally; fragments are never sent to servers during normal navigation.',
      },
      {
        strong: 'The device check is opt-in.',
        body: 'It runs only if you tick it, and tracks are stopped right after.',
      },
      { strong: 'No analytics, no cookies, no accounts.' },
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
    eyebrow: '开源 WebRTC 诊断工具 · 在浏览器中运行',
    title: '找出 WebRTC 连接失败的原因',
    lead: '运行支持工程师通常会手动执行的检查——STUN、NAT 行为、TURN 中继分配与实际转发（UDP、TCP 和 TLS）、编解码器以及回环基线——生成一份可读的报告，发给同事、支持团队或你的 TURN 服务商，还能和另一份报告并排对比。',
    primaryCta: '运行诊断',
    secondaryCta: '查看检查内容',
    note: '无需账号、无需安装、无需上传。报告就在当前标签页中生成。',
  },
  run: {
    title: '运行诊断',
    lead: '填写你使用的 STUN 服务器；如需检查中继，再填写 TURN 凭据。你输入的内容只会作为探测请求发给这些服务器，不会发送到其他地方。',
  },
  what: {
    title: '检查内容',
    lead: '每一项检查都对应一条规则，有固定的状态、结论和下一步建议。缺少输入时只会报告“未测量”，绝不会猜测通过或失败。',
    columns: ['检查项', '告诉你什么'],
    rows: [
      {
        check: 'ICE 候选收集',
        tells: '是否出现 host、srflx 和 relay 候选，以及哪些 STUN 服务器返回了响应。',
      },
      {
        check: '候选错误',
        tells:
          '<code>onicecandidateerror</code> 错误码，例如 401 / 438（TURN 凭据）、701（域名解析）以及超时。',
      },
      {
        check: 'NAT 行为',
        tells:
          '通过比较两次 STUN 查询对同一本地端口返回的映射端口，推断网络更像锥型还是对称型。',
      },
      {
        check: 'TURN 可达性',
        tells:
          '分别通过 UDP、TCP 和 TLS 做中继分配，并让两个对等连接经中继实际交换 DataChannel 数据；对鉴权失败、服务器不可达、DNS 问题和其他错误给出不同判定。',
      },
      {
        check: '回环基线',
        tells:
          '同一页面中两个对等连接之间的 DataChannel 往返时延和吞吐——这是浏览器协议栈的基线，不代表公网速度。',
      },
      {
        check: '编解码器能力',
        tells: '当前浏览器可发送的编码：VP8、VP9、AV1、Opus 等。',
      },
      {
        check: '设备检查（可选）',
        tells: '仅在你允许访问后，检查摄像头和麦克风是否可用。',
      },
    ],
  },
  how: {
    title: '报告如何生成',
    lead: '采集、判定和渲染是相互独立的阶段。规则引擎是一个只依赖单份类型化文档的纯函数，因此每条结论都能追溯到具体的观测值。',
    steps: [
      {
        title: '采集',
        body: '只使用浏览器标准 API：<code>RTCPeerConnection</code>、<code>onicecandidateerror</code>、<code>RTCRtpSender.getCapabilities</code>，以及你主动勾选后的 <code>getUserMedia</code>。每项检查都有硬性超时。',
      },
      {
        title: '归一化',
        body: '把原始事件折叠成一份类型化的 JSON 文档。凭据只保留在内存中，在报告生成前就会被丢弃。',
      },
      {
        title: '判定',
        body: '确定性的规则表把本次运行转成检查结论：状态、结论、建议，以及支撑它们的证据。不使用模型，不靠猜测。',
      },
      {
        title: '渲染与分享',
        body: '报告可以打印为 PDF、下载为 JSON，或通过一段精简的链接 fragment 分享，全程不经过服务器。对方发来的报告 JSON 或分享链接也可以导入，在本机把两份报告并排对比。',
      },
    ],
    callout: {
      title: '措辞严谨本身就是产品的一部分',
      items: [
        'NAT 类型始终只是推断——说“看起来是对称型”，绝不说“一定是对称型”。',
        '回环结果会明确标注为浏览器基线，绝不说成“网速”。',
        '没有观测到的值会如实说明；可能的原因写在建议里，而不是结论里。',
      ],
    },
  },
  privacy: {
    title: '默认保护隐私',
    lead: '这些是设计中的硬性要求，而不是需要你去找的开关。',
    items: [
      {
        strong: '不上传任何内容。',
        body: '采集、规则和渲染全部在客户端完成；当前版本没有后端。',
      },
      {
        strong: 'TURN 凭据永不离开内存。',
        body: '它们只用于本次探测——不存储、不记录日志，也不会进入报告或分享链接。',
      },
      {
        strong: 'IP 地址在报告生成前就已打码。',
        body: '类似 <code>stun:203.0.113.10</code> 的输入会变成 <code>stun:203.0.113.x</code>，候选地址不会复制到检查结论中。',
      },
      {
        strong: '分享链接只在 URL fragment 中携带打码后的参数。',
        body: '分享页会在本地用这些参数重建检查结论；正常导航时 fragment 不会发送到服务器。',
      },
      {
        strong: '设备检查需要主动开启。',
        body: '只有你勾选后才会运行，并且结束后立即停止音视频轨道。',
      },
      { strong: '无统计、无 Cookie、无账号。' },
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
