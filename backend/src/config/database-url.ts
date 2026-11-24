/**
 * DATABASE_URL in backend/.env points to the database as seen from the host (localhost).
 * Inside Docker, docker-compose.yml sets DATABASE_HOST (and DATABASE_PORT) to reach the `db`
 * service instead, so the credentials stay in backend/.env only.
 */
export function resolveDatabaseUrl(url: string, host?: string, port?: string): string {
  if (!url || (!host && !port)) return url;
  const resolved = new URL(url);
  if (host) resolved.hostname = host;
  if (port) resolved.port = port;
  return resolved.toString();
}
