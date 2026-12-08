/// <reference types="node" />
// The simulator talks to the site server like the store's browser: it keeps the cookies, sends
// the store's Origin, and the simulator key that marks its traffic (docs/SIMULATOR.md). Every call
// is timed, for the performance measures (#54).

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

const SITE_SESSION_COOKIE = 'fs_site_session'; // one per visit (analytics module)

/** Where the server is and how the simulator signs its traffic. */
export type Config = { serverUrl: string; siteOrigin: string; simulatorKey: string };

/** One call, for the summary: its route (ids replaced by :id), its time and its status. */
export type Timing = { route: string; ms: number; status: number };

/** An answer of the server: its status, and its `data` when it has one. */
export type Answer<T> = { status: number; data: T | null };

/** One browser of the simulator: its own cookies, the shared list of timings. */
export type Browser = {
  /** Calls the server whatever the status: for login and sign-up, where 401 and 409 are expected. */
  request<T>(method: Method, path: string, body?: unknown): Promise<Answer<T>>;
  /** Calls the server; throws when the status is not 2xx. */
  call<T>(method: Method, path: string, body?: unknown): Promise<T>;
  /** A new browser with the same login, but its own visit (no analytics session cookie). */
  fork(): Browser;
};

/** `/products/FS-0042?q=tea` → `/products/:id`: one line per route in the summary. */
export function routeOf(method: Method, path: string): string {
  const [pathname = ''] = path.split('?');
  const route = pathname
    .split('/')
    .map((segment) => (/\d/.test(segment) ? ':id' : segment))
    .join('/');
  return `${method} ${route}`;
}

/** Keeps the cookies the server sets, and forgets the ones it clears. */
function keepCookies(cookies: Map<string, string>, response: Response): void {
  for (const header of response.headers.getSetCookie()) {
    const [pair = ''] = header.split(';');
    const separator = pair.indexOf('=');
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);
    if (value === '') cookies.delete(name);
    else cookies.set(name, value);
  }
}

/** Opens a browser, with no cookie unless it is a fork. */
export function openBrowser(
  config: Config,
  timings: Timing[],
  cookies = new Map<string, string>(),
): Browser {
  async function request<T>(method: Method, path: string, body?: unknown): Promise<Answer<T>> {
    const start = performance.now();
    const response = await fetch(`${config.serverUrl}${path}`, {
      method,
      headers: {
        Origin: config.siteOrigin,
        'X-Simulator-Key': config.simulatorKey,
        Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json = (await response.json().catch(() => null)) as { data?: T } | null;
    const ms = performance.now() - start;
    timings.push({ route: routeOf(method, path), ms, status: response.status });
    keepCookies(cookies, response);
    return { status: response.status, data: json?.data ?? null };
  }

  async function call<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const answer = await request<T>(method, path, body);
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(`${routeOf(method, path)}: status ${answer.status}`);
    }
    return answer.data as T;
  }

  function fork(): Browser {
    const copy = new Map(cookies);
    copy.delete(SITE_SESSION_COOKIE);
    return openBrowser(config, timings, copy);
  }

  return { request, call, fork };
}
