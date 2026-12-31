/**
 * Prefixes an app-relative path with the configured site base path, so the
 * same build works at the domain root and under a GitHub Pages sub-path.
 * `BASE_URL` always ends with `/`; `path` may start with `/` or not.
 */
export function withBase(path = ''): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const base = (env?.BASE_URL ?? '/').replace(/\/+$/, '');
  const clean = path.replace(/^\/+/, '');
  return clean ? `${base}/${clean}` : `${base}/`;
}
