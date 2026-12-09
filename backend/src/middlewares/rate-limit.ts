import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';

const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 5;

// The limit counts per IP address and email, so guessing one villager's password is slow.
function attemptKey(req: Request): string {
  const body = z.object({ email: z.string() }).safeParse(req.body);
  const email = body.success ? body.data.email.trim().toLowerCase() : '';
  return `${ipKeyGenerator(req.ip ?? '')}:${email}`;
}

/** At most 5 attempts per minute for the same IP address and email (sign-up, login). */
export const limitAttempts = rateLimit({
  windowMs: RATE_WINDOW_MS,
  limit: RATE_LIMIT,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: attemptKey,
  handler: (_req, res) => {
    res
      .status(429)
      .json({ success: false, code: 429, message: 'Too many attempts, try again in a minute' });
  },
});
