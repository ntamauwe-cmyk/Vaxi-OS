import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, seconds } from '@nestjs/throttler';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { DataPlaneModule } from './data-plane.module';
import { HealthModule } from './health/health.module';
import { SystemResolver } from './system.resolver';
import { TransportGateway } from './transport.gateway';
import { PlatformGrpcController } from './grpc/platform.controller';
import { OidcAuthGuard } from './auth/oidc-auth.guard';
import { OidcTokenVerifier } from './auth/oidc-token-verifier.service';
import { IdentityModule } from './auth/identity.module';
import { TenantsModule } from './tenants/tenants.module';
import { TrainingModule } from './training/training.module';
import { AgentsModule } from './agents/agents.module';
import { EvaluationModule } from './evaluation/evaluation.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { CoursesModule } from './courses/courses.module';
import { ModelsModule } from './models/models.module';
import { ResearchModule } from './research/research.module';
import { DomainEventsModule } from './events/domain-events.module';
import { POSTGRES_POOL } from './tokens';
import { PostgresThrottlerStorage } from './postgres-throttler.storage';
import type { Pool } from 'pg';

const throttlers = [{ name: 'default', ttl: seconds(60), limit: 120 }];

@Module({
  imports: [
    DataPlaneModule,
    DomainEventsModule,
    HealthModule,
    IdentityModule,
    TenantsModule,
    TrainingModule,
    AgentsModule,
    EvaluationModule,
    AnalyticsModule,
    MarketplaceModule,
    KnowledgeModule,
    CoursesModule,
    ModelsModule,
    ResearchModule,
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      useGlobalPrefix: true,
      sortSchema: true,
      introspection: process.env.NODE_ENV !== 'production',
      context: ({ req, res, extra }: { req?: unknown; res: unknown; extra?: { request?: unknown } }) => ({
        req: req ?? extra?.request,
        res,
      }),
      fieldResolverEnhancers: ['guards'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [POSTGRES_POOL],
      useFactory: (postgres: Pool | null) => ({
        throttlers,
        ...(postgres ? { storage: new PostgresThrottlerStorage(postgres) } : {}),
      }),
    }),
  ],
  controllers: [PlatformGrpcController],
  providers: [
    SystemResolver,
    TransportGateway,
    OidcTokenVerifier,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OidcAuthGuard },
  ],
})
export class AppModule {}
