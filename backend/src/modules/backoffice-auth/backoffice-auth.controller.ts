import type { RequestHandler } from 'express';
import {
  backofficeSessionToken,
  clearBackofficeCookie,
  currentBackofficeAccount,
  setBackofficeCookie,
} from '../../middlewares/backoffice-auth.js';
import { logInSchema } from '../auth/auth.schemas.js';
import { logInBackoffice, logOutBackoffice } from './backoffice-auth.service.js';

/** Returns only public back-office account information. */
function publicAccount(account: ReturnType<typeof currentBackofficeAccount>) {
  return {
    email: account.email,
    role: account.role,
  };
}

/** POST /backoffice-auth/login: opens a back-office session. */
export const logInBackofficeUser: RequestHandler = async (req, res) => {
  const { account, session } = await logInBackoffice(logInSchema.parse(req.body));

  setBackofficeCookie(res, session);

  res.status(200).json({
    success: true,
    code: 200,
    data: publicAccount(account),
  });
};

/** GET /backoffice-auth/me: returns the logged-in staff account. */
export const getBackofficeMe: RequestHandler = (_req, res) => {
  res.status(200).json({
    success: true,
    code: 200,
    data: publicAccount(currentBackofficeAccount(res)),
  });
};

/** POST /backoffice-auth/logout: revokes the current back-office session. */
export const logOutBackofficeUser: RequestHandler = async (req, res) => {
  const token = backofficeSessionToken(req.cookies);

  if (token) await logOutBackoffice(token);

  clearBackofficeCookie(res);

  res.status(200).json({
    success: true,
    code: 200,
    data: null,
  });
};
