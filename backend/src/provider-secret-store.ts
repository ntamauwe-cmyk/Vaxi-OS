import type { Pool } from 'pg';

export interface ProviderSecret {
  value: string;
  properties: { enabled: boolean };
}

/** Reads provider credentials from Supabase Vault through a restricted SECURITY DEFINER function. */
export class SupabaseVaultSecretStore {
  constructor(private readonly pool: Pool) {}

  async getSecret(name: string): Promise<ProviderSecret> {
    const result = await this.pool.query('SELECT public.vaxi_read_provider_secret($1::text) AS value', [name]);
    const value = result.rows[0]?.value as string | null | undefined;
    return { value: value ?? '', properties: { enabled: Boolean(value) } };
  }
}
