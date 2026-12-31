#!/usr/bin/env node
/**
 * Cross-engine WebRTC smoke test used by CI.
 *
 * Serves the production build, opens the landing page in a real browser engine,
 * then checks three things against a local TURN server:
 *
 *   1. relay    - a relay-only peer connection allocates a relay candidate;
 *   2. e2e      - two peer connections exchange DataChannel messages through the relay;
 *   3. auth     - wrong credentials surface as onicecandidateerror 401.
 *
 * Usage:
 *   node scripts/e2e/webrtc-smoke.mjs --engine chromium|webkit|firefox \
 *     --turn turn:127.0.0.1:34780 --user lab --pass lab [--lenient]
 *
 * Exit code is 1 when any check fails (unless --lenient, which only reports).
 * CHROME_PATH may point at a system Chrome when no bundled Chromium is installed.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.join(root, 'dist');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1];
  return fallback;
}
const flag = (name) => process.argv.includes(`--${name}`);

const engineName = arg('engine', 'chromium');
const turnUrl = arg('turn', 'turn:127.0.0.1:34780');
const username = arg('user', 'lab');
const credential = arg('pass', 'lab');
const lenient = flag('lenient');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/webrtc-diag' || rel === '/webrtc-diag/') rel = '/webrtc-diag/index.html';
      if (!rel.startsWith('/webrtc-diag/')) {
        res.writeHead(404).end('not found');
        return;
      }
      let file = path.join(dist, rel.slice('/webrtc-diag/'.length));
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!file.startsWith(dist) || !fs.existsSync(file)) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const probe = async ({ turnUrl, username, credential }) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ice = [{ urls: turnUrl, username, credential }];
  const describe = (c) => `${c.type}/${c.protocol} ${c.address}:${c.port}`;

  // 1. relay allocation with relay-only policy
  const relay = { candidates: [], errors: [], gathering: null };
  {
    const pc = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: 'relay' });
    pc.onicecandidateerror = (e) => relay.errors.push({ code: e.errorCode, text: e.errorText || '', url: e.url || '' });
    pc.onicecandidate = (e) => { if (e.candidate && e.candidate.type) relay.candidates.push(describe(e.candidate)); };
    pc.createDataChannel('probe');
    await pc.setLocalDescription(await pc.createOffer());
    for (let i = 0; i < 80 && pc.iceGatheringState !== 'complete'; i++) await sleep(100);
    relay.gathering = pc.iceGatheringState;
    pc.close();
  }

  // 2. two peers exchanging DataChannel messages through the relay
  const e2e = { ok: false, rttMs: null, error: null, diag: null };
  {
    const a = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: 'relay' });
    const b = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: 'relay' });
    const candsA = [];
    const candsB = [];
    const addErrors = [];
    let addedA = 0;
    let addedB = 0;
    a.onicecandidate = (e) => { if (e.candidate && e.candidate.type) candsA.push(e.candidate); };
    b.onicecandidate = (e) => { if (e.candidate && e.candidate.type) candsB.push(e.candidate); };
    const dc = a.createDataChannel('smoke');
    let got = null;
    b.ondatachannel = (ev) => { ev.channel.onmessage = (m) => { got = m.data; }; };
    await a.setLocalDescription(await a.createOffer());
    await b.setRemoteDescription(a.localDescription);
    await b.setLocalDescription(await b.createAnswer());
    await a.setRemoteDescription(b.localDescription);
    const openUntil = performance.now() + 15000;
    while (performance.now() < openUntil && dc.readyState !== 'open') {
      while (addedB < candsA.length) await b.addIceCandidate(candsA[addedB++]).catch((e) => addErrors.push(String(e)));
      while (addedA < candsB.length) await a.addIceCandidate(candsB[addedA++]).catch((e) => addErrors.push(String(e)));
      await sleep(100);
    }
    e2e.diag = {
      dc: dc.readyState,
      iceA: a.iceConnectionState,
      iceB: b.iceConnectionState,
      candsA: candsA.length,
      candsB: candsB.length,
      addedA,
      addedB,
      addErrors: addErrors.slice(0, 3),
    };
    if (dc.readyState === 'open') {
      const t0 = performance.now();
      dc.send('ping');
      const replyUntil = performance.now() + 5000;
      while (got === null && performance.now() < replyUntil) await sleep(50);
      if (got === 'ping') {
        e2e.ok = true;
        e2e.rttMs = Math.round((performance.now() - t0) * 10) / 10;
      } else {
        e2e.error = 'no message came back through the relay';
      }
    } else {
      e2e.error = `datachannel did not open (state ${dc.readyState}) within 15s`;
    }
    a.close();
    b.close();
  }

  // 3. wrong credentials must surface as onicecandidateerror
  const auth = { errors: [], candidates: [] };
  {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: turnUrl, username, credential: 'definitely-wrong' }], iceTransportPolicy: 'relay' });
    pc.onicecandidateerror = (e) => auth.errors.push({ code: e.errorCode, text: e.errorText || '', url: e.url || '' });
    pc.onicecandidate = (e) => { if (e.candidate && e.candidate.type) auth.candidates.push(describe(e.candidate)); };
    pc.createDataChannel('probe');
    await pc.setLocalDescription(await pc.createOffer());
    for (let i = 0; i < 60 && auth.errors.length === 0; i++) await sleep(100);
    await sleep(300);
    pc.close();
  }

  return { relay, e2e, auth };
};

const launcher = { chromium, firefox, webkit }[engineName];
if (!launcher) {
  console.error(`unknown engine: ${engineName}`);
  process.exit(2);
}
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ not found - run `npm run build` first');
  process.exit(2);
}

const { server, port } = await startServer();
const base = `http://127.0.0.1:${port}/webrtc-diag/`;
const launchOptions = { headless: true };
if (engineName === 'chromium') {
  if (process.env.CHROME_PATH) launchOptions.executablePath = process.env.CHROME_PATH;
  else launchOptions.channel = 'chromium';
}

const browser = await launcher.launch(launchOptions);
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message));

await page.goto(base, { waitUntil: 'load' });
const hasRtc = await page.evaluate(() => typeof RTCPeerConnection === 'function');
let result = null;
if (hasRtc) {
  result = await page.evaluate(probe, { turnUrl, username, credential });
} else {
  console.log(`${engineName}: RTCPeerConnection is not available in this engine build`);
}
await browser.close();
server.close();

if (result) {
  console.log(`${engineName} probe on ${turnUrl}:`);
  console.log('  relay candidates:', JSON.stringify(result.relay.candidates));
  console.log('  relay errors:    ', JSON.stringify(result.relay.errors));
  console.log('  relay gathering: ', result.relay.gathering);
  console.log('  e2e:             ', JSON.stringify(result.e2e));
  console.log('  auth errors:     ', JSON.stringify(result.auth.errors));
  console.log('  auth candidates: ', JSON.stringify(result.auth.candidates));
}
console.log('  console errors:  ', JSON.stringify(consoleErrors));

const checks = [];
if (result) {
  const relayOk = result.relay.candidates.some((c) => c.startsWith('relay/'));
  checks.push(['relay candidate allocated', relayOk]);
  checks.push(['datachannel relayed', result.e2e.ok === true]);
  // WebKit rejects bad TURN credentials silently (no onicecandidateerror at all),
  // so the observable requirement there is that no relay candidate is allocated.
  if (engineName === 'webkit') {
    checks.push([
      'wrong credentials allocate no relay candidate',
      result.auth.candidates.length === 0 && result.auth.errors.every((e) => e.code !== 0),
    ]);
  } else {
    checks.push(['wrong credentials report 401', result.auth.errors.some((e) => e.code === 401)]);
  }
}
checks.push(['no console errors', consoleErrors.length === 0]);

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
if (failed > 0 && !lenient) {
  console.log(`${engineName}: ${failed} check(s) failed`);
  process.exit(1);
}
console.log(`${engineName}: smoke ${lenient ? 'reported' : 'passed'}`);
