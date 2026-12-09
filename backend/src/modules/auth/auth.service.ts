import { randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { isUniqueViolation, prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { pseudonymFor } from '../../lib/pseudonym.js';
import type { LogInInput, SignUpInput } from './auth.schemas.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A store session lasts 30 days after the last visit: no logout in the middle of shopping. */
export const STORE_SESSION_DAYS = 30;
const JWT_ALGORITHM = 'HS256';
/** Audience of the store's JWTs: a back-office JWT will not be accepted by the store. */
const STORE_AUDIENCE = 'store';
const jwtKey = new TextEncoder().encode(env.JWT_SECRET);
const DUMMY_PASSWORD_BYTES = 32;

const EMAIL_TAKEN = 'An account already exists with this email';
const WRONG_CREDENTIALS = 'Email or password incorrect';

/** What the server knows about a logged-in account. Never the password hash. */
export type SessionAccount = {
  id: string;
  email: string;
  role: AccountRole;
  villagerId: string | null;
};

/** A new session: the JWT goes in the cookie. */
export type NewSession = { token: string; expiresAt: Date };

const accountSelect = { id: true, email: true, role: true, villagerId: true } as const;

function storeExpiry(from: Date): Date {
  return new Date(from.getTime() + STORE_SESSION_DAYS * DAY_MS);
}

function signStoreJwt(accountId: string, sessionId: string, expiresAt: Date): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(accountId)
    .setAudience(STORE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(jwtKey);
}

/** The ids carried by a valid store JWT (signature, expiry, audience), or null. */
async function readStoreJwt(
  token: string,
): Promise<{ accountId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: [JWT_ALGORITHM],
      audience: STORE_AUDIENCE,
    });
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return null;
    return { accountId: payload.sub, sessionId: payload.sid };
  } catch {
    // Bad signature, expired, wrong audience or not a JWT: the visitor is simply not logged in.
    return null;
  }
}

/** Opens a store session for an account: one row, and a JWT that carries its id. */
export async function createStoreSession(accountId: string): Promise<NewSession> {
  const expiresAt = storeExpiry(new Date());
  const session = await prisma.authSession.create({
    data: { accountId, app: 'STORE', expiresAt },
    select: { id: true },
  });
  return { token: await signStoreJwt(accountId, session.id, expiresAt), expiresAt };
}

/** Creates a new villager (no history) with its customer account, then logs them in. */
export async function signUp(
  input: SignUpInput,
): Promise<{ account: SessionAccount; session: NewSession }> {
  const taken = await prisma.account.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (taken) throw new HttpError(409, EMAIL_TAKEN);

  const passwordHash = await hashPassword(input.password);
  const villagerId = `V-${randomUUID()}`;
  try {
    const account = await prisma.$transaction(async (tx) => {
      await tx.villager.create({
        data: {
          id: villagerId,
          pseudonym: pseudonymFor(villagerId, env.PSEUDONYM_SECRET),
          origin: 'SIGNUP',
        },
        select: { id: true },
      });
      return tx.account.create({
        data: { email: input.email, passwordHash, role: 'CUSTOMER', villagerId },
        select: accountSelect,
      });
    });
    return { account, session: await createStoreSession(account.id) };
  } catch (error) {
    // Two sign-ups with the same email at the same time: the second one hits the unique index.
    if (isUniqueViolation(error)) throw new HttpError(409, EMAIL_TAKEN);
    throw error;
  }
}

let dummyHash: Promise<string> | undefined;

// Computed once, on the first login with an unknown email.
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(DUMMY_PASSWORD_BYTES).toString('hex'));
  return dummyHash;
}

/** Logs a villager in on the store. Staff accounts will log in on the back-office only. */
export async function logIn(
  input: LogInInput,
): Promise<{ account: SessionAccount; session: NewSession }> {
  const found = await prisma.account.findUnique({
    where: { email: input.email },
    select: { ...accountSelect, passwordHash: true },
  });
  // Same work when the email is unknown, so the answer time does not reveal which accounts exist.
  const hash = found?.passwordHash ?? (await getDummyHash());
  const valid = await verifyPassword(input.password, hash);
  if (!found || !valid || found.role !== 'CUSTOMER') throw new HttpError(401, WRONG_CREDENTIALS);

  const { passwordHash: _hash, ...account } = found;
  return { account, session: await createStoreSession(account.id) };
}

/**
 * The account of a valid store session, or null: the JWT must be valid and its session row must
 * still exist (deleting the row revokes the JWT). At most once a day, the session is extended and
 * `renewed` holds a new JWT to send in the cookie. With `renew: false` (a read made by the store's
 * own server, which cannot pass a cookie on to the browser) the session is left as it is, so the
 * next request from the browser still renews it (issue #117).
 */
export async function getStoreSession(
  token: string,
  { renew = true }: { renew?: boolean } = {},
): Promise<{ account: SessionAccount; renewed: NewSession | null } | null> {
  const claims = await readStoreJwt(token);
  if (!claims) return null;
  const session = await prisma.authSession.findUnique({
    where: { id: claims.sessionId },
    select: {
      id: true,
      app: true,
      expiresAt: true,
      lastUsedAt: true,
      account: { select: accountSelect },
    },
  });
  const now = new Date();
  if (!session || session.app !== 'STORE' || session.account.id !== claims.accountId) return null;
  if (session.expiresAt <= now) return null;
  if (!renew || now.getTime() - session.lastUsedAt.getTime() < DAY_MS) {
    return { account: session.account, renewed: null };
  }

  const expiresAt = storeExpiry(now);
  await prisma.authSession.update({
    where: { id: session.id },
    data: { expiresAt, lastUsedAt: now },
    select: { id: true },
  });
  const renewedToken = await signStoreJwt(session.account.id, session.id, expiresAt);
  return { account: session.account, renewed: { token: renewedToken, expiresAt } };
}

/** Ends the session of a JWT. Does nothing when the JWT or the session is unknown. */
export async function logOut(token: string): Promise<void> {
  const claims = await readStoreJwt(token);
  if (claims) await prisma.authSession.deleteMany({ where: { id: claims.sessionId } });
}
