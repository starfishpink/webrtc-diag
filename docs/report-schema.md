# Report schema

The report is the product. It is a single JSON document with two consumers:

1. The on-page report view.
2. The URL hash sharing format (see [Share encoding](#share-encoding)).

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

```text
https://<host>/report#v=1&d=<lz-string compressed report JSON>
```

- `v` is `schemaVersion`, kept in the fragment for forward compatibility.
- `d` is `compressToEncodedURIComponent(JSON.stringify(report))`.
- The hash is never sent to a server during normal navigation.
- The fragment is parsed without form-style decoding, because the lz-string URI-safe alphabet contains `+` (which `URLSearchParams` would turn into a space).
- Decoding failure shows a "this link is damaged or incomplete" state; a newer `v` shows a "created by a newer version" state. Both offer a fresh run.
- Finding text is generated in the run's language (`en` or `zh`) and stored in the report; a report without `locale` (older links) defaults to `en`.
- Measured sizes for v0.1.0: 12 checks (STUN plus three TURN transports and the device check) ≈ 3.2 KB in English and ≈ 3.3 KB in Chinese. The budget is **3,600 characters**.
- If a report exceeds the budget, optional content is dropped in this order: per-check evidence first (findings, titles, conclusions and advice are kept), then — if still too large — the link is produced as-is and the UI says evidence was trimmed.
- `decodeReport()` validates the decoded shape before returning it, so a crafted fragment cannot inject arbitrary objects into the report view.
