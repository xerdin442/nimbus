import { SEAT_NAMES } from '@/components/screens/seat-canvas';
import { formatMoney } from '@/lib/money';
import { qrPath } from '@/lib/qr';
import {
  type EmailPreview,
  type EmailType,
  type Location,
  type Refund,
  type Reservation,
  type SeatType,
  type SocialLinks,
  SOCIALS,
} from '@/lib/types';

const INK = '#14201f';
const SOFT = '#5d6b69';
const PAGE = '#e6ebe8';
const HEADING =
  "font-family:'Bricolage Grotesque',Arial,sans-serif;font-weight:800;letter-spacing:-.02em;line-height:1.1";

const SOCIAL_NAMES: Record<keyof SocialLinks, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  twitter: 'Twitter',
};

const REFUND_INTROS: Record<Refund['reason'], string> = {
  requested: 'we’ve refunded your reservation in full.',
  showtime_cancelled:
    'the showtime was cancelled, so we’ve refunded your reservation in full.',
  payment_conflict:
    'your seats were no longer available, so we’ve refunded your payment in full.',
  duplicate_payment:
    'you were charged twice, so we’ve refunded the extra payment.',
};

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

const day = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone }).format(
    new Date(at),
  );

const showtime = (at: string, timeZone: string) => {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(
      new Date(at),
    );
  const time = format({ hour: 'numeric', minute: '2-digit', hour12: true });
  return `${format({ weekday: 'short' })}, ${day(at, timeZone)} at ${time}`;
};

const nameOf = (type: SeatType) =>
  type === 'wheelchair' ? 'Wheelchair' : SEAT_NAMES[type];

const seatOf = (seat: { rowLabel: string; number: number }) =>
  `${seat.rowLabel}${seat.number}`;

const notch = (radius: string) =>
  `<div style="width:12px;height:24px;background:${PAGE};border-radius:${radius}"></div>`;

const TEAR = `<div style="display:flex;align-items:center">${notch('0 12px 12px 0')}<div style="flex:1;margin:0 6px;border-top:2px dashed #b9c3c0"></div>${notch('12px 0 0 12px')}</div>`;

const receipt = (parts: string[]) =>
  `<div style="background:#fff;border-radius:12px;padding:16px 0 12px">${parts
    .map((part) => `<div style="padding:12px 28px">${part}</div>`)
    .join(TEAR)}</div>`;

const row = (label: string, value: string) =>
  `<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:15px"><span style="color:${SOFT}">${label}</span><span>${value}</span></div>`;

interface EmailContent {
  type: EmailType;
  cinema: string;
  reservation: Reservation;
  movieTitle: string;
  startsAt: string;
  screenName: string;
  location: Location;
  /** Null on plans without email branding. */
  branding:
    | (SocialLinks & {
        emailHeaderImage: string | null;
        companyLogo: string | null;
      })
    | null;
}

/** The API's receipt, near enough, with QR codes drawn in place so nothing is fetched. */
export const emailHtml = (content: EmailContent): EmailPreview => {
  const { type, reservation, movieTitle, location, branding } = content;
  const { tickets, seats, currency, customerName } = reservation;
  const cinema = escape(content.cinema);
  const name = escape(customerName ?? 'there');
  const money = (amount: number) => formatMoney(amount, currency);
  const priceOf = (showtimeSeatId: string) =>
    seats.find(({ id }) => id === showtimeSeatId)?.price;

  const showing = (size: number) =>
    `<div style="${HEADING};font-size:${size}px">${escape(movieTitle)}</div><p style="margin:12px 0 0"><strong style="font-weight:600">${showtime(content.startsAt, location.timezone)}</strong><br>${escape(content.screenName)}, ${escape(location.name)}</p>`;
  const summary =
    row(
      tickets.length === 1 ? 'Seat' : 'Seats',
      tickets.map(({ seat }) => seatOf(seat)).join(', '),
    ) + row('Reservation', reservation.code);

  const stub = ({
    code,
    qrToken,
    seat,
    showtimeSeatId,
  }: (typeof tickets)[number]) => {
    const price = priceOf(showtimeSeatId);
    const { viewBox, path } = qrPath(qrToken);
    return `<div style="display:flex;align-items:center;justify-content:space-between"><div><div style="${HEADING};font-size:60px;line-height:1">${seatOf(seat)}</div><div style="padding-top:8px;font-size:15px">${nameOf(seat.type)}${price === undefined ? '' : `, ${money(price)}`}<br><span style="color:${SOFT}">Ticket ${code}</span></div></div><svg width="144" height="144" viewBox="${viewBox}" shape-rendering="crispEdges" role="img" aria-label="QR code for seat ${seatOf(seat)}" style="flex:none"><path d="${path}"/></svg></div>`;
  };

  const seatRows = [...new Set(seats.map((seat) => seat.type))].map((kind) => {
    const ofKind = seats.filter((seat) => seat.type === kind);
    return row(
      `${ofKind.length} ${nameOf(kind)} ${ofKind.length === 1 ? 'seat' : 'seats'}`,
      money(ofKind.reduce((sum, { price }) => sum + price, 0)),
    );
  });
  const { concessions } = reservation;
  const snacks = concessions
    ? [
        `<div style="${HEADING};font-size:24px">Snacks</div><p style="margin:8px 0 12px;font-size:15px">Give your reservation code at the counter to collect them.</p>${concessions.items
          .map(({ name: snack, price, quantity }) =>
            row(`${quantity} × ${escape(snack)}`, money(price * quantity)),
          )
          .join('')}`,
      ]
    : [];
  const total = `<div style="display:flex;justify-content:space-between;align-items:baseline;padding:5px 0;font-weight:600">Total<span style="${HEADING};font-size:24px">${money(reservation.total)}</span></div>`;
  const testNote = reservation.livemode
    ? ''
    : `<p style="margin:0 0 8px;font-size:15px;font-weight:600">Test ${tickets.length === 1 ? 'ticket' : 'tickets'}, not valid at the door</p>`;

  const emails: Record<
    EmailType,
    { subject: string; title: string; intro: string; parts: () => string[] }
  > = {
    confirmation: {
      subject: `Your tickets for ${movieTitle}`,
      title: customerName ? `You’re booked, ${name}.` : 'You’re booked.',
      intro:
        tickets.length === 1
          ? 'Show the QR code at the door. If it won’t scan, staff can type in the ticket code beside it.'
          : 'Show each QR code at the door. If one won’t scan, staff can type in the ticket code beside it.',
      parts: () => [
        testNote + showing(34),
        ...tickets.map(stub),
        ...snacks,
        [
          ...seatRows,
          ...(reservation.confirmedAt
            ? [
                row(
                  'Paid online',
                  day(reservation.confirmedAt, location.timezone),
                ),
              ]
            : []),
          row('Reservation', reservation.code),
          total,
        ].join(''),
      ],
    },
    cancellation: {
      subject: 'Your reservation was cancelled',
      title: 'Your reservation was cancelled.',
      intro: `Hi ${name}, these seats have been released and the tickets no longer work.`,
      parts: () => [showing(34), summary],
    },
    refund: {
      subject: `Refund for ${movieTitle}`,
      title: 'Your refund is on its way.',
      intro: `Hi ${name}, ${REFUND_INTROS[reservation.refund?.reason ?? 'requested']}`,
      parts: () => [
        `<div style="font-size:15px;font-weight:600">Refunded</div><div style="${HEADING};font-size:54px">${money(reservation.total)}</div><p style="margin:8px 0 0;font-size:15px">It goes back to the way you paid. Banks can take a few days.</p>`,
        showing(24),
        summary,
      ],
    },
  };
  const { subject, title, intro, parts } = emails[type];

  const header = branding?.emailHeaderImage
    ? `<img src="${branding.emailHeaderImage}" alt="" style="display:block;width:100%;max-height:240px;object-fit:cover;border-radius:12px;margin-bottom:18px">`
    : '';
  const logo = branding?.companyLogo
    ? `<img src="${branding.companyLogo}" alt="${cinema}" style="display:block;max-width:160px;max-height:48px">`
    : `<div style="${HEADING};font-size:19px">${cinema}</div>`;
  const links = SOCIALS.flatMap((social) => {
    const url = branding?.[social];
    return url
      ? [
          `<a href="${escape(url)}" style="flex:none"><img src="/email/${social}.png" alt="${SOCIAL_NAMES[social]}" width="28" height="28" style="display:block"></a>`,
        ]
      : [];
  }).join('');

  return {
    subject: `${content.cinema}: ${subject}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:28px 12px 36px;background:${PAGE};color:${INK};font:16px/1.45 'Instrument Sans',Arial,sans-serif"><div style="max-width:480px;margin:0 auto">${header}<div style="padding:0 4px">${logo}<div style="${HEADING};font-size:30px;padding-top:22px">${title}</div><p style="margin:10px 0 20px">${intro}</p></div>${receipt(parts())}<div style="display:flex;align-items:center;gap:10px;margin:22px 4px 0"><span style="flex:1;font-size:14px;color:${SOFT}">${cinema}</span>${links}</div></div></body></html>`,
  };
};
