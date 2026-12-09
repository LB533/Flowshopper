'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { apiSend } from '@/lib/api/browser';
import { CARD, CARD_TITLE } from './card';
import { consentsSchema, type ConsentPurpose, type Consents } from './my-data.schemas';

/**
 * The version of the texts below, stored with each choice (PRIVACY.md § 3). Change it whenever
 * a text changes.
 */
export const CONSENT_TEXT_VERSION = 'store-1.0';

const PURPOSES: readonly { purpose: ConsentPurpose; title: string; text: string }[] = [
  {
    purpose: 'PERSONALIZATION',
    title: 'Suggestions made for you',
    text: 'The store sends what you declared, your cart and your orders to its suggestion system, which then suggests products for you ("Buy it again", "Your usual cart"). Without it, you only see what is popular on the island.',
  },
  {
    purpose: 'ANALYTICS',
    title: 'Helping us improve the store',
    text: 'The store counts which of its features you use, without anything else about you. These counts are never sent to the suggestion system.',
  },
];

type SaveState = { purpose: ConsentPurpose; kind: 'sending' | 'saved' | 'failed' } | null;

/**
 * The two consents (#31), each given or withdrawn on its own (`POST /me/consents`). "No" is the
 * default and as easy to choose as "Yes"; a choice is saved at once and announced.
 */
export function PrivacyChoices({
  consents,
  isFramed = true,
}: {
  consents: Consents;
  /** false: inside another card (the welcome page), without a card of its own. */
  isFramed?: boolean;
}) {
  const router = useRouter();
  // Unique names: a page kept hidden by the router may hold other copies of these radios.
  const nameId = useId();
  const [current, setCurrent] = useState(consents);
  const [saveState, setSaveState] = useState<SaveState>(null);

  async function choose(purpose: ConsentPurpose, granted: boolean) {
    const previous = current;
    // Shown at once, and put back if the server does not save it.
    setCurrent({ ...current, [purpose]: granted });
    setSaveState({ purpose, kind: 'sending' });
    const result = await apiSend('/me/consents', {
      method: 'POST',
      body: { purpose, granted, textVersion: CONSENT_TEXT_VERSION },
      dataSchema: consentsSchema,
    });
    if (!result.success) {
      setCurrent(previous);
      setSaveState({ purpose, kind: 'failed' });
      return;
    }
    setCurrent(result.data);
    setSaveState({ purpose, kind: 'saved' });
    // The suggestions of the other pages follow the new choice.
    router.refresh();
  }

  return (
    <section
      aria-labelledby={`${nameId}-title`}
      className={isFramed ? `flex flex-col gap-4 p-5.5 ${CARD}` : 'flex flex-col gap-4'}
    >
      <div>
        <h2 id={`${nameId}-title`} className={CARD_TITLE}>
          Your privacy choices
        </h2>
        <p className="text-island-ui text-island-ink-soft">
          Both are off until you say yes. Change them at any time.{' '}
          <Link href="/privacy" className="underline underline-offset-4">
            What the store keeps, and why
          </Link>
        </p>
      </div>
      {PURPOSES.map(({ purpose, title, text }) => {
        const hintId = `${nameId}-${purpose}-hint`;
        const isSending = saveState?.purpose === purpose && saveState.kind === 'sending';
        return (
          <fieldset key={purpose} aria-describedby={hintId} className="flex flex-col gap-2.5">
            <legend className="mb-1 font-display text-island-lead font-semibold">{title}</legend>
            <p id={hintId} className="text-island-label text-island-ink-soft">
              {text}
            </p>
            <div className="flex flex-wrap gap-2.5">
              {[
                { granted: true, label: 'Yes, allow' },
                { granted: false, label: 'No, refuse' },
              ].map(({ granted, label }) => (
                <label
                  key={label}
                  className="flex min-h-12 grow basis-40 cursor-pointer items-center gap-3 rounded-account-field border-2 border-account-field-edge bg-account-field px-3.5 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus has-checked:border-account-green has-checked:bg-white"
                >
                  <input
                    type="radio"
                    name={`${nameId}-${purpose}`}
                    checked={current[purpose] === granted}
                    disabled={isSending}
                    onChange={() => choose(purpose, granted)}
                    className="size-6 shrink-0 accent-account-green"
                  />
                  <span className="text-island-lead font-medium">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      {/* Always in the page, so the message is announced when it appears. */}
      <p role="status" className="text-island-ui font-medium">
        {saveState?.kind === 'saved' && 'Your choice is saved.'}
      </p>
      {saveState?.kind === 'failed' && (
        <p
          role="alert"
          className="rounded-account-field border-2 border-danger-on-light bg-white px-4 py-3 text-island-ui font-medium text-danger-on-light"
        >
          Your choice could not be saved. Check your connection and try again.
        </p>
      )}
    </section>
  );
}
