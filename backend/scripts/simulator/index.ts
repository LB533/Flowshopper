/// <reference types="node" />
// The traffic simulator (#49, docs/SIMULATOR.md): simulated villagers visit the store through the
// site server, flagged by SIMULATOR_KEY, so the back-office and the AI can leave them out.
//   npm run simulate -- --sessions 50 --speed fast
import { parseArgs } from 'node:util';
import type { Violation } from './checks.js';
import { openBrowser, type Browser, type Config, type Timing } from './client.js';
import { PROFILES, runProfile, type Profile } from './profiles.js';
import { routeTable, violationLines } from './summary.js';
import { logIn, seededRandom, simVillager, type SimVillager } from './villagers.js';

const REAL_PAUSE_MS = { min: 1_000, max: 5_000 }; // a person reading the page
const USAGE =
  'Usage: npm run simulate -- [--sessions 20] [--villagers 20] [--concurrency 5] ' +
  `[--profiles ${PROFILES.join(',')}] [--speed real|fast] [--checkout] [--seed n]`;

type Options = {
  sessions: number;
  villagers: number;
  concurrency: number;
  profiles: Profile[];
  fast: boolean;
  checkout: boolean;
  seed: number;
};
type Home = { villager: SimVillager; browser: Browser };
type Run = {
  options: Options;
  config: Config;
  timings: Timing[];
  violations: Violation[];
  errors: string[];
  done: Record<Profile, number>;
};

function isProfile(name: string): name is Profile {
  return (PROFILES as readonly string[]).includes(name);
}

/** A whole number of at least `min`, or the usage. */
function count(value: string, min: number): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min) throw new Error(USAGE);
  return number;
}

/** The command line options, checked; throws with the usage when one is wrong. */
function readOptions(): Options {
  const { values } = parseArgs({
    options: {
      sessions: { type: 'string', default: '20' },
      villagers: { type: 'string', default: '20' },
      concurrency: { type: 'string', default: '5' },
      profiles: { type: 'string', default: PROFILES.join(',') },
      speed: { type: 'string', default: 'real' },
      checkout: { type: 'boolean', default: false },
      seed: { type: 'string', default: String(Date.now() % 1_000_000) },
    },
  });
  const names = values.profiles.split(',');
  const profiles = names.filter(isProfile);
  if (profiles.length !== names.length || !['real', 'fast'].includes(values.speed)) {
    throw new Error(USAGE);
  }
  return {
    sessions: count(values.sessions, 1),
    villagers: count(values.villagers, 1),
    concurrency: count(values.concurrency, 1),
    profiles,
    fast: values.speed === 'fast',
    checkout: values.checkout,
    seed: count(values.seed, 0),
  };
}

function readConfig(): Config {
  const simulatorKey = process.env.SIMULATOR_KEY;
  if (!simulatorKey) {
    throw new Error('SIMULATOR_KEY is missing from backend/.env (docs/SIMULATOR.md)');
  }
  return {
    serverUrl: process.env.SERVER_URL ?? 'http://localhost:4000',
    siteOrigin: new URL(process.env.SITE_ORIGIN ?? 'http://localhost:3000').origin,
    simulatorKey,
  };
}

/** Runs the tasks, at most `concurrency` at a time. */
async function inPool(
  total: number,
  concurrency: number,
  task: (n: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < total) await task(next++);
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
}

/** The store's category ids, for the favorite categories of the villagers. */
async function categoryIds(browser: Browser): Promise<string[]> {
  type Category = { id: string; children: Category[] };
  const filters = await browser.call<{ categories: Category[] }>('GET', '/products/filters');
  const flatten = (list: Category[]): string[] =>
    list.flatMap((category) => [category.id, ...flatten(category.children)]);
  return flatten(filters.categories);
}

/** Logs every villager in once (the login allows 5 tries a minute per email). */
async function logInVillagers(run: Run): Promise<Home[]> {
  const ids = await categoryIds(openBrowser(run.config, run.timings));
  const homes = Array.from({ length: run.options.villagers }, (_, i) => ({
    villager: simVillager(i + 1, ids),
    browser: openBrowser(run.config, run.timings),
  }));
  await inPool(homes.length, run.options.concurrency, async (i) => {
    const home = homes[i];
    if (home) await logIn(home.browser, home.villager, run.config.simulatorKey);
  });
  return homes;
}

function pauseOf(fast: boolean, random: () => number): () => Promise<void> {
  if (fast) return () => Promise.resolve();
  const { min, max } = REAL_PAUSE_MS;
  return () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, min + random() * (max - min));
    });
}

/** One visit: a villager in turn, a profile drawn from the seed, its own analytics session. */
async function visit(run: Run, home: Home, n: number): Promise<void> {
  const { options } = run;
  const random = seededRandom(options.seed * 1_000 + n);
  const profile = options.profiles[Math.floor(random() * options.profiles.length)] ?? 'villager';
  const browser = home.browser.fork();
  try {
    await browser.call('POST', '/analytics/session');
    await runProfile(profile, {
      browser,
      villager: home.villager,
      random,
      pause: pauseOf(options.fast, random),
      checkout: options.checkout,
      violations: run.violations,
    });
    run.done[profile] += 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    run.errors.push(`${profile} ${home.villager.email}: ${message}`);
  }
}

function printSummary(run: Run, seconds: number): void {
  const done = PROFILES.map((profile) => `${profile} ${run.done[profile]}`).join(', ');
  const { sessions, seed } = run.options;
  console.log(`\n${sessions} sessions (${done}) in ${seconds.toFixed(1)} s, seed ${seed}`);
  console.log(routeTable(run.timings).join('\n'));
  for (const error of run.errors) console.error(`✗ ${error}`);
  console.log(violationLines(run.violations).join('\n'));
  if (run.errors.length > 0 || run.violations.length > 0) process.exitCode = 1;
}

async function main(): Promise<void> {
  const run: Run = {
    options: readOptions(),
    config: readConfig(),
    timings: [],
    violations: [],
    errors: [],
    done: { resetti: 0, gulliver: 0, villager: 0 },
  };
  const start = performance.now();
  const homes = await logInVillagers(run);
  await inPool(run.options.sessions, run.options.concurrency, async (n) => {
    const home = homes[n % homes.length];
    if (home) await visit(run, home, n);
  });
  printSummary(run, (performance.now() - start) / 1_000);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
