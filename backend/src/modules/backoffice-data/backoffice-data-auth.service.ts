import { randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import type { LogInInput } from '../auth/auth.schemas.js';

const JWT_ALGORITHM = 'HS256';
const JWT_AUDIENCE = 'backoffice-data';
const SESSION_HOURS = 8;
const SESSION_MS = SESSION_HOURS * 60 * 60 * 1000;
const WRONG_CREDENTIALS = 'Email or password incorrect';
const jwtKey = new TextEncoder().encode(env.JWT_SECRET);

const ALLOWED_ROLES: AccountRole[] = ['ADMIN', 'DATA_STEWARD', 'PRODUCT_ANALYST'];

const accountSelect = {
  id: true,
  email: true,
  role: true,
  villagerId: true,
} as const;

export type BackofficeDataAccount = {
  id: string;
  email: string;
  role: AccountRole;
  villagerId: string | null;
};

export type BackofficeDataSession = {
  token: string;
  expiresAt: Date;
};

let dummyHash: Promise<string> | undefined;

/** Creates a dummy password hash to reduce account-enumeration timing differences. */
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(32).toString('hex'));
  return dummyHash;
}

/** Signs a data back-office JWT. */
function signBackofficeDataJwt(
  accountId: string,
  sessionId: string,
  expiresAt: Date,
): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(accountId)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(jwtKey);
}

/** Creates a database-backed data back-office session. */
async function createBackofficeDataSession(accountId: string): Promise<BackofficeDataSession> {
  const expiresAt = new Date(Date.now() + SESSION_MS);

  const session = await prisma.authSession.create({
    data: {
      accountId,
      app: 'BACKOFFICE',
      expiresAt,
    },
    select: { id: true },
  });

  return {
    token: await signBackofficeDataJwt(accountId, session.id, expiresAt),
    expiresAt,
  };
}

/** Logs an authorized data staff account into the back-office. */
export async function logInBackofficeData(
  input: LogInInput,
): Promise<{ account: BackofficeDataAccount; session: BackofficeDataSession }> {
  const found = await prisma.account.findUnique({
    where: { email: input.email },
    select: { ...accountSelect, passwordHash: true },
  });

  const hash = found?.passwordHash ?? (await getDummyHash());
  const valid = await verifyPassword(input.password, hash);

  if (!found || !valid || !ALLOWED_ROLES.includes(found.role)) {
    throw new HttpError(401, WRONG_CREDENTIALS);
  }

  const { passwordHash: _passwordHash, ...account } = found;

  return {
    account,
    session: await createBackofficeDataSession(account.id),
  };
}

/** Returns the account for a valid data back-office JWT and active database session. */
export async function getBackofficeDataSession(
  token: string,
): Promise<BackofficeDataAccount | null> {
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

    return ALLOWED_ROLES.includes(session.account.role) ? session.account : null;
  } catch {
    return null;
  }
}

/** Revokes a data back-office session. */
export async function logOutBackofficeData(token: string): Promise<void> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: [JWT_ALGORITHM],
      audience: JWT_AUDIENCE,
    });

    if (typeof payload.sid !== 'string') return;

    await prisma.authSession.deleteMany({
      where: {
        id: payload.sid,
        app: 'BACKOFFICE',
      },
    });
  } catch {
    // Invalid or expired tokens are already unusable.
  }
}
