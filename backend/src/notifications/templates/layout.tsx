import { randomUUID } from 'crypto';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Body, Column, Head, Html, Preview, Row } from 'react-email';
import { KEEP_COLORS_CSS } from './keep-colors';
import { BODY_FONT, FONTS_URL } from './theme';

const WIDTH = 480;

/**
 * Outlook on Windows ignores max-width and falls back to Times when a web font is missing. React
 * can't write the comments that only Outlook reads, so `renderHtml` puts them in place of these.
 */
const OUTLOOK_OPEN = randomUUID();
const OUTLOOK_CLOSE = randomUUID();

export const renderHtml = (email: ReactElement): string =>
  `<!DOCTYPE html>${renderToStaticMarkup(email)}`
    // React asks browsers to load every picture early, which means nothing in an email.
    .replace(/<link rel="preload"[^>]*>/g, '')
    .replace(
      '</head>',
      '<!--[if mso]><style>*{font-family:Arial,sans-serif !important}</style><![endif]--></head>',
    )
    .replace(
      OUTLOOK_OPEN,
      `<!--[if mso]><table role="presentation" align="center" width="${WIDTH}"><tr><td><![endif]-->`,
    )
    .replace(OUTLOOK_CLOSE, '<!--[if mso]></td></tr></table><![endif]-->');

/** A full-width block. Its style sits on a table cell, where every email app respects it. */
export function Block({
  style,
  children,
}: {
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <Row>
      <Column style={style}>{children}</Column>
    </Row>
  );
}

export function EmailPage({
  scheme,
  page,
  ink,
  preview,
  children,
}: {
  scheme: 'light' | 'dark';
  page: string;
  ink: string;
  preview: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en" style={{ colorScheme: `${scheme} only` }}>
      <Head>
        <meta name="color-scheme" content={`${scheme} only`} />
        <meta name="supported-color-schemes" content={`${scheme} only`} />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <style>{`@import url('${FONTS_URL}');`}</style>
        {scheme === 'dark' && <style>{KEEP_COLORS_CSS}</style>}
      </Head>
      <Body
        className="body"
        style={{ margin: 0, padding: 0, backgroundColor: page }}
      >
        <Preview>{preview}</Preview>
        <Row
          className={scheme === 'dark' ? 'keep-page' : undefined}
          style={{ backgroundColor: page }}
        >
          <Column align="center" style={{ padding: '28px 12px 36px' }}>
            {OUTLOOK_OPEN}
            <Row style={{ width: '100%', maxWidth: WIDTH, margin: '0 auto' }}>
              <Column
                align="left"
                style={{
                  fontFamily: BODY_FONT,
                  fontSize: 16,
                  lineHeight: 1.45,
                  color: ink,
                }}
              >
                {children}
              </Column>
            </Row>
            {OUTLOOK_CLOSE}
          </Column>
        </Row>
      </Body>
    </Html>
  );
}
