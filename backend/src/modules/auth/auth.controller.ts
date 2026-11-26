import type { RequestHandler } from 'express';
import {
  clearSessionCookie,
  currentAccount,
  sessionToken,
  setSessionCookie,
} from '../../middlewares/auth.js';
import { logInSchema, signUpSchema } from './auth.schemas.js';
import { logIn, logOut, signUp, type SessionAccount } from './auth.service.js';

/** What the store may know about the logged-in account. */
function publicAccount(account: SessionAccount) {
  return { email: account.email, role: account.role, villagerId: account.villagerId };
}

/** POST /auth/signup: creates a villager and its account, then logs in. */
export const signUpUser: RequestHandler = async (req, res) => {
  const { account, session } = await signUp(signUpSchema.parse(req.body));
  setSessionCookie(res, session);
  res.status(201).json({ success: true, code: 201, data: publicAccount(account) });
};

/** POST /auth/login: opens a store session. */
export const logInUser: RequestHandler = async (req, res) => {
  const { account, session } = await logIn(logInSchema.parse(req.body));
  setSessionCookie(res, session);
  res.status(200).json({ success: true, code: 200, data: publicAccount(account) });
};

/** GET /auth/me: the logged-in account. */
export const getMe: RequestHandler = (_req, res) => {
  res.status(200).json({ success: true, code: 200, data: publicAccount(currentAccount(res)) });
};

/** POST /auth/logout: ends the current session. */
export const logOutUser: RequestHandler = async (req, res) => {
  const token = sessionToken(req.cookies);
  if (token) await logOut(token);
  clearSessionCookie(res);
  res.status(200).json({ success: true, code: 200, data: null });
};
