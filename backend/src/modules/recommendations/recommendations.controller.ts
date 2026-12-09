import type { RequestHandler } from 'express';
import { optionalVillagerId } from '../../middlewares/auth.js';
import { reactionsSchema, recommendationQuerySchema } from './recommendations.schemas.js';
import { recordReactions } from './reactions.service.js';
import { getRecommendations } from './recommendations.service.js';

/** GET /recommendations/:type: a list of suggestions, for a villager or a visitor. */
export const listRecommendations: RequestHandler = async (req, res) => {
  const query = recommendationQuerySchema.parse({ ...req.query, type: req.params.type });
  const data = await getRecommendations(query, optionalVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};

/**
 * POST /recommendations/reactions: the lists shown, the products clicked and the ones the
 * villager is not interested in. Always 202: what is kept depends on the consent, not on the
 * store, which sends them without waiting.
 */
export const postReactions: RequestHandler = async (req, res) => {
  const { reactions } = reactionsSchema.parse(req.body);
  await recordReactions(optionalVillagerId(res), reactions);
  res.status(202).json({ success: true, code: 202, data: null });
};
