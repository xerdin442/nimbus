import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { RedisClientType } from 'redis';
import { REDIS_CLIENT } from '@src/common/cache';
import { EncryptionService } from '@src/common/helpers';
import { DAY_SECONDS, HOUR_SECONDS, MINUTE_SECONDS } from '@src/common/util';

const RESEND_COOLDOWN_SECONDS = MINUTE_SECONDS; // One email per account per purpose per minute.

const TTL_SECONDS = {
  'password-reset': HOUR_SECONDS,
  'email-verification': DAY_SECONDS,
} as const;

export type TokenPurpose = keyof typeof TTL_SECONDS;

/** token hash → user id */
const tokenKey = (purpose: TokenPurpose, tokenHash: string) =>
  `${purpose}:token:${tokenHash}`;
/** user id → hash of their latest token, so a new request invalidates the previous link. */
const userKey = (purpose: TokenPurpose, userId: string) =>
  `${purpose}:user:${userId}`;

/** Single-use tokens for emailed links. The tokens live only in Redis, hashed. */
@Injectable()
export class OneTimeTokensService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClientType,
    private readonly encryption: EncryptionService,
  ) {}

  /** Replaces the user's previous token. Null while the resend cooldown is running. */
  async issue(purpose: TokenPurpose, userId: string): Promise<string | null> {
    const ttl = TTL_SECONDS[purpose];
    const latestKey = userKey(purpose, userId);

    const previous = await this.redis.get(latestKey);
    if (previous) {
      const remaining = await this.redis.ttl(latestKey);
      if (remaining > ttl - RESEND_COOLDOWN_SECONDS) return null;
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.encryption.hash(token);
    const expiry = { expiration: { type: 'EX', value: ttl } } as const;

    const tx = this.redis.multi();
    if (previous) tx.del(tokenKey(purpose, previous));
    tx.set(tokenKey(purpose, tokenHash), userId, expiry);
    tx.set(latestKey, tokenHash, expiry);
    await tx.exec();

    return token;
  }

  /** The token's user id, or null if it is unknown, expired or already used. */
  async consume(purpose: TokenPurpose, token: string): Promise<string | null> {
    const userId = await this.redis.getDel(
      tokenKey(purpose, this.encryption.hash(token)),
    );

    if (userId) {
      await this.redis.del(userKey(purpose, userId));
    }
    return userId;
  }
}
