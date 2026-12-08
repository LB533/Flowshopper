// The drawings of the profile page, from the kit's mockup (SPEC § 8 ter, `profil.dc.html`). All
// decorative: the text next to each says what it is. The fox is the kit's original avatar.

/** The kit's original fox, the passport's avatar. */
export function FoxAvatar() {
  return (
    <svg aria-hidden="true" width="78" height="78" viewBox="0 0 80 80">
      <path d="M14 14 30 30 22 40Z" fill="#E8742E" />
      <path d="M66 14 50 30 58 40Z" fill="#E8742E" />
      <path d="M18 20 27 31 22 36Z" fill="#3B2F22" opacity=".25" />
      <path d="M62 20 53 31 58 36Z" fill="#3B2F22" opacity=".25" />
      <path
        d="M40 26c-16 0-26 10-26 22 0 6 8 14 26 22 18-8 26-16 26-22 0-12-10-22-26-22z"
        fill="#F08A3C"
      />
      <path
        d="M14 48c6 2 14 4 18 10l8 12-8-3c-10-4-16-10-18-19zM66 48c-6 2-14 4-18 10l-8 12 8-3c10-4 16-10 18-19z"
        fill="#FFF6EA"
      />
      <circle cx="30" cy="44" r="3.4" fill="#3B2F22" />
      <circle cx="50" cy="44" r="3.4" fill="#3B2F22" />
      <circle cx="31" cy="43" r="1" fill="#FFF" />
      <circle cx="51" cy="43" r="1" fill="#FFF" />
      <ellipse cx="40" cy="58" rx="4" ry="3" fill="#3B2F22" />
    </svg>
  );
}

/** A parcel: an order (the mockup's "Orders" and "Order shipped"). */
export function ParcelIcon({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <path d="M3 8 12 3l9 5v9l-9 5-9-5z" fill="#E9C9A3" />
      <path d="M3 8l9 5 9-5M12 13v9" stroke="#A67C52" strokeWidth="1.6" fill="none" />
    </svg>
  );
}

/** A calendar: the time on the island (the mockup's "Member since"). */
export function CalendarIcon({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <rect x="3" y="5" width="18" height="16" rx="3" fill="#F08A7A" />
      <rect x="3" y="5" width="18" height="5" rx="2" fill="#D9534F" />
      <path d="M8 3v4M16 3v4" stroke="#3B2F22" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** A fruit: the products bought (the mockup's "New at the market"). */
export function FruitIcon({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="13" r="8" fill="#F7931E" />
      <path d="M12 5c2-3 5-3 7-2-2 2-4 3-7 2z" fill="#5DB35A" />
    </svg>
  );
}

/** A pencil: the button towards the preferences. */
export function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 20h4L20 8l-4-4L4 16z" />
    </svg>
  );
}
