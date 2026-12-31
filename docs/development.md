# Development plan

## Scope for the first release

In scope:

- A single tool page where a user runs the diagnostic and reads a report; STUN / TURN addresses are auto-formatted on blur (toggle on by default) and invalid entries block the run until fixed.
- ICE candidate gathering, STUN reachability, NAT inference, TURN checks over UDP/TCP/TLS plus an end-to-end DataChannel traffic test through the relay, codec list, optional device check, loopback baseline.
- Deterministic rule engine (17 rule functions, 46 distinct finding ids including per-transport TURN allocation and relay traffic findings, and per-device findings).
- Report view, JSON download, print-to-PDF, URL-hash sharing, and local two-report comparison (import a peer's JSON export, share link or compare link, diff both reports check by check, swap sides, export JSON, copy a Markdown summary).
- Shared reports, imported peer links and language switches always recompute findings in the viewer's current language.
- English and Chinese copy (`/` and `/zh/`); static hosting on GitHub Pages.

Out of scope for the first release:

- Accounts, saved reports, short links, billing.
- Real two-party call testing (needs signaling).
- `webrtc-internals` dump upload.
- Chrome extension, languages other than English and Chinese.

## Milestones

| Milestone | Deliverable | Status |
| --- | --- | --- |
| M0 | Documentation and repository skeleton | Done |
| M1 | Core collection package (`env`, `ice`, `nat`, `turn`, `loopback`, `capabilities`, `devices`) emitting a `RunDocument` | Done |
| M2 | Rule engine and Vitest suite (rules, invariants, masking, localisation, share round-trip) | Done |
| M3 | Tool page, report view, print stylesheet, URL-hash share link, `/report` decode states | Done |
| M4 | Landing page with hero preview, check cards, how-it-works pipeline, privacy cards and FAQ; static build | Done |
| M5 | Chinese localisation (`/zh/`, language switch, localised findings) and GitHub Pages deployment | Done |
| M6 | TURN relay end-to-end traffic test (`turnRelay` stage, `turn.relay-e2e-*` findings) and two-report comparison with JSON / share-link import (`src/lib/compare/`, `ReportCompare.vue`) | Done |
| M7 | Interaction and visual design pass: design tokens for light/dark, sample-report hero, collapsible config and stage progress, filterable report, drag-and-drop comparison with tone tiles, shared-page state cards | Done |
| M8 | Feature pass: address auto-format toggle with inline validation and unit tests (`turn-url.ts`), viewer-language recomputation for shared runs / peer links / language switches, compare exports (JSON + Markdown), side swap and direct compare links (`&peer=`) | Done |
| M9 | QA and polish pass: fixed TURN input chips rendering one character per URL and compare TURN metadata keeping a joined string; anchor targets now clear the sticky header (`scroll-padding-top`); restored reports scroll into view on the tool page (also after a language switch); config-bar summary wraps per segment; 70-check Chromium verification across en/zh, light/dark and 360–1440 px | Done |
| M10 | Cross-engine verification and type safety: `.vue` files joined `npm run typecheck` through `scripts/typecheck-vue.mjs` (vue-tsc driven by a TypeScript 6 host, with a negative test proving errors are caught); full Firefox pass (70/70, including fake-media device checks); WebKit pass (49/49: layout, forms, graceful degradation without WebRTC, report, share/compare, i18n); TURN relay allocation + relayed DataChannel traffic and the 401 auth-error path verified in Chromium and Firefox against a real coturn 4.5.2 over both UDP and TCP, plus real-world 400 (TCP/TLS) and 701 (DNS) error paths against a public relay; the same coturn exercised over TLS (`turns:`) in Chromium (self-signed certificate pinned by SPKI), where relay traffic and 401 both behave correctly | Done |
| M11 | CI live on GitHub Actions (`verify` workflow, first run green in 26 s on `main`), local replay of the same steps in a fresh clone, and TURN-TLS error paths with a publicly trusted CA chain (401 on expressturn, 400 on metered.ca) producing `turn.auth-401.tls` / `turn.error.tls` with zero console errors | Done |
| M12 | Cross-engine WebRTC smoke in CI: `webrtc-smoke` job installs coturn and Playwright Chromium/Firefox/WebKit and runs `scripts/e2e/webrtc-smoke.mjs` against the production build — relay-only allocation, a DataChannel round trip through the relay, wrong-credential handling and zero console errors pass in all three engines; surfaced that WebKit rejects bad TURN credentials silently (no `onicecandidateerror`), which the script asserts per engine | Done |

## Project layout

```text
webrtc-diag/
├─ docs/                     # public documentation
├─ src/
│  ├─ pages/
│  │  ├─ index.astro         # English landing page + tool island
│  │  ├─ report.astro        # shared report page (noindex)
│  │  └─ zh/                 # Chinese index and report pages
│  ├─ layouts/Base.astro
│  ├─ components/
│  │  ├─ Landing.astro       # landing shell: hero + sample report card, check cards, step pipeline, privacy cards, FAQ
│  │  ├─ WebRTCTest.vue      # collapsible config (STUN, on-demand TURN rows, loopback/device toggles, auto-format toggle), progress, summary bar
│  │  ├─ ReportView.vue      # distribution bar, status filters, severity-sorted findings, copy link, JSON, print
│  │  ├─ ReportCompare.vue   # dropzone / file / paste import, metadata cards, tone tiles, swap, compare link, JSON / Markdown export
│  │  └─ SharedReport.vue    # decodes /report#…: share banner + report + compare, or a single state card
│  ├─ i18n/                  # UI strings and landing copy (en, zh)
│  ├─ styles/global.css      # design tokens (light + dark), layout, component and print styles
│  ├─ types/lz-string.d.ts
│  └─ lib/                   # framework-agnostic, no Vue/Astro imports
│     ├─ collect/            # browser API wrappers + pure helpers (incl. turn-relay.ts, turn-url.ts)
│     ├─ compare/            # peer report import (JSON/link), two-report diff and exports (JSON / Markdown)
│     ├─ normalize/types.ts  # RunDocument, Finding, ReportDocument
│     ├─ rules/              # rule table + engine + invariants
│     └─ report/             # masking, build, share encoding (incl. compare links)
├─ scripts/
│  └─ typecheck-vue.mjs       # runs vue-tsc against a TypeScript 6 host so .vue files are checked
├─ tests/
│  ├─ helpers.ts             # RunDocument fixtures
│  ├─ rules.test.ts
│  ├─ collect.test.ts
│  ├─ turn-url.test.ts
│  ├─ report.test.ts
│  ├─ compare.test.ts
│  └─ compare-export.test.ts
└─ .github/workflows/ci.yml  # verify (typecheck + tests + build) + webrtc-smoke (coturn + 3 engines)
   scripts/e2e/webrtc-smoke.mjs  # cross-engine WebRTC + TURN smoke used by CI
```

## Stack decisions

- **Astro + Vue 3 islands + TypeScript** for the site. Content sections are static HTML; the tool and report are Vue islands (`client:only`).
- **Framework-agnostic core**: `src/lib` has no Vue or Astro imports, so it is unit-tested in Node and can be reused by an extension or CLI later.
- **Vitest** for rule fixtures and pure helpers.
- **lz-string** for URL-hash sharing; no server needed.
- **Print stylesheet** for PDF instead of a PDF library.
- **GitHub Pages** for hosting (built site on the `gh-pages` branch); no backend in the first release. `withBase()` in `src/lib/url.ts` prefixes links with the `/webrtc-diag` base path.

## Local workflow

```bash
npm install
npm run dev        # local dev server
npm run test       # vitest
npm run typecheck  # tsc --noEmit (core, tests, configs) + vue-tsc for .vue components
npm run typecheck:vue  # only the .vue pass
npm run build      # static output in dist/
npm run preview    # serve the production build locally
```

## Engineering guardrails

- No analytics in report content; report pages are `noindex`.
- Credentials never touch storage, logs, or the clipboard.
- Every collector has a hard timeout and closes its peer connections on abort.
- CI runs typecheck, tests and build on every push and pull request.

## Known gaps / next steps

- **Deploy**: `npm run build` writes the static site to `dist/` (including `.nojekyll`); publish that folder to the `gh-pages` branch.
- **CI**: `.github/workflows/ci.yml` has two jobs on `ubuntu-latest` with Node 22 (`actions/checkout@v7`, `actions/setup-node@v7`, npm cache), running on every push to `main` and every pull request:
  - `verify` — `npm ci` → `npm run typecheck` → `npm test` → `npm run build`.
  - `webrtc-smoke` — installs `coturn` and Playwright Chromium/Firefox/WebKit, starts coturn on the runner's primary address (`--allow-loopback-peers`), builds the site, and runs `scripts/e2e/webrtc-smoke.mjs` in all three engines: relay-only allocation, a DataChannel round trip through the relay, wrong credentials, and zero console errors. Chromium and Firefox must report `onicecandidateerror` 401 for bad credentials; WebKit must allocate no relay candidate (it rejects them silently). The coturn log is uploaded as an artifact.
  - Both jobs ran green on `main` (`808cedf` for `verify`; `webrtc-smoke` validated on the branch before merging). The same `verify` steps were also replayed locally in a fresh clone of `main`.
- **Browser verification**: automated Playwright passes run against the production build on three engines:
  - **Chromium 159** — 70 checks (`qa-final`): landing anchors/FAQ/theme switching, inline validation and auto-format, cancel, both run modes (including device check with fake media), report filters/evidence/copy link/JSON/print media, comparison import via JSON/file/share link, swap, Markdown + JSON export, compare links, shared-page decode states, tool-page hash restore, language switch keeping the hash, layout overflow at 360 / 390 / 768 / 1440 px in light and dark.
  - **Firefox 162** — the same 70 checks, all passing, including the fake-media device run. TURN relay allocation, DataChannel traffic through the relay, and the 401 auth-error path were additionally exercised in Firefox against a local TURN server (Firefox refuses loopback TURN hosts with error 701, so the server is reached over the LAN address).
  - **WebKit 27.2 (Safari engine, Windows build)** — 49 checks: landing, forms, graceful degradation when `RTCPeerConnection` is absent (report records `env.webrtc-missing` as fail with zero console errors), report actions, share/compare/i18n, decode states and responsive layout. Playwright's Windows WebKit build ships without WebRTC/media capture, so live ICE, media and TURN paths cannot be exercised on Windows.
  - **WebKit on Linux (CI, with WebRTC)** — `webrtc-smoke` runs the same engine build that ships with WebRTC on the Linux runner: relay-only allocation and a DataChannel round trip through coturn both pass. One engine difference surfaced there: WebKit does **not** fire `onicecandidateerror` for rejected TURN credentials (no error event and no relay candidate, while Chromium and Firefox report 401), so a wrong password in Safari looks like "TURN unreachable" in the report rather than an auth failure. The report wording stays accurate ("did not allocate a relay candidate"); Safari on real hardware still cannot be run on this Windows machine.
- **TURN**: relay allocation, permissions, relay candidates and DataChannel echo over `relay`/`relay` candidates were exercised end to end against a local TURN server (`node-turn`) and against a **real coturn 4.5.2** server (Windows build, `turnserver.exe -p 34792 -L <lan-ip> -a -u lab:lab --no-tls --no-dtls`) in both Chromium and Firefox, over UDP and over TCP (`?transport=tcp`). The 401 auth-error path was exercised against both servers in both browsers. Against a public relay, the real-world failure paths were exercised too: error 400 over TCP and TLS and a DNS lookup failure (701) each produced the matching `turn.error.*` / `turn.dns-error.*` finding with no console errors. Over TLS (`turns:`, self-signed certificate) the same coturn instance was exercised in Chromium with the certificate SPKI pinned through `--ignore-certificate-errors-spki-list`: relay allocation and relayed DataChannel traffic passed (`turn.relay-ok.tls`, `turn.relay-e2e-ok.tls`) and a wrong password produced `turn.auth-401.tls`, with zero console errors. Firefox 162 does not implement TURN over TLS — it ignores `turns:` URLs entirely (no TCP connection reaches the server, no `onicecandidateerror` fires), so the report classifies it as `turn.unreachable.tls`; that is a browser limitation rather than a defect, and the wording stays accurate. A publicly trusted certificate chain was exercised too: two public relays reached over `turns:…:443?transport=tcp` answered `401` (`turn.auth-401.tls`, relay1.expressturn.com) and `400` (`turn.error.tls`, standard.relay.metered.ca), confirming the TLS transport and error mapping with a real CA chain; a successful relay allocation over a public relay with a real certificate was not obtainable (no free relay with valid open credentials), so that case rests on the local coturn + SPKI pin. Remaining gaps: coturn over TLS and media capture are not part of the CI smoke (CI covers UDP relay + DataChannel + auth in all three engines); Safari on real hardware is still untested.
- **Type checking of `.vue` files**: `npm run typecheck` now runs `tsc --noEmit` for `.ts` and then `scripts/typecheck-vue.mjs`, which drives `vue-tsc` with a TypeScript 6 host (`@typescript/typescript6`) because TypeScript 7 no longer exposes `typescript/lib/tsc` to vue-tsc. A deliberate type error injected into `ReportView.vue` was reported as `TS2322`, confirming `.vue` files are really checked.
- **Theme**: light and dark follow `prefers-color-scheme`; all colours come from tokens defined in both themes (only the print stylesheet hardcodes black on white). Both themes were visually checked in Chromium, Firefox and WebKit after the M9/M10 passes (landing, tool, report, compare, shared pages, 360–1440 px); there is no manual theme toggle.
- Short links (Workers + KV) remain a later enhancement; the parameter-based `v=3` share links are ≈600–650 characters for a typical run, so this is no longer urgent.
