# Report schema

The report is the product. It is a single JSON document with three consumers:

1. The on-page report view.
2. The URL hash sharing format (see [Share encoding](#share-encoding)).
3. The comparison import: another person's exported report JSON or share link (see [Comparing two reports](#comparing-two-reports)).

Schema version 1 is described below. Breaking changes bump `schemaVersion`.

## Shape

```ts
type ReportDocument = {
  schemaVersion: 1;
  generatedAt: string;            // ISO 8601
  locale: 'en' | 'zh';            // language of the finding text
  tool: { name: string; version: string };
  environment: Environment;
  inputs: RedactedInputs;
  checks: Finding[];
  summary: { pass: number; warn: number; fail: number; info: number; skip: number };
};

type Environment = {
  browser: string;                // e.g. "Chrome 140"
  platform: string;               // e.g. "Windows"
  secureContext: boolean;
};

type RedactedInputs = {
  stun: string[];
  turn: Array<{ urls: string; credential: 'masked' | 'absent' }>;
};

type Finding = {
  id: string;                     // stable rule id, e.g. "turn.auth-401"
  group: 'env' | 'ice' | 'nat' | 'turn' | 'loopback' | 'codec' | 'media';
  status: 'pass' | 'warn' | 'fail' | 'info' | 'skip';
  title: string;
  conclusion: string;             // what was observed, one sentence
  advice: string | null;          // what to do next, or null
  evidence: Record<string, string | number | boolean | null>;
};
```

## Example

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-31T12:00:00Z",
  "locale": "en",
  "tool": { "name": "webrtc-diag", "version": "0.1.0" },
  "environment": {
    "browser": "Chrome 140",
    "platform": "Windows",
    "secureContext": true
  },
  "inputs": {
    "stun": ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"],
    "turn": [
      { "urls": "turn:turn.example.com:3478?transport=udp", "credential": "masked" }
    ]
  },
  "checks": [
    {
      "id": "ice.mdns-host",
      "group": "ice",
      "status": "info",
      "title": "Host candidates use mDNS names",
      "conclusion": "Local addresses are hidden behind .local names, which is normal browser behaviour.",
      "advice": null,
      "evidence": { "hostCandidates": 2, "mdnsNames": 2 }
    },
    {
      "id": "nat.symmetric-suspected",
      "group": "nat",
      "status": "warn",
      "title": "NAT behaviour looks symmetric",
      "conclusion": "Two STUN servers reported different mapped ports for the same local socket, which usually means direct peer-to-peer connections will fail.",
      "advice": "Configure a working TURN server; direct connectivity depends on the peer network as well.",
      "evidence": { "mappedPortServerA": 41234, "mappedPortServerB": 51820, "serversCompared": 2 }
    },
    {
      "id": "turn.auth-401",
      "group": "turn",
      "status": "fail",
      "title": "TURN allocation was rejected",
      "conclusion": "The TURN server answered with 401, which means the credentials were rejected.",
      "advice": "Check that the credential has not expired and that it was generated with the same shared secret the TURN server uses.",
      "evidence": { "url": "turn:turn.example.com:3478?transport=udp", "errorCode": 401 }
    }
  ],
  "summary": { "pass": 4, "warn": 2, "fail": 1, "info": 1, "skip": 0 }
}
```

## Status semantics

| Status | Meaning |
| --- | --- |
| `pass` | The check ran and the observed state is healthy |
| `warn` | It works but is degraded, expensive, or fragile |
| `fail` | This is a likely cause of connection failure |
| `info` | Context that is useful but not a problem (e.g. mDNS host names) |
| `skip` | Not measured: no input, no permission, or not supported by the browser |

Rules must never emit `pass` or `fail` for something they did not observe.

## Evidence rules

- Values are primitives only. No free-form blobs.
- Raw IP addresses are replaced by masked forms in any report that can be shared or stored.
- Credentials never appear, even masked; the `credential` field only notes `masked` or `absent`.
- Evidence keys are stable and documented by the rule that emits them.

## Share encoding

The link carries the **collected parameters**, not a finished report. Opening the link recomputes the findings with the same deterministic rule engine, so the shared view is provably identical to the sender's run.

```text
https://<host>/report#v=3&d=<lz-string compressed parameter tuple>
```

- `v` is the fragment format version (`3`). A newer value shows "created by a newer version". `v=2` parameter links (no TURN relay test slot) are upgraded with `relay: null` and still decode to their original findings; `v=1` links that stored a finished report are still decoded.
- `d` is `compressToEncodedURIComponent(JSON.stringify(params))`, where `params` is the positional tuple built by `toSharedParams()` in `src/lib/report/share.ts`:

| Index | Field | Content |
| --- | --- | --- |
| 0 | generatedAt | ISO timestamp, reused as the rebuilt report's `generatedAt` |
| 1 | locale | `en` or `zh` |
| 2 | aborted | `0` / `1` |
| 3 | inputs | `[stun[], turn: [urls[], credentialFlag][]]` — URLs masked, credentials reduced to a present/absent flag |
| 4 | environment | `[browser, platform, secureContext, hasRTCPeerConnection, hasWebRTCDataChannel, hasGetUserMedia]` |
| 5 | ice | `[timeoutMs, durationMs, completed, timedOut, host, srflx, prflx, relay, mdnsHostCandidates, serverCount]` or `null` |
| 6 | nat | `[timeoutMs, durationMs, completed, timedOut, observationCount, comparable, suspectedSymmetric, distinctMappedPorts[]]` or `null` |
| 7 | turn | probes: `[transport, urls[], relayCount, completed, timedOut, timeoutMs, durationMs, fatalError, [[errorCode, errorText], …], relay]` where `relay` is `null` or `[ok, rttMs, messages, bytes, throughputMbps, localCandidate, remoteCandidate, protocol, error, timedOut, timeoutMs, durationMs]` |
| 8 | loopback | `[ok, rttMs, messages, bytes, throughputMbps, error, durationMs]` or `null` |
| 9 | capabilities | `[video[], audio[]]` or `null` |
| 10 | media | `[requested, [audioState, audioInputCount, audioError], [videoState, videoInputCount, videoError]]` or `null` |

- Booleans are encoded as `0` / `1`; nullable numbers and strings are `null` when absent.
- Never transmitted: candidate addresses and ports, TURN usernames/credentials, STUN mapped addresses/ports, per-check titles/conclusions/advice. Errors and URLs are masked before they enter the tuple.
- `fromSharedParams()` restores a `RunDocument` (dropped lists become empty placeholders; no rule reads them) and `buildReportFromRun()` recomputes the report.
- Measured sizes: a realistic 13-check run (STUN + three TURN transports with relay results + device check) encodes to about **670 characters**; a real Chinese run against a local TURN server with one transport was **636 characters**. The old v=1 report link was ≈ 3,300 characters. The budget is **1,000 characters**; longer runs still produce a valid link and the UI shows a length warning instead of trimming data.
- The hash is never sent to a server during normal navigation, and the fragment is parsed without form-style decoding because the lz-string URI-safe alphabet contains `+` (which `URLSearchParams` would turn into a space).
- Decoding failure shows a "this link is damaged or incomplete" state; a newer `v` shows a "created by a newer version" state. Both offer a fresh run.
- `isSharedParams()` validates every slot (including the relay sub-tuple) before rebuilding, so a crafted fragment cannot inject arbitrary objects or trigger unbounded work. `isReportDocument()` performs the same role for legacy `v=1` payloads and imported report JSON.
- Finding text is generated in the run's language (`en` or `zh`); legacy reports without `locale` default to `en`.
- **Viewer language**: when a page decodes a `v=2` / `v=3` fragment it passes its own locale to `decodeShare(fragment, viewerLocale)`, which replaces slot 1 before rebuilding the report. The findings, ids, statuses, evidence, inputs and `generatedAt` are identical; only the wording follows the viewer. Language switches on the tool and share pages re-decode / rebuild with the new locale. Legacy `v=1` reports are shown exactly as stored.
- **Compare links**: a second payload may follow the base payload: `#v=3&d=<base>&peer=v=3&d=<peer>`. `decodeShare()` returns `peer` when the `&peer=` part matches `^v=\d+&d=[A-Za-z0-9+\-$]+$` (never recursively); a damaged peer is ignored and the base report still renders. `peerHashOf()`, `stripPeerHash()` and `compareShareHash()` in `src/lib/report/share.ts` build and split these fragments.

## Comparing two reports

The report page offers a comparison panel that imports the other person's report and diffs it against the current report.

- **Accepted input** (`parsePeerReport()` in `src/lib/compare/import.ts`): the JSON document produced by "Download JSON" (a `ReportDocument`), a share link / fragment (`#v=3&d=…`, `v=3&d=…`, or a full URL), or a compare link (its base payload is imported). Links are decoded with the normal share decoder in the viewer's language, so their findings are recomputed with the same rules; a link opened directly as `#v=3&d=<base>&peer=v=3&d=<peer>` renders the comparison without any import step.
- **Validation**: imported JSON goes through `isReportDocument()`, which checks the schema version, environment, inputs, unique finding ids, valid groups/statuses, and primitive-only evidence values. Invalid input returns a specific error reason instead of throwing.
- **Pairing** (`compareKey()` in `src/lib/compare/compare.ts`): findings are aligned by id, except TURN allocation outcomes and relay traffic test outcomes that are paired per transport (`turn.alloc.<t>`, `turn.relay-e2e.<t>`), so "relay-ok" on one side and "unreachable" on the other become one row.
- **Diff**: each row reports both statuses, a tone (`worse` / `better` / `changed` / `same` / `only-a` / `only-b`), and the evidence keys whose values differ. Severity order is `pass < info < skip < warn < fail`. Environment, STUN and TURN inputs are compared separately and shown side by side.
- **Comparison export** (`src/lib/compare/export.ts`): "JSON" downloads a `CompareExport` (`schemaVersion: 1`, `exportedAt`, `locale`, `tool`, side metadata `a` / `b`, `environmentDiffers`, `inputsDiffer`, `summary`, `differing` ids and `rows` with statuses, tone and evidence). "Copy summary" copies a Markdown digest: a title, one metadata line per side, the summary line, a diff-only table (`| Check | a | b | Change |`) and a list of evidence changes. Both follow the direction currently shown (after "Swap sides", `a` is the peer).
- Nothing leaves the browser: the imported report is parsed and compared in memory only and is not stored or uploaded.
