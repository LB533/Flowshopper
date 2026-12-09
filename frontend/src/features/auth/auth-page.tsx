import { redirect } from 'next/navigation';
import { AuthForm } from './auth-form';
import { nextPath, type AuthMode } from './auth-form-logic';
import { readAccount } from './session';

type AuthPageProps = {
  mode: AuthMode;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The form of the login or sign-up page. Someone already logged in has nothing to do here: they
 * go straight to the page they came from (`?next=`) or to the island.
 */
export async function AuthPage({ mode, searchParams }: AuthPageProps) {
  const next = nextPath((await searchParams).next);
  if (await readAccount()) redirect(next);
  return <AuthForm mode={mode} next={next} />;
}
