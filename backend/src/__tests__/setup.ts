/// <reference types="jest" />

import 'reflect-metadata';
import 'dotenv/config';

jest.mock('@src/common/secrets', () => ({
  Secrets: {
    NODE_ENV: 'test',
    PORT: 3000,
    DATABASE_URL: 'postgresql://nimbus_app:test@localhost:5433/nimbus_test',
    REDIS_URL: 'redis://:test-redis-password@localhost:6380',
    RATE_LIMITING_PER_SECOND: 100,
    RATE_LIMITING_PER_MINUTE: 1000,
    EMAIL_ALERT_DELAY_MS: 3000,
    API_URL: 'http://localhost:3000',
    DASHBOARD_URL: 'http://localhost:5173',
    NIMBUS_SUPER_ADMIN_EMAIL: 'super@nimbus.test',
    JWT_SECRET: 'test-jwt-secret',
    ENCRYPTION_KEY:
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    PLATFORM_MAIL_DRIVER: 'log',
    RESEND_API_KEY: 're_test_key',
    PLATFORM_MAIL_FROM: 'Nimbus <no-reply@nimbus.test>',
    TICKET_SIGNING_SECRET: 'test-ticket-signing-secret',
    CLOUDINARY_CLOUD_NAME: 'nimbus-test',
    CLOUDINARY_API_KEY: 'cloudinary-test-key',
    CLOUDINARY_API_SECRET: 'cloudinary-test-secret',
    TMDB_API_KEY: 'tmdb-test-key',
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});
