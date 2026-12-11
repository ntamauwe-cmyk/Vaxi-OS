import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Workspace } from '../../workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'VAXI Academy course — VAXI OS' };

export default async function AcademyCoursePage() {
  let markup = await readFile(join(process.cwd(), 'public', 'legacy', 'body.html'), 'utf8');
  markup = markup.replace('class="view active" id="view-overview"', 'class="view" id="view-overview"')
    .replace('class="view" id="view-education"', 'class="view active" id="view-education"')
    .replace('class="active" data-view="overview"', 'data-view="overview"')
    .replace('data-view="education"', 'class="active" data-view="education"')
    .replace('id="breadcrumb">Command Center', 'id="breadcrumb">VAXI Academy')
    .replace('VAXI OS · COMMAND CENTER', 'VAXI OS · VAXI ACADEMY');
  return <Workspace markup={markup} apiBase={process.env.VAXI_API_BASE ?? '/api/v1'}
    oidcIssuer={process.env.OIDC_ISSUER ?? ''} oidcClientId={process.env.OIDC_CLIENT_ID ?? ''}
    oidcAudience={process.env.OIDC_AUDIENCE ?? ''} oidcResource={process.env.OIDC_RESOURCE ?? ''}
    oidcScope={process.env.OIDC_SCOPE ?? 'openid profile email'} oidcRedirectUri={process.env.OIDC_REDIRECT_URI ?? ''} />;
}
