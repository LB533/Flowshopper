import type { RequestHandler } from 'express';
import { currentVillagerId } from '../../middlewares/auth.js';
import {
  getPreferences,
  savePreferences,
} from './preferences.service.js';

/** Returns the authenticated villager's preferences. */
export const getPreferencesController: RequestHandler = async (_req, res) => {
  const villagerId = currentVillagerId(res);

  const preferences = await getPreferences(villagerId);

  res.status(200).json({ data: preferences });
};

/** Updates the authenticated villager's preferences. */
export const updatePreferencesController: RequestHandler = async (req, res) => {
  const villagerId = currentVillagerId(res);

  const preferences = await savePreferences(villagerId, req.body);

  res.status(200).json({ data: preferences });
};