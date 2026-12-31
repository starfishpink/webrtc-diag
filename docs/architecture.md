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
- **nat**: runs gathering against two different STUN servers and compares the mapped transport address reported for a local host candidate to estimate NAT behaviour. This is an inference; the browser does not send RFC 5780 change-request probes.
- **loopback**: creates two peer connections in the same page, connects them over a DataChannel, and measures round-trip time and throughput. Recorded as a browser-stack baseline only.
- **capabilities**: reads `RTCRtpSender.getCapabilities('video' | 'audio')`.
- **devices** (optional): probes microphone and camera separately (`getUserMedia` + `enumerateDevices`), only after explicit user action; a missing camera is reported as "no camera" rather than as a permission error.
- **env**: feature detection (`RTCPeerConnection` presence, secure context, browser name from `navigator.userAgentData` when available).

Collectors must be cancellation-safe: aborting a run closes every peer connection and stops every media track.

### `normalize/`

Folds collector output into one `RunDocument` with a stable shape:

- `environment`: browser, platform, secure context, feature flags.
- `inputs`: STUN list, TURN entries (credentials kept only in memory, removed before any report leaves the page).
- `ice`: candidates (type, foundation, protocol, address — mDNS names preserved, IPs kept raw in memory), gathering duration, candidate errors.
- `turn`: per-transport results.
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
- Rendering: one card per finding group, each with status badge, conclusion, advice, and expandable evidence.
- Export: JSON download; styled `@media print` sheet for PDF via the browser print dialog.

## Sharing without a backend

Only the collected run parameters travel in the link; the report is recomputed by the share page:

```text
https://<host>/webrtc-diag/report#v=2&d=<compressed parameter tuple>
```

- `report/share.ts` projects a `RunDocument` onto a compact positional tuple (`toSharedParams`): counts and verdicts needed by the rules, masked URLs, masked errors, credential presence flags. Raw addresses, STUN mappings and credentials are dropped.
- The share page decodes and validates the tuple (`isSharedParams`), rebuilds a `RunDocument` (`fromSharedParams`) and runs the same deterministic `evaluateRules()` + `buildReport()` pipeline, so the shared view always matches the sender's run.
- Constraints:
  - A typical run (12 checks) compresses to about 600 characters; the budget is 1,000 characters; see `docs/report-schema.md`.
  - The fragment version is included; `v=1` links (which stored the finished report) still decode, and newer versions show a "newer report" notice instead of breaking.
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
- **Gathering hangs**: each check has a hard timeout (defaults: STUN 8 s, TURN 10 s, loopback 15 s) and reports what was observed so far.
- **Partial TURN failure**: a failed transport does not stop the remaining transports.
- **Browser quirks**: where a browser does not expose relay transport or candidate error codes, the evidence records `reported: false` rather than inferring a value.

## Why no AI in the core

- **Reviewers expect reproducibility.** The audience is engineers; a finding must trace back to a rule and a raw value.
- **The inputs are sensitive.** Reports can contain public IPs and TURN endpoints; sending them to a third-party model should never be required for the tool to work.
- **The hard part is rules, not prose.** Most tickets map to a dozen known failure modes; a table of conditions covers them without a model.
- **It is not a differentiator.** Production observability products already ship AI summaries. The gap this tool targets is the single ticket, not the dashboard.

A future optional layer may use an LLM to rephrase findings or to read an uploaded `webrtc-internals` dump; that layer receives redacted data, runs only on explicit user action, and is never the source of a verdict.
