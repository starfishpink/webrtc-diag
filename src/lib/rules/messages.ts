import type { Locale } from '../normalize/types';

/**
 * Finding text for every rule, in each supported language. Rules read the
 * catalog for `run.locale` so the generated report is written in one language
 * end to end and can be shared without re-translation.
 */
export interface RuleMessages {
  env: {
    secureOkTitle: string;
    secureOkConclusion: string;
    secureFailTitle: string;
    secureFailConclusion: string;
    secureFailAdvice: string;
    webrtcOkTitle: string;
    webrtcOkConclusion: string;
    webrtcFailTitle: string;
    webrtcFailConclusion: string;
    webrtcFailAdvice: string;
    mediaApiOkTitle: string;
    mediaApiOkConclusion: string;
    mediaApiFailTitle: string;
    mediaApiFailConclusion: string;
    mediaApiFailAdvice: string;
  };
  ice: {
    srflxOkTitle: string;
    srflxOkConclusion: string;
    noSrflxTitle: string;
    noSrflxConclusion: string;
    noSrflxAdvice: string;
    mdnsTitle: string;
    mdnsConclusionAll: string;
    mdnsConclusionSome: string;
    gatheringTimeoutTitle: string;
    gatheringTimeoutConclusion: string;
    gatheringTimeoutAdvice: string;
    relayOnlyTitle: string;
    relayOnlyConclusion: string;
    relayOnlyAdvice: string;
  };
  nat: {
    symmetricTitle: string;
    symmetricConclusion: string;
    symmetricAdvice: string;
    consistentTitle: string;
    consistentConclusion: string;
    inconclusiveTitle: string;
    inconclusiveConclusion: string;
    inconclusiveAdvice: string;
  };
  turn: {
    fatalTitle: (label: string) => string;
    fatalConclusion: (label: string, detail: string) => string;
    fatalAdvice: string;
    relayOkTitle: (label: string) => string;
    relayOkConclusion: (label: string) => string;
    relayTestOkTitle: (label: string) => string;
    relayTestOkConclusion: (label: string, rtt: number, throughput: number) => string;
    relayTestFailTitle: (label: string) => string;
    relayTestTimeoutConclusion: (label: string) => string;
    relayTestFailConclusion: (label: string, detail: string) => string;
    relayTestFailAdvice: string;
    authTitle: (label: string, code: 401 | 438) => string;
    authConclusion: (label: string, code: 401 | 438) => string;
    credentialsAdvice: string;
    dnsTitle: (label: string) => string;
    dnsConclusion: (label: string, code: number | null) => string;
    dnsAdvice: string;
    errorTitle: (label: string) => string;
    errorConclusion: (label: string, code: number | null) => string;
    errorAdvice: string;
    unreachableTitle: (label: string) => string;
    unreachableTimeoutConclusion: (label: string) => string;
    unreachableNoRelayConclusion: (label: string) => string;
    unreachableAdvice: string;
    abortedTitle: string;
    abortedConclusion: string;
    abortedAdvice: string;
    notConfiguredTitle: string;
    notConfiguredConclusion: string;
    notConfiguredAdvice: string;
    noValidUrlTitle: string;
    noValidUrlConclusion: string;
    noValidUrlAdvice: string;
  };
  loopback: {
    notRunTitle: string;
    notRunConclusion: string;
    failedTitle: string;
    failedConclusion: string;
    failedAdvice: string;
    rttHighTitle: string;
    rttHighConclusion: (rtt: number, threshold: number) => string;
    rttHighAdvice: string;
    okTitle: string;
    okConclusionWithThroughput: (rtt: number, throughput: number) => string;
    okConclusion: (rtt: number) => string;
  };
  codec: {
    unavailableTitle: string;
    unavailableConclusion: string;
    unavailableAdvice: string;
    summaryTitle: string;
    summaryConclusion: (video: number, audio: number) => string;
    vp8MissingTitle: string;
    vp8MissingConclusion: string;
    vp8MissingAdvice: string;
    opusMissingTitle: string;
    opusMissingConclusion: string;
    opusMissingAdvice: string;
  };
  media: {
    notRunTitle: string;
    notRunConclusion: string;
    notRunAdvice: string;
    audioOkTitle: string;
    audioOkConclusion: (count: number) => string;
    audioMissingTitle: string;
    audioMissingConclusion: string;
    audioMissingAdvice: string;
    audioDeniedTitle: string;
    audioDeniedConclusion: string;
    audioDeniedAdvice: string;
    audioErrorTitle: string;
    audioErrorConclusion: string;
    audioErrorAdvice: string;
    videoOkTitle: string;
    videoOkConclusion: (count: number) => string;
    videoMissingTitle: string;
    videoMissingConclusion: string;
    videoMissingAdvice: string;
    videoDeniedTitle: string;
    videoDeniedConclusion: string;
    videoDeniedAdvice: string;
    videoErrorTitle: string;
    videoErrorConclusion: string;
    videoErrorAdvice: string;
  };
}

const en: RuleMessages = {
  env: {
    secureOkTitle: 'Secure context',
    secureOkConclusion: 'The page is served over HTTPS or localhost, so WebRTC APIs are available.',
    secureFailTitle: 'Page is not a secure context',
    secureFailConclusion: 'WebRTC and media APIs are restricted on pages that are not served over HTTPS or localhost.',
    secureFailAdvice: 'Serve this page over HTTPS or open it from localhost, then run the test again.',
    webrtcOkTitle: 'WebRTC API available',
    webrtcOkConclusion: 'This browser exposes RTCPeerConnection.',
    webrtcFailTitle: 'WebRTC API is not available',
    webrtcFailConclusion: 'RTCPeerConnection is not exposed, so no WebRTC checks can run.',
    webrtcFailAdvice:
      'Try a current Chromium or Firefox build, or a browser that has not disabled WebRTC by policy.',
    mediaApiOkTitle: 'Media capture API available',
    mediaApiOkConclusion: 'This browser exposes navigator.mediaDevices.getUserMedia.',
    mediaApiFailTitle: 'Media capture API is not available',
    mediaApiFailConclusion: 'getUserMedia is not exposed, so the optional camera and microphone check cannot run.',
    mediaApiFailAdvice:
      'Update the browser, or check whether camera and microphone access is disabled by policy.',
  },
  ice: {
    srflxOkTitle: 'Public address discovered through STUN',
    srflxOkConclusion: 'At least one configured STUN server returned a public (srflx) address for this network.',
    noSrflxTitle: 'No public address was discovered through STUN',
    noSrflxConclusion: 'No srflx candidate was collected from any configured STUN server.',
    noSrflxAdvice:
      'Outbound UDP may be blocked by this network, or the STUN servers were unreachable. Check firewall rules, then try TURN over TCP or TLS, which is less likely to be blocked.',
    mdnsTitle: 'Host candidates use mDNS names',
    mdnsConclusionAll:
      'All host candidates use .local mDNS names, which is normal browser behaviour that hides local IP addresses.',
    mdnsConclusionSome:
      'Some host candidates use .local mDNS names, which is normal browser behaviour that hides local IP addresses.',
    gatheringTimeoutTitle: 'ICE gathering did not finish in time',
    gatheringTimeoutConclusion:
      'ICE gathering did not reach the complete state before the timeout, so only the candidates collected so far were evaluated.',
    gatheringTimeoutAdvice:
      'Results may be incomplete. Re-run the test, and if it keeps timing out check whether UDP is filtered on this network.',
    relayOnlyTitle: 'Connections can only be relayed through TURN',
    relayOnlyConclusion:
      'Relay candidates were allocated, but no public (srflx) address was discovered, so media has to flow through TURN.',
    relayOnlyAdvice:
      'This works, but every byte counts against the TURN provider bandwidth. Check the provider pricing and whether direct connectivity is available on this network.',
  },
  nat: {
    symmetricTitle: 'NAT behaviour looks symmetric',
    symmetricConclusion:
      'STUN lookups on the same local port returned different mapped ports, so the NAT looks symmetric and direct peer-to-peer connectivity is unlikely without a relay.',
    symmetricAdvice:
      'Configure a working TURN server. Whether a direct path is possible also depends on the peer network, which one run cannot see.',
    consistentTitle: 'NAT mapping looks consistent',
    consistentConclusion:
      'Repeated STUN lookups on the same local port returned the same mapped port, which is consistent with cone-style NAT behaviour.',
    inconclusiveTitle: 'NAT behaviour could not be inferred',
    inconclusiveConclusion:
      'Fewer than two STUN mappings for the same local port were observed, so NAT behaviour was not inferred.',
    inconclusiveAdvice:
      'This is not a failure. Configure two reachable STUN servers, or try from another network, if the NAT type matters.',
  },
  turn: {
    fatalTitle: (label) => `TURN probe could not run over ${label}`,
    fatalConclusion: (label, detail) => `The TURN probe over ${label} stopped before it could test the server: ${detail}.`,
    fatalAdvice:
      'Check that the TURN URI is valid (turn:host:port?transport=udp or tcp, or turns:host:port) and that the browser accepted the iceServers entry.',
    relayOkTitle: (label) => `TURN allocation works over ${label}`,
    relayOkConclusion: (label) =>
      `A relay candidate was allocated over ${label}, so the credentials and the network path to the TURN server are working.`,
    relayTestOkTitle: (label) => `TURN relay forwarded traffic over ${label}`,
    relayTestOkConclusion: (label, rtt, throughput) =>
      `Two peer connections exchanged DataChannel traffic through the TURN relay over ${label}: round trip ${rtt} ms, ${throughput} Mbps. This confirms relayed media can actually flow, not just that an allocation was created.`,
    relayTestFailTitle: (label) => `TURN relay could not forward traffic over ${label}`,
    relayTestTimeoutConclusion: (label) =>
      `A relay candidate was allocated over ${label}, but the two peer connections could not exchange DataChannel traffic through it before the timeout.`,
    relayTestFailConclusion: (label, detail) =>
      `A relay candidate was allocated over ${label}, but the two peer connections could not exchange DataChannel traffic through it: ${detail}.`,
    relayTestFailAdvice:
      'The allocation and credentials work. Check whether the TURN server blocks relayed peer traffic (for example peer IP ranges or loopback), then try another transport such as TCP or TLS.',
    authTitle: (label, code) =>
      code === 438
        ? `TURN allocation was rejected as stale over ${label}`
        : `TURN credentials were rejected over ${label}`,
    authConclusion: (label, code) =>
      code === 438
        ? `The TURN server answered with 438 over ${label}, which means the nonce was stale or the credential has expired.`
        : `The TURN server answered with 401 over ${label}, which means the credentials were rejected.`,
    credentialsAdvice:
      'Check that the credential has not expired and that it was generated with the same shared secret the TURN server uses.',
    dnsTitle: (label) => `TURN host could not be resolved over ${label}`,
    dnsConclusion: (label, code) =>
      code !== null
        ? `The TURN host could not be resolved over ${label} (error ${code}).`
        : `The TURN host could not be resolved over ${label}.`,
    dnsAdvice: 'Check the TURN URI for typos and confirm that the host name resolves from this network.',
    errorTitle: (label) => `TURN server returned an error over ${label}`,
    errorConclusion: (label, code) =>
      code !== null
        ? `The TURN server or the path to it returned error ${code} over ${label} without allocating a relay candidate.`
        : `The TURN server returned an error over ${label} without allocating a relay candidate.`,
    errorAdvice:
      'Check the TURN server configuration and logs for this transport, then try another transport (TCP or TLS) to see whether the network blocks this one.',
    unreachableTitle: (label) => `No response from the TURN server over ${label}`,
    unreachableTimeoutConclusion: (label) =>
      `The TURN probe over ${label} timed out without a relay candidate or an error from the server.`,
    unreachableNoRelayConclusion: (label) => `The TURN server did not allocate a relay candidate over ${label}.`,
    unreachableAdvice:
      'Check the host, port, firewall rules and DNS for this transport. UDP is often blocked on corporate networks; TCP or TLS is more likely to get through.',
    abortedTitle: 'TURN checks were interrupted',
    abortedConclusion: 'The run was aborted before the TURN probes produced a verdict.',
    abortedAdvice: 'Run the test again to completion if TURN relay behaviour matters.',
    notConfiguredTitle: 'TURN was not tested',
    notConfiguredConclusion: 'No TURN server was configured for this run, so relay allocation was not tested.',
    notConfiguredAdvice:
      'Direct connections often fail on restrictive networks. Add a TURN server to check whether relay fallback works.',
    noValidUrlTitle: 'No usable TURN URL was configured',
    noValidUrlConclusion: 'None of the configured TURN entries contained a turn: or turns: URL, so nothing could be tested.',
    noValidUrlAdvice:
      'Use a TURN URI such as turn:host:3478?transport=udp, turn:host:3478?transport=tcp, or turns:host:5349.',
  },
  loopback: {
    notRunTitle: 'Loopback baseline was not run',
    notRunConclusion: 'The in-page loopback test was turned off for this run.',
    failedTitle: 'Loopback test did not complete',
    failedConclusion: 'The in-page DataChannel connection between two local peer connections did not complete.',
    failedAdvice:
      'This points to a browser or environment limitation rather than the network; the remaining checks are unaffected.',
    rttHighTitle: 'Loopback round-trip is high',
    rttHighConclusion: (rtt, threshold) =>
      `The local DataChannel round trip averaged ${rtt} ms, above the ${threshold} ms baseline threshold.`,
    rttHighAdvice:
      'This measures the browser stack on this machine, not internet latency. Close other busy tabs or try another browser before blaming the network.',
    okTitle: 'Loopback baseline looks healthy',
    okConclusionWithThroughput: (rtt, throughput) =>
      `The local DataChannel round trip averaged ${rtt} ms with ${throughput} Mbps through the browser stack; this is a baseline, not internet speed.`,
    okConclusion: (rtt) =>
      `The local DataChannel round trip averaged ${rtt} ms through the browser stack; this is a baseline, not internet speed.`,
  },
  codec: {
    unavailableTitle: 'Codec capabilities were not exposed',
    unavailableConclusion: 'This browser did not report any codecs through RTCRtpSender.getCapabilities.',
    unavailableAdvice: 'Codec checks were skipped; the remaining results are unaffected.',
    summaryTitle: 'Codec send capabilities',
    summaryConclusion: (video, audio) =>
      `This browser reports ${video} video and ${audio} audio codec MIME types it can send.`,
    vp8MissingTitle: 'VP8 is missing from send capabilities',
    vp8MissingConclusion: 'VP8 is not listed among the video codecs this browser can send.',
    vp8MissingAdvice:
      'Unusual for current browsers; check enterprise policies, browser flags, or whether this is a stripped build.',
    opusMissingTitle: 'Opus is missing from send capabilities',
    opusMissingConclusion: 'Opus is not listed among the audio codecs this browser can send.',
    opusMissingAdvice: 'Unusual for current browsers; peers that require Opus may fail to negotiate audio.',
  },
  media: {
    notRunTitle: 'Device check was not run',
    notRunConclusion: 'Camera and microphone access was not requested for this run.',
    notRunAdvice: 'Enable the device check to test capture permission and the available input devices.',
    audioOkTitle: 'Microphone available',
    audioOkConclusion: (count) =>
      `Microphone access was granted and ${count} audio input device${count === 1 ? '' : 's'} were listed.`,
    audioMissingTitle: 'No microphone detected',
    audioMissingConclusion: 'No audio input device is available, so microphone capture cannot be used on this machine.',
    audioMissingAdvice:
      'Connect a microphone or enable one in the operating system privacy settings, then run the device check again.',
    audioDeniedTitle: 'Microphone access was denied',
    audioDeniedConclusion: 'The browser refused microphone permission, so microphone availability was not measured.',
    audioDeniedAdvice:
      'Allow microphone access for this page in the browser site settings, then run the check again.',
    audioErrorTitle: 'Microphone check failed',
    audioErrorConclusion: 'Requesting microphone access failed with a browser error.',
    audioErrorAdvice:
      'Check browser permissions and whether another application is using the microphone, then try again.',
    videoOkTitle: 'Camera available',
    videoOkConclusion: (count) =>
      `Camera access was granted and ${count} video input device${count === 1 ? '' : 's'} were listed.`,
    videoMissingTitle: 'No camera detected',
    videoMissingConclusion: 'No video input device is available, so camera capture cannot be used on this machine.',
    videoMissingAdvice:
      'Connect a camera or enable one in the operating system privacy settings, then run the device check again.',
    videoDeniedTitle: 'Camera access was denied',
    videoDeniedConclusion: 'The browser refused camera permission, so camera availability was not measured.',
    videoDeniedAdvice: 'Allow camera access for this page in the browser site settings, then run the check again.',
    videoErrorTitle: 'Camera check failed',
    videoErrorConclusion: 'Requesting camera access failed with a browser error.',
    videoErrorAdvice:
      'Check browser permissions and whether another application is using the camera, then try again.',
  },
};

const zh: RuleMessages = {
  env: {
    secureOkTitle: '安全上下文',
    secureOkConclusion: '页面通过 HTTPS 或 localhost 提供，WebRTC API 可用。',
    secureFailTitle: '页面不是安全上下文',
    secureFailConclusion: '在非 HTTPS 且非 localhost 的页面上，WebRTC 与媒体 API 会受到限制。',
    secureFailAdvice: '请通过 HTTPS 提供此页面，或从 localhost 打开后重新测试。',
    webrtcOkTitle: 'WebRTC API 可用',
    webrtcOkConclusion: '当前浏览器提供了 RTCPeerConnection。',
    webrtcFailTitle: 'WebRTC API 不可用',
    webrtcFailConclusion: '浏览器未提供 RTCPeerConnection，无法执行任何 WebRTC 检查。',
    webrtcFailAdvice: '请尝试较新的 Chromium 或 Firefox 版本，或使用未被策略禁用 WebRTC 的浏览器。',
    mediaApiOkTitle: '媒体采集 API 可用',
    mediaApiOkConclusion: '当前浏览器提供了 navigator.mediaDevices.getUserMedia。',
    mediaApiFailTitle: '媒体采集 API 不可用',
    mediaApiFailConclusion: '浏览器未提供 getUserMedia，无法执行可选的摄像头与麦克风检查。',
    mediaApiFailAdvice: '请更新浏览器，或检查摄像头和麦克风权限是否被策略禁用。',
  },
  ice: {
    srflxOkTitle: '已通过 STUN 发现公网地址',
    srflxOkConclusion: '至少有一个已配置的 STUN 服务器返回了当前网络的公网（srflx）地址。',
    noSrflxTitle: '未通过 STUN 发现公网地址',
    noSrflxConclusion: '未能从任何已配置的 STUN 服务器收集到 srflx 候选。',
    noSrflxAdvice:
      '当前网络可能拦截了出站 UDP，或者 STUN 服务器不可达。请检查防火墙规则，然后尝试 TURN over TCP 或 TLS，它们更不容易被拦截。',
    mdnsTitle: '主机候选使用 mDNS 名称',
    mdnsConclusionAll: '所有主机候选都使用 .local mDNS 名称，这是浏览器隐藏本机 IP 地址的正常行为。',
    mdnsConclusionSome: '部分主机候选使用 .local mDNS 名称，这是浏览器隐藏本机 IP 地址的正常行为。',
    gatheringTimeoutTitle: 'ICE 收集未在超时前完成',
    gatheringTimeoutConclusion: 'ICE 收集在超时前未达到 complete 状态，因此只评估了目前已收集到的候选。',
    gatheringTimeoutAdvice: '结果可能不完整。请重新运行测试；如果仍然超时，请检查当前网络是否过滤了 UDP。',
    relayOnlyTitle: '连接只能通过 TURN 中继',
    relayOnlyConclusion: '已分配中继候选，但未发现公网（srflx）地址，因此媒体流必须经过 TURN 转发。',
    relayOnlyAdvice:
      '这样虽然可以连通，但所有流量都会计入 TURN 服务商的带宽。请查看服务商计费方式，并确认当前网络是否具备直连条件。',
  },
  nat: {
    symmetricTitle: 'NAT 行为看起来是对称型',
    symmetricConclusion:
      '对同一本地端口进行的 STUN 查询返回了不同的映射端口，因此 NAT 看起来是对称型，没有中继时不太可能直连对端。',
    symmetricAdvice: '请配置一个可用的 TURN 服务器。能否直连还取决于对端网络，而单次诊断无法看到对端。',
    consistentTitle: 'NAT 映射看起来一致',
    consistentConclusion: '对同一本地端口重复进行 STUN 查询时返回了相同的映射端口，这与锥型 NAT 行为一致。',
    inconclusiveTitle: '无法推断 NAT 行为',
    inconclusiveConclusion: '对同一本地端口只观测到不足两次 STUN 映射，因此没有推断 NAT 行为。',
    inconclusiveAdvice: '这不是故障。如果 NAT 类型对你很重要，请配置两个可达的 STUN 服务器，或换一个网络重新测试。',
  },
  turn: {
    fatalTitle: (label) => `TURN 探针无法通过 ${label} 运行`,
    fatalConclusion: (label, detail) => `通过 ${label} 的 TURN 探针在测试服务器之前就停止了：${detail}。`,
    fatalAdvice:
      '请检查 TURN URI 是否有效（turn:host:port?transport=udp 或 tcp，或 turns:host:port），以及浏览器是否接受了该 iceServers 条目。',
    relayOkTitle: (label) => `TURN 中继分配在 ${label} 上可用`,
    relayOkConclusion: (label) => `已通过 ${label} 分配中继候选，说明凭据和到 TURN 服务器的网络路径都正常。`,
    relayTestOkTitle: (label) => `TURN 中继在 ${label} 上成功转发数据`,
    relayTestOkConclusion: (label, rtt, throughput) =>
      `两个对等连接已在 ${label} 上通过 TURN 中继交换 DataChannel 数据：往返 ${rtt} ms，吞吐 ${throughput} Mbps。这证明媒体流确实能经中继转发，而不仅仅是能创建分配。`,
    relayTestFailTitle: (label) => `TURN 中继在 ${label} 上未能转发数据`,
    relayTestTimeoutConclusion: (label) =>
      `已通过 ${label} 分配中继候选，但两个对等连接在超时前未能经它交换 DataChannel 数据。`,
    relayTestFailConclusion: (label, detail) =>
      `已通过 ${label} 分配中继候选，但两个对等连接未能经它交换 DataChannel 数据：${detail}。`,
    relayTestFailAdvice:
      '分配和凭据都正常。请检查 TURN 服务器是否限制了中继对端流量（例如对端 IP 范围或回环），然后尝试 TCP 或 TLS 等其他传输方式。',
    authTitle: (label, code) =>
      code === 438 ? `TURN 分配在 ${label} 上因凭据过期被拒绝` : `TURN 凭据在 ${label} 上被拒绝`,
    authConclusion: (label, code) =>
      code === 438
        ? `TURN 服务器在 ${label} 上返回 438，表示 nonce 已过期或凭据已失效。`
        : `TURN 服务器在 ${label} 上返回 401，表示凭据被拒绝。`,
    credentialsAdvice: '请检查凭据是否已过期，以及生成凭据时使用的共享密钥是否与 TURN 服务器一致。',
    dnsTitle: (label) => `无法在 ${label} 上解析 TURN 主机名`,
    dnsConclusion: (label, code) =>
      code !== null
        ? `无法在 ${label} 上解析 TURN 主机名（错误 ${code}）。`
        : `无法在 ${label} 上解析 TURN 主机名。`,
    dnsAdvice: '请检查 TURN URI 是否有拼写错误，并确认该主机名在当前网络下可以解析。',
    errorTitle: (label) => `TURN 服务器在 ${label} 上返回了错误`,
    errorConclusion: (label, code) =>
      code !== null
        ? `TURN 服务器或其路径在 ${label} 上返回错误 ${code}，未分配中继候选。`
        : `TURN 服务器在 ${label} 上返回错误，未分配中继候选。`,
    errorAdvice:
      '请检查该传输方式下的 TURN 服务器配置与日志，然后尝试其他传输方式（TCP 或 TLS），以判断是否是网络拦截了当前方式。',
    unreachableTitle: (label) => `TURN 服务器在 ${label} 上没有响应`,
    unreachableTimeoutConclusion: (label) => `通过 ${label} 的 TURN 探针超时，既没有获得中继候选，也没有收到服务器错误。`,
    unreachableNoRelayConclusion: (label) => `TURN 服务器没有在 ${label} 上分配中继候选。`,
    unreachableAdvice:
      '请检查该传输方式对应的主机、端口、防火墙规则和 DNS。企业网络中 UDP 经常被拦截，TCP 或 TLS 更容易通过。',
    abortedTitle: 'TURN 检查被中断',
    abortedConclusion: '运行在 TURN 探针得出结论前被中止。',
    abortedAdvice: '如果 TURN 中继行为很重要，请重新完整运行一次测试。',
    notConfiguredTitle: '未测试 TURN',
    notConfiguredConclusion: '本次运行没有配置 TURN 服务器，因此没有测试中继分配。',
    notConfiguredAdvice: '在受限网络中直连经常会失败。添加一台 TURN 服务器即可验证中继回退是否可用。',
    noValidUrlTitle: '没有可用的 TURN URL',
    noValidUrlConclusion: '已配置的 TURN 条目中没有任何 turn: 或 turns: URL，因此无法测试。',
    noValidUrlAdvice:
      '请使用 turn:host:3478?transport=udp、turn:host:3478?transport=tcp 或 turns:host:5349 这样的 TURN URI。',
  },
  loopback: {
    notRunTitle: '未运行回环基线',
    notRunConclusion: '本次运行关闭了页内回环测试。',
    failedTitle: '回环测试未完成',
    failedConclusion: '同一页面内两个本地对等连接之间的 DataChannel 连接未能建立完成。',
    failedAdvice: '这通常指向浏览器或环境限制，而不是网络问题；其余检查不受影响。',
    rttHighTitle: '回环往返时延偏高',
    rttHighConclusion: (rtt, threshold) => `本地 DataChannel 往返时延平均为 ${rtt} ms，高于 ${threshold} ms 的基线阈值。`,
    rttHighAdvice:
      '它衡量的是本机浏览器协议栈，而不是公网延迟。在归咎于网络之前，请先关闭其他占用较高的标签页，或换一个浏览器再试。',
    okTitle: '回环基线看起来正常',
    okConclusionWithThroughput: (rtt, throughput) =>
      `本地 DataChannel 往返时延平均为 ${rtt} ms，经浏览器协议栈的吞吐为 ${throughput} Mbps；这只是基线，不代表公网速度。`,
    okConclusion: (rtt) => `本地 DataChannel 往返时延平均为 ${rtt} ms（经浏览器协议栈）；这只是基线，不代表公网速度。`,
  },
  codec: {
    unavailableTitle: '未获取到编解码器能力',
    unavailableConclusion: '当前浏览器没有通过 RTCRtpSender.getCapabilities 报告任何编解码器。',
    unavailableAdvice: '已跳过编解码器检查；其余结果不受影响。',
    summaryTitle: '编解码器发送能力',
    summaryConclusion: (video, audio) => `当前浏览器报告可发送 ${video} 种视频和 ${audio} 种音频编解码器 MIME 类型。`,
    vp8MissingTitle: '发送能力中缺少 VP8',
    vp8MissingConclusion: '当前浏览器可发送的视频编解码器列表中没有 VP8。',
    vp8MissingAdvice: '这在较新的浏览器中并不常见；请检查企业策略、浏览器实验 flag，或是否使用了精简版构建。',
    opusMissingTitle: '发送能力中缺少 Opus',
    opusMissingConclusion: '当前浏览器可发送的音频编解码器列表中没有 Opus。',
    opusMissingAdvice: '这在较新的浏览器中并不常见；要求 Opus 的对端可能无法协商音频。',
  },
  media: {
    notRunTitle: '未运行设备检查',
    notRunConclusion: '本次运行没有请求摄像头和麦克风权限。',
    notRunAdvice: '勾选设备检查，即可测试采集权限和可用的输入设备。',
    audioOkTitle: '麦克风可用',
    audioOkConclusion: (count) => `麦克风权限已授予，检测到 ${count} 个音频输入设备。`,
    audioMissingTitle: '未检测到麦克风',
    audioMissingConclusion: '没有可用的音频输入设备，因此本机无法使用麦克风采集。',
    audioMissingAdvice: '请连接麦克风或在操作系统隐私设置中启用麦克风，然后重新运行设备检查。',
    audioDeniedTitle: '麦克风权限被拒绝',
    audioDeniedConclusion: '浏览器拒绝了麦克风权限，因此未能检测麦克风是否可用。',
    audioDeniedAdvice: '请在浏览器站点设置中允许此页面使用麦克风，然后重新运行检查。',
    audioErrorTitle: '麦克风检查失败',
    audioErrorConclusion: '请求麦克风权限时浏览器返回了错误。',
    audioErrorAdvice: '请检查浏览器权限设置，以及是否有其他程序正在占用麦克风，然后重试。',
    videoOkTitle: '摄像头可用',
    videoOkConclusion: (count) => `摄像头权限已授予，检测到 ${count} 个视频输入设备。`,
    videoMissingTitle: '未检测到摄像头',
    videoMissingConclusion: '没有可用的视频输入设备，因此本机无法使用摄像头采集。',
    videoMissingAdvice: '请连接摄像头或在操作系统隐私设置中启用摄像头，然后重新运行设备检查。',
    videoDeniedTitle: '摄像头权限被拒绝',
    videoDeniedConclusion: '浏览器拒绝了摄像头权限，因此未能检测摄像头是否可用。',
    videoDeniedAdvice: '请在浏览器站点设置中允许此页面使用摄像头，然后重新运行检查。',
    videoErrorTitle: '摄像头检查失败',
    videoErrorConclusion: '请求摄像头权限时浏览器返回了错误。',
    videoErrorAdvice: '请检查浏览器权限设置，以及是否有其他程序正在占用摄像头，然后重试。',
  },
};

export const RULE_MESSAGES: Record<Locale, RuleMessages> = { en, zh };

export function ruleMessages(locale: Locale): RuleMessages {
  return RULE_MESSAGES[locale] ?? RULE_MESSAGES.en;
}
