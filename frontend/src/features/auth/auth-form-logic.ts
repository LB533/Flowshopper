import { UNREACHABLE_CODE, type ApiFailure } from '@/lib/api/response';
import { logInSchema, signUpSchema } from './auth.schemas';

/** The two forms: they share their fields and their way of showing errors. */
export type AuthMode = 'login' | 'signup';

export type AuthFields = { email: string; password: string };

/**
 * The sign-up form asks twice for the password and for the terms (SPEC § 8 bis). Only checked
 * here: the server receives the email and the password.
 */
export type SignUpExtras = { confirmation: string; hasAcceptedTerms: boolean };

/** What is wrong: under a field, or for the whole form (wrong credentials, server down). */
export type AuthErrors = {
  email?: string;
  password?: string;
  confirmation?: string;
  terms?: string;
  form?: string;
};

/** Fields in the order of the form: the focus goes to the first wrong one. */
export const FIELD_ORDER = ['email', 'password', 'confirmation', 'terms'] as const;

const UNREACHABLE = 'The store cannot reach its server. Check your connection and try again.';
const UNEXPECTED = 'Something went wrong. Try again in a moment.';

/**
 * Checks the fields with the server's rules, and at sign-up the confirmation and the terms; an
 * empty object when everything is right.
 */
export function validateFields(
  mode: AuthMode,
  fields: AuthFields,
  extras?: SignUpExtras,
): AuthErrors {
  const schema = mode === 'login' ? logInSchema : signUpSchema;
  const result = schema.safeParse(fields);
  const errors: AuthErrors = {};
  for (const issue of result.success ? [] : result.error.issues) {
    const field = issue.path[0];
    // The first problem of each field only: one sentence to read, then the next one.
    if ((field === 'email' || field === 'password') && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  if (mode === 'signup' && extras) {
    if (extras.confirmation !== fields.password) {
      errors.confirmation = 'The two passwords are not the same';
    }
    if (!extras.hasAcceptedTerms) errors.terms = 'Accept the terms to create your account';
  }
  return errors;
}

/**
 * Turns a refusal of the site server into messages: the field errors of a 400 under their
 * field; an email already taken under the email; a wrong email or password as one message for
 * both (the server does not say which one is wrong); anything else for the whole form.
 */
export function errorsFromFailure(mode: AuthMode, failure: ApiFailure): AuthErrors {
  if (failure.code === 400 && failure.errors?.length) {
    const errors: AuthErrors = {};
    for (const { field, message } of failure.errors) {
      if ((field === 'email' || field === 'password') && !errors[field]) errors[field] = message;
    }
    if (errors.email || errors.password) return errors;
  }
  if (mode === 'signup' && failure.code === 409) return { email: failure.message };
  if (failure.code === 401 || failure.code === 429) return { form: failure.message };
  if (failure.code === UNREACHABLE_CODE) return { form: UNREACHABLE };
  return { form: UNEXPECTED };
}

// Pages the customer is never sent back to after logging in: they would show the form again.
const AUTH_PATHS = ['/login', '/signup'];

/**
 * Where to go after logging in: the page the customer came from (`?next=`), if it is a page of
 * the store; else the island. Never another site: `//evil.test` or `https://…` give `/`.
 */
export function nextPath(next: string | string[] | undefined): string {
  if (typeof next !== 'string' || !next.startsWith('/') || /^\/[/\\]/.test(next)) return '/';
  const path = next.split(/[?#]/)[0];
  return AUTH_PATHS.includes(path) ? '/' : next;
}
