import { z } from 'zod';

/** Longest password accepted: hashing a huge text would slow the server down. */
const MAX_PASSWORD_LENGTH = 128;
export const MIN_PASSWORD_LENGTH = 12;

// Emails are compared in lowercase: "Tom@Nook.test" and "tom@nook.test" are the same account.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));

export const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `The password must be at least ${MIN_PASSWORD_LENGTH} characters`)
    .max(MAX_PASSWORD_LENGTH, `The password must be at most ${MAX_PASSWORD_LENGTH} characters`),
});

// No length rule at login: the answer must not say anything about the password.
export const logInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(MAX_PASSWORD_LENGTH),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LogInInput = z.infer<typeof logInSchema>;
