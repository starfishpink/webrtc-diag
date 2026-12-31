# Rules

The rule engine is the core of the product. It is a pure function from a normalised run to a list of findings. This document describes the contract, the wording policy, and the rules that ship in v0.1.0.

## Rule contract

```ts
type Rule = (run: RunDocument) => Finding | Finding[] | null;

type Finding = {
  id: string;        // stable id, namespaced by group, e.g. "turn.auth-401.udp"
  group: 'env' | 'ice' | 'nat' | 'turn' | 'loopback' | 'codec' | 'media';
  status: 'pass' | 'warn' | 'fail' | 'info' | 'skip';
  title: string;
  conclusion: string;             // what was observed, one sentence
  advice: string | null;          // what to try, or null
  evidence: Record<string, string | number | boolean | null>;
};
```

Conventions:

- Rules are deterministic and side-effect free. One rule is a pure function in `src/lib/rules/<group>.ts`.
- Finding text comes from `src/lib/rules/messages.ts`, keyed by `run.locale` (`en` or `zh`). Tests check that both languages produce the same ids, statuses and evidence.
- A rule returns `null` when its inputs are missing (for example an ICE rule when gathering never ran).
- Rules never emit `pass` or `fail` for something they did not observe: an aborted run suppresses negative ICE/NAT verdicts, and TURN reports `turn.aborted` instead.
- TURN findings are evaluated per transport and carry a transport suffix: `turn.relay-ok.udp`, `turn.auth-401.tcp`, `turn.unreachable.tls`, and so on. A failure on one transport never suppresses the others. When a relay candidate was allocated, the relay traffic test adds `turn.relay-e2e-ok.<t>` or `turn.relay-e2e-fail.<t>` for that transport.
- `id` doubles as the test name. Every rule has at least one fixture in `tests/rules.test.ts`.
- `conclusion` describes what was observed; `advice` describes what to try. The UI styles them as separate blocks so advice can be scanned or skipped.
- `evidence` values are primitives only and never contain raw IP addresses or credentials. Rules may quote measured values with units in `conclusion` (for example `80 ms`); `evidence` keeps the raw value.

## Wording rules

These exist because wrong-but-confident wording is worse than no tool:

1. NAT behaviour is always an **inference**: write "looks symmetric", never "is symmetric". The browser does not send RFC 5780 change-request probes.
2. Loopback results are labelled **browser-stack baseline**, never "internet speed".
3. If a value was not observed, say so ("no srflx candidate was collected") instead of "STUN is blocked" — give the likely cause as advice, not as conclusion.
4. Error codes are quoted as numbers, e.g. "answered with 401".
5. Never claim a problem is on the user's network without the evidence to back it: the peer side is unknown from one run.
6. A finding that failed always carries advice. `validateFindings()` enforces this.

## Rule families in v0.1.0

| Group | id | Condition | Status | Conclusion sketch |
| --- | --- | --- | --- | --- |
| env | `env.secure-context` | page not HTTPS / localhost | pass / fail | WebRTC APIs are restricted outside a secure context |
| env | `env.webrtc-missing` | `RTCPeerConnection` undefined | pass / fail | `RTCPeerConnection` is not exposed, so no checks can run |
| env | `env.media-api` | `getUserMedia` missing | pass / warn | The optional device check cannot run |
| ice | `ice.srflx-ok` | at least one `srflx` candidate | pass | A STUN server returned a public address |
| ice | `ice.no-srflx` | STUN configured, zero `srflx`, not aborted | fail | No srflx candidate was collected from any configured STUN server |
| ice | `ice.mdns-host` | host candidates use `.local` names | info | Local addresses are hidden behind mDNS names, which is normal |
| ice | `ice.gathering-timeout` | gathering hit the timeout | warn | Only the candidates collected so far were evaluated |
| ice | `ice.relay-only` | relay candidates exist, no `srflx` | warn | Media has to flow through TURN; check bandwidth pricing |
| nat | `nat.symmetric-suspected` | two mappings of one local port used different ports | warn | The NAT looks symmetric; direct peer-to-peer is unlikely without a relay |
| nat | `nat.consistent-mapping` | repeated lookups returned the same mapped port | pass | Consistent with cone-style NAT behaviour |
| nat | `nat.inconclusive` | fewer than two comparable mappings | skip | NAT behaviour was not inferred (not a failure) |
| turn | `turn.relay-ok.<t>` | relay candidate allocated over `<t>` | pass | Allocation works over UDP / TCP / TLS |
| turn | `turn.relay-e2e-ok.<t>` | two relay-only peer connections exchanged DataChannel traffic through the TURN server over `<t>` | pass | Relayed traffic actually flows; RTT and throughput are recorded |
| turn | `turn.relay-e2e-fail.<t>` | relay candidate allocated, but relayed DataChannel traffic failed or timed out | fail | Allocation works but forwarding does not; check TURN peer/relay policies |
| turn | `turn.auth-401.<t>` | candidate error 401 or 438 | fail | Credentials were rejected, or the nonce was stale |
| turn | `turn.dns-error.<t>` | error 700 / 701 or a lookup error message | fail | The TURN host could not be resolved |
| turn | `turn.unreachable.<t>` | no relay, no error, timed out or completed without allocation | fail | No relay candidate; check host, port, firewall and DNS |
| turn | `turn.error.<t>` | other error code, or the probe could not start | fail | Server or path error over `<t>` |
| turn | `turn.not-configured` | no TURN server in the inputs | info | Relay allocation was not tested |
| turn | `turn.no-valid-url` | TURN entries exist but contain no `turn:` / `turns:` URL | fail | Nothing could be tested |
| turn | `turn.aborted` | run was aborted before TURN results | skip | TURN checks were interrupted |
| loopback | `loopback.ok` | DataChannel round trip completed below threshold | pass | Baseline RTT and throughput through the browser stack |
| loopback | `loopback.rtt-high` | mean RTT above 50 ms | warn | Local loopback is slow; this is not internet latency |
| loopback | `loopback.failed` | loopback connection did not complete | warn | Browser or environment limitation, not a network verdict |
| loopback | `loopback.not-run` | loopback disabled | skip | — |
| codec | `codec.summary` | codec lists non-empty | info | Video and audio MIME types the browser can send |
| codec | `codec.unavailable` | capability lists empty | skip | Capabilities were not exposed |
| codec | `codec.vp8-missing` | `video/vp8` absent | warn | VP8 is not in the send capabilities |
| codec | `codec.opus-missing` | `audio/opus` absent | warn | Opus is not in the send capabilities |
| media | `media.audio` | microphone probe granted, ≥1 input | pass | Microphone access granted; input count reported |
| media | `media.audio` | microphone probe not found | warn | No microphone detected (not reported as a permission error) |
| media | `media.audio` | microphone permission denied | skip | Microphone availability was not measured |
| media | `media.audio` | microphone probe errored | warn | Requesting the microphone failed with a browser error |
| media | `media.video` | camera probe granted, ≥1 input | pass | Camera access granted; input count reported |
| media | `media.video` | camera probe not found | warn | No camera detected (not reported as a permission error) |
| media | `media.video` | camera permission denied | skip | Camera availability was not measured |
| media | `media.video` | camera probe errored | warn | Requesting the camera failed with a browser error |
| media | `media.not-run` | device check not requested | skip | — |

Microphone and camera are probed separately (`collectMediaDevices()` first tries one combined `getUserMedia` request, then falls back to two single-kind requests when the combined request fails for a reason other than denial). This is why a machine without a camera reports `media.video` as "no camera" while `media.audio` can still pass. Evidence always carries `device`, `state`, `inputCount`, and `error` (masked).

`<t>` is `udp`, `tcp` or `tls`; only configured transports produce findings.

## Testing

`tests/rules.test.ts` covers the rules:

- **Fixture tests**: each rule family has passing and failing `RunDocument` fixtures; assertions check status, wording that matters (for example "looks symmetric", "not internet speed"), evidence values and advice.
- **Invariant tests**: `validateFindings()` checks unique ids, valid groups and statuses, non-empty title and conclusion, advice on every failure, and primitive, finite evidence values.
- **Privacy tests**: the serialised findings must not contain a raw IPv4 address; TURN evidence URLs are masked.
- **Determinism tests**: `evaluateRules(run)` returns deeply equal output on repeated calls.
- **No network in tests**: rules never touch browser APIs. Pure collector helpers (candidate parsing, URL classification, server grouping) are covered in `tests/collect.test.ts`; masking and share encoding in `tests/report.test.ts`.
