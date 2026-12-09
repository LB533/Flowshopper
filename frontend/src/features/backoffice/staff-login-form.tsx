'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiSend } from '@/lib/api/browser';
import { staffSchema } from './backoffice.schemas';
import { BUTTON, FIELD } from './styles';

/**
 * The staff login. The site server has two back-office sessions (PRIVACY.md § 4): one for sales
 * and stock, one for the villager data and the usage. Both are asked; each opens only for the
 * roles it serves, so an administrator gets both and the others one.
 */
export function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email address and your password.');
      return;
    }
    setIsSending(true);
    setError(null);
    const body = { email: email.trim(), password };
    const results = await Promise.all(
      ['/backoffice-auth/login', '/backoffice-data-auth/login'].map((path) =>
        apiSend(path, { method: 'POST', body, dataSchema: staffSchema }),
      ),
    );
    if (results.some((result) => result.success)) {
      router.replace('/backoffice');
      router.refresh();
      return;
    }
    setIsSending(false);
    setError(
      results.some((result) => result.code === 0 || result.code >= 500)
        ? 'The back-office cannot reach its server right now. Try again in a moment.'
        : 'This email address and password do not open the back-office.',
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="font-semibold">Email address</span>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'staff-login-error' : undefined}
          className={FIELD}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'staff-login-error' : undefined}
          className={FIELD}
        />
      </label>
      {error && (
        <p id="staff-login-error" role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={isSending} className={BUTTON}>
        {isSending ? 'Logging in…' : 'Log in'}
      </button>
    </form>
  );
}
