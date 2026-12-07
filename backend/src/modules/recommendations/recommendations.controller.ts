import type { RequestHandler } from 'express';
import { optionalVillagerId } from '../../middlewares/auth.js';
import { recommendationQuerySchema } from './recommendations.schemas.js';
import { getRecommendations } from './recommendations.service.js';

/** GET /recommendations/:type: a list of suggestions, for a villager or a visitor. */
export const listRecommendations: RequestHandler = async (req, res) => {
  const query = recommendationQuerySchema.parse({ ...req.query, type: req.params.type });
  const data = await getRecommendations(query, optionalVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};
