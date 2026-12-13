import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from './tenant-database.service';
import type { CreateTenantDto } from './create-tenant.dto';
import { DomainEventsService } from '../events/domain-events.service';
import type { ListDomainEventsDto } from '../events/list-domain-events.dto';

@Injectable()
export class TenantsService {
  constructor(
    private readonly database: TenantDatabaseService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  listForUser(principal: VaxiPrincipal) {
    return this.database.withUser(principal, async (client) => {
      const result = await client.query(
        `SELECT tenant.id, tenant.name, tenant.slug, membership.role
         FROM tenant_memberships membership
         JOIN tenants tenant ON tenant.id = membership.tenant_id
         WHERE membership.user_id = $1 AND membership.status = 'active'
         ORDER BY tenant.name`,
        [principal.userId],
      );
      return result.rows;
    });
  }

  listEvents(principal: VaxiPrincipal, query: ListDomainEventsDto) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, (client) =>
      this.domainEvents.list(client, tenantId, query.cursor, query.limit),
    );
  }

  listActivity(principal: VaxiPrincipal, query: ListDomainEventsDto) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, (client) =>
      this.domainEvents.listActivity(client, tenantId, query.cursor, query.limit),
    );
  }

  create(principal: VaxiPrincipal, input: CreateTenantDto) {
    const tenantId = randomUUID();
    return this.database.withTenant(principal, tenantId, async (client) => {
      const created = await client.query(
        `INSERT INTO tenants (id, name, slug, created_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id, name, slug`,
        [tenantId, input.name.trim(), input.slug, principal.userId],
      );
      if (!created.rows[0]) throw new ConflictException('That workspace address is already in use.');

      await client.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
         VALUES ($1, $2, 'owner', 'active')`,
        [tenantId, principal.userId],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'tenant.created', 'tenant', $3, 'success')`,
        [tenantId, principal.userId, tenantId],
      );
      await this.domainEvents.append(client, {
        tenantId,
        actorId: principal.userId,
        aggregateType: 'tenant',
        aggregateId: tenantId,
        eventType: 'tenant.created',
        payload: { name: input.name.trim(), slug: input.slug },
      });
      return { ...created.rows[0], role: 'owner' };
    });
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }
}
