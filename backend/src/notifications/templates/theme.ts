import { Secrets } from '@src/common/secrets';
import type { CSSProperties } from 'react';

/** Receipts: a paper ticket on a pale page. */
export const PAPER = {
  page: '#e6ebe8',
  sheet: '#ffffff',
  ink: '#14201f',
  soft: '#5d6b69',
  line: '#b9c3c0',
};

/** Emails from Nimbus: the dashboard with the house lights down. */
export const NIGHT = {
  page: '#0d2b2f',
  text: '#e9f1ec',
  soft: '#a3c0bc',
  pass: '#f4b942',
  passInk: '#0d2b2f',
  passLine: '#a87d25',
};

/** Gmail and Outlook drop web fonts, so every stack ends in fonts that are always there. */
export const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@800&family=Instrument+Sans:wght@400;600&family=Limelight&display=swap';

export const BODY_FONT = "'Instrument Sans',Arial,Helvetica,sans-serif";
export const WORDMARK_FONT = 'Limelight,Georgia,serif';

export const heading = (
  size: number,
  lineHeight: CSSProperties['lineHeight'] = 1.1,
): CSSProperties => ({
  fontFamily: "'Bricolage Grotesque',Arial,Helvetica,sans-serif",
  fontWeight: 800,
  letterSpacing: '-0.02em',
  fontSize: size,
  lineHeight,
});

/** Pictures in emails live in the dashboard's `public/email`. */
export const imageUrl = (name: string): string =>
  `${Secrets.DASHBOARD_URL}/email/${name}.png`;
