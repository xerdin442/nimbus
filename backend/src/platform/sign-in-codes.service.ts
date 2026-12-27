import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import type { RedisClientType } from 'redis';
import { REDIS_CLIENT } from '@src/common/cache';
import { EncryptionService } from '@src/common/helpers';
import {
  CODE_COOLDOWN_SECONDS,
  CODE_LENGTH,
  CODE_TTL_SECONDS,
  MAX_CODE_TRIES,
  TRIES_TTL_SECONDS,
} from './platform.constants';

export type CodeCheck =
  | { result: 'right' }
  | { result: 'expired' }
  | { result: 'wrong'; triesLeft: number }
  | { result: 'out_of_tries' };

const codeKey = (email: string) => `platform:code:${email}`;
const triesKey = (email: string) => `platform:tries:${email}`;

/** Sign-in codes and their wrong tries. Both live only in Redis, and the codes are hashed. */
@Injectable()
export class SignInCodesService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClientType,
    private readonly encryption: EncryptionService,
  ) {}

  /** Replaces the email's previous code. Null within a minute of the last one. */
  async issue(email: string): Promise<string | null> {
    const remaining = await this.redis.ttl(codeKey(email));
    if (remaining > CODE_TTL_SECONDS - CODE_COOLDOWN_SECONDS) return null;

    const code = String(randomInt(10 ** CODE_LENGTH)).padStart(
      CODE_LENGTH,
      '0',
    );
    await this.redis.set(codeKey(email), this.hash(email, code), {
      expiration: { type: 'EX', value: CODE_TTL_SECONDS },
    });
    return code;
  }

  async check(email: string, code: string): Promise<CodeCheck> {
    const expected = await this.redis.get(codeKey(email));
    if (!expected) return { result: 'expired' };

    // Counted before comparing, so guesses sent all at once can't get past the limit.
    const [tries] = (await this.redis
      .multi()
      .incr(triesKey(email))
      .expire(triesKey(email), TRIES_TTL_SECONDS)
      .exec()) as unknown as [number];

    if (tries <= MAX_CODE_TRIES && this.hash(email, code) === expected) {
      // Only one of two requests with the same code gets to use it.
      const used = await this.redis.del(codeKey(email));
      if (!used) return { result: 'expired' };
      await this.redis.del(triesKey(email));
      return { result: 'right' };
    }

    if (tries >= MAX_CODE_TRIES) {
      await this.redis.del(codeKey(email));
      return { result: 'out_of_tries' };
    }
    return { result: 'wrong', triesLeft: MAX_CODE_TRIES - tries };
  }

  async forget(email: string): Promise<void> {
    await this.redis.del([codeKey(email), triesKey(email)]);
  }

  private hash(email: string, code: string): string {
    return this.encryption.hash(`${email}:${code}`);
  }
}
