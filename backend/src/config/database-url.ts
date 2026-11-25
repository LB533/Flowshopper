export type DatabaseUrlSource = {
  DATABASE_URL?: string;
  POSTGRES_USER?: string;
  POSTGRES_PASSWORD?: string;
  POSTGRES_DB?: string;
  DATABASE_HOST?: string;
  DATABASE_PORT?: string;
};

/**
 * URL of the site database, so the password is written only once (POSTGRES_PASSWORD).
 *
 * - DATABASE_URL, when set, is used as it is: a full override (e.g. the test database).
 * - Otherwise the URL is built from POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB, on
 *   DATABASE_HOST:DATABASE_PORT (localhost:5432 by default; docker-compose.yml sets db:5432).
 *   User and password are URL-encoded, so any character can be used.
 *
 * Returns an empty string when neither is available; config/env.ts then reports what is missing.
 */
export function buildDatabaseUrl(source: DatabaseUrlSource): string {
  if (source.DATABASE_URL) return source.DATABASE_URL;
  const { POSTGRES_USER: user, POSTGRES_PASSWORD: password, POSTGRES_DB: database } = source;
  if (!user || !password || !database) return '';
  const host = source.DATABASE_HOST || 'localhost';
  const port = source.DATABASE_PORT || '5432';
  return (
    `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}` +
    `@${host}:${port}/${encodeURIComponent(database)}`
  );
}
