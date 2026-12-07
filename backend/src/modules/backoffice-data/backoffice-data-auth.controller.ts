import type { RequestHandler } from 'express';
import {
  backofficeDataSessionToken,
  clearBackofficeDataCookie,
  currentBackofficeDataAccount,
  setBackofficeDataCookie,
} from '../../middlewares/backoffice-data-auth.js';
import { logInSchema } from '../auth/auth.schemas.js';
import { logInBackofficeData, logOutBackofficeData } from './backoffice-data-auth.service.js';

/** Returns public data back-office account information. */
function publicAccount(account: ReturnType<typeof currentBackofficeDataAccount>) {
  return {
    email: account.email,
    role: account.role,
  };
}

/** POST /backoffice-data-auth/login: opens a data back-office session. */
export const logInBackofficeDataUser: RequestHandler = async (req, res) => {
  const { account, session } = await logInBackofficeData(logInSchema.parse(req.body));

  setBackofficeDataCookie(res, session);

  res.status(200).json({
    success: true,
    code: 200,
    data: publicAccount(account),
  });
};

/** GET /backoffice-data-auth/me: returns the logged-in data staff account. */
export const getBackofficeDataMe: RequestHandler = (_req, res) => {
  res.status(200).json({
    success: true,
    code: 200,
    data: publicAccount(currentBackofficeDataAccount(res)),
  });
};

/** POST /backoffice-data-auth/logout: revokes the current data back-office session. */
export const logOutBackofficeDataUser: RequestHandler = async (req, res) => {
  const token = backofficeDataSessionToken(req.cookies);

  if (token) await logOutBackofficeData(token);

  clearBackofficeDataCookie(res);

  res.status(200).json({
    success: true,
    code: 200,
    data: null,
  });
};
