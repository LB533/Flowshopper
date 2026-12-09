import Link from 'next/link';
import { MailIcon } from '@/features/auth/account-icons';
import { CalendarIcon, FoxAvatar, PencilIcon } from './profile-icons';
import type { MyData } from './my-data.schemas';
import { formatDay } from './profile-logic';
import { CARD } from './card';

/**
 * The villager's passport (SPEC § 8 ter): the green banner, the kit's fox, and what the site
 * server knows about them, the email and the day they arrived. The kit's tier, name, island,
 * lucky fruit, town, photo and codes wait for the server (DECISIONS.md "Profile page").
 */
export function Passport({ profile }: Pick<MyData, 'profile'>) {
  return (
    <section aria-labelledby="passport-title" className={`overflow-hidden ${CARD}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 account-passport px-5 pt-4 pb-16 text-white">
        <span className="inline-flex h-8.5 items-center rounded-full border-2 border-white/45 bg-white/15 px-3.5 text-island-caption font-semibold tracking-wider">
          ISLAND PASSPORT
        </span>
        <Link
          href="/account/preferences"
          className="inline-flex h-island-target items-center gap-2 rounded-account-button border-b-3 border-account-sun-edge bg-account-sun px-4.5 font-display text-island-ui font-semibold text-island-ink"
        >
          <PencilIcon />
          Your preferences
        </Link>
      </div>

      {/* Only the avatar rises onto the banner: the title stays on the cream, at 7:1. */}
      <div className="relative flex flex-wrap items-end gap-5 px-6 pb-6">
        <div className="-mt-12 flex size-28 shrink-0 items-center justify-center rounded-account-bubble border-4 border-account-medal-edge bg-account-medal shadow-account-medal">
          <FoxAvatar />
        </div>
        <div className="flex min-w-0 grow basis-65 flex-col gap-2 pb-1">
          <h1 id="passport-title" className="font-display text-island-title font-medium">
            Your passport
          </h1>
          <ul className="flex flex-wrap gap-2 text-island-label font-semibold">
            <li className="inline-flex min-h-7.5 max-w-full items-center gap-1.5 rounded-account-field border-2 border-account-card-edge bg-account-field px-3">
              <MailIcon />
              <span className="sr-only">Email: </span>
              {/* A long email wraps instead of widening the page. */}
              <span className="break-all">{profile.email ?? 'No email'}</span>
            </li>
            <li className="inline-flex min-h-7.5 items-center gap-1.5 rounded-account-field border-2 border-account-card-edge bg-account-field px-3">
              <CalendarIcon size={16} />
              On the island since {formatDay(profile.createdAt)}
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
