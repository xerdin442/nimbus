import { z } from 'zod';
import { MAX_SEATS } from './seat-picking';

export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100),
  email: z
    .string()
    .trim()
    .pipe(z.email('Enter a valid email'))
    .pipe(z.string().max(254)),
});

export const reservationSchema = z.object({
  showtimeId: z.uuid(),
  seatIds: z.array(z.uuid()).min(1).max(MAX_SEATS),
  customer: customerSchema,
});
