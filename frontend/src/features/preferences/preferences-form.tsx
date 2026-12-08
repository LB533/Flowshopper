'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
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

const PRIMARY_BUTTON =
  'flex h-12 cursor-pointer items-center justify-center rounded-account-button border-b-4 border-account-button-edge bg-account-green px-6 font-display text-island-brand font-medium text-white disabled:cursor-wait';

/**
 * The profile (#32): every answer of the onboarding stays editable, on one page, or one question
 * per screen for a villager who asked for it (#48). "Save" sends them all; the store is then read
 * again with the new display.
 */
export function PreferencesForm({ preferences, categories }: PreferencesFormProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => draftOf(preferences));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // "One question per screen" (#48): the saved choice, not the box being ticked.
  const isStepByStep = preferences.stepByStep;
  const [stepIndex, setStepIndex] = useState(0);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const hasMovedRef = useRef(false);
  const shownSteps = isStepByStep ? [ONBOARDING_STEPS[stepIndex]] : ONBOARDING_STEPS;
  const isLastShown = !isStepByStep || stepIndex === ONBOARDING_STEPS.length - 1;

  // A new question: the focus goes to it, so a screen reader reads it (not on the first one).
  useEffect(() => {
    if (hasMovedRef.current) stepTitleRef.current?.focus();
  }, [stepIndex]);

  function moveTo(index: number) {
    hasMovedRef.current = true;
    setStepIndex(index);
  }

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
      {isStepByStep && (
        <p className="-mb-5 text-island-label font-semibold text-island-ink-soft">
          Question {stepIndex + 1} of {ONBOARDING_STEPS.length}
        </p>
      )}
      {shownSteps.map((step) => (
        <section key={step} aria-labelledby={`step-${step}`} className="flex flex-col gap-4">
          <h2
            ref={isStepByStep ? stepTitleRef : undefined}
            id={`step-${step}`}
            tabIndex={-1}
            className="font-display text-island-title-sm font-medium focus-visible:outline-none"
          >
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
      <div className="flex flex-wrap items-center justify-end gap-3">
        {isStepByStep && stepIndex > 0 && (
          <button
            type="button"
            onClick={() => moveTo(stepIndex - 1)}
            className="h-12 cursor-pointer rounded-account-button px-5 font-display text-island-lead font-medium underline underline-offset-4"
          >
            Back
          </button>
        )}
        {isLastShown ? (
          <button type="submit" disabled={saveState === 'sending'} className={PRIMARY_BUTTON}>
            {saveState === 'sending' ? 'Saving…' : 'Save'}
          </button>
        ) : (
          <button type="button" onClick={() => moveTo(stepIndex + 1)} className={PRIMARY_BUTTON}>
            Next
          </button>
        )}
      </div>
    </form>
  );
}
