const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV4_IN_TEXT = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const IPV6_IN_TEXT = /(?<![0-9a-fA-F:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![0-9a-fA-F:])/g;

export function isIPv4Literal(value: string): boolean {
  const match = IPV4_PATTERN.exec(value.trim());
  if (!match) return false;
  return match.slice(1).every((octet) => Number(octet) <= 255);
}

export function isIPv6Literal(value: string): boolean {
  const candidate = value.trim().replace(/%.*$/, '');
  if (!candidate.includes(':') || !/^[0-9a-fA-F:.]+$/.test(candidate)) return false;
  // At least two colons, or a leading/trailing "::" shorthand.
  return (candidate.match(/:/g)?.length ?? 0) >= 2;
}

/** IPv4 → first three octets kept, last replaced: `203.0.113.x`. */
export function maskIPv4(address: string): string {
  const parts = address.trim().split('.');
  if (parts.length !== 4) return 'x.x.x.x';
  return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
}

/** IPv6 → first two hextets kept: `2001:db8::x`. */
export function maskIPv6(address: string): string {
  const groups = address
    .trim()
    .replace(/%.*$/, '')
    .split(':')
    .filter((group) => group.length > 0);
  if (groups.length < 2) return '::x';
  return `${groups[0]}:${groups[1]}::x`;
}

/** Masks IP literals; mDNS `.local` names and host names are left as-is. */
export function maskAddress(address: string): string {
  const value = address.trim();
  if (isIPv4Literal(value)) return maskIPv4(value);
  if (isIPv6Literal(value)) return maskIPv6(value);
  return value;
}

/** Masks IP literals inside a URL (TURN/STUN URIs may use an IP as host). */
export function maskUrl(url: string): string {
  let out = url.replace(IPV4_IN_TEXT, (match) => (isIPv4Literal(match) ? maskIPv4(match) : match));
  out = out.replace(/\[([0-9a-fA-F:.]+)\]/g, (whole, inner: string) =>
    isIPv6Literal(inner) ? `[${maskIPv6(inner)}]` : whole,
  );
  return out;
}

/** Masks any IP literal found in free text (error messages, browser strings). */
export function maskText(text: string): string {
  let out = text.replace(IPV4_IN_TEXT, (match) => (isIPv4Literal(match) ? maskIPv4(match) : match));
  out = out.replace(IPV6_IN_TEXT, (match) => (isIPv6Literal(match) ? maskIPv6(match) : match));
  return out;
}
