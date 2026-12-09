'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CategoryNode } from '@/features/catalog/catalog.schemas';
import { apiSend } from '@/lib/api/browser';
import { draftOf, ONBOARDING_STEPS, STEP_TITLES, stepChange } from './onboarding-logic';
import { OnboardingQuestions } from './onboarding-questions';
import { preferencesSchema, type Preferences } from './preferences.schemas';

type OnboardingProps = {
  preferences: Preferences;
  categories: CategoryNode[];
  /** Where to go at the end: the page the villager came from, already checked. */
  next: string;
};

/**
 * The preferences onboarding (#32): one question per screen, "Skip" on each. "Continue" saves the
 * step's answers; the focus goes to the next question, so a screen reader reads it. At the end,
 * the page the villager came from, read again with the new display (#48).
 */
export function Onboarding({ preferences, categories, next }: OnboardingProps) {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState(() => draftOf(preferences));
  const [isSending, setIsSending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const step = ONBOARDING_STEPS[stepIndex];
  const isLast = stepIndex === ONBOARDING_STEPS.length - 1;

  useEffect(() => {
    if (stepIndex > 0) titleRef.current?.focus();
  }, [stepIndex]);

  async function finishStep(isSkipped: boolean) {
    const change = stepChange(step, draft, { isSkipped, isLast });
    if (change) {
      setIsSending(true);
      const result = await apiSend('/me/preferences', {
        method: 'PUT',
        body: change,
        dataSchema: preferencesSchema,
      });
      setIsSending(false);
      setHasFailed(!result.success);
      if (!result.success) return;
    }
    if (!isLast) {
      setStepIndex(stepIndex + 1);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void finishStep(false);
      }}
      className="flex flex-col gap-5"
    >
      <p className="text-island-label font-semibold text-island-ink-soft">
        Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
      </p>
      <h1
        ref={titleRef}
        id="preferences-title"
        tabIndex={-1}
        className="-mt-3 font-display text-island-title-sm font-medium focus-visible:outline-none"
      >
        {STEP_TITLES[step]}
      </h1>
      <OnboardingQuestions step={step} draft={draft} categories={categories} onChange={setDraft} />
      {hasFailed && (
        <p
          role="alert"
          className="rounded-account-field border-2 border-danger-on-light bg-white px-4 py-3 text-island-ui font-medium text-danger-on-light"
        >
          Your answers could not be saved. Check your connection and try again.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={isSending}
          onClick={() => void finishStep(true)}
          className="h-12 cursor-pointer rounded-account-button px-5 font-display text-island-lead font-medium underline underline-offset-4 disabled:cursor-wait"
        >
          Skip
        </button>
        <button
          type="submit"
          disabled={isSending}
          className="flex h-12 cursor-pointer items-center rounded-account-button border-b-4 border-account-button-edge bg-account-green px-6 font-display text-island-brand font-medium text-white disabled:cursor-wait"
        >
          {isSending ? 'Saving…' : isLast ? 'Finish' : 'Continue'}
        </button>
      </div>
    </form>
  );
}
