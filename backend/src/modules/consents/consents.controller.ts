import type { Request, Response } from 'express';
import { currentAccount } from '../../middlewares/auth.js';
import { HttpError } from '../../lib/http-error.js';
import { recordConsentSchema } from './consents.schemas.js';
import { getConsents, saveConsent } from './consents.service.js';

/** Returns the current consent choices for the authenticated villager. */
export async function getConsentsController(_req: Request, res: Response): Promise<void> {
  const { villagerId } = currentAccount(res);

  if (!villagerId) {
    throw new HttpError(403, 'A villager account is required.');
  }

  const consents = await getConsents(villagerId);

  res.status(200).json({
    success: true,
    code: 200,
    data: consents,
  });
}

/** Records a new consent choice without modifying previous history. */
export async function postConsentController(req: Request, res: Response): Promise<void> {
  const { villagerId } = currentAccount(res);

  if (!villagerId) {
    throw new HttpError(403, 'A villager account is required.');
  }

  const input = recordConsentSchema.parse(req.body);
  const consents = await saveConsent(villagerId, input);

  res.status(201).json({
    success: true,
    code: 201,
    data: consents,
  });
}
