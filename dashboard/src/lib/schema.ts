import { z } from 'zod';
import { parseStock } from './concessions';
import { parsePrice } from './money';
import { CONCESSION_CATEGORIES, CURRENCIES, WEBHOOK_EVENTS } from './types';

const email = z.email('Enter a valid email address');
const personName = z.string().trim().min(1, 'Enter your name').max(100);
const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128),
});

export const signupSchema = z.object({
  name: personName,
  email,
  password: newPassword,
  orgName: z.string().trim().min(1, 'Enter your cinema’s name').max(100),
  country: z.string().length(2, 'Choose a country'),
  currency: z.enum(CURRENCIES, 'Choose a currency'),
});
export type SignupForm = z.infer<typeof signupSchema>;

export const platformEmailSchema = z.object({ email });
export const platformCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter all six digits'),
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ password: newPassword });
export const newMemberSchema = z.object({
  name: personName,
  password: newPassword,
});

export const paystackKeySchema = (mode: 'test' | 'live') =>
  z.object({
    secretKey: z
      .string()
      .trim()
      .regex(
        new RegExp(`^sk_${mode}_[A-Za-z0-9]+$`),
        `Paste the ${mode} secret key. It starts with sk_${mode}_`,
      ),
  });

export const mailConfigSchema = z.object({
  provider: z.enum(['resend', 'brevo']),
  apiKey: z.string().trim().min(1, 'Paste your API key').max(500),
  fromName: z.string().trim().min(1, 'Enter a sender name').max(100),
  fromEmail: email,
  replyTo: z.union([z.literal(''), email]),
});
export type MailConfigForm = z.infer<typeof mailConfigSchema>;

/** Share of a form's fields (0 to 1) that are filled in correctly. */
export const filledShare = (
  schema: z.ZodObject,
  values: Record<string, unknown>,
): number => {
  const fields = Object.entries(schema.shape as Record<string, z.ZodType>);
  const valid = fields.filter(
    ([name, field]) => field.safeParse(values[name]).success,
  );
  return valid.length / fields.length;
};

export const locationSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  address: z.string().trim().min(1, 'Enter the street address').max(255),
  city: z.string().trim().min(1, 'Enter the city').max(100),
  timezone: z.string().min(1, 'Choose a time zone'),
  phone: z.string().trim().max(30, 'Use at most 30 characters'),
});
export type LocationForm = z.infer<typeof locationSchema>;

export const menuItemSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  description: z.string().trim().max(300, 'Use at most 300 characters'),
  category: z.enum(CONCESSION_CATEGORIES),
  price: z
    .string()
    .refine((text) => parsePrice(text) !== null, 'Enter a price, such as 2500'),
  stockCount: z
    .string()
    .refine(
      (text) => !text.trim() || parseStock(text) !== null,
      'Enter a whole number, or leave it empty',
    ),
});
export type MenuItemForm = z.infer<typeof menuItemSchema>;

export const screenSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  format: z.string().trim().max(50, 'Use at most 50 characters'),
});
export type ScreenForm = z.infer<typeof screenSchema>;

const MAX_GENRES = 10;
const MAX_RUNTIME_MINUTES = 600;

export const parseGenres = (text: string): string[] => [
  ...new Set(
    text
      .split(',')
      .map((genre) => genre.trim())
      .filter(Boolean),
  ),
];

const webAddress = z.url({ protocol: /^https$/, hostname: z.regexes.domain });
/** A complete https address, the only kind the API takes. */
export const isWebAddress = (text: string) =>
  webAddress.safeParse(text).success;
const optionalAddress = z
  .string()
  .trim()
  .refine(
    (text) => !text || isWebAddress(text),
    'Paste a full address that starts with https://',
  );

export const movieSchema = z.object({
  title: z.string().trim().min(1, 'Enter the title').max(200),
  runtimeMinutes: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Enter the running time in minutes')
    .refine(
      (minutes) => Number(minutes) <= MAX_RUNTIME_MINUTES,
      `Use at most ${MAX_RUNTIME_MINUTES} minutes`,
    ),
  rating: z.string().trim().max(20, 'Use at most 20 characters'),
  language: z.string().trim().max(50, 'Use at most 50 characters'),
  genres: z
    .string()
    .refine(
      (text) => parseGenres(text).length <= MAX_GENRES,
      `Use at most ${MAX_GENRES} genres`,
    )
    .refine(
      (text) => parseGenres(text).every(({ length }) => length <= 40),
      'Keep each genre under 40 characters',
    ),
  synopsis: z.string().trim().max(5000, 'Use at most 5,000 characters'),
  posterUrl: optionalAddress,
  trailerUrl: optionalAddress,
});
export type MovieForm = z.infer<typeof movieSchema>;

export const billingEmailSchema = z.object({ billingEmail: email });

export const cinemaSchema = z.object({
  name: z.string().trim().min(1, 'Enter your cinema’s name').max(100),
  notificationEmail: email,
});

const minutes = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, 'Enter whole minutes')
    .refine(
      (text) => Number(text) >= min && Number(text) <= max,
      min ? `Between ${min} and ${max} minutes` : `At most ${max} minutes`,
    );
export const timingsSchema = z.object({
  adsMinutes: minutes(0, 60),
  cleanupMinutes: minutes(0, 120),
  holdMinutes: minutes(5, 30),
});

export const socialsSchema = z.object({
  instagram: optionalAddress,
  facebook: optionalAddress,
  tiktok: optionalAddress,
  twitter: optionalAddress,
});

export const invitationSchema = z.object({ email });

export const endpointSchema = z.object({
  url: z.url({
    protocol: /^https?$/,
    error: 'Paste a full address that starts with https://',
  }),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Pick at least one event'),
});
export type EndpointForm = z.infer<typeof endpointSchema>;
