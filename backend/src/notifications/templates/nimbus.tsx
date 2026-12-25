import { Button, Column, Img, Row } from 'react-email';
import type { RenderedEmail } from '@src/common/types';
import { DarkText, LightText } from './keep-colors';
import { Block, EmailPage, renderHtml } from './layout';
import { BODY_FONT, heading, imageUrl, NIGHT, WORDMARK_FONT } from './theme';

interface NimbusEmail {
  subject: string;
  title: string;
  intro: string;
  /** The yellow pass: one big thing, what it's about, and a number on the stub. */
  pass?: {
    label?: string;
    value: string;
    /** Finishes the sentence the value starts. */
    ending?: string;
    note?: string;
    stub?: { value: string; label: string };
  };
  action?: { label: string; url: string };
  footnote: string;
}

const LOGO_WIDTH = 110;

/**
 * Line heights are even pixels. The layers in `keep-colors` show hairlines at their edges when a
 * line, or half the height it's centred in, ends partway through one.
 */
const evenLines = (size: number): string =>
  `${Math.round((size * 1.1) / 2) * 2}px`;
const headline = (size: number) => heading(size, evenLines(size));
const TEXT = { fontSize: 16, lineHeight: '24px' };
const SMALL_TEXT = { fontSize: 14, lineHeight: '20px' };

function Pass({
  label,
  value,
  ending,
  note,
  stub,
}: NonNullable<NimbusEmail['pass']>) {
  const line = { fontSize: 15, lineHeight: '22px', color: NIGHT.passInk };

  return (
    <Row
      className="keep-pass"
      style={{
        backgroundColor: NIGHT.pass,
        borderRadius: 12,
        borderCollapse: 'separate',
      }}
    >
      <Column style={{ padding: '26px 24px', color: NIGHT.passInk }}>
        {label && (
          <Block style={{ ...line, fontWeight: 600 }}>
            <DarkText>{label}</DarkText>
          </Block>
        )}
        <Block
          style={{
            ...headline(value.length > 10 ? 30 : 42),
            color: NIGHT.passInk,
          }}
        >
          <DarkText>
            {' '}
            {value}{' '}
            {ending && (
              <span
                style={{
                  fontFamily: BODY_FONT,
                  // Wraps below the value as one piece on phones.
                  display: 'inline-block',
                  fontSize: 18,
                  lineHeight: '26px',
                  fontWeight: 600,
                  letterSpacing: 'normal',
                }}
              >
                {ending}
              </span>
            )}
          </DarkText>{' '}
        </Block>
        {note && (
          <Block style={{ ...line, paddingTop: 8 }}>
            <DarkText>{note}</DarkText>
          </Block>
        )}
      </Column>
      {stub && (
        <>
          <Column style={{ width: 2, padding: '14px 0' }}>
            <div
              style={{
                height: 120,
                borderLeft: `2px dashed ${NIGHT.passLine}`,
                fontSize: 0,
              }}
            >
              {'\u00a0'}
            </div>
          </Column>
          <Column
            align="center"
            style={{ width: 104, padding: '20px 14px', color: NIGHT.passInk }}
          >
            <Block
              style={{
                ...headline(stub.value.length > 2 ? 28 : 44),
                color: NIGHT.passInk,
                textAlign: 'center',
              }}
            >
              <DarkText>{stub.value}</DarkText>
            </Block>
            <Block
              style={{
                ...SMALL_TEXT,
                fontWeight: 600,
                color: NIGHT.passInk,
                textAlign: 'center',
              }}
            >
              <DarkText>{stub.label}</DarkText>
            </Block>
          </Column>
        </>
      )}
    </Row>
  );
}

const html = ({ title, intro, pass, action, footnote }: NimbusEmail) => (
  <>
    <Block
      style={{
        padding: '0 4px 22px',
        fontFamily: WORDMARK_FONT,
        fontSize: 26,
        color: NIGHT.text,
      }}
    >
      <Img
        src={imageUrl('nimbus')}
        alt="Nimbus"
        width={LOGO_WIDTH}
        height={32}
        style={{ font: 'inherit', color: 'inherit' }}
      />
    </Block>
    <Block style={{ padding: '0 4px', ...headline(30), color: NIGHT.text }}>
      <LightText>{title}</LightText>
    </Block>
    <Block style={{ padding: '10px 4px 22px', ...TEXT, color: NIGHT.text }}>
      <LightText>{intro}</LightText>
    </Block>
    {pass && <Pass {...pass} />}
    {action && (
      <Block style={{ paddingTop: pass ? 24 : 0 }}>
        <Button
          className="keep-pass"
          href={action.url}
          style={{
            backgroundColor: NIGHT.pass,
            color: NIGHT.passInk,
            borderRadius: 8,
            padding: '14px 26px',
            fontFamily: BODY_FONT,
            ...TEXT,
            fontWeight: 600,
          }}
        >
          <DarkText>{action.label}</DarkText>
        </Button>
      </Block>
    )}
    <Block style={{ padding: '22px 4px 0', ...SMALL_TEXT, color: NIGHT.soft }}>
      <LightText isSoft>{footnote}</LightText>
    </Block>
  </>
);

/** For emails to `organizations.notification_email`. */
export const notificationsFootnote = (orgName: string): string =>
  `Sent to the address ${orgName} uses for notifications.`;

/** An email from Nimbus to the people who run a cinema. */
export const nimbusEmail = (email: NimbusEmail): RenderedEmail => {
  const { subject, title, intro, pass, action, footnote } = email;
  const passText =
    pass &&
    [
      [pass.label, [pass.value, pass.ending].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(': '),
      pass.note,
      pass.stub && `${pass.stub.value} ${pass.stub.label}`,
    ]
      .filter(Boolean)
      .join('\n');

  return {
    subject,
    html: renderHtml(
      <EmailPage
        scheme="dark"
        page={NIGHT.page}
        ink={NIGHT.text}
        preview={intro}
      >
        {html(email)}
      </EmailPage>,
    ),
    text: [
      title,
      intro,
      passText,
      action && `${action.label}: ${action.url}`,
      footnote,
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
};
