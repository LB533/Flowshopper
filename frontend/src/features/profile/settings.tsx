import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Preferences } from '@/features/preferences/preferences.schemas';
import {
  ALLERGEN_LABELS,
  declaredNeeds,
  DIET_LABELS,
  NEEDS,
} from '@/features/preferences/preferences-logic';
import { CARD, CARD_TITLE } from './card';
import { EraseMyData } from './erase-my-data';
import type { Consents } from './my-data.schemas';
import { PrivacyChoices } from './privacy-choices';

type SettingsProps = { preferences: Preferences; consents: Consents };

/**
 * "Settings": what the villager declared (#32, #48), with the way to the preferences page, which
 * changes them; the privacy choices (#31); erasing the data (#43).
 */
export function Settings({ preferences, consents }: SettingsProps) {
  return (
    <>
      <DeclaredPreferences preferences={preferences} />
      <PrivacyChoices consents={consents} />
      <EraseMyData />
    </>
  );
}

// Only a summary here: one page edits them.
function DeclaredPreferences({ preferences }: { preferences: Preferences }) {
  const needs = declaredNeeds(preferences).map((need) => NEEDS[need].label);
  return (
    <section aria-labelledby="settings-title" className={`flex flex-col gap-3.5 p-5.5 ${CARD}`}>
      <h2 id="settings-title" className={CARD_TITLE}>
        Your preferences
      </h2>
      <dl className="text-island-label">
        <Row term="Diet">
          {preferences.diets.map((diet) => DIET_LABELS[diet]).join(', ') || 'None declared'}
        </Row>
        <Row term="Allergies">
          {preferences.allergens.map((allergen) => ALLERGEN_LABELS[allergen]).join(', ') ||
            'None declared'}
        </Row>
        <Row term="Favourite aisles">
          {preferences.favoriteCategoryIds.length > 0
            ? `${preferences.favoriteCategoryIds.length} chosen`
            : 'None chosen'}
        </Row>
        <Row term="What would help you">{needs.join(', ') || 'Nothing declared'}</Row>
      </dl>
      <Link
        href="/account/preferences"
        className="flex h-island-target items-center self-start rounded-account-button border-b-3 border-account-button-edge bg-account-green px-4.5 font-display text-island-ui font-semibold text-white"
      >
        Change your preferences
      </Link>
    </section>
  );
}

// One line: what, then the villager's answer.
function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b-2 border-dashed border-account-card-edge py-3">
      <dt className="text-island-ink-soft">{term}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}
