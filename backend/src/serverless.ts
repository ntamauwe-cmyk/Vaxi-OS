import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

let application: Promise<(request: Request, response: Response) => unknown> | undefined;

async function initialize() {
  const required = ['OIDC_ISSUER', 'OIDC_AUDIENCE', 'OIDC_JWKS_URL', 'WEB_ORIGINS'];
  const missing = required.filter(name => !process.env[name]?.trim());
  if (missing.length) throw new Error('VAXI API configuration is incomplete.');
  const app = await NestFactory.create(AppModule, { rawBody: true, abortOnError: false });
  app.setGlobalPrefix('api/v1');
  app.useWebSocketAdapter(new WsAdapter(app, { maxPayload: 64 * 1024 }));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.enableCors({
    origin: process.env.WEB_ORIGINS!.split(',').map(origin => origin.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-ID', 'X-Tenant-ID'],
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const supplied = request.headers['x-request-id'];
    response.setHeader('X-Request-ID', typeof supplied === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(supplied) ? supplied : randomUUID());
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  await app.init();
  return app.getHttpAdapter().getInstance();
}

export default async function handler(request: Request, response: Response) {
  application ??= initialize().catch(error => { application = undefined; throw error; });
  try {
    const server = await application;
    return server(request, response);
  } catch (error) {
    // Log the failure class and message only (never configuration values) so Vercel runtime logs show why initialization failed.
    console.error('VAXI API initialization failed:', error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 500) : 'unknown error');
    return response.status(503).json({ status: 'unavailable' });
  }
}
