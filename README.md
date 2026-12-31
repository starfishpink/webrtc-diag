# WebRTC Diag

An in-browser WebRTC diagnostic tool that explains why a connection is failing and turns one run into a report you can share with a colleague, a support team, or a TURN provider.

> **Status:** early alpha, live at <https://starfishpink.github.io/webrtc-diag/> (Chinese: <https://starfishpink.github.io/webrtc-diag/zh/>). The first-release MVP is implemented: browser collectors, a deterministic rule engine (17 rule functions, 30+ finding ids), a report view with print/JSON export, and a backend-free share link stored in the URL fragment. 69 Vitest tests cover the rules, invariants, masking, localisation and share encoding.

## Why

When a WebRTC call does not connect, the usual toolkit is fragmented:

- `chrome://webrtc-internals` (or `about:webrtc` in Firefox) shows raw stats only to the person sitting at that browser, and none of them are explained.
- The official Trickle ICE sample prints raw candidate logs. It does not tell you what they mean.
- Google's `test.webrtc.org` troubleshooter has been offline for years, while the WebRTC site still points to it.
- Production monitoring platforms start around $200/month and are built for teams running at scale, not for a single support ticket.

WebRTC Diag runs the checks a support engineer would run by hand, applies deterministic rules to the results, and produces a readable report with findings, evidence, and suggested next steps.

## What it checks

| Check | What it tells you |
| --- | --- |
| ICE candidate gathering | Whether host, `srflx`, and `relay` candidates appear, and which STUN servers answered |
| Candidate errors | `onicecandidateerror` codes such as `401` / `438` (TURN credentials) or timeouts |
| NAT behaviour | Whether the network looks cone-like or symmetric-ish, inferred by comparing the mapped ports two STUN servers report for the same socket |
| TURN reachability | Relay allocation over `udp`, `tcp`, and `tls`, with separate diagnostics for auth failure, unreachable host, and DNS problems |
| Loopback media path | DataChannel round-trip time and throughput between two peer connections in the same page — a browser-stack baseline, not internet speed |
| Codec capabilities | What this browser can send: VP8, VP9, AV1, Opus, and friends |
| Device check (optional) | Camera and microphone availability, only when the user grants permission |

## How the report is generated

1. **Collect** — everything comes from standard browser APIs (`RTCPeerConnection`, `getStats()`, `RTCRtpSender.getCapabilities()`, `getUserMedia`). Nothing leaves the browser during a run.
2. **Normalize** — raw events are folded into one typed JSON document.
3. **Evaluate** — a deterministic rule engine turns the document into findings: severity, conclusion, advice, evidence. No model, no guesswork.
4. **Render** — findings are shown as a report page that can be printed to PDF or shared as a link.

AI is intentionally not part of the core loop. See [docs/architecture.md](docs/architecture.md) for the reasoning.

## Design principles

- **Deterministic first.** A finding must be reproducible and unit-testable. Unknown means unknown, not a confident guess.
- **Honest wording.** NAT type is an inference. Loopback tests measure the browser stack, not the network.
- **Privacy by default.** IP addresses are masked in shared reports; TURN credentials are never stored or sent anywhere except to the TURN server being tested.
- **No backend for v1.** A static site is enough: collection, rules, rendering, and sharing all run client-side.
- **Small scope.** Solve the "why won't it connect" ticket. Everything else is a later conversation.

## Stack

- **Site:** Astro with Vue 3 islands and TypeScript — static content pages, interactive tool page and report view.
- **Core:** framework-agnostic TypeScript modules in `src/lib/` (collection, rules, report schema, share encoding) with no dependency on Vue or Astro.
- **Tests:** Vitest for the rule engine, pure collector helpers, masking and share encoding.
- **Hosting:** GitHub Pages (static build published to the `gh-pages` branch). Any static host works; the base path is set in `astro.config.mjs`.

Detailed milestones are in [docs/development.md](docs/development.md).

## Local development

```bash
npm install
npm run dev        # local dev server
npm test           # 69 Vitest tests
npm run typecheck  # tsc --noEmit
npm run build      # static output in dist/
```

## Repository layout

```text
webrtc-diag/
├─ README.md
├─ docs/                           # public documentation
│  ├─ architecture.md              # data flow, module boundaries, privacy model
│  ├─ report-schema.md             # report JSON shape and share encoding
│  ├─ rules.md                     # rule contract, wording policy, rule table
│  └─ development.md               # scope, milestones, testing, known gaps
├─ src/
│  ├─ pages/                       # Astro pages (index, report, zh/index, zh/report)
│  ├─ layouts/Base.astro
│  ├─ components/                  # Vue 3 islands (tool, report, shared report) + Landing.astro
│  ├─ i18n/                        # UI and landing copy in English and Chinese
│  ├─ styles/global.css
│  └─ lib/
│     ├─ collect/                  # browser API wrappers + pure helpers
│     ├─ normalize/types.ts        # RunDocument, Finding, ReportDocument
│     ├─ rules/                    # rule table + engine + invariants + localised finding text
│     └─ report/                   # masking, build, share encoding
├─ tests/                          # Vitest suites
└─ .github/workflows/ci.yml        # typecheck + tests + build (requires `workflow` scope when pushing)
```

## Docs

- [Architecture](docs/architecture.md)
- [Report schema](docs/report-schema.md)
- [Rules](docs/rules.md)
- [Development plan](docs/development.md)

## Status and license

Pre-alpha. Issues and ideas are welcome; code contributions will make sense once the first milestone lands. License to be decided before the first release.
