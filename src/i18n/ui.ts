import type { CheckGroup, FindingStatus, Locale } from '../lib/normalize/types';

/**
 * UI strings for the interactive parts of the site. Rule-generated finding
 * text lives in `src/lib/rules/messages.ts` because it is part of the report
 * payload, while this file covers chrome, forms, buttons and labels.
 */
export interface UiStrings {
  site: {
    navAria: string;
    navWhat: string;
    navHow: string;
    navPrivacy: string;
    navRun: string;
    footerTagline: string;
    footerPrivacy: string;
    /** Label for the link that switches to the other language, e.g. "中文". */
    switchTo: string;
    switchAria: string;
  };
  index: {
    title: string;
    description: string;
  };
  test: {
    stages: Record<'env' | 'ice' | 'nat' | 'turn' | 'capabilities' | 'loopback' | 'media', string>;
    stunLabel: string;
    stunHint: string;
    turnLabel: string;
    optional: string;
    turnHint: string;
    turnUriAria: string;
    turnUserPlaceholder: string;
    turnUserAria: string;
    turnCredentialPlaceholder: string;
    turnCredentialAria: string;
    remove: string;
    addTurn: string;
    loopbackLabel: string;
    loopbackHint: string;
    devicesLabel: string;
    devicesHint: string;
    running: string;
    runAgain: string;
    runDiagnostic: string;
    cancel: string;
    typicalRun: string;
    privacyLine: string;
    progressAria: string;
    statusLabels: { pending: string; running: string; done: string; skipped: string };
    errorPrefix: string;
    cancelledNotice: string;
    shareLongNote: (length: number) => string;
  };
  report: {
    aria: string;
    eyebrow: string;
    onPlatform: (browser: string, platform: string) => string;
    generated: (date: string, name: string, version: string) => string;
    secureContext: string;
    notSecureContext: string;
    copyIdle: string;
    copyCopied: string;
    copyFailed: string;
    downloadJson: string;
    printPdf: string;
    summaryAria: string;
    summaryLabels: Record<FindingStatus, string>;
    none: string;
    credentials: (state: 'masked' | 'absent') => string;
    groups: Record<CheckGroup, string>;
    statuses: Record<FindingStatus, string>;
    whatToTry: string;
    evidence: string;
    footer: string;
    /** Shown when the report text language differs from the page language. */
    reportLanguageNote: (reportLocale: Locale) => string;
  };
  shared: {
    viewingNote: string;
    runOwn: string;
    emptyTitle: string;
    emptyBody: string;
    unsupportedTitle: string;
    unsupportedBody: string;
    damagedTitle: string;
    damagedBody: string;
    runDiagnostic: string;
    runNew: string;
  };
  reportPage: {
    title: string;
    description: string;
  };
}

const en: UiStrings = {
  site: {
    navAria: 'Primary',
    navWhat: 'What it checks',
    navHow: 'How it works',
    navPrivacy: 'Privacy',
    navRun: 'Run the test',
    footerTagline: 'webrtc-diag · pre-alpha · runs entirely in your browser',
    footerPrivacy: 'No accounts. No backend. No tracking.',
    switchTo: '中文',
    switchAria: 'Switch to Chinese',
  },
  index: {
    title: 'WebRTC Diag — find out why your WebRTC connection fails',
    description:
      'Run STUN, NAT, TURN (UDP/TCP/TLS), codec and loopback checks in your browser and get one shareable diagnostic report. No account, no backend, no upload.',
  },
  test: {
    stages: {
      env: 'Environment',
      ice: 'ICE candidate gathering',
      nat: 'NAT comparison (two STUN lookups)',
      turn: 'TURN relay probes (UDP / TCP / TLS)',
      capabilities: 'Codec capabilities',
      loopback: 'Loopback baseline',
      media: 'Device check',
    },
    stunLabel: 'STUN servers',
    stunHint: 'One URI per line. Used to discover your public address and to compare NAT mappings.',
    turnLabel: 'TURN servers',
    optional: 'optional',
    turnHint:
      'Tested separately over UDP, TCP and TLS. Credentials are used for the probe only and never appear in the report.',
    turnUriAria: 'TURN URI',
    turnUserPlaceholder: 'username',
    turnUserAria: 'TURN username',
    turnCredentialPlaceholder: 'credential',
    turnCredentialAria: 'TURN credential',
    remove: 'Remove',
    addTurn: '+ Add TURN server',
    loopbackLabel: 'Run the loopback baseline',
    loopbackHint: '(in-page DataChannel, not internet speed)',
    devicesLabel: 'Check camera and microphone',
    devicesHint: '(asks for permission)',
    running: 'Running…',
    runAgain: 'Run again',
    runDiagnostic: 'Run diagnostic',
    cancel: 'Cancel',
    typicalRun: 'Typical run: 5–15 seconds.',
    privacyLine:
      'Everything runs in this browser tab. Nothing is uploaded — not the servers you enter, not the results.',
    progressAria: 'Progress',
    statusLabels: { pending: '', running: 'running', done: 'done', skipped: 'skipped' },
    errorPrefix: 'The run failed: ',
    cancelledNotice:
      'The run was cancelled early. Checks that had not finished are reported as skipped; run again for a complete report.',
    shareLongNote: (length) =>
      `This run produced an unusually long share link (${length} characters). Some chat apps truncate long links; use "Download JSON" to keep the full report.`,
  },
  report: {
    aria: 'Diagnostic report',
    eyebrow: 'WebRTC diagnostic report',
    onPlatform: (browser, platform) => `${browser} on ${platform}`,
    generated: (date, name, version) => `Generated ${date} · ${name} ${version}`,
    secureContext: 'secure context',
    notSecureContext: 'not a secure context',
    copyIdle: 'Copy share link',
    copyCopied: 'Copied',
    copyFailed: 'Copy failed',
    downloadJson: 'Download JSON',
    printPdf: 'Print / PDF',
    summaryAria: 'Summary',
    summaryLabels: {
      fail: 'failed',
      warn: 'warnings',
      pass: 'passed',
      info: 'info',
      skip: 'skipped',
    },
    none: 'none',
    credentials: (state) => (state === 'masked' ? 'credentials masked' : 'no credentials'),
    groups: {
      env: 'Environment',
      ice: 'ICE gathering',
      nat: 'NAT behaviour',
      turn: 'TURN relay',
      loopback: 'Loopback baseline',
      codec: 'Codecs',
      media: 'Devices',
    },
    statuses: {
      pass: 'Pass',
      warn: 'Warning',
      fail: 'Fail',
      info: 'Info',
      skip: 'Skipped',
    },
    whatToTry: 'What to try:',
    evidence: 'Evidence',
    footer:
      'Generated locally in your browser. This report contains no TURN credentials, IP addresses in the inputs are masked, and the share link stores the collected parameters in the URL fragment, which is never sent to a server — the report page rebuilds the findings from them.',
    reportLanguageNote: (reportLocale) =>
      `This report was written in ${reportLocale === 'zh' ? 'Chinese' : 'English'} when it was generated; the findings below keep that language.`,
  },
  shared: {
    viewingNote: 'You are viewing a shared report.',
    runOwn: 'Run your own diagnostic',
    emptyTitle: 'No report in this link',
    emptyBody:
      "This page shows a report that is stored inside the link's fragment. Nothing to decode was found here.",
    unsupportedTitle: 'This report was created by a newer version',
    unsupportedBody:
      'The link uses a report format this page cannot read yet. Open it on the site that produced it, or run a fresh diagnostic here.',
    damagedTitle: 'This link is damaged or incomplete',
    damagedBody:
      'The report payload in the link could not be decoded. Long links are sometimes cut off when copied — ask for it again, or run a new diagnostic.',
    runDiagnostic: 'Run a diagnostic',
    runNew: 'Run a new diagnostic',
  },
  reportPage: {
    title: 'Shared WebRTC diagnostic report',
    description: 'A WebRTC diagnostic report shared from WebRTC Diag.',
  },
};

const zh: UiStrings = {
  site: {
    navAria: '主导航',
    navWhat: '检查内容',
    navHow: '工作原理',
    navPrivacy: '隐私',
    navRun: '开始检测',
    footerTagline: 'webrtc-diag · 预发布版 · 完全在你的浏览器中运行',
    footerPrivacy: '无需账号 · 无后端 · 无追踪',
    switchTo: 'English',
    switchAria: '切换到英文',
  },
  index: {
    title: 'WebRTC Diag — 找出 WebRTC 连接失败的原因',
    description:
      '在浏览器中运行 STUN、NAT、TURN（UDP/TCP/TLS）、编解码器与回环检查，生成一份可分享的诊断报告。无需账号、无后端、不上传任何数据。',
  },
  test: {
    stages: {
      env: '运行环境',
      ice: 'ICE 候选收集',
      nat: 'NAT 对比（两次 STUN 查询）',
      turn: 'TURN 中继探测（UDP / TCP / TLS）',
      capabilities: '编解码器能力',
      loopback: '回环基线',
      media: '设备检查',
    },
    stunLabel: 'STUN 服务器',
    stunHint: '每行一个 URI。用于发现你的公网地址，并比较 NAT 映射。',
    turnLabel: 'TURN 服务器',
    optional: '可选',
    turnHint: '分别通过 UDP、TCP 和 TLS 测试。凭据仅用于本次探测，绝不会出现在报告中。',
    turnUriAria: 'TURN URI',
    turnUserPlaceholder: '用户名',
    turnUserAria: 'TURN 用户名',
    turnCredentialPlaceholder: '凭据',
    turnCredentialAria: 'TURN 凭据',
    remove: '移除',
    addTurn: '+ 添加 TURN 服务器',
    loopbackLabel: '运行回环基线',
    loopbackHint: '（页内 DataChannel，不代表公网速度）',
    devicesLabel: '检查摄像头和麦克风',
    devicesHint: '（会请求权限）',
    running: '运行中…',
    runAgain: '重新运行',
    runDiagnostic: '运行诊断',
    cancel: '取消',
    typicalRun: '通常耗时 5–15 秒。',
    privacyLine: '所有操作都在这个浏览器标签页中完成，不会上传任何内容——包括你填写的服务器和检测结果。',
    progressAria: '进度',
    statusLabels: { pending: '', running: '进行中', done: '已完成', skipped: '已跳过' },
    errorPrefix: '运行失败：',
    cancelledNotice: '运行被提前取消。尚未完成的检查会标记为已跳过；如需完整报告，请重新运行。',
    shareLongNote: (length) => `本次运行的分享链接较长（${length} 个字符）。部分聊天软件可能会截断长链接；你可以用“下载 JSON”保存完整报告。`,
  },
  report: {
    aria: '诊断报告',
    eyebrow: 'WebRTC 诊断报告',
    onPlatform: (browser, platform) => `${browser} · ${platform}`,
    generated: (date, name, version) => `生成时间 ${date} · ${name} ${version}`,
    secureContext: '安全上下文',
    notSecureContext: '非安全上下文',
    copyIdle: '复制分享链接',
    copyCopied: '已复制',
    copyFailed: '复制失败',
    downloadJson: '下载 JSON',
    printPdf: '打印 / PDF',
    summaryAria: '汇总',
    summaryLabels: {
      fail: '项失败',
      warn: '项警告',
      pass: '项通过',
      info: '项信息',
      skip: '项跳过',
    },
    none: '无',
    credentials: (state) => (state === 'masked' ? '凭据已隐藏' : '无凭据'),
    groups: {
      env: '运行环境',
      ice: 'ICE 候选收集',
      nat: 'NAT 行为',
      turn: 'TURN 中继',
      loopback: '回环基线',
      codec: '编解码器',
      media: '设备',
    },
    statuses: {
      pass: '通过',
      warn: '警告',
      fail: '失败',
      info: '信息',
      skip: '跳过',
    },
    whatToTry: '建议尝试：',
    evidence: '证据',
    footer:
      '本报告在你的浏览器本地生成。报告不包含任何 TURN 凭据，输入中的 IP 地址已打码，分享链接把采集到的参数存放在 URL fragment 中（不会发送到服务器），打开分享页时会用这些参数重建报告。',
    reportLanguageNote: (reportLocale) =>
      `这份报告生成时使用的语言是${reportLocale === 'zh' ? '中文' : '英文'}，以下检查内容保持该语言。`,
  },
  shared: {
    viewingNote: '你正在查看一份分享的报告。',
    runOwn: '运行你自己的诊断',
    emptyTitle: '此链接中没有报告',
    emptyBody: '本页面用于展示存放在链接 fragment 中的报告，但这里没有可解码的内容。',
    unsupportedTitle: '这份报告由更新版本生成',
    unsupportedBody: '链接使用的报告格式当前页面还无法读取。请在生成它的站点打开，或在这里重新运行一次诊断。',
    damagedTitle: '链接已损坏或不完整',
    damagedBody: '链接中的报告数据无法解码。较长的链接在复制时可能被截断——请对方重新发送，或重新运行一次诊断。',
    runDiagnostic: '运行诊断',
    runNew: '重新运行诊断',
  },
  reportPage: {
    title: '分享的 WebRTC 诊断报告',
    description: '由 WebRTC Diag 分享的 WebRTC 诊断报告。',
  },
};

export const UI: Record<Locale, UiStrings> = { en, zh };

export function uiStrings(locale: Locale): UiStrings {
  return UI[locale] ?? UI.en;
}
