# Development plan

## Scope for the first release

In scope:

- A single tool page where a user runs the diagnostic and reads a report.
- ICE candidate gathering, STUN reachability, NAT inference, TURN checks over UDP/TCP/TLS, codec list, optional device check, loopback baseline.
- Deterministic rule engine (17 rule functions, 40 distinct finding ids including per-transport TURN and per-device findings).
- Report view, JSON download, print-to-PDF, and URL-hash sharing.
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
| M4 | Landing page with check table, how-it-works, privacy and FAQ; static build | Done |
| M5 | Chinese localisation (`/zh/`, language switch, localised findings) and GitHub Pages deployment | Done |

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
│  │  ├─ Landing.astro       # landing page shell driven by i18n copy
│  │  ├─ WebRTCTest.vue      # config form, progress, run orchestration
│  │  ├─ ReportView.vue      # report rendering, copy link, JSON, print
│  │  └─ SharedReport.vue    # decodes /report#… and renders states
│  ├─ i18n/                  # UI strings and landing copy (en, zh)
│  ├─ styles/global.css
│  ├─ types/lz-string.d.ts
│  └─ lib/                   # framework-agnostic, no Vue/Astro imports
│     ├─ collect/            # browser API wrappers + pure helpers
│     ├─ normalize/types.ts  # RunDocument, Finding, ReportDocument
│     ├─ rules/              # rule table + engine + invariants
│     └─ report/             # masking, build, share encoding
├─ tests/
│  ├─ helpers.ts             # RunDocument fixtures
│  ├─ rules.test.ts
│  ├─ collect.test.ts
│  └─ report.test.ts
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
- **Manual browser verification** was done in Chromium on Windows (STUN srflx succeeded, NAT mapped-port difference was detected, loopback measured). Firefox and Safari still need a manual pass, especially `onicecandidateerror` code differences.
- **TURN happy path** with a real coturn server has not been exercised end to end in CI; the auth-error and unreachable paths are covered by fixtures.
- **Type checking of `.vue` files** is not wired up yet: `vue-tsc` does not support the TypeScript 7 toolchain used here.
- Short links (Workers + KV) remain a later enhancement; the parameter-based `v=2` share links are ≈600 characters for a typical run, so this is no longer urgent.
