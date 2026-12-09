// Layout of the login and sign-up pages (SPEC § 8 bis): their own playful style, a sky with mint
// leaves, round clouds and two green hills, and the card in the middle. No store bar: the card's
// brand pill leads back to the island. The decorations are hidden from screen readers.
export default function AccountLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="relative flex min-h-dvh justify-center overflow-hidden bg-account-sky px-3 pt-4 pb-30 sm:px-6 sm:pt-16">
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        <defs>
          <pattern id="account-leaves" width="108" height="108" patternUnits="userSpaceOnUse">
            <g transform="translate(20 14) scale(1.1)">
              <path
                d="M12 2C6 5 3 10 4.5 16c1 3.5 4 6 7.5 6 0-6 1-12 0-20Z"
                className="fill-account-leaf"
              />
              <path d="M12 2c6 3 9 8 7.5 14-1 3.5-4 6-7.5 6" className="fill-account-leaf-shade" />
            </g>
            <g transform="translate(74 68) scale(1.1)">
              <path
                d="M12 2C6 5 3 10 4.5 16c1 3.5 4 6 7.5 6 0-6 1-12 0-20Z"
                className="fill-account-leaf"
              />
              <path d="M12 2c6 3 9 8 7.5 14-1 3.5-4 6-7.5 6" className="fill-account-leaf-shade" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#account-leaves)" opacity=".75" />
      </svg>

      {/* Two clouds of two round puffs each, left and right. */}
      <div aria-hidden="true">
        <span className="absolute top-29 left-[6%] size-14 rounded-full bg-white" />
        <span className="absolute top-33 left-[calc(6%+4.3rem)] size-11.5 rounded-full bg-white" />
        <span className="absolute top-18 right-[5%] size-17 rounded-full bg-white" />
        <span className="absolute top-24 right-[calc(5%-3.3rem)] size-12.5 rounded-full bg-white" />
      </div>

      <svg
        aria-hidden="true"
        viewBox="0 0 1440 90"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-20 w-full"
      >
        <path
          d="M0 40 C 300 10, 600 10, 900 25 C 1150 38, 1300 20, 1440 30 V90 H0 Z"
          className="fill-account-hill"
        />
        <path
          d="M0 60 C 350 35, 700 30, 1000 45 C 1200 55, 1350 40, 1440 48 V90 H0 Z"
          className="fill-account-hill-front"
        />
      </svg>

      <main id="main" tabIndex={-1} className="relative flex w-full justify-center">
        {children}
      </main>
    </div>
  );
}
