import Link from 'next/link';
import type { ReactNode } from 'react';
import { ALLERGEN_LABELS, DIET_LABELS } from '@/features/preferences/preferences-logic';
import type { MyData } from './my-data.schemas';
import { BOX, CARD, CARD_TITLE } from './card';
import { CalendarIcon, FruitIcon, ParcelIcon } from './profile-icons';
import { figuresOf, formatDay, logbookOf } from './profile-logic';

type OverviewProps = { data: MyData; now: Date };

/**
 * The overview (SPEC § 8 ter): on the left the figures and the logbook, on the right the
 * residence stamp. The columns wrap one under the other on a phone, like the mockup.
 */
export function Overview({ data, now }: OverviewProps) {
  const figures = figuresOf(data, now);
  return (
    <div className="flex flex-wrap items-start gap-5.5">
      <div className="flex min-w-0 grow basis-130 flex-col gap-5.5">
        <section aria-labelledby="figures-title" className={`flex flex-col gap-4 p-5.5 ${CARD}`}>
          <h2 id="figures-title" className={CARD_TITLE}>
            Your island life
          </h2>
          <ul className="flex flex-wrap gap-2.5">
            <Figure icon={<CalendarIcon />} value={figures.days} label="days on the island" />
            <Figure icon={<ParcelIcon size={26} />} value={figures.orders} label="paid orders" />
            <Figure icon={<FruitIcon />} value={figures.items} label="items bought" />
          </ul>
        </section>

        <section aria-labelledby="log-title" className={`flex flex-col gap-3.5 p-5.5 ${CARD}`}>
          <h2 id="log-title" className={CARD_TITLE}>
            Logbook
          </h2>
          <ul className="flex flex-col gap-2.5">
            {logbookOf(data).map((entry) => (
              <li
                key={`${entry.kind}-${entry.date}`}
                className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 px-3.5 py-3 ${BOX}`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-account-medal">
                  {entry.kind === 'order' ? <ParcelIcon /> : <CalendarIcon size={22} />}
                </span>
                {/* Wide enough for its text: on a narrow screen the date goes under it. */}
                <div className="min-w-0 grow basis-48">
                  <p className="text-island-label font-bold">{entry.title}</p>
                  <p className="text-island-note text-island-ink-soft">{entry.text}</p>
                </div>
                <time
                  dateTime={entry.date}
                  className="ml-auto text-island-caption font-bold whitespace-nowrap text-island-ink-soft"
                >
                  {formatDay(entry.date)}
                </time>
              </li>
            ))}
          </ul>
          {data.orders.length > 0 && (
            <Link
              href="/account?tab=orders"
              className="flex min-h-island-target items-center self-start font-semibold text-account-green underline underline-offset-2"
            >
              See all your orders
            </Link>
          )}
        </section>
      </div>

      <section
        aria-labelledby="stamp-title"
        className={`flex min-w-0 grow basis-80 flex-col gap-1 p-5.5 ${CARD}`}
      >
        <h2 id="stamp-title" className={`mb-1 ${CARD_TITLE}`}>
          Residence stamp
        </h2>
        <dl className="text-island-label">
          <StampRow term="Arrived on the island">{formatDay(data.profile.createdAt)}</StampRow>
          <StampRow term="Diet">
            {data.preferences.diets.map((diet) => DIET_LABELS[diet]).join(', ') || 'None declared'}
          </StampRow>
          <StampRow term="Allergies">
            {data.preferences.allergens.map((allergen) => ALLERGEN_LABELS[allergen]).join(', ') ||
              'None declared'}
          </StampRow>
        </dl>
        <div className="mt-3.5 flex items-center gap-3.5 rounded-account-bubble border-2 border-account-mint-edge bg-account-mint p-3.5">
          {/* The kit's stamp, with the store's name still to choose. */}
          <div
            aria-hidden="true"
            className="flex size-14.5 shrink-0 -rotate-12 items-center justify-center rounded-full border-2 border-dashed border-account-green text-center text-[0.5rem] leading-tight font-extrabold tracking-wide text-account-green-deep"
          >
            [STORE
            <br />
            NAME]
          </div>
          <p className="text-island-note leading-normal font-semibold text-account-green-deep">
            “Thank you for bringing our island to life with us!” — Lilou, the island’s welcome host
          </p>
        </div>
      </section>
    </div>
  );
}

function Figure({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <li
      className={`flex grow basis-27.5 flex-col items-center gap-1 px-2 py-3.5 text-center ${BOX}`}
    >
      {icon}
      <span className="font-display text-island-brand font-medium">{value}</span>
      <span className="text-island-caption font-semibold text-island-ink-soft">{label}</span>
    </li>
  );
}

// One line of the stamp: what, then its value, separated by the kit's dashed line.
function StampRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b-2 border-dashed border-account-card-edge py-3">
      <dt className="text-island-ink-soft">{term}</dt>
      <dd className="text-right font-bold">{children}</dd>
    </div>
  );
}
