import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Your data' };

// What the store keeps about a villager, why and until when: the register of docs/PRIVACY.md § 1,
// in the store's words. Change both together.
const REGISTER = [
  {
    data: 'Your email and password',
    why: 'Logging you in. The password is kept scrambled, never readable.',
    until: 'You erase your data',
  },
  {
    data: 'What you declared: diet, allergies, favourite aisles',
    why: 'Hiding what you cannot eat, and showing your aisles first.',
    until: 'You change it, or erase your data',
  },
  {
    data: 'What would help you: larger text, stronger contrast, larger buttons',
    why: 'Adapting the store. Never sent to the suggestion system.',
    until: 'You change it, or erase your data',
  },
  {
    data: 'Your privacy choices, and when you made them',
    why: 'Proving what you chose.',
    until: 'You erase your data',
  },
  {
    data: 'Your cart',
    why: 'Keeping it between your visits.',
    until: 'You pay, or erase your data',
  },
  {
    data: 'Your orders',
    why: 'Selling, the accounts, and "Buy it again".',
    until: 'Kept for the accounts; your name is removed when you erase your data',
  },
  {
    data: 'Which store features you use (only if you said yes)',
    why: 'Improving the store. Counted, never sent to the suggestion system.',
    until: 'You erase your data',
  },
  {
    data: 'What you do in the store, sent to the suggestion system (only if you said yes)',
    why: 'Suggestions made for you.',
    until: 'You say no, or erase your data: the suggestion system is asked to forget you',
  },
] as const;

// The register, the villager's rights, and who else receives anything (#57).
export default function PrivacyPage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Your data</h1>
      <p>
        The store keeps only what it needs to sell to you, and what you chose to give. It never asks
        for your name, address or phone, and never guesses anything about you.
      </p>

      <section aria-labelledby="register-title" className="flex flex-col gap-3">
        <h2 id="register-title" className="text-2xl font-semibold">
          What the store keeps
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">What the store keeps, why, and until when</caption>
            <thead>
              <tr className="border-b-2 border-muted">
                <th scope="col" className="py-2 pr-4">
                  What
                </th>
                <th scope="col" className="py-2 pr-4">
                  Why
                </th>
                <th scope="col" className="py-2">
                  Until
                </th>
              </tr>
            </thead>
            <tbody>
              {REGISTER.map((row) => (
                <tr key={row.data} className="border-b border-muted align-top">
                  <th scope="row" className="py-2 pr-4 font-semibold">
                    {row.data}
                  </th>
                  <td className="py-2 pr-4">{row.why}</td>
                  <td className="py-2">{row.until}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="rights-title" className="flex flex-col gap-3">
        <h2 id="rights-title" className="text-2xl font-semibold">
          What you can do
        </h2>
        <ul className="list-disc pl-6">
          <li>
            See what the store holds about you, and change your preferences:{' '}
            <Link href="/account" className="underline">
              your account
            </Link>
            .
          </li>
          <li>
            Say yes or no to the suggestions made for you and to counting your use of the store, at
            any time: <q>Your privacy choices</q> in the{' '}
            <Link href="/account?tab=settings" className="underline">
              Settings of your account
            </Link>
            . Both are off until you say yes.
          </li>
          <li>
            Erase your data for good: <q>Erase your data</q>, in the same place.
          </li>
        </ul>
      </section>

      <section aria-labelledby="others-title" className="flex flex-col gap-3">
        <h2 id="others-title" className="text-2xl font-semibold">
          Who else receives anything
        </h2>
        <ul className="list-disc pl-6">
          <li>
            <strong>The payment service</strong> (Stripe, test mode): the names and prices of what
            you buy. You type your card on its own page; the store never sees it.
          </li>
          <li>
            <strong>The store&apos;s suggestion system</strong>, run by the store itself: only if
            you said yes to the suggestions made for you.
          </li>
        </ul>
        <p>No advertising, no outside analytics, no tracking cookie.</p>
      </section>
    </>
  );
}
