import type { Metadata } from 'next';
import { Inter, Outfit } from 'next/font/google';
import { DisplayPreferences } from '@/features/preferences/display-preferences';
import './globals.css';
import { STORE_NAME } from '@/lib/store-name';

// Text font of the store (SPEC § 4, DECISIONS.md "Island home page").
const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

// Titles, buttons and labels.
const outfit = Outfit({
  variable: '--font-outfit',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
  description: 'The online store of the island',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    // suppressHydrationWarning: the display attributes are set on <html> before React (#48).
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {/* First stop of the keyboard: jumps over the header to the content. */}
        <a
          href="#main"
          className="sr-only z-50 min-h-target bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        {children}
        <DisplayPreferences />
      </body>
    </html>
  );
}
