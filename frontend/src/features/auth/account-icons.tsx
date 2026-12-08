// Icons and drawings of the login and sign-up pages, from the kit's mockups (SPEC § 8 bis). All
// decorative (aria-hidden): the text next to them says the same thing.

const LINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  'aria-hidden': true,
} as const;

/** Envelope: the email field. */
export function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...LINE}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

/** Key: the password field. */
export function KeyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...LINE}>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M17 6l3 3M15 8l2 2" />
    </svg>
  );
}

/** Shield with a tick: the confirmation of the password. */
export function ShieldIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...LINE}>
      <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

/** Eye: the button that shows the password. */
export function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...LINE}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/** Passport: the "Log in" tab. */
export function PassportIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" {...LINE} strokeWidth={2}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <circle cx="15" cy="12" r="1" fill="currentColor" />
    </svg>
  );
}

/** Plane: the "Sign up" tab and the login button. */
export function PlaneIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...LINE} strokeLinejoin="round">
      <path d="M5 12l3-1 9-6 3 1-6 5 5 1 2-2 1 1-2 4H6z" />
    </svg>
  );
}

/** Two sparkles: the sign-up button. */
export function SparklesIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...LINE} strokeLinejoin="round">
      <path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z" />
      <path d="M19 15c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3Z" />
    </svg>
  );
}

/** Yellow leaf of the brand pill. */
export function LeafIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2C6 5 3 10 4.5 16c1 3.5 4 6 7.5 6 0-6 1-12 0-20Z" fill="#F7D64A" />
      <path d="M12 2c6 3 9 8 7.5 14-1 3.5-4 6-7.5 6" fill="#E9C232" />
    </svg>
  );
}

/** Medallion drawing of the login page: an island with a palm tree. */
export function IslandDrawing() {
  return (
    <svg width="62" height="62" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="50" rx="26" ry="8" fill="#5FC3E4" />
      <ellipse cx="32" cy="47" rx="18" ry="6" fill="#F2D28C" />
      <path
        d="M31 46c1-9 2-17 6-24"
        stroke="#8A5A36"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M37 22c-6-6-14-5-18-1 6-1 11 0 15 4zM37 22c2-7 9-11 15-9-5 1-9 4-11 9zM37 22c7-2 14 1 16 7-5-3-10-4-14-4zM37 22c-3 6-9 9-15 9 4-3 8-7 12-11z"
        fill="#4CAF50"
      />
      <circle cx="36" cy="25" r="2.2" fill="#8A5A36" />
    </svg>
  );
}

/** Medallion drawing of the sign-up page: a tent. */
export function TentDrawing() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="52" rx="26" ry="5" fill="#C9B07A" opacity=".5" />
      <path d="M8 50 32 14l24 36z" fill="#F08A3C" />
      <path d="M32 14 44 50H56z" fill="#D2691E" />
      <path d="M32 22 25 50h14z" fill="#7A3E12" />
      <path d="M32 14v-4" stroke="#8A5A36" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M32 10l6 2-6 2z" fill="#F7C92F" />
    </svg>
  );
}
