import type { Metadata } from 'next';
import Link from 'next/link';
import { STORE_NAME } from '@/lib/store-name';

export const metadata: Metadata = { title: 'How it works' };

// The store in five steps, for a first visit: reached from the round menu of every page.
const STEPS = [
  {
    title: 'Walk around the island',
    text: 'Each house is a part of the store. Choose a house, or a place in the round menu at the top right, to go in and see its products. "Back to the island" brings you back.',
  },
  {
    title: 'Find a product',
    text: 'Open the round menu and type what you are looking for in "Search the store". On the results, you can leave out an allergen, choose a diet and sort the products.',
  },
  {
    title: 'Fill your cart',
    text: '"Add" puts a product in your cart; the round cart button shows how many you have. Without an account your cart stays in this browser, and it follows you when you log in.',
  },
  {
    title: 'Pay',
    text: 'In your cart, log in, then choose "Pay". You type your card on the payment service\'s own page, never in the store. Your order is confirmed once it is paid.',
  },
  {
    title: 'Make the store yours',
    text: 'With an account, tell the store your diet, your allergies and your favourite aisles: products with your allergens are never suggested. You can also ask for larger text, stronger contrast or larger buttons. Suggestions made for you, under "For you", come only if you say yes.',
  },
] as const;

// The five steps, then where to go next.
export default function GuidePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">How {STORE_NAME} works</h1>
      <p>Five steps, from the island to your order.</p>

      <ol className="flex flex-col gap-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            {/* The list already numbers the steps for a screen reader. */}
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-primary"
            >
              {index + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold">{step.title}</h2>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <p>
        Ready?{' '}
        <Link href="/" className="underline">
          Go to the island
        </Link>
        , or read{' '}
        <Link href="/privacy" className="underline">
          what the store keeps about you
        </Link>
        .
      </p>
    </>
  );
}
