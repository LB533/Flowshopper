import type { ReactNode } from 'react';

type StatusMessageProps = {
  children: ReactNode;
  tone?: 'neutral' | 'danger';
  /**
   * "theme": the colours of the theme, light or dark. "light": on a surface that stays light in
   * dark mode (the glass panels of the island), so the text keeps its contrast there.
   */
  surface?: 'theme' | 'light';
};

const COLORS = {
  theme: { neutral: 'text-muted', danger: 'text-danger' },
  light: { neutral: 'text-muted-on-light', danger: 'text-danger-on-light' },
} as const;

/** A message that screen readers announce when it appears or changes (loading, result, error). */
export function StatusMessage({
  children,
  tone = 'neutral',
  surface = 'theme',
}: StatusMessageProps) {
  return (
    <p role="status" className={COLORS[surface][tone]}>
      {children}
    </p>
  );
}
