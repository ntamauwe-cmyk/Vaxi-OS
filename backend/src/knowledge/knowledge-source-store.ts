import type { PoolClient } from 'pg';

/** Source file contents stored in PostgreSQL under the caller's tenant RLS context. */
export async function putSourceObject(client: PoolClient, tenantId: string, blobKey: string, contentType: string, bytes: Buffer): Promise<void> {
  await client.query(
    `INSERT INTO knowledge_source_objects (tenant_id, blob_key, content_type, content) VALUES ($1, $2, $3, $4)`,
    [tenantId, blobKey, contentType, bytes],
  );
}

export async function readSourceObject(client: PoolClient, tenantId: string, blobKey: string): Promise<Buffer> {
  const result = await client.query(
    `SELECT content FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key = $2`,
    [tenantId, blobKey],
  );
  if (!result.rows[0]) throw new Error('source_object_missing');
  return result.rows[0].content as Buffer;
}

export async function deleteSourceObject(client: PoolClient, tenantId: string, blobKey: string): Promise<void> {
  await client.query(`DELETE FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key = $2`, [tenantId, blobKey]);
}
