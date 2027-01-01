import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import {
  concessionCategoryEnum,
  refundReasonEnum,
  refundStatusEnum,
  reservationChannelEnum,
  reservationStatusEnum,
  seatTypeEnum,
} from '@src/db/schema/enums';
import { SUPPORTED_CURRENCIES } from '@src/common/types';

/** What the public API answers with. The e2e suite checks real responses against these. */

export const SAMPLE_IDS = {
  location: '7d0c5b0e-3f43-4c0b-9a53-1b2f6a0c8e01',
  movie: '2f9e4a6c-0d1b-4b7e-8c35-6a7d9e0f1b02',
  screen: '5a1d8c3e-7b2f-4e6a-9d04-3c5b7a9e2f03',
  showtime: '9b3e7f1a-4c6d-4a8e-b215-8d0f2c4e6a04',
  seat: 'c1a7f0de-5b0b-4f0e-9d55-0f6c2d1b7a11',
  reservation: '3e8b1d5f-6a9c-4d2e-8f70-5b7c9d1e3f05',
  ticket: 'e4c2a096-8f7d-4b5c-a3e1-9f0d2b4c6e06',
  refund: 'a6f8d2c4-1e3b-4f5a-b7c9-0d2e4f6a8b07',
  concessionItem: 'd4b6c8e0-2f1a-4c3d-9e5f-7a8b9c0d1e08',
  concessionOrder: 'f5c7d9e1-3a2b-4d4e-8f60-8b9c0d1e2f09',
} as const;

const STARTS_AT = '2027-01-15T18:30:00.000Z';
const QR_TOKEN = 'eyJ0IjoiZTRjMmEwOTYi…';

export const CUSTOMER = {
  name: 'Xerdin Ludac',
  email: 'xerdin@example.com',
  phone: '+2348012345678',
} as const;

const uuid = (example: string, description?: string) => ({
  type: String,
  format: 'uuid',
  example,
  description,
});
const moment = (example: string, description?: string) => ({
  type: String,
  format: 'date-time',
  example,
  description,
});

const MINOR_UNITS = 'In the currency’s lowest unit: 400000 is ₦4,000.00.';

@ApiSchema({ name: 'Location' })
export class LocationModel {
  @ApiProperty(uuid(SAMPLE_IDS.location))
  id: string;

  @ApiProperty({ example: 'Lagoon Lekki' })
  name: string;

  @ApiProperty({ example: '12 Admiralty Way' })
  address: string;

  @ApiProperty({ example: 'Lagos' })
  city: string;

  @ApiProperty({
    example: 'Africa/Lagos',
    description: 'Use this to show showtimes in the cinema’s local time.',
  })
  timezone: string;

  @ApiProperty({ type: String, nullable: true, example: '+2342013300000' })
  phone: string | null;
}

@ApiSchema({ name: 'Movie' })
export class MovieModel {
  @ApiProperty(uuid(SAMPLE_IDS.movie))
  id: string;

  @ApiProperty({ example: 'The Four: No One Fights Alone' })
  title: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Esosa and three loyal friends leave home for the city.',
  })
  synopsis: string | null;

  @ApiProperty({ type: 'integer', example: 135 })
  runtimeMinutes: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '15',
    description: 'The cinema’s own wording, such as `PG-13` or `15`.',
  })
  rating: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'English' })
  language: string | null;

  @ApiProperty({ type: [String], example: ['Drama'] })
  genres: string[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://example.com/posters/the-four.jpg',
  })
  posterUrl: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://example.com/trailers/the-four',
  })
  trailerUrl: string | null;
}

@ApiSchema({ name: 'PageMeta' })
export class PageMetaModel {
  @ApiProperty({ type: 'integer', example: 1 })
  total: number;

  @ApiProperty({ type: 'integer', example: 1 })
  page: number;

  @ApiProperty({ type: 'integer', example: 20 })
  limit: number;

  @ApiProperty({ type: 'integer', example: 1 })
  totalPages: number;

  @ApiProperty({ example: false })
  hasNextPage: boolean;

  @ApiProperty({ example: false })
  hasPrevPage: boolean;
}

@ApiSchema({ name: 'ShowtimeMovie' })
export class ShowtimeMovieModel {
  @ApiProperty(uuid(SAMPLE_IDS.movie))
  id: string;

  @ApiProperty({ example: 'The Four: No One Fights Alone' })
  title: string;

  @ApiProperty({ type: 'integer', example: 135 })
  runtimeMinutes: number;

  @ApiProperty({ type: String, nullable: true, example: '15' })
  rating: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://example.com/posters/the-four.jpg',
  })
  posterUrl: string | null;
}

@ApiSchema({ name: 'ShowtimeScreen' })
export class ShowtimeScreenModel {
  @ApiProperty(uuid(SAMPLE_IDS.screen))
  id: string;

  @ApiProperty({ example: 'Screen 2' })
  name: string;

  @ApiProperty({ type: String, nullable: true, example: 'IMAX' })
  format: string | null;
}

@ApiSchema({ name: 'SeatCounts' })
export class SeatCountsModel {
  @ApiProperty({ type: 'integer', example: 41 })
  available: number;

  @ApiProperty({
    type: 'integer',
    example: 2,
    description: 'Being paid for right now.',
  })
  held: number;

  @ApiProperty({ type: 'integer', example: 21 })
  sold: number;
}

@ApiSchema({ name: 'Showtime' })
export class ShowtimeModel {
  @ApiProperty(uuid(SAMPLE_IDS.showtime))
  id: string;

  @ApiProperty(uuid(SAMPLE_IDS.location))
  locationId: string;

  @ApiProperty(moment(STARTS_AT))
  startsAt: string;

  @ApiProperty(
    moment(
      '2027-01-15T21:00:00.000Z',
      'When the movie finishes, with adverts included.',
    ),
  )
  endsAt: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    example: { standard: 400000, vip: 800000 },
    description: `Price per seat type on this screen. ${MINOR_UNITS}`,
  })
  prices: Record<string, number>;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty({ type: ShowtimeMovieModel })
  movie: ShowtimeMovieModel;

  @ApiProperty({ type: ShowtimeScreenModel })
  screen: ShowtimeScreenModel;

  @ApiProperty({ type: SeatCountsModel })
  seats: SeatCountsModel;
}

@ApiSchema({ name: 'SeatLabel' })
export class SeatLabelModel {
  @ApiProperty({ example: 'C' })
  rowLabel: string;

  @ApiProperty({ type: 'integer', example: 4 })
  number: number;
}

@ApiSchema({ name: 'TypedSeatLabel' })
export class TypedSeatLabelModel extends SeatLabelModel {
  @ApiProperty({ enum: seatTypeEnum.enumValues, example: 'standard' })
  type: string;
}

@ApiSchema({ name: 'ReservedSeat' })
export class ReservedSeatModel extends TypedSeatLabelModel {
  @ApiProperty(uuid(SAMPLE_IDS.seat, 'Belongs to this showtime only.'))
  id: string;

  @ApiProperty({
    type: 'integer',
    example: 2,
    description: 'Where to draw the seat, counted from 0 at the front.',
  })
  gridRow: number;

  @ApiProperty({
    type: 'integer',
    example: 3,
    description: 'Counted from 0 at the left.',
  })
  gridColumn: number;

  @ApiProperty({ type: 'integer', example: 400000, description: MINOR_UNITS })
  price: number;
}

@ApiSchema({ name: 'Seat' })
export class SeatModel extends ReservedSeatModel {
  @ApiProperty({
    example: true,
    description: 'False when it’s sold, or held by someone paying.',
  })
  available: boolean;
}

@ApiSchema({ name: 'SeatMap' })
export class SeatMapModel {
  @ApiProperty(uuid(SAMPLE_IDS.showtime))
  showtimeId: string;

  @ApiProperty({
    type: 'integer',
    example: 8,
    description: 'Height of the grid. Cells with no seat are gaps and aisles.',
  })
  rows: number;

  @ApiProperty({ type: 'integer', example: 9 })
  columns: number;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty({ type: [SeatModel] })
  seats: SeatModel[];
}

@ApiSchema({ name: 'Ticket' })
export class TicketModel {
  @ApiProperty(uuid(SAMPLE_IDS.ticket))
  id: string;

  @ApiProperty({
    example: 'KXD2TCXS',
    description: 'Typed in at the door when the QR code won’t scan.',
  })
  code: string;

  @ApiProperty({
    ...moment('2027-01-15T18:12:00.000Z'),
    nullable: true,
    example: null,
  })
  checkedInAt: string | null;

  @ApiProperty(uuid(SAMPLE_IDS.seat))
  showtimeSeatId: string;

  @ApiProperty({ type: TypedSeatLabelModel })
  seat: TypedSeatLabelModel;

  @ApiProperty({
    example: QR_TOKEN,
    description:
      'The text to put in the ticket’s QR code. Treat it like the ticket itself.',
  })
  qrToken: string;
}

@ApiSchema({ name: 'ConcessionItem' })
export class ConcessionItemModel {
  @ApiProperty(uuid(SAMPLE_IDS.concessionItem))
  id: string;

  @ApiProperty({ example: 'Large popcorn' })
  name: string;

  @ApiProperty({ type: String, nullable: true, example: 'Salted or sweet' })
  description: string | null;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    example:
      'https://res.cloudinary.com/nimbus/image/upload/c_limit,f_auto,w_800/large-popcorn',
    description: 'At most 800 pixels wide.',
  })
  imageUrl: string | null;

  @ApiProperty({
    enum: concessionCategoryEnum.enumValues,
    example: 'popcorn',
  })
  category: string;

  @ApiProperty({ type: 'integer', example: 300000, description: MINOR_UNITS })
  price: number;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty({ example: true, description: 'False when it’s sold out.' })
  available: boolean;
}

@ApiSchema({ name: 'ReservedConcession' })
export class ReservedConcessionModel {
  @ApiProperty({
    ...uuid(
      SAMPLE_IDS.concessionItem,
      'Null if it was since removed from the menu.',
    ),
    nullable: true,
  })
  itemId: string | null;

  @ApiProperty({ example: 'Large popcorn' })
  name: string;

  @ApiProperty({
    type: 'integer',
    example: 300000,
    description: `For one, when it was reserved. ${MINOR_UNITS}`,
  })
  price: number;

  @ApiProperty({ type: 'integer', example: 2 })
  quantity: number;
}

@ApiSchema({ name: 'ReservedConcessions' })
export class ReservedConcessionsModel {
  @ApiProperty(uuid(SAMPLE_IDS.concessionOrder))
  id: string;

  @ApiProperty({ type: [ReservedConcessionModel] })
  items: ReservedConcessionModel[];

  @ApiProperty({
    type: 'integer',
    example: 600000,
    description: 'Already part of the reservation’s total.',
  })
  total: number;

  @ApiProperty({
    ...moment('2027-01-15T18:10:00.000Z', 'When staff handed them over.'),
    nullable: true,
    example: null,
  })
  collectedAt: string | null;
}

@ApiSchema({ name: 'Refund' })
export class RefundModel {
  @ApiProperty(uuid(SAMPLE_IDS.refund))
  id: string;

  @ApiProperty({ enum: refundStatusEnum.enumValues, example: 'processed' })
  status: string;

  @ApiProperty({ enum: refundReasonEnum.enumValues, example: 'requested' })
  reason: string;

  @ApiProperty({ type: 'integer', example: 400000, description: MINOR_UNITS })
  amount: number;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty(moment('2027-01-12T09:00:00.000Z'))
  createdAt: string;

  @ApiProperty(moment('2027-01-12T09:05:00.000Z'))
  updatedAt: string;
}

const later = (description: string) => ({
  ...moment('2027-01-10T14:03:00.000Z', description),
  nullable: true,
  example: null,
});

@ApiSchema({ name: 'Reservation' })
export class ReservationModel {
  @ApiProperty(uuid(SAMPLE_IDS.reservation))
  id: string;

  @ApiProperty({
    example: false,
    description: 'False for a reservation made with test keys.',
  })
  livemode: boolean;

  @ApiProperty({
    example: 'R7KQ2MPX',
    description: 'Staff find the reservation with it.',
  })
  code: string;

  @ApiProperty(uuid(SAMPLE_IDS.showtime))
  showtimeId: string;

  @ApiProperty({ enum: reservationStatusEnum.enumValues, example: 'pending' })
  status: string;

  @ApiProperty({
    enum: reservationChannelEnum.enumValues,
    example: 'api',
    description: 'Where it was made: your site or the cinema’s counter.',
  })
  channel: string;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.name })
  customerName: string | null;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.email })
  customerEmail: string | null;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.phone })
  customerPhone: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'user_1042',
    description: 'Your own id for the customer, sent back as you gave it.',
  })
  externalCustomerId: string | null;

  @ApiProperty({ type: 'integer', example: 400000, description: MINOR_UNITS })
  total: number;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty({
    ...moment(
      '2027-01-10T14:10:00.000Z',
      'When an unpaid reservation lets its seats go.',
    ),
    nullable: true,
  })
  expiresAt: string | null;

  @ApiProperty(later('When it was paid for.'))
  confirmedAt: string | null;

  @ApiProperty(later('When it was cancelled.'))
  cancelledAt: string | null;

  @ApiProperty(later('When its hold ran out.'))
  expiredAt: string | null;

  @ApiProperty(later('When it was refunded.'))
  refundedAt: string | null;

  @ApiProperty(moment('2027-01-10T14:00:00.000Z'))
  createdAt: string;

  @ApiProperty(moment('2027-01-10T14:00:00.000Z'))
  updatedAt: string;

  @ApiProperty({
    type: [ReservedSeatModel],
    description: 'Empty once the seats are back on sale.',
  })
  seats: ReservedSeatModel[];

  @ApiProperty({
    type: [TicketModel],
    example: [],
    description: 'One per seat, once it’s paid for.',
  })
  tickets: TicketModel[];

  @ApiProperty({
    type: ReservedConcessionsModel,
    nullable: true,
    example: null,
    description: 'The snacks, collected at the counter with the code.',
  })
  concessions: ReservedConcessionsModel | null;

  @ApiProperty({ type: RefundModel, nullable: true, example: null })
  refund: RefundModel | null;
}

@ApiSchema({ name: 'Checkout' })
export class CheckoutModel {
  @ApiProperty({
    example: 'https://checkout.paystack.com/0peioxfhpn',
    description: 'Send the customer here to pay.',
  })
  authorizationUrl: string;

  @ApiProperty({
    example: 'nim_8f3kq2m7xz',
    description: 'The payment’s reference on Paystack.',
  })
  reference: string;
}

@ApiSchema({ name: 'ErrorBody' })
class ErrorBodyModel {
  @ApiProperty({
    example: 'seats_unavailable',
    description: 'Stays the same, so your code can rely on it.',
  })
  code: string;

  @ApiProperty({
    example: 'One or more seats are no longer available',
    description: 'For you, not your customers. The wording can change.',
  })
  message: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { seatIds: [SAMPLE_IDS.seat] },
  })
  details?: Record<string, unknown>;
}

@ApiSchema({ name: 'Error' })
export class ErrorModel {
  @ApiProperty({ type: ErrorBodyModel })
  error: ErrorBodyModel;
}

// ── Webhooks ──────────────────────────────────────────────────────────────────────────────────

@ApiSchema({ name: 'WebhookShowtime' })
class WebhookShowtimeModel {
  @ApiProperty(uuid(SAMPLE_IDS.showtime))
  id: string;

  @ApiProperty(moment(STARTS_AT))
  startsAt: string;
}

@ApiSchema({ name: 'WebhookMovie' })
class WebhookMovieModel {
  @ApiProperty(uuid(SAMPLE_IDS.movie))
  id: string;

  @ApiProperty({ example: 'The Four: No One Fights Alone' })
  title: string;
}

@ApiSchema({ name: 'WebhookScreen' })
class WebhookScreenModel {
  @ApiProperty(uuid(SAMPLE_IDS.screen))
  id: string;

  @ApiProperty({ example: 'Screen 2' })
  name: string;
}

@ApiSchema({ name: 'WebhookTicket' })
class WebhookTicketModel {
  @ApiProperty(uuid(SAMPLE_IDS.ticket))
  id: string;

  @ApiProperty({ example: 'KXD2TCXS' })
  code: string;

  @ApiProperty({ type: SeatLabelModel })
  seat: SeatLabelModel;
}

@ApiSchema({ name: 'WebhookReservation' })
class WebhookReservationModel {
  @ApiProperty(uuid(SAMPLE_IDS.reservation))
  id: string;

  @ApiProperty({ example: 'R7KQ2MPX' })
  code: string;

  @ApiProperty({ enum: reservationStatusEnum.enumValues, example: 'confirmed' })
  status: string;

  @ApiProperty({ enum: reservationChannelEnum.enumValues, example: 'api' })
  channel: string;

  @ApiProperty({ type: 'integer', example: 400000, description: MINOR_UNITS })
  total: number;

  @ApiProperty({ enum: SUPPORTED_CURRENCIES, example: 'NGN' })
  currency: string;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.name })
  customerName: string | null;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.email })
  customerEmail: string | null;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.phone })
  customerPhone: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'user_1042' })
  externalCustomerId: string | null;

  @ApiProperty({ type: WebhookShowtimeModel })
  showtime: WebhookShowtimeModel;

  @ApiProperty({ type: WebhookMovieModel })
  movie: WebhookMovieModel;

  @ApiProperty({ type: WebhookScreenModel })
  screen: WebhookScreenModel;

  @ApiProperty({ type: [TypedSeatLabelModel] })
  seats: TypedSeatLabelModel[];

  @ApiProperty({
    type: [WebhookTicketModel],
    description: 'Empty if it was never paid for.',
  })
  tickets: WebhookTicketModel[];

  @ApiProperty({
    type: ReservedConcessionsModel,
    nullable: true,
    description: 'Null when no snacks were added.',
  })
  concessions: ReservedConcessionsModel | null;
}

@ApiSchema({ name: 'ReservationEventData' })
export class ReservationEventDataModel {
  @ApiProperty({ type: WebhookReservationModel })
  reservation: WebhookReservationModel;
}

@ApiSchema({ name: 'CheckedInTicket' })
class CheckedInTicketModel {
  @ApiProperty(uuid(SAMPLE_IDS.ticket))
  id: string;

  @ApiProperty({ example: 'KXD2TCXS' })
  code: string;

  @ApiProperty(moment('2027-01-15T18:12:00.000Z'))
  checkedInAt: string;
}

@ApiSchema({ name: 'CheckedInReservation' })
class CheckedInReservationModel {
  @ApiProperty({ example: 'R7KQ2MPX' })
  code: string;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.name })
  customerName: string | null;

  @ApiProperty({ type: String, nullable: true, example: CUSTOMER.email })
  customerEmail: string | null;
}

@ApiSchema({ name: 'CheckedInShowtime' })
class CheckedInShowtimeModel {
  @ApiProperty({ example: 'The Four: No One Fights Alone' })
  movieTitle: string;

  @ApiProperty({ example: 'Screen 2' })
  screenName: string;
}

@ApiSchema({ name: 'TicketEventData' })
export class TicketEventDataModel {
  @ApiProperty({ type: CheckedInTicketModel })
  ticket: CheckedInTicketModel;

  @ApiProperty({ type: CheckedInReservationModel })
  reservation: CheckedInReservationModel;

  @ApiProperty({ type: CheckedInShowtimeModel })
  showtime: CheckedInShowtimeModel;
}
