import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { runWithContext } from '../lib/request-context.js';

const HEADER = 'x-simulator-key';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** True when the header holds the simulator key; always false when no key is set. */
export function hasSimulatorKey(header: string | undefined, key: string | undefined): boolean {
  if (!key || !header) return false;
  // Same length for timingSafeEqual, and the comparison time says nothing about the key.
  return timingSafeEqual(digest(header), digest(key));
}

/** Marks the requests of the traffic simulator, only when SIMULATOR_KEY is set. */
export const markSimulatedTraffic: RequestHandler = (req, _res, next) => {
  runWithContext({ simulated: hasSimulatorKey(req.get(HEADER), env.SIMULATOR_KEY) }, next);
};
