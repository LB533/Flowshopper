import Link from 'next/link';
import { TABS, type TabId } from './profile-logic';
import { CARD } from './card';

/**
 * The sections of the page (SPEC § 8 ter): links that write the tab in the address, so Back,
 * a reload and a shared link keep it, and they work without JavaScript. The kit's "Favourites"
 * waits for the server. Links, not ARIA tabs: each one loads its own content.
 */
export function ProfileTabs({ current }: { current: TabId }) {
  return (
    <nav aria-label="Your account" className={`rounded-account-button p-1.5 ${CARD}`}>
      <ul className="flex flex-wrap gap-1.5">
        {TABS.map((tab) => {
          const isCurrent = tab.id === current;
          return (
            <li key={tab.id} className="flex grow basis-37.5">
              <Link
                href={tab.id === 'overview' ? '/account' : `/account?tab=${tab.id}`}
                aria-current={isCurrent ? 'page' : undefined}
                className={`flex h-11.5 grow items-center justify-center rounded-account-field px-3 font-display text-island-ui font-semibold ${
                  isCurrent
                    ? 'bg-account-sun shadow-[inset_0_-3px_0_var(--account-sun-edge)]'
                    : 'hover:bg-account-field'
                }`}
              >
                {tab.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
