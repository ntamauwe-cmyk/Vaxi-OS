import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';

const { Client } = pg;
let migrationDirectory = resolve(process.cwd(), 'database', 'migrations');
try {
  await readdir(migrationDirectory);
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
  migrationDirectory = resolve(process.cwd(), '..', 'database', 'migrations');
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required to apply VAXI OS database migrations.');
}

const lockId = '7862540129101001';
const client = new Client({ connectionString: process.env.DATABASE_URL, application_name: 'vaxi-os-migrator' });
let locked = false;

try {
  await client.connect();
  await client.query('SELECT pg_advisory_lock($1::bigint)', [lockId]);
  locked = true;
  await client.query(`
    CREATE TABLE IF NOT EXISTS vaxi_schema_migrations (
      version text PRIMARY KEY,
      checksum_sha256 char(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const files = (await readdir(migrationDirectory))
    .filter((file) => /^\d{3}_[a-z0-9_]+\.sql$/i.test(file))
    .sort();
  if (!files.length) throw new Error('No VAXI database migrations were found.');

  for (const file of files) {
    const version = file.replace(/\.sql$/i, '');
    const sql = await readFile(resolve(migrationDirectory, file), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    await client.query('BEGIN');
    try {
      const existing = await client.query(
        'SELECT checksum_sha256 FROM vaxi_schema_migrations WHERE version = $1', [version],
      );
      if (existing.rowCount) {
        if (existing.rows[0].checksum_sha256.trim() !== checksum) {
          throw new Error(`Applied migration ${version} was modified; create a new forward migration.`);
        }
        await client.query('COMMIT');
        process.stdout.write(`VAXI OS migration ${version} is already applied.\n`);
        continue;
      }
      await client.query(sql);
      await client.query(
        'INSERT INTO vaxi_schema_migrations (version, checksum_sha256) VALUES ($1, $2)', [version, checksum],
      );
      await client.query('COMMIT');
      process.stdout.write(`Applied VAXI OS migration ${version}.\n`);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    }
  }
} catch (error) {
  process.stderr.write(`VAXI OS migration failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exitCode = 1;
} finally {
  if (locked) await client.query('SELECT pg_advisory_unlock($1::bigint)', [lockId]).catch(() => undefined);
  await client.end().catch(() => undefined);
}
