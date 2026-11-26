import type { Metadata } from 'next';
import { Atkinson_Hyperlegible } from 'next/font/google';
import './globals.css';

// A font designed for readers with low vision.
const atkinson = Atkinson_Hyperlegible({
  variable: '--font-atkinson',
  subsets: ['latin'],
  weight: ['400', '700'],
});

export const metadata: Metadata = {
  title: 'Flowshopper',
  description: 'The online grocery store of Nook island',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* First stop of the keyboard: jumps over the header to the content. */}
        <a
          href="#main"
          className="sr-only min-h-target bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16"
        >
          {children}
        </main>
      </body>
    </html>
  );
}
