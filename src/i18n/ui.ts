import type { CompareTone } from '../lib/compare/compare';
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
    stages: Record<'env' | 'ice' | 'nat' | 'turn' | 'turnRelay' | 'capabilities' | 'loopback' | 'media', string>;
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
  compare: {
    title: string;
    intro: string;
    importLabel: string;
    fileButton: string;
    orPaste: string;
    pastePlaceholder: string;
    compareButton: string;
    clearButton: string;
    privacyNote: string;
    errors: Record<
      | 'empty'
      | 'invalid-json'
      | 'not-report'
      | 'damaged-link'
      | 'unsupported-link-version'
      | 'file-too-large'
      | 'file-read-error',
      string
    >;
    baseLabel: string;
    peerLabel: string;
    importedFrom: (source: 'json' | 'link') => string;
    removeImported: string;
    browserLabel: string;
    timeLabel: string;
    stunLabel: string;
    turnLabel: string;
    none: string;
    same: string;
    different: string;
    languageNote: (peerLocale: Locale) => string;
    headline: (differing: number, total: number) => string;
    allSame: string;
    summaryLabels: Record<'worse' | 'better' | 'changed' | 'onlyA' | 'onlyB' | 'same', string>;
    toneLabels: Record<CompareTone, string>;
    onlyDiff: string;
    evidenceChanges: string;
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
      turnRelay: 'TURN relay traffic test',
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
  compare: {
    title: 'Compare with another report',
    intro:
      'Ask the other person to run the diagnostic on their device, then send you the JSON file from "Download JSON" — or just paste their share link. Both reports are compared in this browser and the imported report is never uploaded.',
    importLabel: 'The other person’s report',
    fileButton: 'Choose JSON file',
    orPaste: 'or paste a report JSON / share link',
    pastePlaceholder: 'Paste the exported report JSON or a share link (https://…/report#v=3&d=…)',
    compareButton: 'Compare reports',
    clearButton: 'Clear',
    privacyNote: 'The imported report stays in this tab only.',
    errors: {
      empty: 'Paste a report JSON or share link first.',
      'invalid-json': 'That looks like JSON but it could not be parsed. Make sure the whole file was copied.',
      'not-report': 'This is not a WebRTC Diag report. Use the file from "Download JSON" or a share link.',
      'damaged-link': 'The share link is damaged or incomplete. Ask for a fresh link or the JSON file.',
      'unsupported-link-version': 'That share link was created by a newer version of this tool than this page.',
      'file-too-large': 'That file is larger than 2 MB and does not look like a diagnostic report.',
      'file-read-error': 'The file could not be read. Try copying its text into the box instead.',
    },
    baseLabel: 'This report',
    peerLabel: 'Imported report',
    importedFrom: (source) =>
      source === 'json' ? 'Parsed from the report JSON' : 'Rebuilt from the share link',
    removeImported: 'Remove imported report',
    browserLabel: 'Browser',
    timeLabel: 'Generated',
    stunLabel: 'STUN',
    turnLabel: 'TURN',
    none: 'none',
    same: 'same',
    different: 'different',
    languageNote: (peerLocale) =>
      `The imported report was generated in ${peerLocale === 'zh' ? 'Chinese' : 'English'}; its finding titles keep that language.`,
    headline: (differing, total) => `Of ${total} checks across both reports, ${differing} differ.`,
    allSame: 'No differences: both reports produced the same checks and evidence.',
    summaryLabels: {
      worse: 'worse',
      better: 'improved',
      changed: 'evidence changed',
      onlyA: 'only in this report',
      onlyB: 'only in imported',
      same: 'same',
    },
    toneLabels: {
      worse: 'Worse',
      better: 'Improved',
      changed: 'Changed',
      same: 'Same',
      'only-a': 'Only in this report',
      'only-b': 'Only in imported report',
    },
    onlyDiff: 'Show differences only',
    evidenceChanges: 'Evidence differences',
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
      turnRelay: 'TURN 中继转发实测',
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
  compare: {
    title: '与另一份报告对比',
    intro:
      '让对方在出问题的设备上运行一次诊断，点击报告右上角的“下载 JSON”把文件发给你，或者直接粘贴对方的分享链接。两份报告都在本机浏览器里对比，导入的报告不会上传。',
    importLabel: '对方报告',
    fileButton: '选择 JSON 文件',
    orPaste: '或粘贴报告 JSON / 分享链接',
    pastePlaceholder: '粘贴导出的报告 JSON，或分享链接（https://…/report#v=3&d=…）',
    compareButton: '开始对比',
    clearButton: '清空',
    privacyNote: '导入的报告只保留在当前标签页中。',
    errors: {
      empty: '请先粘贴报告 JSON 或分享链接。',
      'invalid-json': '内容看起来像 JSON，但解析失败。请确认整个文件都已复制完整。',
      'not-report': '这不是 WebRTC Diag 的报告。请使用“下载 JSON”导出的文件，或粘贴分享链接。',
      'damaged-link': '分享链接已损坏或不完整，请让对方重新发送链接或 JSON 文件。',
      'unsupported-link-version': '这个分享链接由更新版本的工具生成，当前页面还无法读取。',
      'file-too-large': '文件超过 2 MB，看起来不是一份诊断报告。',
      'file-read-error': '文件读取失败，可以尝试把文件里的文本直接粘贴到输入框。',
    },
    baseLabel: '当前报告',
    peerLabel: '导入的报告',
    importedFrom: (source) => (source === 'json' ? '来自报告 JSON' : '由分享链接重算'),
    removeImported: '移除导入的报告',
    browserLabel: '浏览器',
    timeLabel: '生成时间',
    stunLabel: 'STUN',
    turnLabel: 'TURN',
    none: '无',
    same: '一致',
    different: '不同',
    languageNote: (peerLocale) =>
      `导入的报告生成时使用的是${peerLocale === 'zh' ? '中文' : '英文'}，其检查标题保持该语言。`,
    headline: (differing, total) => `两份报告合并后共 ${total} 项检查，其中 ${differing} 项存在差异。`,
    allSame: '没有差异：两份报告的检查结果和证据完全一致。',
    summaryLabels: {
      worse: '项变差',
      better: '项改善',
      changed: '项证据变化',
      onlyA: '项仅当前报告',
      onlyB: '项仅导入报告',
      same: '项一致',
    },
    toneLabels: {
      worse: '变差',
      better: '改善',
      changed: '变化',
      same: '一致',
      'only-a': '仅当前报告',
      'only-b': '仅导入报告',
    },
    onlyDiff: '仅显示差异项',
    evidenceChanges: '证据差异',
  },
};

export const UI: Record<Locale, UiStrings> = { en, zh };

export function uiStrings(locale: Locale): UiStrings {
  return UI[locale] ?? UI.en;
}
