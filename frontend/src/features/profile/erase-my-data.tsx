'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';
import { CARD, CARD_TITLE } from './card';

type EraseState = 'idle' | 'sending' | 'erased' | 'failed';

const erasedSchema = z.object({ deleted: z.boolean(), alreadyErased: z.boolean() });

/**
 * "Erase my data" (#43, PRIVACY.md § 5): `DELETE /me/data` with its explicit confirmation, only
 * once the villager ticked that they understand. The server logs them out; the page then says
 * what was erased and what is kept, and only offers the way back to the island.
 */
export function EraseMyData() {
  const [isUnderstood, setIsUnderstood] = useState(false);
  const [state, setState] = useState<EraseState>('idle');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isUnderstood) return;
    setState('sending');
    const result = await apiSend('/me/data', {
      method: 'DELETE',
      body: { confirmation: 'DELETE_MY_DATA' },
      dataSchema: erasedSchema,
    });
    setState(result.success ? 'erased' : 'failed');
  }

  if (state === 'erased') {
    return (
      <section aria-labelledby="erase-title" className={`flex flex-col gap-3.5 p-5.5 ${CARD}`}>
        <h2 id="erase-title" className={CARD_TITLE}>
          Your data is erased
        </h2>
        <p role="status" className="text-island-ui">
          Your account, preferences, choices, cart and activity are erased, and the suggestion
          system is asked to forget you. Your orders are kept for the accounts, without your name.
        </p>
        {/* The island is read again on the server, now for a visitor. */}
        <Link
          href="/"
          prefetch={false}
          className="flex h-island-target items-center self-start rounded-account-button border-b-3 border-account-button-edge bg-account-green px-4.5 font-display text-island-ui font-semibold text-white"
        >
          Return to the island
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="erase-title" className={`flex flex-col gap-3.5 p-5.5 ${CARD}`}>
      <h2 id="erase-title" className={CARD_TITLE}>
        Erase your data
      </h2>
      <p className="text-island-ui">
        This erases your account, your preferences, your privacy choices, your cart and your
        activity, and asks the suggestion system to forget you. Your orders are kept for the
        accounts, without your name. It cannot be undone.
      </p>
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-account-field border-2 border-account-field-edge bg-account-field px-3.5 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus">
          <input
            type="checkbox"
            checked={isUnderstood}
            onChange={(event) => setIsUnderstood(event.target.checked)}
            className="size-6 shrink-0 accent-account-green"
          />
          <span className="text-island-lead font-medium">
            I understand that my account and my data will be erased for good
          </span>
        </label>
        {state === 'failed' && (
          <p
            role="alert"
            className="rounded-account-field border-2 border-danger-on-light bg-white px-4 py-3 text-island-ui font-medium text-danger-on-light"
          >
            Your data could not be erased. Check your connection and try again.
          </p>
        )}
        <button
          type="submit"
          disabled={!isUnderstood || state === 'sending'}
          className="flex h-island-target cursor-pointer items-center self-start rounded-account-button border-2 border-danger-on-light bg-white px-4.5 font-display text-island-ui font-semibold text-danger-on-light disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === 'sending' ? 'Erasing…' : 'Erase my data'}
        </button>
      </form>
    </section>
  );
}
