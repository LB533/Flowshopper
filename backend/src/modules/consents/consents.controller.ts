import type { Request, Response } from 'express';
import { currentAccount } from '../../middlewares/auth.js';
import { recordConsentSchema } from './consents.schemas.js';
import { getConsents, saveConsent } from './consents.service.js';

/** Returns the current consent choices for the authenticated villager. */
export async function getConsentsController(_req: Request, res: Response): Promise<void> {
  const account = currentAccount(res);
  const villagerId = account.villagerId;

  if (!villagerId) {
    throw new Error('Authenticated account has no villager ID');
  }

  res.status(200).json({
    success: true,
    code: 200,
    data: villagerId,
  });
}

/** Records a new consent choice without modifying previous history. */
export async function postConsentController(req: Request, res: Response): Promise<void> {
  const { villagerId } = currentAccount(res);

  if (!villagerId) {
    res.status(403).json({
      success: false,
      code: 403,
      message: 'A villager account is required.',
    });
    return;
  }

  const input = recordConsentSchema.parse(req.body);
  const consents = await saveConsent(villagerId, input);

  res.status(201).json({
    success: true,
    code: 201,
    data: consents,
  });
}
