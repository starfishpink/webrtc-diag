# WebRTC Diag

[![Live demo](https://img.shields.io/badge/live%20demo-starfishpink.github.io%2Fwebrtc--diag-brightgreen)](https://starfishpink.github.io/webrtc-diag/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-206%20passing-brightgreen.svg)](tests)
[![Status](https://img.shields.io/badge/status-early%20alpha-orange.svg)](#status)
[![Astro + Vue](https://img.shields.io/badge/Astro%207%20%2B%20Vue%203-TypeScript-1f5fd6.svg)](https://astro.build)

**English** | [简体中文](README.zh-CN.md)

An in-browser WebRTC diagnostic tool that explains why a connection is failing and turns one run into a report you can share with a colleague, a support team, or a TURN provider. No account, no backend, no upload: collection, rule evaluation, rendering and sharing all happen in the browser tab.

**Live demo:** <https://starfishpink.github.io/webrtc-diag/> · **中文:** <https://starfishpink.github.io/webrtc-diag/zh/>

## Why

When a WebRTC call does not connect, the usual toolkit is fragmented:

- `chrome://webrtc-internals` (or `about:webrtc` in Firefox) only shows raw stats to the person sitting at that browser, and explains none of them.
- The official Trickle ICE sample prints raw candidate logs without interpreting them.
- Google's `test.webrtc.org` troubleshooter has been offline for years.
- Production monitoring platforms are built for teams running at scale, not for a single support ticket.

WebRTC Diag runs the checks a support engineer would run by hand, applies deterministic rules to the results, and produces a readable report with findings, evidence, and suggested next steps.

## Features

- **Zero backend** — static site; everything runs client-side. No accounts, no cookies, no analytics.
- **ICE & STUN** — candidate gathering, `srflx` discovery, mDNS host detection, `onicecandidateerror` codes such as `401` / `438`, gathering timeouts.
- **NAT behaviour** — estimates cone-like vs symmetric-like NAT by comparing the mapped ports two STUN servers report for the same local socket (an inference, never a hard verdict).
- **TURN reachability & relay traffic** — separate relay allocation probes over UDP, TCP and TLS, with distinct findings for auth failure, DNS failure, server errors and unreachable hosts. When an allocation succeeds, two relay-only peer connections exchange DataChannel traffic through the TURN server to prove forwarding actually works (RTT, throughput and selected candidate pair types).
- **Codec capabilities** — video/audio send capabilities, including VP8 / Opus checks.
- **Loopback baseline** — DataChannel round-trip time and throughput between two peer connections in the same page, labelled as a browser-stack baseline, not internet speed.
- **Device check (opt-in)** — probes microphone and camera separately, so a missing camera is reported as "no camera" rather than a permission error or a generic failure.
- **Deterministic rule engine** — 17 rule functions, 46 stable finding ids, no AI in the core loop. Findings are reproducible and unit-tested.
- **Bilingual, always in your language** — full English and Chinese UI, landing page and report text (`/` and `/zh/`). Shared links and imported peer links are recomputed in the viewer's current language, and switching the page language recalculates the report on screen instead of discarding it.
- **Forgiving address input** — paste STUN servers or TURN URIs in any shape (`host`, `host:port`, comma or newline separated, IPv6, inline `user:pass@`); on blur they are tidied into canonical form. An auto-format toggle (on by default) can be turned off to keep raw text, and invalid entries are flagged inline and block the run until fixed.
- **Shareable report** — print to PDF, download JSON, or share a compact link that carries only the masked run parameters; the share page recomputes the report from them.
- **Two-report comparison** — import the other person's exported report JSON, share link or compare link to get a side-by-side diff: checks aligned (TURN outcomes per transport), status changes by severity, evidence differences, and environment/input differences. Swap sides, copy a compare link that opens the diff directly, export the comparison as JSON, or copy a Markdown summary. Everything is compared locally in the browser.

## What it checks

| Check | What it tells you |
| --- | --- |
| Environment | Secure context, `RTCPeerConnection` and `getUserMedia` availability |
| ICE candidate gathering | Whether host, `srflx` and `relay` candidates appear, and which STUN servers answered |
| Candidate errors | `onicecandidateerror` codes such as `401` / `438` (TURN credentials) or timeouts |
| NAT behaviour | Whether the network looks cone-like or symmetric-ish, inferred from two STUN lookups on the same socket |
| TURN reachability | Relay allocation over `udp`, `tcp` and `tls`, plus an end-to-end DataChannel traffic test through the relay, with separate diagnostics per failure mode |
| Loopback media path | DataChannel RTT and throughput between two local peer connections |
| Codec capabilities | What this browser can send: VP8, VP9, AV1, Opus and friends |
| Devices (optional) | Microphone and camera availability, only when the user grants permission |

## How it works

```text
Browser APIs          Normalize            Rules                Render
─────────────         ─────────            ─────                ──────
RTCPeerConnection ─┐
getStats()        ─┼─► RunDocument ──► findings[] ──► ReportDocument ──► HTML report
getCapabilities   ─┤   (typed JSON)     (typed JSON)   (typed JSON)      ├─ print → PDF
getUserMedia(opt) ─┘                                                  ├─ JSON download
                                                                       └─ URL fragment (parameters)
```

1. **Collect** — data comes from standard browser APIs only. Raw addresses stay in memory.
2. **Normalize** — events are folded into one typed `RunDocument`.
3. **Evaluate** — deterministic rules turn it into findings: status, conclusion, advice and evidence.
4. **Render & share** — the report is rendered locally. The share link stores only a compact tuple of masked parameters (`v=3`); opening it rebuilds the `RunDocument`, reruns the same rules and produces an identical report. Legacy `v=1` report links and `v=2` parameter links still decode. Another person's JSON export or share link can be imported to compare both reports side by side.

AI is intentionally not part of the core loop — see [docs/architecture.md](docs/architecture.md).

## Quick start

### Use it online

Open <https://starfishpink.github.io/webrtc-diag/>, optionally add TURN servers, tick the checks you want, and press **Run diagnostic**. A typical run takes 5–15 seconds.

### Run locally

Requires Node.js 20 or newer.

```bash
git clone https://github.com/starfishpink/webrtc-diag.git
cd webrtc-diag
npm install
npm run dev        # local dev server, usually http://localhost:4321/webrtc-diag/
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Astro dev server |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the Vitest suite (206 tests) |
| `npm run typecheck` | Type-check the TypeScript core, tests and `.vue` components (`tsc --noEmit` + `vue-tsc`) |
| `npm run typecheck:vue` | Only the `.vue` component pass (`scripts/typecheck-vue.mjs`) |

## Testing

- `tests/rules.test.ts` — rule fixtures, wording assertions, invariants (`validateFindings`), determinism, Chinese localisation, media probe branches, and TURN relay traffic findings.
- `tests/turn-url.test.ts` — address normalisation and formatting: accepted/rejected STUN and TURN shapes, IPv6, port bounds, inline credentials, idempotence, invalid tokens left untouched, and the auto-format toggle.
- `tests/report.test.ts` — masking, report building, share parameter round-trips (including the relay test result), legacy `v=1` and `v=2` decoding, size budget, malformed/tampered payloads, locale handling, viewer-language recomputation, compare links, report JSON validation.
- `tests/compare.test.ts` — check pairing, status/evidence diffs, metadata differences, JSON and share-link import, peer links in the viewer's language, import error reasons.
- `tests/compare-export.test.ts` — comparison JSON export shape, direction swapping, Markdown summary table and evidence lines, label localisation and escaping.
- `tests/collect.test.ts` — candidate parsing, transport classification, ICE server grouping, relay test orchestration, IP/URL/text masking.

```bash
npm test
npm run typecheck
npm run build
```

## Project structure

```text
webrtc-diag/
├─ LICENSE                        # MIT
├─ README.md                      # English README (this file)
├─ README.zh-CN.md                # Chinese README
├─ docs/                          # public documentation
│  ├─ architecture.md             # data flow, module boundaries, privacy model
│  ├─ report-schema.md            # report JSON shape and share parameter format
│  ├─ rules.md                    # rule contract, wording policy, rule table
│  └─ development.md              # scope, milestones, testing, known gaps
├─ src/
│  ├─ pages/                      # Astro pages: index, report, zh/index, zh/report
│  ├─ layouts/Base.astro          # shared shell, language switch, metadata
│  ├─ components/                 # Landing.astro + Vue islands (tool, report, compare, shared report)
│  ├─ i18n/                       # English and Chinese UI/landing copy
│  ├─ styles/global.css
│  └─ lib/                        # framework-agnostic TypeScript core
│     ├─ collect/                 # browser API wrappers + pure helpers (incl. address formatting)
│     ├─ compare/                 # report import, two-report comparison and exports
│     ├─ normalize/types.ts       # RunDocument, Finding, ReportDocument
│     ├─ rules/                   # rule table, engine, invariants, localised messages
│     └─ report/                  # masking, build, share parameter encoding (incl. compare links)
├─ tests/                         # Vitest suites and fixtures
└─ public/                        # favicon, .nojekyll
```

## Documentation

- [Architecture](docs/architecture.md) — data flow, module responsibilities, privacy rules.
- [Report schema](docs/report-schema.md) — report JSON shape and the share parameter tuple.
- [Rules](docs/rules.md) — rule contract, wording rules, full rule table.
- [Development](docs/development.md) — milestones, stack decisions, known gaps.

## Privacy model

These are hard requirements of the design, not settings:

1. TURN credentials are only used for the probe; they are never stored, logged, or included in a report or share link.
2. IP addresses are masked (`203.0.113.x`, `2001:db8::x`) before a report exists; raw candidate addresses are not copied into findings or share parameters.
3. No analytics, no cookies, no accounts; report pages carry `noindex`.
4. Media permission is requested only when the user opts into the device check, and tracks are stopped immediately after.
5. The share link carries parameters in the URL fragment, which is never sent to a server during normal navigation.

## Browser support & limitations

- Works in current Chrome, Edge, Firefox and Safari on HTTPS or `localhost` (secure context).
- Browser internals differ: value names and error codes follow what each browser exposes; missing values are reported as not observed rather than guessed.
- NAT type is an inference from two STUN lookups; the browser does not send RFC 5780 change-request probes.
- The loopback test measures the local browser stack only, not internet speed.
- The TURN relay traffic test puts both peer connections in the same browser tab through the configured TURN server; it verifies allocation, permissions and forwarding, and is not an internet speed test or a two-device call test.
- Verified with automated Playwright passes against the production build: Chromium 159 (70 checks), Firefox 162 (70 checks, including fake-media device run and TURN relay / 401 paths against a local TURN server) and WebKit 27.2 (49 checks covering layout, forms, share/compare and graceful degradation when WebRTC is unavailable — the Windows WebKit build ships without WebRTC, and Safari itself cannot run on Windows).
- Known gaps: the CI smoke covers UDP relay, DataChannel relay and credential handling in Chromium, Firefox and WebKit, but not TURN-TLS or media capture (relay and 401 auth paths were verified against a real coturn 4.5.2 server over UDP, TCP and TLS in Chromium, and over UDP and TCP in Firefox — Firefox does not implement TURN over TLS, plus real-world 400/701 error paths against a public relay; TLS was tested with a self-signed certificate against local coturn and with real CA chains against public relays for the 400/401 error paths); Safari on real hardware and its silent handling of rejected TURN credentials remain unverified outside the Linux WebKit build. Details are tracked in [docs/development.md](docs/development.md).

## Contributing

Issues and pull requests are welcome. Before opening a PR:

1. Run `npm test`, `npm run typecheck` and `npm run build`.
2. Keep the rule engine deterministic and add a fixture for new or changed rules.
3. Do not add analytics, tracking, or any code path that sends run data to a server.

## Status

Early alpha (`0.1.0`). The MVP is live: collectors (including the TURN relay traffic test), deterministic rules, bilingual report view, backend-free share links, and local two-report comparison. Short links and further browsers are future work.

## License

[MIT](LICENSE) © 2026 starfishpink
