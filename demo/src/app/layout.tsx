import type { Metadata } from 'next';
import {
  Bricolage_Grotesque,
  Instrument_Sans,
  Limelight,
} from 'next/font/google';
import { connection } from 'next/server';
import { Footer } from '@/components/footer';
import { Providers } from '@/components/providers';
import { isTestMode } from '@/lib/nimbus';
import { CINEMA_NAME, IS_MOCK } from '@/lib/site';
import './globals.css';

// Only for the Nimbus name.
const limelight = Limelight({
  variable: '--font-limelight',
  subsets: ['latin'],
  weight: '400',
});

const bricolageGrotesque = Bricolage_Grotesque({
  variable: '--font-bricolage-grotesque',
  subsets: ['latin'],
  axes: ['opsz'],
});

const instrumentSans = Instrument_Sans({
  variable: '--font-instrument-sans',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: { default: CINEMA_NAME, template: `%s | ${CINEMA_NAME}` },
  description: `See what’s showing at ${CINEMA_NAME} and book your seats.`,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // The keys are read when the site runs, not when it is built.
  if (!IS_MOCK) await connection();

  return (
    <html
      lang="en"
      className={`${limelight.variable} ${bricolageGrotesque.variable} ${instrumentSans.variable}`}
    >
      <body className="flex flex-col">
        {isTestMode() && (
          <p className="bg-night px-4 py-2 text-center text-sm">
            {IS_MOCK
              ? 'Test mode. Book anything you like, no money moves.'
              : 'Test mode. Pay with a test card, no real money moves.'}
          </p>
        )}
        <Providers>{children}</Providers>
        <Footer />
      </body>
    </html>
  );
}
