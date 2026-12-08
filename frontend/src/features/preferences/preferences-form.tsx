'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { CategoryNode } from '@/features/catalog/catalog.schemas';
import { apiSend } from '@/lib/api/browser';
import { allAnswers, draftOf, ONBOARDING_STEPS, STEP_TITLES, type Draft } from './onboarding-logic';
import { OnboardingQuestions } from './onboarding-questions';
import { preferencesSchema, type Preferences } from './preferences.schemas';

type PreferencesFormProps = {
  preferences: Preferences;
  categories: CategoryNode[];
};

type SaveState = 'idle' | 'sending' | 'saved' | 'failed';

/**
 * The profile (#32): every answer of the onboarding stays editable, on one page. "Save" sends
 * them all; the store is then read again with the new display (#48).
 */
export function PreferencesForm({ preferences, categories }: PreferencesFormProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => draftOf(preferences));
  const [saveState, setSaveState] = useState<SaveState>('idle');

  function change(next: Draft) {
    setDraft(next);
    setSaveState('idle');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveState('sending');
    const result = await apiSend('/me/preferences', {
      method: 'PUT',
      body: allAnswers(draft),
      dataSchema: preferencesSchema,
    });
    setSaveState(result.success ? 'saved' : 'failed');
    if (result.success) router.refresh();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-8">
      <div>
        <h1 id="preferences-title" className="mb-1 font-display text-island-title-sm font-medium">
          Your preferences
        </h1>
        <p className="text-island-ui text-island-ink-soft">
          Only what you tick here is used. Change it at any time.
        </p>
      </div>
      {ONBOARDING_STEPS.map((step) => (
        <section key={step} aria-labelledby={`step-${step}`} className="flex flex-col gap-4">
          <h2 id={`step-${step}`} className="font-display text-island-title-sm font-medium">
            {STEP_TITLES[step]}
          </h2>
          <OnboardingQuestions
            step={step}
            draft={draft}
            categories={categories}
            onChange={change}
          />
        </section>
      ))}
      {/* Always in the page, so the message is announced when it appears. */}
      <p role="status" className="text-island-ui font-medium">
        {saveState === 'saved' && 'Your preferences are saved.'}
      </p>
      {saveState === 'failed' && (
        <p
          role="alert"
          className="rounded-account-field border-2 border-danger-on-light bg-white px-4 py-3 text-island-ui font-medium text-danger-on-light"
        >
          Your preferences could not be saved. Check your connection and try again.
        </p>
      )}
      <button
        type="submit"
        disabled={saveState === 'sending'}
        className="flex h-12 cursor-pointer items-center justify-center self-end rounded-account-button border-b-4 border-account-button-edge bg-account-green px-6 font-display text-island-brand font-medium text-white disabled:cursor-wait"
      >
        {saveState === 'sending' ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
