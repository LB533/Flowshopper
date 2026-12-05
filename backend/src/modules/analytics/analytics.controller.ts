import type { RequestHandler } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { currentVillagerId } from '../../middlewares/auth.js';
import { analyticsBatchSchema } from './analytics.schemas.js';
import { getOrCreateSiteSession, saveAnalyticsEvents } from './analytics.service.js';

const SITE_SESSION_COOKIE = 'fs_site_session';
const uuidSchema = z.uuid();

/** Reads and validates the analytics session cookie. */
function readSiteSessionId(cookies: unknown): string | null {
  if (typeof cookies !== 'object' || cookies === null) {
    return null;
  }

  const value: unknown = Reflect.get(cookies, SITE_SESSION_COOKIE);

  if (typeof value !== 'string') {
    return null;
  }

  return uuidSchema.safeParse(value).success ? value : null;
}

/** Classifies the device without storing the original user-agent string. */
function getDeviceClass(userAgent: string | undefined): string | null {
  if (!userAgent) {
    return null;
  }

  return /Android|iPhone|iPod|Mobile/i.test(userAgent) ? 'phone' : 'desktop';
}

/** Creates or resumes the authenticated villager's analytics session. */
export const createAnalyticsSessionController: RequestHandler = async (req, res) => {
  const session = await getOrCreateSiteSession({
    sessionId: readSiteSessionId(req.cookies as unknown),
    villagerId: currentVillagerId(res),
    deviceClass: getDeviceClass(req.get('user-agent')),
  });

  res.cookie(SITE_SESSION_COOKIE, session.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });

  res.status(200).json({
    success: true,
    code: 200,
    data: { sessionId: session.id },
  });
};

/** Validates and stores a batch of consented analytics events. */
export const recordAnalyticsController: RequestHandler = async (req, res) => {
  const sessionId = readSiteSessionId(req.cookies as unknown);

  if (!sessionId) {
    throw new HttpError(401, 'A site session is required.');
  }

  const batch = analyticsBatchSchema.parse(req.body);

  const stored = await saveAnalyticsEvents({
    sessionId,
    villagerId: currentVillagerId(res),
    batch,
  });

  res.status(202).json({
    success: true,
    code: 202,
    data: { stored },
  });
};
