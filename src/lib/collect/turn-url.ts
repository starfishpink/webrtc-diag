import type { TurnInput, TurnTransport } from '../normalize/types';

/**
 * Classifies a TURN URI by transport. `turns:` is TLS; `turn:` defaults to UDP
 * unless an explicit `?transport=tcp` parameter is present. STUN URIs return
 * null because they never carry relay allocations.
 */
export function turnTransportOf(url: string): TurnTransport | null {
  const lower = url.trim().toLowerCase();
  const isTurns = lower.startsWith('turns:');
  const isTurn = lower.startsWith('turn:');
  if (!isTurns && !isTurn) return null;
  if (isTurns) return 'tls';
  const match = /[?&]transport=([a-z]+)/.exec(lower);
  const value = match?.[1];
  if (value === 'tcp') return 'tcp';
  if (value === 'tls') return 'tls';
  return 'udp';
}

/** Returns true for URLs a browser understands as an ICE server URI. */
export function isSupportedIceUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.startsWith('stun:') || lower.startsWith('stuns:') || lower.startsWith('turn:') || lower.startsWith('turns:');
}

export interface ParsedStunInput {
  urls: string[];
  invalid: string[];
}

export interface NormalizedTurnEntry {
  url: string;
  username?: string;
  credential?: string;
}

/** Raw text fields of one TURN row in the setup form. */
export interface TurnRowInput {
  urls: string;
  username: string;
  credential: string;
}

export interface ParsedTurnRow {
  entries: TurnInput[];
  /** True when at least one whitespace/comma separated token was not understood. */
  invalid: boolean;
}

export interface FormatSetup {
  stunText: string;
  turnRows: TurnRowInput[];
}

function tokenize(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function isValidLabel(label: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label);
}

/**
 * Host rules shared by STUN and TURN URIs: bracketed IPv6, `localhost`, dotted
 * hostname or IPv4 (octets at most 255). A single-label host (e.g. `turn1`) is
 * only accepted when a port is explicit, so stray words are rejected instead of
 * being sent to the browser as a bogus server.
 */
function isValidHost(host: string, hasPort: boolean): boolean {
  if (!host) return false;
  if (host.startsWith('[')) return /^\[[0-9a-f:.]+\]$/i.test(host) && /[0-9a-f]/i.test(host);
  if (host.toLowerCase() === 'localhost') return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) return ipv4.slice(1).every((octet) => Number(octet) <= 255);
  const labels = host.split('.');
  if (labels.length === 1) return hasPort && isValidLabel(host);
  return host.length <= 253 && labels.every(isValidLabel);
}

/**
 * Host part a URL may carry after the scheme: host (see `isValidHost`), an
 * optional port between 1 and 65535, and an optional non-empty `?query` (for
 * example `?transport=tcp`). Whitespace is never allowed. Returns the canonical
 * body with a lower-case host, or null when the value is not usable.
 */
function parseHostPortBody(value: string): string | null {
  if (!value || /\s/.test(value)) return null;

  let body = value;
  let query = '';
  const queryAt = body.search(/[?&]/);
  if (queryAt >= 0) {
    query = body.slice(queryAt);
    if (!/^[?&][^\s]+$/.test(query)) return null;
    body = body.slice(0, queryAt);
  }

  let host: string;
  let port: string | undefined;
  if (body.startsWith('[')) {
    const match = /^(\[[^\]]+\])(?::(\d+))?$/.exec(body);
    if (!match) return null;
    host = match[1]!;
    port = match[2];
  } else {
    const match = /^([^:]+)(?::(\d+))?$/.exec(body);
    if (!match) return null;
    host = match[1]!;
    port = match[2];
  }

  if (port !== undefined) {
    if (!/^\d{1,5}$/.test(port)) return null;
    const number = Number(port);
    if (number < 1 || number > 65535) return null;
  }
  if (!isValidHost(host, port !== undefined)) return null;
  return `${host.toLowerCase()}${port !== undefined ? `:${port}` : ''}${query}`;
}

/**
 * Turns one STUN entry into a URI the browser accepts. Accepts
 * `stun:host:port`, `stuns:host:port`, the `stun://` form, or a bare
 * `host:port` / `host` (prefixed with `stun:`). Returns null for anything else
 * so the caller can flag it instead of passing junk to `RTCPeerConnection`.
 */
export function normalizeStunUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const scheme = /^(stuns?):(?:\/\/)?/i.exec(value);
  if (scheme) {
    const body = parseHostPortBody(value.slice(scheme[0].length));
    return body ? `${scheme[1]!.toLowerCase()}:${body}` : null;
  }
  const body = parseHostPortBody(value);
  return body ? `stun:${body}` : null;
}

/** Splits a STUN textarea / list value into usable URIs and rejected entries. */
export function parseStunInput(text: string): ParsedStunInput {
  const urls: string[] = [];
  const invalid: string[] = [];
  for (const value of tokenize(text)) {
    const normalized = normalizeStunUrl(value);
    if (!normalized) invalid.push(value);
    else if (!urls.includes(normalized)) urls.push(normalized);
  }
  return { urls, invalid };
}

/**
 * Rewrites a STUN field into its canonical newline-separated form. The text is
 * returned untouched when it is empty or contains any unrecognised entry, so
 * the user never loses what they typed (and the bad token stays flagged).
 * Idempotent: formatting an already formatted value changes nothing.
 */
export function formatStunInput(text: string): string {
  const parsed = parseStunInput(text);
  if (!parsed.urls.length || parsed.invalid.length) return text;
  return parsed.urls.join('\n');
}

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normalizes one TURN entry. Accepts `turn:host:port`, `turns:host:port`, the
 * `turn://` form, or a bare `host:port` (prefixed with `turn:`), and splits
 * inline credentials: `turn:user:pass@host:port?transport=tcp` yields the
 * server URI plus username and credential. Explicit field values win over
 * inline ones. Returns null when the host part is not a valid ICE server URI.
 */
export function normalizeTurnEntry(raw: string, username?: string, credential?: string): NormalizedTurnEntry | null {
  let value = raw.trim();
  if (!value) return null;

  let scheme = 'turn:';
  const schemeMatch = /^(turns?):(?:\/\/)?/i.exec(value);
  if (schemeMatch) {
    scheme = `${schemeMatch[1]!.toLowerCase()}:`;
    value = value.slice(schemeMatch[0].length);
  }

  let user = username?.trim() || undefined;
  let pass = credential?.trim() || undefined;

  const at = value.lastIndexOf('@');
  if (at >= 0) {
    const info = value.slice(0, at);
    value = value.slice(at + 1);
    const colon = info.indexOf(':');
    const inlineUser = decodeSafe(colon >= 0 ? info.slice(0, colon) : info);
    const inlinePass = colon >= 0 ? decodeSafe(info.slice(colon + 1)) : undefined;
    if (!user && inlineUser) user = inlineUser;
    if (!pass && inlinePass) pass = inlinePass;
  }

  const body = parseHostPortBody(value);
  if (!body) return null;
  return { url: `${scheme}${body}`, username: user, credential: pass };
}

/**
 * Parses one TURN row: valid tokens become a single `TurnInput` (duplicates
 * dropped, inline credentials folded in when the fields are empty), invalid
 * tokens set `invalid` and are left out of the run.
 */
export function parseTurnRow(row: TurnRowInput): ParsedTurnRow {
  const urls: string[] = [];
  let invalid = false;
  let username = row.username.trim() || undefined;
  let credential = row.credential.trim() || undefined;
  for (const token of tokenize(row.urls)) {
    const parsed = normalizeTurnEntry(token, row.username, row.credential);
    if (!parsed) {
      invalid = true;
      continue;
    }
    if (!urls.includes(parsed.url)) urls.push(parsed.url);
    if (!username && parsed.username) username = parsed.username;
    if (!credential && parsed.credential) credential = parsed.credential;
  }
  const entries: TurnInput[] = urls.length ? [{ urls, username, credential }] : [];
  return { entries, invalid };
}

/**
 * Rewrites one TURN row into its canonical form: scheme added, duplicates
 * dropped, inline `user:pass@` moved into the empty fields. Unrecognised tokens
 * are kept verbatim so they stay visible and flagged. Idempotent.
 */
export function formatTurnRow(row: TurnRowInput): TurnRowInput {
  const urls: string[] = [];
  let username = row.username.trim();
  let credential = row.credential.trim();
  for (const token of tokenize(row.urls)) {
    const parsed = normalizeTurnEntry(token, username, credential);
    if (!parsed) {
      if (!urls.includes(token)) urls.push(token);
      continue;
    }
    if (!urls.includes(parsed.url)) urls.push(parsed.url);
    if (!username && parsed.username) username = parsed.username;
    if (!credential && parsed.credential) credential = parsed.credential;
  }
  return { urls: urls.join(' '), username, credential };
}

/**
 * Applies auto-formatting to a whole setup snapshot. With the toggle off the
 * input is returned unchanged; parsing behaves identically either way, because
 * `parseStunInput` / `parseTurnRow` normalize at run time regardless.
 */
export function applyAutoFormat(setup: FormatSetup, autoFormat: boolean): FormatSetup {
  if (!autoFormat) return setup;
  return {
    stunText: formatStunInput(setup.stunText),
    turnRows: setup.turnRows.map(formatTurnRow),
  };
}
