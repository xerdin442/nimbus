import { Children, Fragment, type CSSProperties, type ReactNode } from 'react';
import { Column, Img, Link, Row } from 'react-email';
import type { EmailBranding } from '@src/common/types';
import { Block, EmailPage } from './layout';
import { heading, imageUrl, PAPER } from './theme';

const SOCIAL_LABELS = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  twitter: 'Twitter',
  tiktok: 'TikTok',
} as const;

const ICON_SIZE = 28;

const socialLinks = (branding?: EmailBranding | null) =>
  (Object.keys(SOCIAL_LABELS) as (keyof typeof SOCIAL_LABELS)[]).flatMap(
    (key) => {
      const url = branding?.socials[key];
      return url ? [{ key, label: SOCIAL_LABELS[key], url }] : [];
    },
  );

export const receiptTextFooter = (
  orgName: string,
  branding?: EmailBranding | null,
): string =>
  [
    `\n\n${orgName}`,
    ...socialLinks(branding).map(({ label, url }) => `${label}: ${url}`),
  ].join('\n');

/** An email from a cinema to its customer. */
export function CinemaEmail({
  orgName,
  branding,
  title,
  intro,
  children,
}: {
  orgName: string;
  branding?: EmailBranding | null;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  const links = socialLinks(branding);

  return (
    <EmailPage scheme="light" page={PAPER.page} ink={PAPER.ink} preview={intro}>
      {branding?.headerImageUrl && (
        <Block style={{ paddingBottom: 18 }}>
          <Img
            src={branding.headerImageUrl}
            alt=""
            width="100%"
            style={{ width: '100%', maxHeight: 240, borderRadius: 12 }}
          />
        </Block>
      )}
      <Block style={{ padding: '0 4px', ...heading(19, 1.4) }}>
        {branding?.logoUrl ? (
          <Img
            src={branding.logoUrl}
            alt={orgName}
            style={{ maxWidth: 160, maxHeight: 48 }}
          />
        ) : (
          orgName
        )}
      </Block>
      <Block style={{ padding: '22px 4px 0', ...heading(30) }}>{title}</Block>
      <Block style={{ padding: '10px 4px 20px' }}>{intro}</Block>
      {children}
      <Row style={{ marginTop: 22 }}>
        <Column
          style={{
            padding: '0 12px 0 4px',
            fontSize: 14,
            color: PAPER.soft,
          }}
        >
          {orgName}
        </Column>
        {links.map(({ key, label, url }) => (
          <Column
            key={key}
            align="right"
            style={{ width: ICON_SIZE + 10, paddingRight: 4 }}
          >
            <Link href={url}>
              <Img
                src={imageUrl(key)}
                alt={label}
                width={ICON_SIZE}
                height={ICON_SIZE}
              />
            </Link>
          </Column>
        ))}
      </Row>
    </EmailPage>
  );
}

function Notch({ side }: { side: 'left' | 'right' }) {
  return (
    <Column style={{ width: 12 }}>
      <div
        style={{
          width: 12,
          height: 24,
          backgroundColor: PAPER.page,
          borderRadius: side === 'left' ? '0 12px 12px 0' : '12px 0 0 12px',
          // Outlook on Windows can't round it, and a square bite looks like a mistake.
          ...({ msoHide: 'all' } as CSSProperties),
        }}
      />
    </Column>
  );
}

function Perforation() {
  return (
    <Row>
      <Notch side="left" />
      <Column style={{ padding: '0 6px' }}>
        <div
          style={{
            borderTop: `2px dashed ${PAPER.line}`,
            fontSize: 0,
            lineHeight: 0,
          }}
        >
          {'\u00a0'}
        </div>
      </Column>
      <Notch side="right" />
    </Row>
  );
}

/** A sheet of paper that tears between its parts. */
export function Receipt({ children }: { children: ReactNode }) {
  return (
    <Row
      style={{
        backgroundColor: PAPER.sheet,
        borderRadius: 12,
        borderCollapse: 'separate',
      }}
    >
      <Column>
        {Children.toArray(children).map((part, index) => (
          <Fragment key={index}>
            {index > 0 && <Perforation />}
            <Block
              style={{
                padding: `${index === 0 ? 28 : 12}px 28px ${index === Children.count(children) - 1 ? 24 : 14}px`,
              }}
            >
              {part}
            </Block>
          </Fragment>
        ))}
      </Column>
    </Row>
  );
}

export function Lines({
  lines,
  total,
}: {
  lines: [label: string, value: string][];
  total?: string;
}) {
  return (
    <>
      {lines.map(([label, value]) => (
        <Row key={label} style={{ fontSize: 15 }}>
          <Column style={{ padding: '5px 12px 5px 0', color: PAPER.soft }}>
            {label}
          </Column>
          <Column align="right" style={{ padding: '5px 0', color: PAPER.ink }}>
            {value}
          </Column>
        </Row>
      ))}
      {total && (
        <Row>
          <Column style={{ padding: '5px 0', fontSize: 15, fontWeight: 600 }}>
            Total
          </Column>
          <Column align="right" style={{ padding: '5px 0', ...heading(24) }}>
            {total}
          </Column>
        </Row>
      )}
    </>
  );
}
