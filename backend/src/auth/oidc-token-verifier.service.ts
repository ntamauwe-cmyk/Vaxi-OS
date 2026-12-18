import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { JWTPayload } from 'jose';
import { loadJose } from '../jose-loader';

export type AuthenticatedPrincipal = {
  issuer: string;
  subject: string;
  email?: string;
};

@Injectable()
export class OidcTokenVerifier {
  private readonly issuer = process.env.OIDC_ISSUER?.trim();
  private readonly audience = process.env.OIDC_AUDIENCE?.trim();
  private readonly jwksUrl = process.env.OIDC_JWKS_URL?.trim();
  private jwks: ReturnType<typeof import('jose')['createRemoteJWKSet']> | null = null;

  async verify(accessToken: string): Promise<AuthenticatedPrincipal> {
    if (!this.issuer || !this.audience || !this.jwksUrl) {
      throw new ServiceUnavailableException('VAXI authentication is not configured.');
    }
    try {
      const { createRemoteJWKSet, jwtVerify } = await loadJose();
      this.jwks ??= this.createJwksResolver(createRemoteJWKSet);
      if (!this.jwks) throw new Error('Invalid JWKS configuration');
      const entraMultitenant = this.issuer === 'https://login.microsoftonline.com/organizations/v2.0';
      const { payload, protectedHeader } = await jwtVerify(accessToken, this.jwks, {
        ...(entraMultitenant ? {} : { issuer: this.issuer }),
        audience: this.audience,
        algorithms: ['RS256', 'ES256'],
        requiredClaims: ['iss', 'aud', 'sub', 'exp'],
        maxTokenAge: entraMultitenant ? '90 minutes' : '15 minutes',
        clockTolerance: 5,
      });
      if (entraMultitenant) {
        const tid = payload.tid;
        const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (typeof tid !== 'string' || !guid.test(tid) || tid.toLowerCase() === '9188040d-6c67-4c5b-b112-36a304b66dad' ||
            payload.iss !== `https://login.microsoftonline.com/${tid}/v2.0` || payload.ver !== '2.0' ||
            typeof payload.scp !== 'string' || !payload.scp.split(' ').includes('access_as_user')) throw new Error('Invalid Entra claims');
        const keys = this.jwks.jwks()?.keys.filter(key => key.kid === protectedHeader.kid && (!key.alg || key.alg === protectedHeader.alg) && (!key.use || key.use === 'sig'));
        const keyIssuer = (keys?.length === 1 ? keys[0] : undefined) as (JsonWebKey & { issuer?: string }) | undefined;
        if (!keyIssuer || typeof keyIssuer.issuer !== 'string' ||
            keyIssuer.issuer.replace('{tenantid}', tid) !== payload.iss) throw new Error('Invalid Entra signing key issuer');
      }
      return this.toPrincipal(payload);
    } catch {
      throw new UnauthorizedException('A valid VAXI access token is required.');
    }
  }

  private createJwksResolver(createRemoteJWKSet: typeof import('jose')['createRemoteJWKSet']) {
    if (!this.issuer || !this.audience || !this.jwksUrl) return null;
    try {
      const url = new URL(this.jwksUrl);
      if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') return null;
      return createRemoteJWKSet(url, { timeoutDuration: 3_000, cooldownDuration: 30_000 });
    } catch {
      return null;
    }
  }

  private toPrincipal(payload: JWTPayload): AuthenticatedPrincipal {
    if (typeof payload.iss !== 'string' || typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new UnauthorizedException('The access token is missing required identity claims.');
    }
    return {
      issuer: payload.iss,
      subject: payload.sub,
      ...(typeof payload.email === 'string' && payload.email_verified === true ? { email: payload.email } : {}),
    };
  }
}
