import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.js';
import { listRecommendations } from './recommendations.controller.js';

export const recommendationsRouter = Router();

// Visitors too: the non-personal lists need no account (CONTRACT.md § 3, "Without consent").
recommendationsRouter.get('/:type', optionalAuth, listRecommendations);
