import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Workspace } from './workspace';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const markup = await readFile(join(process.cwd(), 'public', 'legacy', 'body.html'), 'utf8');
  return <Workspace
    markup={markup}
    apiBase={process.env.VAXI_API_BASE ?? '/api/v1'}
    academyCatalogUrl={process.env.VAXI_ACADEMY_FUNCTION_URL ?? ''}
    supabasePublishableKey={process.env.VAXI_SUPABASE_PUBLISHABLE_KEY ?? ''}
    oidcIssuer={process.env.OIDC_ISSUER ?? ''}
    oidcClientId={process.env.OIDC_CLIENT_ID ?? ''}
    oidcAudience={process.env.OIDC_AUDIENCE ?? ''}
    oidcResource={process.env.OIDC_RESOURCE ?? ''}
    oidcScope={process.env.OIDC_SCOPE ?? 'openid profile email'}
    oidcRedirectUri={process.env.OIDC_REDIRECT_URI ?? ''}
  />;
}
