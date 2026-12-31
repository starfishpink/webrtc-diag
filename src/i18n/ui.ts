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
    stunPlaceholder: string;
    turnLabel: string;
    optional: string;
    addTurn: string;
    turnUriPlaceholder: string;
    turnUriAria: string;
    turnUserPlaceholder: string;
    turnUserAria: string;
    turnCredentialPlaceholder: string;
    turnCredentialAria: string;
    remove: string;
    loopbackLabel: string;
    loopbackCaption: string;
    devicesLabel: string;
    devicesCaption: string;
    autoFormatLabel: string;
    autoFormatCaption: string;
    stunInvalidNote: (items: string) => string;
    turnInvalidNote: string;
    running: string;
    runAgain: string;
    runDiagnostic: string;
    cancel: string;
    localChip: string;
    durationChip: string;
    setupSummary: (opts: { stun: number; turn: number; loopback: boolean; devices: boolean }) => string;
    editSetup: string;
    progressAria: string;
    cancelledLabel: string;
    statusLabels: { pending: string; running: string; done: string; skipped: string };
    errorPrefix: string;
    cancelledNotice: string;
    shareLongNote: (length: number) => string;
    downloadJson: string;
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
    /** Singular/plural pair for filter labels, e.g. ["warning", "warnings"]. */
    summaryLabels: Record<FindingStatus, [string, string]>;
    filterAria: string;
    filterAll: string;
    noMatches: string;
    none: string;
    credentials: (state: 'masked' | 'absent') => string;
    groups: Record<CheckGroup, string>;
    statuses: Record<FindingStatus, string>;
    nextStep: string;
    evidence: string;
    footer: string;
    /** Shown when the report text language differs from the page language. */
    reportLanguageNote: (reportLocale: Locale) => string;
  };
  shared: {
    bannerLabel: string;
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
    dropTitle: string;
    dropSub: string;
    fileButton: string;
    dropActive: string;
    pasteLabel: string;
    pastePlaceholder: string;
    compareButton: string;
    clearButton: string;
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
    summaryLine: (differing: number, total: number) => string;
    allSame: string;
    summaryLabels: Record<'worse' | 'better' | 'changed' | 'onlyA' | 'onlyB' | 'same', string>;
    toneLabels: Record<CompareTone, string>;
    filterAll: string;
    filterDiff: string;
    evidenceChanges: string;
    swapSides: string;
    copyCompareLink: string;
    copiedLink: string;
    downloadJson: string;
    copyMarkdown: string;
    copiedMarkdown: string;
    copyFailed: string;
    checkColumn: string;
    changeColumn: string;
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
      ice: 'ICE candidates',
      nat: 'NAT comparison',
      turn: 'TURN relay probes',
      turnRelay: 'TURN traffic test',
      capabilities: 'Codecs',
      loopback: 'Loopback',
      media: 'Devices',
    },
    stunLabel: 'STUN servers',
    stunPlaceholder: 'stun:stun.l.google.com:19302\nstun:stun.cloudflare.com:3478',
    turnLabel: 'TURN servers',
    optional: 'optional',
    addTurn: 'Add TURN server',
    turnUriPlaceholder: 'turn:turn.example.com:3478',
    turnUriAria: 'TURN URI',
    turnUserPlaceholder: 'username',
    turnUserAria: 'TURN username',
    turnCredentialPlaceholder: 'credential',
    turnCredentialAria: 'TURN credential',
    remove: 'Remove',
    loopbackLabel: 'Loopback baseline',
    loopbackCaption: 'In-page DataChannel RTT & throughput',
    devicesLabel: 'Device check',
    devicesCaption: 'Camera & microphone · asks permission',
    autoFormatLabel: 'Auto-format addresses',
    autoFormatCaption: 'Tidy STUN / TURN entries when you leave a field',
    stunInvalidNote: (items) => `Not a valid STUN address: ${items}. Use host, host:port or stun:host:port.`,
    turnInvalidNote: 'A TURN address is not valid. Use host:port, turn:host:port or turns:host:port.',
    running: 'Running…',
    runAgain: 'Run again',
    runDiagnostic: 'Run diagnostic',
    cancel: 'Cancel',
    localChip: 'Runs locally',
    durationChip: '~5–15 s',
    setupSummary: ({ stun, turn, loopback, devices }) =>
      `STUN ×${stun} · TURN ${turn ? `×${turn}` : 'off'} · Loopback ${loopback ? 'on' : 'off'} · Devices ${devices ? 'on' : 'off'}`,
    editSetup: 'Edit setup',
    progressAria: 'Progress',
    cancelledLabel: 'Cancelled',
    statusLabels: { pending: 'pending', running: 'running', done: 'done', skipped: 'skipped' },
    errorPrefix: 'The run failed: ',
    cancelledNotice: 'Cancelled early. Unfinished checks are marked skipped; run again for a complete report.',
    shareLongNote: (length) =>
      `This share link is unusually long (${length} characters) and may be truncated by chat apps. Use "Download JSON" to keep the full report.`,
    downloadJson: 'Download JSON',
  },
  report: {
    aria: 'Diagnostic report',
    eyebrow: 'WebRTC diagnostic report',
    onPlatform: (browser, platform) => `${browser} on ${platform}`,
    generated: (date, name, version) => `${date} · ${name} ${version}`,
    secureContext: 'secure context',
    notSecureContext: 'not a secure context',
    copyIdle: 'Copy link',
    copyCopied: 'Copied',
    copyFailed: 'Copy failed',
    downloadJson: 'JSON',
    printPdf: 'PDF',
    summaryAria: 'Summary and filter',
    summaryLabels: {
      fail: ['failure', 'failures'],
      warn: ['warning', 'warnings'],
      pass: ['passed', 'passed'],
      info: ['info', 'info'],
      skip: ['skipped', 'skipped'],
    },
    filterAria: 'Filter checks by status',
    filterAll: 'All',
    noMatches: 'No checks match this filter.',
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
    nextStep: 'Next step',
    evidence: 'Evidence',
    footer: 'Generated locally in your browser · no credentials or raw IP addresses in this report.',
    reportLanguageNote: (reportLocale) =>
      `Written in ${reportLocale === 'zh' ? 'Chinese' : 'English'} when generated; findings keep that language.`,
  },
  shared: {
    bannerLabel: 'Shared report',
    runOwn: 'Run my own diagnostic',
    emptyTitle: 'No report in this link',
    emptyBody: 'There is no report data in this link.',
    unsupportedTitle: 'Created by a newer version',
    unsupportedBody: 'This link uses a format this page cannot read yet.',
    damagedTitle: 'This link is incomplete',
    damagedBody: 'The report data could not be decoded — long links are sometimes cut off when copied.',
    runDiagnostic: 'Run a diagnostic',
    runNew: 'Run a new diagnostic',
  },
  reportPage: {
    title: 'Shared WebRTC diagnostic report',
    description: 'A WebRTC diagnostic report shared from WebRTC Diag.',
  },
  compare: {
    title: 'Compare with another report',
    dropTitle: 'Import the other report',
    dropSub: 'Drop a JSON file, choose one, or paste a share link below',
    fileButton: 'Choose JSON file',
    dropActive: 'Drop to import',
    pasteLabel: 'Paste report JSON or a share link',
    pastePlaceholder: 'Paste report JSON or a share link (https://…/report#v=3&d=…)',
    compareButton: 'Compare',
    clearButton: 'Clear',
    errors: {
      empty: 'Paste a report JSON or share link first.',
      'invalid-json': 'That looks like JSON but could not be parsed. Check that the whole file was copied.',
      'not-report': 'Not a WebRTC Diag report. Use a file from "JSON" or a share link.',
      'damaged-link': 'The share link is damaged or incomplete. Ask for a fresh link or the JSON file.',
      'unsupported-link-version': 'This share link was created by a newer version of the tool.',
      'file-too-large': 'That file is larger than 2 MB and does not look like a report.',
      'file-read-error': 'The file could not be read. Try pasting its text instead.',
    },
    baseLabel: 'This report',
    peerLabel: 'Imported',
    importedFrom: (source) => (source === 'json' ? 'JSON' : 'Share link'),
    removeImported: 'Remove imported report',
    browserLabel: 'Browser',
    timeLabel: 'Generated',
    stunLabel: 'STUN',
    turnLabel: 'TURN',
    none: 'none',
    same: 'same',
    different: 'differs',
    languageNote: (peerLocale) =>
      `Imported report is in ${peerLocale === 'zh' ? 'Chinese' : 'English'}; its titles keep that language.`,
    summaryLine: (differing, total) => `${total} checks · ${differing} differ`,
    allSame: 'Both reports match on every check and evidence value',
    summaryLabels: {
      worse: 'worse',
      better: 'improved',
      changed: 'evidence changed',
      onlyA: 'only here',
      onlyB: 'only imported',
      same: 'same',
    },
    toneLabels: {
      worse: 'Worse',
      better: 'Improved',
      changed: 'Changed',
      same: 'Same',
      'only-a': 'Only here',
      'only-b': 'Only imported',
    },
    filterAll: 'All',
    filterDiff: 'Differences',
    evidenceChanges: 'Evidence',
    swapSides: 'Swap sides',
    copyCompareLink: 'Copy compare link',
    copiedLink: 'Link copied',
    downloadJson: 'JSON',
    copyMarkdown: 'Copy summary',
    copiedMarkdown: 'Summary copied',
    copyFailed: 'Copy failed',
    checkColumn: 'Check',
    changeColumn: 'Change',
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
      ice: 'ICE 候选',
      nat: 'NAT 对比',
      turn: 'TURN 中继探测',
      turnRelay: 'TURN 转发实测',
      capabilities: '编解码器',
      loopback: '回环基线',
      media: '设备检查',
    },
    stunLabel: 'STUN 服务器',
    stunPlaceholder: 'stun:stun.l.google.com:19302\nstun:stun.cloudflare.com:3478',
    turnLabel: 'TURN 服务器',
    optional: '可选',
    addTurn: '添加 TURN 服务器',
    turnUriPlaceholder: 'turn:turn.example.com:3478',
    turnUriAria: 'TURN URI',
    turnUserPlaceholder: '用户名',
    turnUserAria: 'TURN 用户名',
    turnCredentialPlaceholder: '凭据',
    turnCredentialAria: 'TURN 凭据',
    remove: '移除',
    loopbackLabel: '回环基线',
    loopbackCaption: '页内 DataChannel 往返与吞吐',
    devicesLabel: '设备检查',
    devicesCaption: '摄像头与麦克风 · 会请求权限',
    autoFormatLabel: '自动格式化地址',
    autoFormatCaption: '离开输入框时整理 STUN / TURN 写法',
    stunInvalidNote: (items) => `无法识别的 STUN 地址：${items}。请使用 host、host:port 或 stun:host:port。`,
    turnInvalidNote: '有无法识别的 TURN 地址，请使用 host:port、turn:host:port 或 turns:host:port。',
    running: '运行中…',
    runAgain: '重新运行',
    runDiagnostic: '运行诊断',
    cancel: '取消',
    localChip: '仅本机运行',
    durationChip: '约 5–15 秒',
    setupSummary: ({ stun, turn, loopback, devices }) =>
      `STUN ×${stun} · TURN ${turn ? `×${turn}` : '未配置'} · 回环${loopback ? '开' : '关'} · 设备${devices ? '开' : '关'}`,
    editSetup: '调整参数',
    progressAria: '进度',
    cancelledLabel: '已取消',
    statusLabels: { pending: '未开始', running: '进行中', done: '已完成', skipped: '已跳过' },
    errorPrefix: '运行失败：',
    cancelledNotice: '已取消。未完成的检查标记为跳过，重新运行可获得完整报告。',
    shareLongNote: (length) => `分享链接较长（${length} 字符），可能被聊天软件截断；可用“JSON”保存完整报告。`,
    downloadJson: '下载 JSON',
  },
  report: {
    aria: '诊断报告',
    eyebrow: 'WebRTC 诊断报告',
    onPlatform: (browser, platform) => `${browser} · ${platform}`,
    generated: (date, name, version) => `${date} · ${name} ${version}`,
    secureContext: '安全上下文',
    notSecureContext: '非安全上下文',
    copyIdle: '复制链接',
    copyCopied: '已复制',
    copyFailed: '复制失败',
    downloadJson: 'JSON',
    printPdf: 'PDF',
    summaryAria: '汇总与筛选',
    summaryLabels: {
      fail: ['项失败', '项失败'],
      warn: ['项警告', '项警告'],
      pass: ['项通过', '项通过'],
      info: ['项信息', '项信息'],
      skip: ['项跳过', '项跳过'],
    },
    filterAria: '按状态筛选检查项',
    filterAll: '全部',
    noMatches: '没有符合筛选条件的检查。',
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
    nextStep: '下一步',
    evidence: '证据',
    footer: '在浏览器本地生成 · 报告中不含凭据与原始 IP 地址',
    reportLanguageNote: (reportLocale) =>
      `生成时使用${reportLocale === 'zh' ? '中文' : '英文'}，以下检查保持该语言。`,
  },
  shared: {
    bannerLabel: '分享报告',
    runOwn: '运行我自己的诊断',
    emptyTitle: '此链接中没有报告',
    emptyBody: '链接里没有可解码的报告数据。',
    unsupportedTitle: '这份报告由更新版本生成',
    unsupportedBody: '链接格式当前页面还无法读取。',
    damagedTitle: '链接不完整',
    damagedBody: '报告数据无法解码——长链接在复制时可能被截断。',
    runDiagnostic: '运行诊断',
    runNew: '重新运行诊断',
  },
  reportPage: {
    title: '分享的 WebRTC 诊断报告',
    description: '由 WebRTC Diag 分享的 WebRTC 诊断报告。',
  },
  compare: {
    title: '与另一份报告对比',
    dropTitle: '导入对方的报告',
    dropSub: '拖入或选择 JSON 文件，也可以在下方粘贴分享链接',
    fileButton: '选择 JSON 文件',
    dropActive: '松开即可导入',
    pasteLabel: '粘贴报告 JSON 或分享链接',
    pastePlaceholder: '粘贴报告 JSON 或分享链接（https://…/report#v=3&d=…）',
    compareButton: '对比',
    clearButton: '清空',
    errors: {
      empty: '请先粘贴报告 JSON 或分享链接。',
      'invalid-json': '内容看起来像 JSON，但解析失败。请确认整个文件都已复制完整。',
      'not-report': '这不是 WebRTC Diag 的报告。请使用“JSON”导出的文件，或粘贴分享链接。',
      'damaged-link': '分享链接已损坏或不完整，请让对方重新发送链接或 JSON 文件。',
      'unsupported-link-version': '这个分享链接由更新版本的工具生成，当前页面还无法读取。',
      'file-too-large': '文件超过 2 MB，看起来不是一份诊断报告。',
      'file-read-error': '文件读取失败，可以尝试把文件里的文本直接粘贴到输入框。',
    },
    baseLabel: '本报告',
    peerLabel: '导入',
    importedFrom: (source) => (source === 'json' ? 'JSON' : '分享链接'),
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
    summaryLine: (differing, total) => `共 ${total} 项检查 · ${differing} 项有差异`,
    allSame: '两份报告的检查与证据完全一致',
    summaryLabels: {
      worse: '变差',
      better: '改善',
      changed: '证据变化',
      onlyA: '仅本报告',
      onlyB: '仅导入',
      same: '一致',
    },
    toneLabels: {
      worse: '变差',
      better: '改善',
      changed: '变化',
      same: '一致',
      'only-a': '仅本报告',
      'only-b': '仅导入',
    },
    filterAll: '全部',
    filterDiff: '仅差异',
    evidenceChanges: '证据差异',
    swapSides: '互换方向',
    copyCompareLink: '复制对比链接',
    copiedLink: '链接已复制',
    downloadJson: 'JSON',
    copyMarkdown: '复制摘要',
    copiedMarkdown: '摘要已复制',
    copyFailed: '复制失败',
    checkColumn: '检查',
    changeColumn: '变化',
  },
};

export const UI: Record<Locale, UiStrings> = { en, zh };

export function uiStrings(locale: Locale): UiStrings {
  return UI[locale] ?? UI.en;
}
