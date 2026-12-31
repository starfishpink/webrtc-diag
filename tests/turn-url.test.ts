import { describe, expect, it } from 'vitest';
import {
  applyAutoFormat,
  formatStunInput,
  formatTurnRow,
  normalizeStunUrl,
  normalizeTurnEntry,
  parseStunInput,
  parseTurnRow,
  type TurnRowInput,
} from '../src/lib/collect/turn-url';

function row(partial: Partial<TurnRowInput> = {}): TurnRowInput {
  return { urls: '', username: '', credential: '', ...partial };
}

describe('normalizeStunUrl', () => {
  it.each([
    ['stun:stun.l.google.com:19302', 'stun:stun.l.google.com:19302'],
    ['stun:stun.example.com', 'stun:stun.example.com'],
    ['stuns:stun.example.com:5349', 'stuns:stun.example.com:5349'],
    ['STUN:stun.example.com:3478', 'stun:stun.example.com:3478'],
    ['Stuns://stun.example.com:5349', 'stuns:stun.example.com:5349'],
    ['stun://stun.example.com:3478', 'stun:stun.example.com:3478'],
    ['  stun:stun.example.com:3478  ', 'stun:stun.example.com:3478'],
    ['stun.example.com:3478', 'stun:stun.example.com:3478'],
    ['stun.example.com', 'stun:stun.example.com'],
    ['localhost', 'stun:localhost'],
    ['localhost:3478', 'stun:localhost:3478'],
    ['stun1:3478', 'stun:stun1:3478'],
    ['192.0.2.10:3478', 'stun:192.0.2.10:3478'],
    ['[2001:db8::1]:3478', 'stun:[2001:db8::1]:3478'],
    ['[::1]', 'stun:[::1]'],
    ['stun:host.example.com:1', 'stun:host.example.com:1'],
    ['stun:host.example.com:65535', 'stun:host.example.com:65535'],
  ])('accepts %j as %j', (input, expected) => {
    expect(normalizeStunUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'stun:',
    'stun://',
    'stun:/host:3478',
    'stun:host:3478/extra',
    'http://stun.example.com',
    'host',
    'stun1',
    'stun:ho st:3478',
    'stun:host:0',
    'stun:host:65536',
    'stun:host:99999',
    'stun:host:123456',
    'stun:host:abc',
    'stun:host:-1',
    'stun:256.0.0.1:3478',
    'stun:1.2.3.999',
    'stun:2001:db8::1:3478',
    'stun:[2001:db8::1',
    'stun:host:3478?',
    'turn:host:3478',
  ])('rejects %j', (input) => {
    expect(normalizeStunUrl(input)).toBeNull();
  });

  it('keeps a query string on the host body', () => {
    expect(normalizeStunUrl('stun:host.example.com:3478?foo=bar')).toBe('stun:host.example.com:3478?foo=bar');
  });
});

describe('parseStunInput', () => {
  it('returns empty lists for empty, blank or separator-only input', () => {
    for (const input of ['', '   ', '\n\t', ' , ,\n ']) {
      expect(parseStunInput(input)).toEqual({ urls: [], invalid: [] });
    }
  });

  it('splits on whitespace and commas, normalizes, dedupes and keeps order', () => {
    const input = [
      'stun:a.example.com:3478, a.example.com:3478',
      '  stun://B.example.com:3478\tstun:b.example.com:3478 ',
      'stun:a.example.com:3478',
    ].join('\n');
    expect(parseStunInput(input)).toEqual({
      urls: ['stun:a.example.com:3478', 'stun:b.example.com:3478'],
      invalid: [],
    });
  });

  it('collects unrecognised tokens without dropping valid ones', () => {
    expect(parseStunInput('bad, stun:a.example.com:3478 nope')).toEqual({
      urls: ['stun:a.example.com:3478'],
      invalid: ['bad', 'nope'],
    });
  });

  it('does not silently accept a trailing comma as a valid entry', () => {
    expect(parseStunInput('stun:a.example.com:3478,')).toEqual({
      urls: ['stun:a.example.com:3478'],
      invalid: [],
    });
  });

  it('handles a long list without losing or reordering entries', () => {
    const tokens = Array.from({ length: 40 }, (_, index) => `stun${index}.example.com:${3478 + index}`);
    const parsed = parseStunInput(tokens.join('\n'));
    expect(parsed.invalid).toEqual([]);
    expect(parsed.urls).toHaveLength(40);
    expect(parsed.urls[0]).toBe('stun:stun0.example.com:3478');
    expect(parsed.urls[39]).toBe('stun:stun39.example.com:3517');
  });
});

describe('formatStunInput', () => {
  it('rewrites mixed separators into one canonical entry per line', () => {
    expect(formatStunInput('a.example.com:3478, stun://b.example.com\nstun:a.example.com:3478')).toBe(
      'stun:a.example.com:3478\nstun:b.example.com',
    );
  });

  it('is idempotent', () => {
    const once = formatStunInput('a.example.com:3478  STUN:b.example.com');
    expect(formatStunInput(once)).toBe(once);
  });

  it('leaves empty input exactly as typed', () => {
    expect(formatStunInput('')).toBe('');
    expect(formatStunInput('   ')).toBe('   ');
  });

  it('does not partially rewrite input that contains an invalid entry', () => {
    const input = 'a.example.com:3478, oops\nstun:b.example.com:3478';
    expect(formatStunInput(input)).toBe(input);
    expect(parseStunInput(formatStunInput(input)).invalid).toEqual(['oops']);
  });

  it('never changes what the input parses to', () => {
    const variants = [
      'a.example.com:3478, stun://b.example.com:3478',
      'stun:a.example.com:3478\nbad\nc.example.com',
      '   ',
    ];
    for (const input of variants) {
      const formatted = formatStunInput(input);
      expect(parseStunInput(formatted).urls).toEqual(parseStunInput(input).urls);
      expect(parseStunInput(formatted).invalid).toEqual(parseStunInput(input).invalid);
    }
  });
});

describe('normalizeTurnEntry', () => {
  it('adds the default turn scheme and keeps the query', () => {
    expect(normalizeTurnEntry('host.example.com:3478')).toEqual({
      url: 'turn:host.example.com:3478',
      username: undefined,
      credential: undefined,
    });
    expect(normalizeTurnEntry('turn:host.example.com:3478?transport=tcp')).toEqual({
      url: 'turn:host.example.com:3478?transport=tcp',
      username: undefined,
      credential: undefined,
    });
    expect(normalizeTurnEntry('TURN://host.example.com:3478?transport=tls')?.url).toBe(
      'turn:host.example.com:3478?transport=tls',
    );
    expect(normalizeTurnEntry('TURNS://host.example.com:5349')?.url).toBe('turns:host.example.com:5349');
  });

  it('accepts IPv6 hosts, ports on the edge of the range and localhost', () => {
    expect(normalizeTurnEntry('turn:[2001:db8::1]:3478?transport=tcp')?.url).toBe(
      'turn:[2001:db8::1]:3478?transport=tcp',
    );
    expect(normalizeTurnEntry('turn:host.example.com:1')?.url).toBe('turn:host.example.com:1');
    expect(normalizeTurnEntry('turn:host.example.com:65535')?.url).toBe('turn:host.example.com:65535');
    expect(normalizeTurnEntry('localhost:3478')?.url).toBe('turn:localhost:3478');
    expect(normalizeTurnEntry('turn1:3478')?.url).toBe('turn:turn1:3478');
  });

  it('splits inline credentials out of the URI', () => {
    expect(normalizeTurnEntry('turn:alice:secret@turn.example.com:3478?transport=tcp')).toEqual({
      url: 'turn:turn.example.com:3478?transport=tcp',
      username: 'alice',
      credential: 'secret',
    });
    expect(normalizeTurnEntry('turn:alice@turn.example.com:3478')).toEqual({
      url: 'turn:turn.example.com:3478',
      username: 'alice',
      credential: undefined,
    });
  });

  it('decodes percent-encoded credentials and tolerates separators inside them', () => {
    expect(normalizeTurnEntry('turn:al%40ice:p%3Ass@host.example.com:3478')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'al@ice',
      credential: 'p:ss',
    });
    expect(normalizeTurnEntry('turn:user:pa:ss@host.example.com:3478')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'user',
      credential: 'pa:ss',
    });
    // The last "@" separates the host, so earlier ones stay in the password.
    expect(normalizeTurnEntry('turn:user:p@ss@host.example.com:3478')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'user',
      credential: 'p@ss',
    });
    // A malformed percent escape is kept as typed instead of throwing.
    expect(normalizeTurnEntry('turn:user:p%zz@host.example.com:3478')?.credential).toBe('p%zz');
  });

  it('lets explicit fields win over inline credentials', () => {
    expect(normalizeTurnEntry('turn:inline:pass@host.example.com:3478', 'given', 'givenpass')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'given',
      credential: 'givenpass',
    });
    expect(normalizeTurnEntry('turn:inline:pass@host.example.com:3478', 'given', '')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'given',
      credential: 'pass',
    });
    expect(normalizeTurnEntry('turn:inline:pass@host.example.com:3478', '   ', '  ')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'inline',
      credential: 'pass',
    });
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeTurnEntry('  turn:host.example.com:3478  ', '  user ', ' pass ')).toEqual({
      url: 'turn:host.example.com:3478',
      username: 'user',
      credential: 'pass',
    });
  });

  it.each([
    '',
    '   ',
    'turn:',
    'turn://',
    'turn:////host.example.com',
    'turn:user:pass@',
    'turn:user:pass@host.example.com:0',
    'turn:user:pass@host.example.com:70000',
    'turn:user@host.example.com:abc',
    'http://host.example.com',
    'turn:host.example.com/3478',
    'turn:host.example.com:3478/extra',
    'turn:ho st:3478',
    'turn:host',
    'turn:/host:3478',
  ])('rejects %j', (input) => {
    expect(normalizeTurnEntry(input)).toBeNull();
  });
});

describe('parseTurnRow', () => {
  it('returns no entries for an empty row', () => {
    expect(parseTurnRow(row())).toEqual({ entries: [], invalid: false });
  });

  it('folds several URLs of one row into a single entry', () => {
    const parsed = parseTurnRow(
      row({
        urls: 'turn:a.example.com:3478?transport=udp, a.example.com:3478?transport=udp turns:b.example.com:5349',
        username: ' user ',
        credential: ' pass ',
      }),
    );
    expect(parsed).toEqual({
      invalid: false,
      entries: [
        {
          urls: ['turn:a.example.com:3478?transport=udp', 'turns:b.example.com:5349'],
          username: 'user',
          credential: 'pass',
        },
      ],
    });
  });

  it('fills empty credential fields from inline credentials', () => {
    expect(parseTurnRow(row({ urls: 'turn:u1:p1@a.example.com:3478 turn:u2:p2@b.example.com:3478' }))).toEqual({
      invalid: false,
      entries: [
        {
          urls: ['turn:a.example.com:3478', 'turn:b.example.com:3478'],
          username: 'u1',
          credential: 'p1',
        },
      ],
    });
  });

  it('keeps valid tokens and flags the row when a token is invalid', () => {
    expect(parseTurnRow(row({ urls: 'turn:a.example.com:3478 not-a-host' }))).toEqual({
      invalid: true,
      entries: [{ urls: ['turn:a.example.com:3478'], username: undefined, credential: undefined }],
    });
    expect(parseTurnRow(row({ urls: 'not-a-host, also-bad' }))).toEqual({ invalid: true, entries: [] });
  });
});

describe('formatTurnRow', () => {
  it('adds the scheme, joins with spaces, dedupes and trims fields', () => {
    expect(
      formatTurnRow(
        row({
          urls: 'a.example.com:3478, turn://a.example.com:3478  turns:b.example.com:5349',
          username: '  user ',
          credential: ' pass ',
        }),
      ),
    ).toEqual({
      urls: 'turn:a.example.com:3478 turns:b.example.com:5349',
      username: 'user',
      credential: 'pass',
    });
  });

  it('moves inline credentials into empty fields and clears them from the URI', () => {
    expect(formatTurnRow(row({ urls: 'turn:alice:secret@a.example.com:3478?transport=tcp' }))).toEqual({
      urls: 'turn:a.example.com:3478?transport=tcp',
      username: 'alice',
      credential: 'secret',
    });
  });

  it('keeps explicit fields and drops the inline ones', () => {
    expect(
      formatTurnRow(row({ urls: 'turn:inline:pass@a.example.com:3478', username: 'given', credential: 'givenpass' })),
    ).toEqual({ urls: 'turn:a.example.com:3478', username: 'given', credential: 'givenpass' });
  });

  it('keeps unrecognised tokens verbatim so they stay visible and flagged', () => {
    const formatted = formatTurnRow(row({ urls: 'bad  a.example.com:3478  bad' }));
    expect(formatted.urls).toBe('bad turn:a.example.com:3478');
    expect(parseTurnRow(formatted)).toEqual({
      invalid: true,
      entries: [{ urls: ['turn:a.example.com:3478'], username: undefined, credential: undefined }],
    });
  });

  it('only trims fields on an empty row', () => {
    expect(formatTurnRow(row({ urls: '  ', username: ' user ', credential: ' pass ' }))).toEqual({
      urls: '',
      username: 'user',
      credential: 'pass',
    });
  });

  it('is idempotent and never changes what the row parses to', () => {
    const variants = [
      row({ urls: 'turn:u:p@a.example.com:3478 b.example.com:3478 bad' }),
      row({ urls: '  a.example.com:3478 , turns:b.example.com:5349 ', username: 'x' }),
      row(),
    ];
    for (const variant of variants) {
      const once = formatTurnRow(variant);
      expect(formatTurnRow(once)).toEqual(once);
      expect(parseTurnRow(once)).toEqual(parseTurnRow(variant));
    }
  });
});

describe('applyAutoFormat (toggle scenarios)', () => {
  const setup = () => ({
    stunText: 'a.example.com:3478, stun://b.example.com',
    turnRows: [
      row({ urls: 'turn:alice:secret@turn.example.com:3478?transport=tcp' }),
      row({ urls: 'bad' }),
      row(),
    ],
  });

  it('does nothing while the toggle is off', () => {
    const input = setup();
    const out = applyAutoFormat(input, false);
    expect(out).toBe(input);
    expect(out.stunText).toBe('a.example.com:3478, stun://b.example.com');
    expect(out.turnRows[0]!.urls).toBe('turn:alice:secret@turn.example.com:3478?transport=tcp');
  });

  it('formats every field while the toggle is on', () => {
    const out = applyAutoFormat(setup(), true);
    expect(out.stunText).toBe('stun:a.example.com:3478\nstun:b.example.com');
    expect(out.turnRows[0]).toEqual({
      urls: 'turn:turn.example.com:3478?transport=tcp',
      username: 'alice',
      credential: 'secret',
    });
    expect(out.turnRows[1]!.urls).toBe('bad');
    expect(out.turnRows[2]).toEqual(row());
  });

  it('parses identically whether the toggle is on or off', () => {
    const input = setup();
    const off = applyAutoFormat(setup(), false);
    const on = applyAutoFormat(input, true);
    expect(parseStunInput(on.stunText)).toEqual(parseStunInput(off.stunText));
    on.turnRows.forEach((turnRow, index) => {
      expect(parseTurnRow(turnRow)).toEqual(parseTurnRow(off.turnRows[index]!));
    });
  });

  it('survives switching off and on repeatedly without drifting', () => {
    const first = applyAutoFormat(setup(), true);
    const off = applyAutoFormat(first, false);
    expect(off).toBe(first);
    const second = applyAutoFormat(off, true);
    expect(second).toEqual(first);
    const third = applyAutoFormat(applyAutoFormat(second, false), true);
    expect(third).toEqual(first);
  });

  it('does not mutate its input', () => {
    const input = setup();
    const snapshot = JSON.parse(JSON.stringify(input));
    applyAutoFormat(input, true);
    expect(input).toEqual(snapshot);
  });
});
