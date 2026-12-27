import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import * as dotenv from 'dotenv';

dotenv.config({ quiet: true });

const config = new ConfigService();

interface SecretsConfig {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  RATE_LIMITING_PER_SECOND: number;
  RATE_LIMITING_PER_MINUTE: number;
  EMAIL_ALERT_DELAY_MS: number;
  API_URL: string;
  DASHBOARD_URL: string;
  /** Lowercase, like every platform admin's email. */
  NIMBUS_SUPER_ADMIN_EMAIL: string;
  JWT_SECRET: string;
  ENCRYPTION_KEY: string;
  PLATFORM_MAIL_DRIVER: 'resend' | 'log';
  RESEND_API_KEY: string;
  PLATFORM_MAIL_FROM: string;
  TICKET_SIGNING_SECRET: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
  TMDB_API_KEY?: string;
  PAYSTACK_BILLING_SECRET_KEY: string;
  PAYSTACK_PLAN_BASIC_MONTHLY: string;
  PAYSTACK_PLAN_BASIC_ANNUAL: string;
  PAYSTACK_PLAN_PRO_MONTHLY: string;
  PAYSTACK_PLAN_PRO_ANNUAL: string;
}

export const Secrets: SecretsConfig = {
  NODE_ENV: process.env.NODE_ENV as string,
  PORT: getNumber('PORT'),
  DATABASE_URL: getString('DATABASE_URL'),
  REDIS_URL: getString('REDIS_URL'),
  RATE_LIMITING_PER_SECOND: getNumber('RATE_LIMITING_PER_SECOND'),
  RATE_LIMITING_PER_MINUTE: getNumber('RATE_LIMITING_PER_MINUTE'),
  EMAIL_ALERT_DELAY_MS: getNumber('EMAIL_ALERT_DELAY_MS'),
  API_URL: getString('API_URL').replace(/\/+$/, ''),
  DASHBOARD_URL: getString('DASHBOARD_URL').replace(/\/+$/, ''),
  NIMBUS_SUPER_ADMIN_EMAIL: getEmail('NIMBUS_SUPER_ADMIN_EMAIL'),
  JWT_SECRET: getString('JWT_SECRET'),
  ENCRYPTION_KEY: getString('ENCRYPTION_KEY'),
  PLATFORM_MAIL_DRIVER: getOneOf('PLATFORM_MAIL_DRIVER', ['resend', 'log']),
  RESEND_API_KEY: getString('RESEND_API_KEY'),
  PLATFORM_MAIL_FROM: getString('PLATFORM_MAIL_FROM'),
  TICKET_SIGNING_SECRET: getString('TICKET_SIGNING_SECRET'),
  CLOUDINARY_CLOUD_NAME: getString('CLOUDINARY_CLOUD_NAME'),
  CLOUDINARY_API_KEY: getString('CLOUDINARY_API_KEY'),
  CLOUDINARY_API_SECRET: getString('CLOUDINARY_API_SECRET'),
  TMDB_API_KEY: config.get<string>('TMDB_API_KEY'),
  PAYSTACK_BILLING_SECRET_KEY: getString('PAYSTACK_BILLING_SECRET_KEY'),
  PAYSTACK_PLAN_BASIC_MONTHLY: getString('PAYSTACK_PLAN_BASIC_MONTHLY'),
  PAYSTACK_PLAN_BASIC_ANNUAL: getString('PAYSTACK_PLAN_BASIC_ANNUAL'),
  PAYSTACK_PLAN_PRO_MONTHLY: getString('PAYSTACK_PLAN_PRO_MONTHLY'),
  PAYSTACK_PLAN_PRO_ANNUAL: getString('PAYSTACK_PLAN_PRO_ANNUAL'),
};

function getString(key: string): string {
  return config.getOrThrow<string>(key);
}

function getNumber(key: string): number {
  return Number(config.getOrThrow<string>(key));
}

function getEmail(key: string): string {
  const value = getString(key).trim().toLowerCase();

  if (!isEmail(value)) {
    throw new Error(`${key} must be an email address`);
  }

  return value;
}

function getOneOf<T extends string>(key: string, allowed: readonly T[]): T {
  const value = getString(key);

  if (!allowed.includes(value as T)) {
    throw new Error(`${key} must be one of: ${allowed.join(', ')}`);
  }

  return value as T;
}
