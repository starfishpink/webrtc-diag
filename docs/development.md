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
├─ tests/
│  ├─ helpers.ts             # RunDocument fixtures
│  ├─ rules.test.ts
│  ├─ collect.test.ts
│  ├─ turn-url.test.ts
│  ├─ report.test.ts
│  ├─ compare.test.ts
│  └─ compare-export.test.ts
└─ .github/workflows/ci.yml  # typecheck + tests + build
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
npm run typecheck  # tsc --noEmit (core, tests, configs)
npm run build      # static output in dist/
npm run preview    # serve the production build locally
```

## Engineering guardrails

- No analytics in report content; report pages are `noindex`.
- Credentials never touch storage, logs, or the clipboard.
- Every collector has a hard timeout and closes its peer connections on abort.
- CI runs typecheck, tests and build on every push and pull request.

## Known gaps / next steps

- **Deploy**: `npm run build` writes the static site to `dist/` (including `.nojekyll`); publish that folder to the `gh-pages` branch. The current token used during setup lacked the `workflow` scope, so `.github/workflows/ci.yml` exists locally but is not on the remote yet — run `gh auth refresh -h github.com -s workflow` before pushing it.
- **Browser verification**: an automated Chromium pass (Playwright, 70 checks, `npm run preview` build) covers landing anchors/FAQ/theme switching, inline validation and auto-format, cancel, both run modes (including device check with fake media), report filters/evidence/copy link/JSON/print media, comparison import via JSON/file/share link, swap, Markdown + JSON export, compare links, shared-page decode states, tool-page hash restore, language switch keeping the hash, and layout overflow at 360 / 390 / 768 / 1440 px in light and dark. TURN relay traffic and auth-error paths were exercised against a local TURN server (`node-turn`). Firefox and Safari still need a manual pass, especially `onicecandidateerror` code differences.
- **TURN**: the relay traffic test was exercised end to end against a local TURN server (`node-turn`) in Chromium — allocation, permissions, relay candidates and DataChannel echo over `relay`/`relay` candidates. A real coturn deployment in CI is still not covered; the auth-error and unreachable paths are covered by fixtures.
- **Type checking of `.vue` files** is not wired up yet: `vue-tsc` does not support the TypeScript 7 toolchain used here.
- **Theme**: light and dark follow `prefers-color-scheme`; all colours come from tokens defined in both themes (only the print stylesheet hardcodes black on white). Both themes were visually checked in Chromium after the M9 pass (landing, tool, report, compare, shared pages, 360–1440 px); there is no manual theme toggle.
- Short links (Workers + KV) remain a later enhancement; the parameter-based `v=3` share links are ≈600–650 characters for a typical run, so this is no longer urgent.
