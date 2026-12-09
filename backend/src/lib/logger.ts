import { pino } from 'pino';
import { env } from '../config/env.js';

/** Shared logger. Never log personal data: only ids or pseudonyms. */
export const logger = pino({ level: env.LOG_LEVEL });
