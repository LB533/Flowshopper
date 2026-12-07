import { randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { verifyPassword, hashPassword } from '../../lib/password.js';
import type { LogInInput } from '../auth/auth.schemas.js';

const JWT_ALGORITHM = 'HS256';
const JWT_AUDIENCE = 'backoffice';
const SESSION_HOURS = 8;
const SESSION_MS = SESSION_HOURS * 60 * 60 * 1000;
const WRONG_CREDENTIALS = 'Email or password incorrect';
const jwtKey = new TextEncoder().encode(env.JWT_SECRET);

const accountSelect = {
  id: true,
  email: true,
  role: true,
  villagerId: true,
} as const;

export type BackofficeAccount = {
  id: string;
  email: string;
  role: AccountRole;
  villagerId: string | null;
};

export type BackofficeSession = {
  token: string;
  expiresAt: Date;
};

let dummyHash: Promise<string> | undefined;

/** Creates a dummy password hash to reduce account-enumeration timing differences. */
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(32).toString('hex'));
  return dummyHash;
}

/** Signs a back-office JWT. */
function signBackofficeJwt(accountId: string, sessionId: string, expiresAt: Date): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(accountId)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(jwtKey);
}

/** Opens a database-backed back-office session. */
async function createBackofficeSession(accountId: string): Promise<BackofficeSession> {
  const expiresAt = new Date(Date.now() + SESSION_MS);
  const session = await prisma.authSession.create({
    data: { accountId, app: 'BACKOFFICE', expiresAt },
    select: { id: true },
  });

  return {
    token: await signBackofficeJwt(accountId, session.id, expiresAt),
    expiresAt,
  };
}

/** Logs an authorized staff account into the back-office. */
export async function logInBackoffice(
  input: LogInInput,
): Promise<{ account: BackofficeAccount; session: BackofficeSession }> {
  const found = await prisma.account.findUnique({
    where: { email: input.email },
    select: { ...accountSelect, passwordHash: true },
  });

  const hash = found?.passwordHash ?? (await getDummyHash());
  const valid = await verifyPassword(input.password, hash);
  const allowed = found?.role === 'ADMIN' || found?.role === 'STORE_MANAGER';

  if (!found || !valid || !allowed) {
    throw new HttpError(401, WRONG_CREDENTIALS);
  }

  const { passwordHash: _passwordHash, ...account } = found;

  return {
    account,
    session: await createBackofficeSession(account.id),
  };
}

/** Returns the account for a valid back-office JWT and active database session. */
export async function getBackofficeSession(token: string): Promise<BackofficeAccount | null> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: [JWT_ALGORITHM],
      audience: JWT_AUDIENCE,
    });

    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return null;

    const session = await prisma.authSession.findUnique({
      where: { id: payload.sid },
      select: {
        app: true,
        expiresAt: true,
        account: { select: accountSelect },
      },
    });

    if (!session || session.app !== 'BACKOFFICE') return null;
    if (session.account.id !== payload.sub || session.expiresAt <= new Date()) return null;

    const allowed = session.account.role === 'ADMIN' || session.account.role === 'STORE_MANAGER';

    return allowed ? session.account : null;
  } catch {
    return null;
  }
}

/** Revokes a back-office session. */
export async function logOutBackoffice(token: string): Promise<void> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: [JWT_ALGORITHM],
      audience: JWT_AUDIENCE,
    });

    if (typeof payload.sid !== 'string') return;

    await prisma.authSession.deleteMany({
      where: { id: payload.sid, app: 'BACKOFFICE' },
    });
  } catch {
    // Invalid or expired tokens are already unusable.
  }
}
