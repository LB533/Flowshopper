import type { RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { clearSessionCookie, currentVillagerId, sessionToken } from '../../middlewares/auth.js';
import { getStoreSession } from '../auth/auth.service.js';
import { deleteMyDataSchema } from './me-data.schemas.js';
import { eraseMyData, getMyData } from './me-data.service.js';

/** Returns the authenticated customer's personal data. */
export const getMyDataHandler: RequestHandler = async (_req, res) => {
  const villagerId = currentVillagerId(res);
  const data = await getMyData(villagerId);

  res.status(200).json({
    success: true,
    code: 200,
    data,
  });
};

/** Erases the authenticated customer's personal data after explicit confirmation. */
export const deleteMyDataHandler: RequestHandler = async (req, res) => {
  deleteMyDataSchema.parse(req.body);

  const token = sessionToken(req.cookies);
  const session = token ? await getStoreSession(token) : null;

  if (!session) {
    clearSessionCookie(res);
    res.status(200).json({
      success: true,
      code: 200,
      data: { deleted: false, alreadyErased: true },
    });
    return;
  }

  const { role, villagerId } = session.account;

  if (role !== 'CUSTOMER' || !villagerId) {
    throw new HttpError(403, 'Only villagers can erase their data');
  }

  const deleted = await eraseMyData(villagerId);

  clearSessionCookie(res);

  res.status(200).json({
    success: true,
    code: 200,
    data: {
      deleted,
      alreadyErased: !deleted,
    },
  });
};
