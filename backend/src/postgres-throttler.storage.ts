import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Pool } from 'pg';

type VaxiThrottlerStorageRecord = {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
};

// Fixed-window rate limiting stored in PostgreSQL so every serverless
// instance shares one counter. Window and block durations are tracked
// separately, matching the previous behaviour.
export class PostgresThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly postgres: Pool) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<VaxiThrottlerStorageRecord> {
    const result = await this.postgres.query(
      'SELECT total_hits, time_to_expire_ms, time_to_block_ms, is_blocked FROM public.vaxi_rate_limit_hit($1::text, $2::integer, $3::integer, $4::integer)',
      [`${throttlerName}:${key}`.slice(0, 512), Math.max(1, Math.floor(ttl)), Math.max(1, Math.floor(limit)), Math.max(1, Math.floor(blockDuration))],
    );
    const row = result.rows[0];
    return {
      totalHits: Number(row.total_hits),
      timeToExpire: Math.ceil(Number(row.time_to_expire_ms) / 1_000),
      isBlocked: row.is_blocked === true,
      timeToBlockExpire: Math.ceil(Number(row.time_to_block_ms) / 1_000),
    };
  }
}
