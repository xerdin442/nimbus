import type { Metadata } from 'next';
import {
  Bricolage_Grotesque,
  Instrument_Sans,
  Limelight,
} from 'next/font/google';
import { Providers } from '@/components/providers';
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
  title: { default: 'Nimbus', template: '%s | Nimbus' },
  description: 'Run your cinema’s screens, showtimes and ticket sales.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${limelight.variable} ${bricolageGrotesque.variable} ${instrumentSans.variable}`}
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
