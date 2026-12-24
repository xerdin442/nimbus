import type { Metadata } from 'next';
import { Anybody, Instrument_Sans } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const anybody = Anybody({
  variable: '--font-anybody',
  subsets: ['latin'],
  axes: ['wdth'],
});

const instrumentSans = Instrument_Sans({
  variable: '--font-instrument-sans',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: { default: 'Nimbus', template: '%s | Nimbus' },
  description: 'Run your cinema’s screens, showtimes and ticket sales.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${anybody.variable} ${instrumentSans.variable}`}
      // Signed-in pages change it to the chosen mode.
      data-mode="live"
      suppressHydrationWarning
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
