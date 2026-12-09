import type { RequestHandler } from 'express';
import { currentVillagerId } from '../../middlewares/auth.js';
import { updatePreferencesSchema } from './preferences.schemas.js';
import { getPreferences, savePreferences } from './preferences.service.js';

/** GET /me/preferences: the authenticated villager's preferences. */
export const getPreferencesController: RequestHandler = async (_req, res) => {
  const data = await getPreferences(currentVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};

/** PUT /me/preferences: updates only the fields that were sent. */
export const updatePreferencesController: RequestHandler = async (req, res) => {
  const input = updatePreferencesSchema.parse(req.body); // invalid -> 400, nothing saved
  const data = await savePreferences(currentVillagerId(res), input);
  res.status(200).json({ success: true, code: 200, data });
};
