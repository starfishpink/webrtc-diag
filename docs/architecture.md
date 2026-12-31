# Architecture

## Goals

- Explain in under a minute why a WebRTC connection fails in a given browser and network.
- Produce one report that can be attached to a support ticket and understood by someone who is not on the affected machine.
- Work without accounts, servers, or installation.

## Non-goals for v1

- Real two-party call quality measurement (requires signaling servers and real endpoints).
- Continuous production monitoring (a different problem; existing platforms cover it).
- AI-generated diagnosis (see "Why no AI in the core").
- Browser extension (web page first; the page can be embedded or revisited later).

## Data flow

```text
Browser APIs          Normalize            Rules                Render
─────────────         ─────────            ─────                ──────
RTCPeerConnection ─┐
getStats()        ─┼─► RunDocument ──► findings[] ──► ReportDocument ──► HTML page
getCapabilities   ─┤   (typed JSON)     (typed JSON)   (typed JSON)      ├─ print → PDF
getUserMedia(opt) ─┘                                                  └─ URL hash (lz-string)
```

Every stage is a plain TypeScript module with no framework dependency. Vue components only call the pipeline and render its output.

## Modules

### `collect/`

Responsible for talking to browser APIs and turning events into plain data.

- **ice**: creates a throwaway `RTCPeerConnection` with the STUN/TURN servers given by the user, listens to `onicecandidate`, `onicecandidateerror`, `icegatheringstatechange`, and stops when gathering completes or a timeout expires.
- **turn**: repeats gathering with `iceTransportPolicy: 'relay'` for each transport (`udp`, `tcp`, `tls`), recording whether a `relay` candidate appeared and any candidate error code.
- **turn relay traffic test**: for every transport whose probe allocated a relay candidate, connects two relay-only peer connections through the same TURN servers, opens a DataChannel, exchanges RTT/throughput traffic, and records the selected candidate pair types. This proves the relay actually forwards traffic; it runs as its own stage (`turnRelay`) with a 12 s default timeout.
- **nat**: runs gathering against two different STUN servers and compares the mapped transport address reported for a local host candidate to estimate NAT behaviour. This is an inference; the browser does not send RFC 5780 change-request probes.
- **loopback**: creates two peer connections in the same page, connects them over a DataChannel, and measures round-trip time and throughput. Recorded as a browser-stack baseline only.
- **capabilities**: reads `RTCRtpSender.getCapabilities('video' | 'audio')`.
- **devices** (optional): probes microphone and camera separately (`getUserMedia` + `enumerateDevices`), only after explicit user action; a missing camera is reported as "no camera" rather than as a permission error.
- **env**: feature detection (`RTCPeerConnection` presence, secure context, browser name from `navigator.userAgentData` when available).
- **address helpers** (`turn-url.ts`): pure parsers and formatters for the STUN textarea and TURN rows. They complete missing schemes, lowercase host names, bracket IPv6 literals, enforce ports 1–65535 and non-empty `?query` parts, split inline `user:pass@` credentials (explicit fields win), and return idempotent formatted strings that leave invalid tokens untouched so the UI can keep flagging them. `applyAutoFormat()` applies them only while the auto-format toggle is on.

Collectors must be cancellation-safe: aborting a run closes every peer connection and stops every media track.

### `normalize/`

Folds collector output into one `RunDocument` with a stable shape:

- `environment`: browser, platform, secure context, feature flags.
- `inputs`: STUN list, TURN entries (credentials kept only in memory, removed before any report leaves the page).
- `ice`: candidates (type, foundation, protocol, address — mDNS names preserved, IPs kept raw in memory), gathering duration, candidate errors.
- `turn`: per-transport probe results, including each transport's optional `relay` traffic test (ok, RTT, throughput, selected candidate types, error).
- `loopback`: rtt, bytes, duration.
- `capabilities`: video/audio codec names.
- `media`: per-kind probe state (`granted` / `denied` / `not-found` / `error`), input count and browser error, when requested.

Raw values stay in memory. Redaction happens when building the shareable `ReportDocument`.

### `rules/`

Deterministic evaluator: `(run: RunDocument) => Finding[]`.

- Rules are ordered, pure, and independently testable.
- Each finding has `id`, `group`, `status`, `title`, `conclusion`, `advice`, and `evidence`.
- Unknown or unmeasured inputs produce `skip` / `unknown`, never a guessed pass or fail.
- Wording rules live in the rule definitions, not in the UI.

See [rules.md](rules.md).

### `report/`

Builds the `ReportDocument` from findings and renders it.

- Masking: IPv4 → `203.0.113.x`, IPv6 → first two groups + `::/…`, TURN credentials → removed, credential fields marked as present.
- Rendering (`ReportView.vue`): a status distribution bar and clickable filter pills (all / failures / warnings / passed / info / skipped) at the top; one card per finding group, sorted by severity, each with an icon, status badge, conclusion, advice under a "Next step" label, and expandable evidence showing its item count. Filters are reset before printing so a PDF always contains the full report.
- Export: JSON download; styled `@media print` sheet for PDF via the browser print dialog.

### `compare/`

Framework-agnostic comparison between the current report and an imported peer report.

- `import.ts`: `parsePeerReport()` accepts the JSON file from "Download JSON" or a share link / fragment / compare link, validates it, and returns a typed result with a specific failure reason (`empty`, `invalid-json`, `not-report`, `damaged-link`, `unsupported-link-version`). Links are decoded with the viewer's locale, so imported peer findings use the viewer's language; JSON exports keep the language they were produced in. `shareHashOf()` extracts the base `v=…&d=…` payload of a link or compare link.
- `compare.ts`: `compareReports()` pairs findings by `compareKey()` (TURN allocation and relay-test outcomes per transport, exact id otherwise), compares statuses by severity rank and diffs evidence values. Returns typed rows, per-tone summary counts, and environment/input metadata. Pure and deterministic.
- `export.ts`: `buildCompareExport()` produces a self-contained JSON snapshot (`schemaVersion: 1`, `exportedAt`, `locale`, both sides, summary counts, `differing` rows and every row with evidence); `buildCompareMarkdown()` produces a short Markdown summary: title, one metadata line per side, the summary line, a diff-only table (`Check | base | peer | Change`) and an evidence list. Both follow the currently displayed direction and are localised through passed-in labels.
- Nothing is stored or uploaded; the comparison panel (`ReportCompare.vue`) renders the result in the browser and keeps the imported report in memory only. It accepts a dropped or picked JSON file, a pasted JSON body, or a share link; pasted text is parsed as soon as it arrives. Results show per-tone summary tiles that act as filters, a diff-only / all toggle, side-by-side conclusions and evidence deltas. The header offers swapping sides, copying the compare link, downloading the JSON export and copying the Markdown summary.

## Interface

Landing content is static Astro HTML; the tool, report, comparison and shared report are Vue islands (`client:only`). Copy is kept short on purpose: hierarchy, icons and controls carry the meaning instead of explanatory paragraphs.

- **Design tokens** (`src/styles/global.css`): colours, radii, shadows and the focus ring are CSS variables defined for light (`:root`) and dark (`@media (prefers-color-scheme: dark)`). Components reference tokens only; theme-specific colours do not appear outside the token blocks (print styles are the one deliberate exception).
- **Landing** (`Landing.astro`, `i18n/landing.ts`): a split hero whose right side is a sample report card (distribution bar and status rows) showing the output rather than describing it; per-check cards with their own icons; a step pipeline; privacy cards; no prose leads per section; the FAQ uses native `<details>`.
- **Tool** (`WebRTCTest.vue`): TURN rows are added on demand; loopback and device checks are toggle cards; the auto-format toggle (on by default) tidies STUN/TURN inputs on blur and can be turned off to keep raw text; invalid STUN entries or TURN rows are flagged inline and block the run until fixed. With a report present the configuration collapses into a one-line parameter summary (each segment wraps as a unit on narrow screens) with "adjust parameters" and "rerun" actions. Progress is a bar, a `done / total` counter and a stage list rather than text. Switching the page language recomputes the current report (from the last run or from the URL hash) instead of discarding it. A report restored from the URL hash or the tab snapshot scrolls the tool into view on load (also after a language switch), and `scroll-padding-top` keeps anchor targets and `scrollIntoView()` clear of the sticky header.
- **Report** (`ReportView.vue`): distribution bar, filter pills with counts first, severity-sorted groups, one icon per finding, evidence collapsed with a count.
- **Comparison** (`ReportCompare.vue`): a dropzone and a paste row before import; metadata cards for both sides, tone tiles that double as filters, the diff-only toggle, and header actions for swap, copy compare link, JSON and Markdown summary.
- **Shared report** (`SharedReport.vue`): a share banner with a "run my own diagnostic" link above the report and comparison panel; empty, damaged and unsupported-version links render one state card with a single action. Reports and compare links are decoded in the viewer's language and recompute when the language switch is used.

## Sharing without a backend

Only the collected run parameters travel in the link; the report is recomputed by the share page:

```text
https://<host>/webrtc-diag/report#v=3&d=<compressed parameter tuple>
```

- `report/share.ts` projects a `RunDocument` onto a compact positional tuple (`toSharedParams`): counts and verdicts needed by the rules, masked URLs, masked errors, credential presence flags, and the per-transport TURN relay traffic result. Raw addresses, STUN mappings and credentials are dropped.
- The share page decodes and validates the tuple (`isSharedParams`), rebuilds a `RunDocument` (`fromSharedParams`) and runs the same deterministic `evaluateRules()` + `buildReport()` pipeline, so the shared view always matches the sender's run.
- **Viewer language**: `decodeShare(fragment, viewerLocale)` replaces the stored `locale` slot with the viewer's page language before rebuilding, so a link created in Chinese opens in English on `/`, and vice versa; the findings, ids, statuses, evidence and `generatedAt` stay the same. Older `v=1` reports are shown as stored.
- **Compare links**: a peer payload can be appended after `&peer=` (`#v=3&d=<base>&peer=v=3&d=<peer>`). `decodeShare()` decodes the base and, when the peer part matches `^v=\d+&d=[A-Za-z0-9+\-$]+$`, also the peer (never nested); a damaged peer is ignored while the base report still renders. Helpers `peerHashOf()`, `stripPeerHash()` and `compareShareHash()` build and split these fragments.
- Constraints:
  - A realistic run (13 checks, three TURN transports) compresses to about 670 characters; the budget is 1,000 characters; see `docs/report-schema.md`.
  - The fragment version is included; `v=1` links (finished report) and `v=2` parameter links (without the relay slot) still decode, and newer versions show a "newer report" notice instead of breaking.
  - The hash never reaches a server in normal navigation, so the report exists only where the link is pasted.
  - Report pages carry `noindex` and do not reference analytics.

When report size or usability justifies it, an optional serverless short-link store (Workers + KV) can be added without changing the document format.

## Privacy rules

These are hard requirements, not preferences:

1. TURN credentials are never persisted, logged, or included in a report or URL.
2. IP addresses are masked before a report is shared or stored; an explicit opt-in is required to include them.
3. No analytics events contain report contents, candidate addresses, or credentials.
4. STUN probes contact only the STUN servers the user configured (defaults are named public servers).
5. Media permission is requested only when the user starts a device check, and tracks are stopped immediately after.

## Failure handling

- **Capability missing** (no `RTCPeerConnection`, insecure context): a single `env` finding with status `fail` and a short explanation; no further checks run.
- **Gathering hangs**: each check has a hard timeout (defaults: STUN 8 s, TURN 10 s, TURN relay traffic 12 s, loopback 15 s) and reports what was observed so far.
- **Partial TURN failure**: a failed transport does not stop the remaining transports.
- **Browser quirks**: where a browser does not expose relay transport or candidate error codes, the evidence records `reported: false` rather than inferring a value.

## Why no AI in the core

- **Reviewers expect reproducibility.** The audience is engineers; a finding must trace back to a rule and a raw value.
- **The inputs are sensitive.** Reports can contain public IPs and TURN endpoints; sending them to a third-party model should never be required for the tool to work.
- **The hard part is rules, not prose.** Most tickets map to a dozen known failure modes; a table of conditions covers them without a model.
- **It is not a differentiator.** Production observability products already ship AI summaries. The gap this tool targets is the single ticket, not the dashboard.

A future optional layer may use an LLM to rephrase findings or to read an uploaded `webrtc-internals` dump; that layer receives redacted data, runs only on explicit user action, and is never the source of a verdict.
