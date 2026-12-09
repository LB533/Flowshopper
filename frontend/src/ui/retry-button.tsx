'use client';

import { useRouter } from 'next/navigation';

type RetryButtonProps = {
  /** Classes of the button, to match the page it is on. */
  className?: string;
};

/**
 * "Try again" after a read that failed (CODING.md § 8): reads the Server Components of the page
 * again, without reloading the page nor losing what the customer did on it.
 */
export function RetryButton({ className }: RetryButtonProps) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className={`min-h-target min-w-target cursor-pointer ${className ?? ''}`}
    >
      Try again
    </button>
  );
}
