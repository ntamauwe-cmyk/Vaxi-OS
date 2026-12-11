import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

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
  private readonly jwks = this.createJwksResolver();

  async verify(accessToken: string): Promise<AuthenticatedPrincipal> {
    if (!this.issuer || !this.audience || !this.jwks) {
      throw new ServiceUnavailableException('VAXI authentication is not configured.');
    }
    try {
      const { payload } = await jwtVerify(accessToken, this.jwks, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ['RS256', 'ES256'],
        requiredClaims: ['iss', 'aud', 'sub', 'exp'],
        maxTokenAge: '15 minutes',
        clockTolerance: 5,
      });
      return this.toPrincipal(payload);
    } catch {
      throw new UnauthorizedException('A valid VAXI access token is required.');
    }
  }

  private createJwksResolver() {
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
