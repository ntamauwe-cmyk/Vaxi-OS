import type { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';

type VaxiThrottlerStorageRecord = {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
};

const fixedWindowScript = `
local blockedTtl = redis.call('PTTL', KEYS[2])
if blockedTtl > 0 then
  local blockedHits = tonumber(redis.call('GET', KEYS[1]) or '0')
  return { blockedHits, math.max(redis.call('PTTL', KEYS[1]), 0), blockedTtl, 1 }
end

local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
if hits > tonumber(ARGV[2]) then
  redis.call('PSETEX', KEYS[2], ARGV[3], '1')
  blockedTtl = tonumber(ARGV[3])
  return { hits, math.max(redis.call('PTTL', KEYS[1]), 0), blockedTtl, 1 }
end
return { hits, math.max(redis.call('PTTL', KEYS[1]), 0), 0, 0 }
`;

export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<VaxiThrottlerStorageRecord> {
    const [hitsValue, ttlValue, blockTtlValue, blockedValue] = await this.redis.eval(
      fixedWindowScript,
      2,
      `vaxi:ratelimit:${throttlerName}:${key}`,
      `vaxi:ratelimit:block:${throttlerName}:${key}`,
      ttl,
      limit,
      Math.max(1, blockDuration),
    ) as [number | string, number | string, number | string, number | string];
    const totalHits = Number(hitsValue);
    const timeToExpire = Math.max(0, Math.ceil(Number(ttlValue) / 1_000));
    const timeToBlockExpire = Math.max(0, Math.ceil(Number(blockTtlValue) / 1_000));
    return {
      totalHits,
      timeToExpire,
      isBlocked: Number(blockedValue) === 1,
      timeToBlockExpire,
    };
  }
}
