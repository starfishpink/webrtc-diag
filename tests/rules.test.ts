import { describe, expect, it } from 'vitest';
import type { CandidateErrorRecord, Finding } from '../src/lib/normalize/types';
import { evaluateRules, summarize, validateFindings } from '../src/lib/rules';
import { makeCandidate, makeIce, makeNat, makeProbe, makeRelay, makeRun } from './helpers';

function ids(findings: Finding[]): string[] {
  return findings.map((finding) => finding.id);
}

function byId(findings: Finding[], id: string): Finding {
  const finding = findings.find((item) => item.id === id);
  expect(finding, `expected finding ${id} in [${ids(findings).join(', ')}]`).toBeDefined();
  return finding!;
}

function error(code: number | null, errorText: string | null = null): CandidateErrorRecord {
  return {
    url: 'turn:turn.example.com:3478?transport=udp',
    errorCode: code,
    errorText,
    address: '203.0.113.50',
    port: 3478,
  };
}

describe('baseline healthy run', () => {
  const findings = evaluateRules(makeRun());

  it('produces the expected findings in group order', () => {
    expect(ids(findings)).toEqual([
      'env.secure-context',
      'env.webrtc-missing',
      'env.media-api',
      'ice.srflx-ok',
      'ice.mdns-host',
      'nat.consistent-mapping',
      'turn.not-configured',
      'loopback.ok',
      'codec.summary',
      'media.not-run',
    ]);
  });

  it('satisfies every finding invariant', () => {
    expect(validateFindings(findings)).toEqual([]);
  });

  it('has the expected statuses and summary', () => {
    expect(findings.map((f) => f.status)).toEqual([
      'pass',
      'pass',
      'pass',
      'pass',
      'info',
      'pass',
      'info',
      'pass',
      'info',
      'skip',
    ]);
    expect(summarize(findings)).toEqual({ pass: 6, warn: 0, fail: 0, info: 3, skip: 1 });
  });

  it('is deterministic', () => {
    expect(evaluateRules(makeRun())).toEqual(findings);
  });

  it('never leaks a raw IP address into evidence', () => {
    const serialized = JSON.stringify(findings);
    expect(serialized).not.toMatch(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
    expect(serialized).not.toContain('192.168.');
  });
});

describe('environment rules', () => {
  it('reports both an insecure context and a missing WebRTC API when nothing could run', () => {
    const run = makeRun({
      environment: {
        browser: 'Firefox 140',
        platform: 'Linux',
        secureContext: false,
        hasRTCPeerConnection: false,
        hasWebRTCDataChannel: false,
        hasGetUserMedia: false,
      },
      ice: null,
      nat: null,
      turn: [],
      loopback: null,
      capabilities: null,
      media: null,
      inputs: {
        stun: ['stun:stun.l.google.com:19302'],
        turn: [{ urls: ['turn:turn.example.com:3478'], username: 'user', credential: 'secret' }],
      },
    });
    const findings = evaluateRules(run);

    expect(byId(findings, 'env.secure-context').status).toBe('fail');
    expect(byId(findings, 'env.webrtc-missing').status).toBe('fail');
    expect(byId(findings, 'env.media-api').status).toBe('warn');
    expect(byId(findings, 'env.webrtc-missing').advice).toMatch(/Chromium|Firefox/);

    // Nothing measured: no ICE/NAT/TURN/codec verdicts may be invented.
    expect(ids(findings).some((id) => id.startsWith('ice.'))).toBe(false);
    expect(ids(findings).some((id) => id.startsWith('nat.'))).toBe(false);
    expect(ids(findings).some((id) => id.startsWith('turn.'))).toBe(false);
    expect(ids(findings).some((id) => id.startsWith('codec.'))).toBe(false);
    expect(byId(findings, 'loopback.not-run').status).toBe('skip');
    expect(validateFindings(findings)).toEqual([]);
  });
});

describe('ice rules', () => {
  it('fails with ice.no-srflx when no srflx candidate was gathered', () => {
    const run = makeRun({ ice: makeIce({ candidates: [makeCandidate()] }), nat: makeNat({ suspectedSymmetric: null, comparable: false }) });
    const findings = evaluateRules(run);
    const finding = byId(findings, 'ice.no-srflx');
    expect(finding.status).toBe('fail');
    expect(finding.conclusion).toMatch(/No srflx candidate/);
    expect(finding.advice).toMatch(/TCP or TLS/);
    expect(byId(findings, 'ice.mdns-host').status).toBe('info');
    expect(findings.some((item) => item.id === 'ice.srflx-ok')).toBe(false);
  });

  it('does not report ice.no-srflx when no STUN server was configured', () => {
    const run = makeRun({ inputs: { stun: [], turn: [] }, ice: makeIce({ candidates: [makeCandidate()], serverCount: 0 }), nat: null });
    const findings = evaluateRules(run);
    expect(findings.some((item) => item.id === 'ice.no-srflx')).toBe(false);
    expect(findings.some((item) => item.id === 'nat.inconclusive')).toBe(false);
  });

  it('describes partial mDNS usage without treating it as a problem', () => {
    const run = makeRun({
      ice: makeIce({
        candidates: [
          makeCandidate(),
          makeCandidate({ foundation: '2', address: '192.168.1.20', port: 50001 }),
        ],
      }),
    });
    const finding = byId(evaluateRules(run), 'ice.mdns-host');
    expect(finding.status).toBe('info');
    expect(finding.conclusion).toMatch(/Some host candidates/);
  });

  it('reports no mdns finding when host candidates use raw IP addresses', () => {
    const run = makeRun({
      ice: makeIce({ candidates: [makeCandidate({ address: '192.168.1.20' })] }),
    });
    expect(ids(evaluateRules(run))).not.toContain('ice.mdns-host');
  });

  it('warns when gathering timed out', () => {
    const run = makeRun({ ice: makeIce({ completed: false, timedOut: true }) });
    const finding = byId(evaluateRules(run), 'ice.gathering-timeout');
    expect(finding.status).toBe('warn');
    expect(finding.evidence.timeoutMs).toBe(8000);
    expect(finding.conclusion).toMatch(/only the candidates collected so far/);
  });

  it('warns with ice.relay-only when relay works but no srflx was obtained', () => {
    const run = makeRun({
      ice: makeIce({
        candidates: [
          makeCandidate(),
          makeCandidate({
            type: 'relay',
            address: '203.0.113.9',
            port: 50000,
            relatedAddress: '203.0.113.7',
            relatedPort: 40000,
            url: 'turn:turn.example.com:3478?transport=udp',
            urlTransport: 'udp',
          }),
        ],
      }),
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'ice.relay-only').status).toBe('warn');
    expect(byId(findings, 'ice.relay-only').conclusion).toMatch(/TURN/);
    expect(byId(findings, 'ice.no-srflx').status).toBe('fail');
  });

  it('emits no negative ice verdicts for an aborted run', () => {
    const run = makeRun({
      aborted: true,
      ice: makeIce({ completed: false, timedOut: false, candidates: [makeCandidate()] }),
    });
    const findings = evaluateRules(run);
    expect(findings.some((item) => item.id === 'ice.no-srflx')).toBe(false);
    expect(findings.some((item) => item.id === 'ice.gathering-timeout')).toBe(false);
    expect(findings.some((item) => item.id === 'nat.inconclusive')).toBe(false);
  });
});

describe('nat rules', () => {
  it('warns with careful wording when mapped ports differ', () => {
    const run = makeRun({
      nat: makeNat({
        suspectedSymmetric: true,
        distinctMappedPorts: [40000, 51820],
        observations: [
          { url: 'stun:stun.l.google.com:19302', localPort: 50000, mappedAddress: '203.0.113.7', mappedPort: 40000 },
          { url: 'stun:stun.cloudflare.com:3478', localPort: 50000, mappedAddress: '203.0.113.7', mappedPort: 51820 },
        ],
      }),
    });
    const finding = byId(evaluateRules(run), 'nat.symmetric-suspected');
    expect(finding.status).toBe('warn');
    expect(finding.conclusion).toMatch(/looks symmetric/);
    expect(finding.conclusion).not.toMatch(/\bis symmetric\b/);
    expect(finding.evidence.mappedPorts).toBe('40000, 51820');
    expect(finding.advice).toMatch(/TURN/);
  });

  it('skips when the mappings are not comparable', () => {
    const run = makeRun({ nat: makeNat({ comparable: false, suspectedSymmetric: null, distinctMappedPorts: [] }) });
    const finding = byId(evaluateRules(run), 'nat.inconclusive');
    expect(finding.status).toBe('skip');
    expect(finding.conclusion).toMatch(/not a failure|Fewer than two/);
  });
});

describe('turn rules', () => {
  const turnInputs = {
    stun: ['stun:stun.l.google.com:19302'],
    turn: [{ urls: ['turn:turn.example.com:3478?transport=udp'], username: 'user', credential: 'secret' }],
  };

  it('passes per transport when a relay candidate is allocated', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ relayCount: 1 })] });
    const finding = byId(evaluateRules(run), 'turn.relay-ok.udp');
    expect(finding.status).toBe('pass');
    expect(finding.evidence.transport).toBe('udp');
    expect(JSON.stringify(finding)).not.toContain('secret');
  });

  it('fails on 401 and quotes the error code', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ errors: [error(401)] })] });
    const finding = byId(evaluateRules(run), 'turn.auth-401.udp');
    expect(finding.status).toBe('fail');
    expect(finding.conclusion).toContain('401');
    expect(finding.evidence.errorCode).toBe(401);
    expect(finding.advice).toMatch(/expired|shared secret/);
  });

  it('treats 438 as an expired/stale credential failure', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ errors: [error(438)] })] });
    const finding = byId(evaluateRules(run), 'turn.auth-401.udp');
    expect(finding.status).toBe('fail');
    expect(finding.conclusion).toContain('438');
    expect(finding.evidence.errorCode).toBe(438);
  });

  it('reports name resolution failures separately', () => {
    const run = makeRun({
      inputs: turnInputs,
      turn: [makeProbe({ transport: 'tcp', urls: ['turn:bad.invalid:3478?transport=tcp'], errors: [error(701, 'STUN host lookup received error')] })],
    });
    const finding = byId(evaluateRules(run), 'turn.dns-error.tcp');
    expect(finding.status).toBe('fail');
    expect(finding.advice).toMatch(/host name resolves/);
    expect(finding.evidence.errorCode).toBe(701);
  });

  it('reports a timeout with no relay or error as unreachable', () => {
    const run = makeRun({
      inputs: turnInputs,
      turn: [makeProbe({ transport: 'tls', urls: ['turns:turn.example.com:5349'], completed: false, timedOut: true })],
    });
    const finding = byId(evaluateRules(run), 'turn.unreachable.tls');
    expect(finding.status).toBe('fail');
    expect(finding.evidence.timedOut).toBe(true);
    expect(finding.conclusion).toMatch(/timed out/);
  });

  it('reports a completed probe with no relay and no error as not allocated', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe()] });
    const finding = byId(evaluateRules(run), 'turn.unreachable.udp');
    expect(finding.status).toBe('fail');
    expect(finding.evidence.timedOut).toBe(false);
  });

  it('reports unexpected server errors with the code', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ errors: [error(508)] })] });
    const finding = byId(evaluateRules(run), 'turn.error.udp');
    expect(finding.status).toBe('fail');
    expect(finding.conclusion).toContain('508');
    expect(finding.evidence.errorCode).toBe(508);
  });

  it('reports a probe that could not start', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ fatalError: 'Invalid iceServers entry', durationMs: 0 })] });
    const finding = byId(evaluateRules(run), 'turn.error.udp');
    expect(finding.status).toBe('fail');
    expect(finding.conclusion).toMatch(/Invalid iceServers entry/);
  });

  it('passes the relay traffic test when data traversed the TURN relay', () => {
    const run = makeRun({
      inputs: turnInputs,
      turn: [makeProbe({ relayCount: 1, relay: makeRelay({ rttMs: 31.2, throughputMbps: 9.4 }) })],
    });
    const findings = evaluateRules(run);
    const allocation = byId(findings, 'turn.relay-ok.udp');
    const relayTest = byId(findings, 'turn.relay-e2e-ok.udp');
    expect(allocation.status).toBe('pass');
    expect(relayTest.status).toBe('pass');
    expect(relayTest.evidence.rttMs).toBe(31.2);
    expect(relayTest.evidence.throughputMbps).toBe(9.4);
    expect(relayTest.evidence.localCandidate).toBe('relay');
    expect(relayTest.evidence.remoteCandidate).toBe('relay');
    expect(relayTest.conclusion).toContain('31.2');
    expect(validateFindings(findings)).toEqual([]);
  });

  it('fails the relay traffic test with the error detail when forwarding did not work', () => {
    const run = makeRun({
      inputs: turnInputs,
      turn: [
        makeProbe({
          relayCount: 1,
          relay: makeRelay({ ok: false, rttMs: null, throughputMbps: null, error: 'data channel error' }),
        }),
      ],
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'turn.relay-ok.udp').status).toBe('pass');
    const relayTest = byId(findings, 'turn.relay-e2e-fail.udp');
    expect(relayTest.status).toBe('fail');
    expect(relayTest.conclusion).toContain('data channel error');
    expect(relayTest.evidence.error).toBe('data channel error');
    expect(relayTest.advice).toBeTruthy();
    expect(validateFindings(findings)).toEqual([]);
  });

  it('describes a relay traffic timeout without inventing an error code', () => {
    const run = makeRun({
      inputs: turnInputs,
      turn: [
        makeProbe({
          transport: 'tcp',
          urls: ['turn:turn.example.com:3478?transport=tcp'],
          relayCount: 1,
          relay: makeRelay({ ok: false, rttMs: null, throughputMbps: null, timedOut: true, error: 'timeout' }),
        }),
      ],
    });
    const finding = byId(evaluateRules(run), 'turn.relay-e2e-fail.tcp');
    expect(finding.status).toBe('fail');
    expect(finding.evidence.timedOut).toBe(true);
    expect(finding.conclusion).toMatch(/timeout/);
  });

  it('does not add a relay traffic finding when no relay candidate was allocated', () => {
    const run = makeRun({ inputs: turnInputs, turn: [makeProbe({ errors: [error(401)] })] });
    const findings = evaluateRules(run);
    expect(findings.some((item) => item.id.startsWith('turn.relay-e2e'))).toBe(false);
  });

  it('evaluates each transport independently', () => {
    const run = makeRun({
      inputs: {
        stun: ['stun:stun.l.google.com:19302'],
        turn: [
          {
            urls: [
              'turn:turn.example.com:3478?transport=udp',
              'turn:turn.example.com:3478?transport=tcp',
            ],
            username: 'user',
            credential: 'secret',
          },
        ],
      },
      turn: [
        makeProbe({ transport: 'udp', relayCount: 2 }),
        makeProbe({ transport: 'tcp', urls: ['turn:turn.example.com:3478?transport=tcp'], errors: [error(401)] }),
      ],
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'turn.relay-ok.udp').status).toBe('pass');
    expect(byId(findings, 'turn.auth-401.tcp').status).toBe('fail');
    expect(findings.some((item) => item.id.endsWith('.tls'))).toBe(false);
    expect(validateFindings(findings)).toEqual([]);
  });

  it('masks IP literals in TURN URLs inside evidence', () => {
    const run = makeRun({
      inputs: {
        stun: [],
        turn: [{ urls: ['turn:203.0.113.10:3478?transport=udp'], username: 'u', credential: 'p' }],
      },
      turn: [makeProbe({ urls: ['turn:203.0.113.10:3478?transport=udp'], errors: [error(401)] })],
    });
    const finding = byId(evaluateRules(run), 'turn.auth-401.udp');
    expect(finding.evidence.url).toBe('turn:203.0.113.x:3478?transport=udp');
  });

  it('fails when TURN entries contain no turn: URL', () => {
    const run = makeRun({
      inputs: { stun: [], turn: [{ urls: ['http://not-a-turn.example.com'], username: 'u', credential: 'p' }] },
      turn: [],
    });
    const finding = byId(evaluateRules(run), 'turn.no-valid-url');
    expect(finding.status).toBe('fail');
    expect(validateFindings(evaluateRules(run))).toEqual([]);
  });

  it('skips with turn.aborted for an aborted run', () => {
    const run = makeRun({ aborted: true, inputs: turnInputs, turn: [] });
    const finding = byId(evaluateRules(run), 'turn.aborted');
    expect(finding.status).toBe('skip');
  });
});

describe('loopback rules', () => {
  it('warns when the local round trip is above the threshold', () => {
    const run = makeRun({
      loopback: { ok: true, rttMs: 80, messages: 10, bytes: 524288, throughputMbps: 90, error: null, durationMs: 400 },
    });
    const finding = byId(evaluateRules(run), 'loopback.rtt-high');
    expect(finding.status).toBe('warn');
    expect(finding.conclusion).toContain('80 ms');
    expect(finding.advice).toMatch(/not internet latency/);
    expect(ids(evaluateRules(run))).not.toContain('loopback.ok');
  });

  it('labels the healthy result as a baseline, not internet speed', () => {
    const finding = byId(evaluateRules(makeRun()), 'loopback.ok');
    expect(finding.conclusion).toMatch(/not internet speed/);
  });

  it('warns when the loopback connection did not complete', () => {
    const run = makeRun({
      loopback: { ok: false, rttMs: null, messages: 0, bytes: 0, throughputMbps: null, error: 'timeout', durationMs: 15000 },
    });
    const finding = byId(evaluateRules(run), 'loopback.failed');
    expect(finding.status).toBe('warn');
    expect(finding.advice).toMatch(/browser or environment limitation/);
  });

  it('skips when the loopback test was turned off', () => {
    const run = makeRun({ loopback: null });
    expect(byId(evaluateRules(run), 'loopback.not-run').status).toBe('skip');
  });
});

describe('codec rules', () => {
  it('warns when VP8 or Opus is missing', () => {
    const run = makeRun({ capabilities: { video: ['video/h264'], audio: ['audio/pcmu'] } });
    const findings = evaluateRules(run);
    expect(byId(findings, 'codec.vp8-missing').status).toBe('warn');
    expect(byId(findings, 'codec.opus-missing').status).toBe('warn');
    expect(byId(findings, 'codec.summary').evidence.video).toBe('video/h264');
  });

  it('skips quietly when capabilities are empty', () => {
    const run = makeRun({ capabilities: { video: [], audio: [] } });
    const findings = evaluateRules(run);
    expect(byId(findings, 'codec.unavailable').status).toBe('skip');
    expect(findings.some((item) => item.id === 'codec.vp8-missing')).toBe(false);
  });
});

describe('media rules', () => {
  const granted = (count: number) => ({ state: 'granted' as const, inputCount: count, error: null });

  it('skips when the device check was not requested', () => {
    const finding = byId(evaluateRules(makeRun()), 'media.not-run');
    expect(finding.status).toBe('skip');
    expect(finding.evidence.requested).toBe(false);
  });

  it('passes both devices when microphone and camera are granted', () => {
    const run = makeRun({ media: { requested: true, audio: granted(2), video: granted(1) } });
    const findings = evaluateRules(run);
    const mic = byId(findings, 'media.audio');
    const cam = byId(findings, 'media.video');
    expect(mic.status).toBe('pass');
    expect(cam.status).toBe('pass');
    expect(mic.evidence.inputCount).toBe(2);
    expect(cam.evidence.inputCount).toBe(1);
    expect(validateFindings(findings)).toEqual([]);
  });

  it('reports a missing camera as "no camera" instead of a permission error', () => {
    const run = makeRun({
      media: {
        requested: true,
        audio: granted(1),
        video: { state: 'not-found', inputCount: null, error: null },
      },
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'media.audio').status).toBe('pass');
    const cam = byId(findings, 'media.video');
    expect(cam.status).toBe('warn');
    expect(cam.title).toMatch(/No camera/);
    expect(cam.evidence.state).toBe('not-found');
    expect(cam.advice).toMatch(/Connect a camera/);
    expect(validateFindings(findings)).toEqual([]);
  });

  it('reports a missing microphone as "no microphone"', () => {
    const run = makeRun({
      media: {
        requested: true,
        audio: { state: 'not-found', inputCount: null, error: null },
        video: granted(1),
      },
    });
    const mic = byId(evaluateRules(run), 'media.audio');
    expect(mic.status).toBe('warn');
    expect(mic.title).toMatch(/No microphone/);
    expect(byId(evaluateRules(run), 'media.video').status).toBe('pass');
  });

  it('skips the device whose permission was denied', () => {
    const run = makeRun({
      media: {
        requested: true,
        audio: { state: 'denied', inputCount: null, error: null },
        video: { state: 'denied', inputCount: null, error: null },
      },
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'media.audio').status).toBe('skip');
    expect(byId(findings, 'media.video').status).toBe('skip');
    expect(byId(findings, 'media.audio').advice).toMatch(/Allow microphone/);
    expect(byId(findings, 'media.video').advice).toMatch(/Allow camera/);
  });

  it('warns with the masked browser error when one probe errored', () => {
    const run = makeRun({
      media: {
        requested: true,
        audio: { state: 'error', inputCount: null, error: 'NotReadableError: device busy at 192.168.1.20' },
        video: granted(1),
      },
    });
    const findings = evaluateRules(run);
    const mic = byId(findings, 'media.audio');
    expect(mic.status).toBe('warn');
    expect(mic.evidence.error).toContain('NotReadableError');
    expect(mic.evidence.error).toContain('192.168.1.x');
    expect(byId(findings, 'media.video').status).toBe('pass');
    expect(validateFindings(findings)).toEqual([]);
  });

  it('localises device findings in Chinese', () => {
    const run = makeRun({
      locale: 'zh',
      media: {
        requested: true,
        audio: granted(1),
        video: { state: 'not-found', inputCount: null, error: null },
      },
    });
    const findings = evaluateRules(run);
    expect(byId(findings, 'media.audio').title).toBe('麦克风可用');
    expect(byId(findings, 'media.video').title).toBe('未检测到摄像头');
    expect(byId(findings, 'media.video').conclusion).toContain('没有可用的视频输入设备');
  });
});

describe('Chinese locale', () => {
  it('writes titles and conclusions in Chinese while keeping evidence unchanged', () => {
    const run = makeRun({ locale: 'zh' });
    const findings = evaluateRules(run);
    expect(validateFindings(findings)).toEqual([]);

    const srflx = byId(findings, 'ice.srflx-ok');
    expect(srflx.title).toBe('已通过 STUN 发现公网地址');
    expect(srflx.evidence.srflxCandidates).toBe(1);
    expect(byId(findings, 'turn.not-configured').title).toBe('未测试 TURN');
    expect(byId(findings, 'nat.consistent-mapping').conclusion).toContain('锥型 NAT');

    for (const finding of findings) {
      expect(finding.title, finding.id).toMatch(/[\u4e00-\u9fff]/);
      expect(finding.conclusion, finding.id).toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('localises parameterised text and advice', () => {
    const run = makeRun({
      locale: 'zh',
      loopback: {
        ok: true,
        rttMs: 2.5,
        messages: 10,
        bytes: 1024,
        throughputMbps: 220.5,
        error: null,
        durationMs: 100,
      },
    });
    const finding = byId(evaluateRules(run), 'loopback.ok');
    expect(finding.conclusion).toContain('2.5 ms');
    expect(finding.conclusion).toContain('220.5 Mbps');
    expect(finding.conclusion).toContain('不代表公网速度');
    expect(finding.conclusion).not.toContain('internet speed');
  });

  it('keeps the same ids and statuses as English', () => {
    const en = evaluateRules(makeRun());
    const zh = evaluateRules(makeRun({ locale: 'zh' }));
    expect(zh.map((f) => [f.id, f.status, f.group])).toEqual(en.map((f) => [f.id, f.status, f.group]));
  });
});
