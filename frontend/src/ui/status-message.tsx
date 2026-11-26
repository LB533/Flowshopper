import type { ReactNode } from 'react';

type StatusMessageProps = {
  children: ReactNode;
  tone?: 'neutral' | 'danger';
};

/** A message that screen readers announce when it appears or changes (loading, result, error). */
export function StatusMessage({ children, tone = 'neutral' }: StatusMessageProps) {
  return (
    <p role="status" className={tone === 'danger' ? 'text-danger' : 'text-muted'}>
      {children}
    </p>
  );
}
