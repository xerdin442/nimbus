import { Column, Img, Row } from 'react-email';
import type { RefundReason, SeatType } from '@src/db/schema/types';
import type { EmailBranding, RenderedEmail } from '@src/common/types';
import { pluralize } from '@src/common/util';
import { formatDay, formatMoney, formatShowtime } from './format';
import { Block, renderHtml } from './layout';
import { CinemaEmail, Lines, Receipt, receiptTextFooter } from './receipt';
import { heading, PAPER } from './theme';

interface Seat {
  rowLabel: string;
  number: number;
}

export interface EmailTicket extends Seat {
  code: string;
  type: SeatType;
  price: number;
  qrUrl: string;
}

/** `price` is for one. */
export interface EmailSnack {
  name: string;
  price: number;
  quantity: number;
}

export interface ReservationEmailInput {
  orgName: string;
  code: string;
  livemode: boolean;
  channel: 'api' | 'box_office';
  customerName: string | null;
  movieTitle: string;
  screenName: string;
  locationName: string;
  startsAt: Date;
  timezone: string;
  confirmedAt: Date | null;
  seats: Seat[];
  tickets: EmailTicket[];
  snacks: EmailSnack[];
  total: number;
  currency: string;
  refund?: { amount: number; currency: string; reason: RefundReason } | null;
  branding?: EmailBranding | null;
}

const QR_SIZE = 144;

const SNACKS_NOTE =
  'Give your reservation code at the counter to collect them.';

const SEAT_NAMES: Record<SeatType, string> = {
  standard: 'Standard',
  vip: 'VIP',
  couple: 'Couple',
  wheelchair: 'Wheelchair',
};

const seatLabel = ({ rowLabel, number }: Seat) => `${rowLabel}${number}`;

const greet = (name: string | null, sentence: string): string =>
  name
    ? `Hi ${name}, ${sentence}`
    : sentence[0].toUpperCase() + sentence.slice(1);

const refundIntro = (reason: RefundReason): string =>
  ({
    requested: 'we’ve refunded your reservation in full.',
    showtime_cancelled:
      'the showtime was cancelled, so we’ve refunded your reservation in full.',
    payment_conflict:
      'your seats were no longer available, so we’ve refunded your payment in full.',
    duplicate_payment:
      'you were charged twice, so we’ve refunded the extra payment.',
  })[reason];

const snacksTotal = (snacks: EmailSnack[]) =>
  snacks.reduce((sum, { price, quantity }) => sum + price * quantity, 0);

const snackLines = ({
  snacks,
  currency,
}: ReservationEmailInput): [string, string][] =>
  snacks.map(({ name, price, quantity }) => [
    `${quantity} × ${name}`,
    formatMoney(price * quantity, currency),
  ]);

/** Prices can change after a sale. Lines that don't add up to what was paid are left out. */
const seatPricesOf = ({ tickets, snacks, total }: ReservationEmailInput) =>
  tickets.reduce((sum, { price }) => sum + price, 0) + snacksTotal(snacks) ===
  total;

const seatLines = (input: ReservationEmailInput): [string, string][] => {
  if (!seatPricesOf(input)) return [];
  const types = [...new Set(input.tickets.map(({ type }) => type))];
  return types.map((type) => {
    const ofType = input.tickets.filter((ticket) => ticket.type === type);
    const sum = ofType.reduce((total, { price }) => total + price, 0);
    return [
      `${ofType.length} ${SEAT_NAMES[type]} ${pluralize('seat', ofType.length)}`,
      formatMoney(sum, input.currency),
    ];
  });
};

function Showing({
  input,
  size = 34,
}: {
  input: ReservationEmailInput;
  size?: number;
}) {
  return (
    <>
      <Block style={heading(size, 1.05)}>{input.movieTitle}</Block>
      <Block style={{ paddingTop: size > 30 ? 14 : 8 }}>
        <span style={{ fontWeight: 600 }}>
          {formatShowtime(input.startsAt, input.timezone)}
        </span>
        <br />
        {input.screenName}, {input.locationName}
      </Block>
    </>
  );
}

const showingText = (input: ReservationEmailInput) =>
  `${input.movieTitle}\n${formatShowtime(input.startsAt, input.timezone)}\n${input.screenName}, ${input.locationName}`;

const summaryLines = (input: ReservationEmailInput): [string, string][] => [
  [
    pluralize('Seat', input.seats.length),
    input.seats.map(seatLabel).join(', '),
  ],
  ['Reservation', input.code],
];

const linesText = (lines: [string, string][]) =>
  lines.map(([label, value]) => `${label}: ${value}`).join('\n');

const text = (input: ReservationEmailInput, parts: string[]) =>
  parts.join('\n\n') + receiptTextFooter(input.orgName, input.branding);

export const confirmationEmail = (
  input: ReservationEmailInput,
): RenderedEmail => {
  const { tickets, currency } = input;
  const title = input.customerName
    ? `You’re booked, ${input.customerName}.`
    : 'You’re booked.';
  const intro =
    tickets.length === 1
      ? 'Show the QR code at the door. If it won’t scan, staff can type in the ticket code beside it.'
      : 'Show each QR code at the door. If one won’t scan, staff can type in the ticket code beside it.';
  const isPriced = seatPricesOf(input);
  const describe = ({ type, price }: EmailTicket) =>
    isPriced
      ? `${SEAT_NAMES[type]}, ${formatMoney(price, currency)}`
      : SEAT_NAMES[type];
  const testNote = input.livemode
    ? null
    : `Test ${pluralize('ticket', tickets.length)}, not valid at the door`;
  const lines: [string, string][] = [
    ...seatLines(input),
    ...(input.confirmedAt
      ? [
          [
            input.channel === 'api' ? 'Paid online' : 'Paid at the box office',
            formatDay(input.confirmedAt, input.timezone),
          ] as [string, string],
        ]
      : []),
    ['Reservation', input.code],
  ];
  const total = formatMoney(input.total, currency);
  const snacks = snackLines(input);

  return {
    subject: `${input.orgName}: Your tickets for ${input.movieTitle}`,
    html: renderHtml(
      <CinemaEmail
        orgName={input.orgName}
        branding={input.branding}
        title={title}
        intro={intro}
      >
        <Receipt>
          <>
            {testNote && (
              <Block
                style={{ paddingBottom: 8, fontSize: 15, fontWeight: 600 }}
              >
                {testNote}
              </Block>
            )}
            <Showing input={input} />
          </>
          {tickets.map((ticket) => (
            <Row key={ticket.code}>
              <Column style={{ verticalAlign: 'middle' }}>
                <Block style={heading(60, 1)}>{seatLabel(ticket)}</Block>
                <Block style={{ paddingTop: 8, fontSize: 15 }}>
                  {describe(ticket)}
                  <br />
                  <span style={{ color: PAPER.soft }}>
                    Ticket {ticket.code}
                  </span>
                </Block>
              </Column>
              <Column
                align="right"
                style={{ width: QR_SIZE, verticalAlign: 'middle' }}
              >
                <Img
                  src={ticket.qrUrl}
                  width={QR_SIZE}
                  height={QR_SIZE}
                  alt={`QR code for seat ${seatLabel(ticket)}`}
                />
              </Column>
            </Row>
          ))}
          {snacks.length > 0 && (
            <>
              <Block style={heading(24)}>Snacks</Block>
              <Block style={{ paddingTop: 8, paddingBottom: 12, fontSize: 15 }}>
                {SNACKS_NOTE}
              </Block>
              <Lines lines={snacks} />
            </>
          )}
          <Lines lines={lines} total={total} />
        </Receipt>
      </CinemaEmail>,
    ),
    text: text(input, [
      title,
      intro,
      ...(testNote ? [testNote] : []),
      showingText(input),
      tickets
        .map(
          (ticket) =>
            `Seat ${seatLabel(ticket)} (${describe(ticket)}), ticket ${ticket.code}`,
        )
        .join('\n'),
      ...(snacks.length
        ? [`Snacks\n${SNACKS_NOTE}\n${linesText(snacks)}`]
        : []),
      `${linesText(lines)}\nTotal: ${total}`,
    ]),
  };
};

export const cancellationEmail = (
  input: ReservationEmailInput,
): RenderedEmail => {
  const title = 'Your reservation was cancelled.';
  const intro = greet(
    input.customerName,
    'these seats have been released and the tickets no longer work.',
  );
  const lines = summaryLines(input);

  return {
    subject: `${input.orgName}: Your reservation was cancelled`,
    html: renderHtml(
      <CinemaEmail
        orgName={input.orgName}
        branding={input.branding}
        title={title}
        intro={intro}
      >
        <Receipt>
          <Showing input={input} />
          <Lines lines={lines} />
        </Receipt>
      </CinemaEmail>,
    ),
    text: text(input, [title, intro, showingText(input), linesText(lines)]),
  };
};

export const refundEmail = (input: ReservationEmailInput): RenderedEmail => {
  const refund = input.refund!;
  const title = 'Your refund is on its way.';
  const intro = greet(input.customerName, refundIntro(refund.reason));
  const amount = formatMoney(refund.amount, refund.currency);
  const note = 'It goes back to the way you paid. Banks can take a few days.';
  const lines = summaryLines(input);

  return {
    subject: `${input.orgName}: Refund for ${input.movieTitle}`,
    html: renderHtml(
      <CinemaEmail
        orgName={input.orgName}
        branding={input.branding}
        title={title}
        intro={intro}
      >
        <Receipt>
          <>
            <Block style={{ fontSize: 15, fontWeight: 600 }}>Refunded</Block>
            <Block style={heading(54)}>{amount}</Block>
            <Block style={{ paddingTop: 8, fontSize: 15 }}>{note}</Block>
          </>
          <Showing input={input} size={24} />
          <Lines lines={lines} />
        </Receipt>
      </CinemaEmail>,
    ),
    text: text(input, [
      title,
      intro,
      `Refunded: ${amount}\n${note}`,
      showingText(input),
      linesText(lines),
    ]),
  };
};
