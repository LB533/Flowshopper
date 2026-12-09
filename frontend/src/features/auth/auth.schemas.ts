import { z } from 'zod';

// The same rules as the site server (backend `modules/auth/auth.schemas.ts`), so the form says
// what is wrong before sending anything (CODING.md § 6).

export const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));

export const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `The password must be at least ${MIN_PASSWORD_LENGTH} characters`)
    .max(MAX_PASSWORD_LENGTH, `The password must be at most ${MAX_PASSWORD_LENGTH} characters`),
});

// No length rule at login, like the server: the answer says nothing about the password.
export const logInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(MAX_PASSWORD_LENGTH),
});

/** What the store knows about the logged-in account (`/auth/me`, login, sign-up). */
export const accountSchema = z.object({
  email: z.string(),
  role: z.string(),
  villagerId: z.string().nullable(),
});

export type Account = z.infer<typeof accountSchema>;
