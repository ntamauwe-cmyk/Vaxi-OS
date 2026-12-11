import './telemetry';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { WsAdapter } from '@nestjs/platform-ws';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const required = [
      'DATABASE_URL',
      'REDIS_URL',
      'ELASTICSEARCH_URL',
      'QDRANT_URL',
      'OIDC_ISSUER',
      'OIDC_AUDIENCE',
      'OIDC_JWKS_URL',
      'WEB_ORIGINS',
      'AZURE_KEY_VAULT_URL',
      'CLAMAV_HOST',
      'OTEL_EXPORTER_OTLP_ENDPOINT',
    ];
    const missing = required.filter((name) => !process.env[name]?.trim());
    if (!process.env.AZURE_STORAGE_CONNECTION_STRING && !process.env.AZURE_STORAGE_ACCOUNT_URL) {
      missing.push('AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_ACCOUNT_URL');
    }
    if (missing.length) {
      throw new Error(`Production configuration is incomplete: ${missing.join(', ')}`);
    }
  }

  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  app.useWebSocketAdapter(new WsAdapter(app, { maxPayload: 64 * 1024 }));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.enableCors({
    origin: (process.env.WEB_ORIGINS ?? 'http://localhost:3000').split(',').map((origin) => origin.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-ID', 'X-Tenant-ID'],
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const headerId = request.headers['x-request-id'];
    const suppliedId = Array.isArray(headerId) ? headerId[0] : headerId;
    const requestId = suppliedId && /^[A-Za-z0-9._-]{1,128}$/.test(suppliedId) ? suppliedId : randomUUID();
    response.setHeader('X-Request-ID', requestId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const port = Number(process.env.PORT ?? 4100);
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      url: process.env.GRPC_URL ?? '0.0.0.0:50051',
      package: 'vaxi.platform.v1',
      protoPath: join(__dirname, 'proto/vaxi.proto'),
      loader: { keepCase: false, longs: String, enums: String, defaults: true },
    },
  });
  await app.startAllMicroservices();
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
