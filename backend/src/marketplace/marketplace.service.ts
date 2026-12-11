import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import type { CreateMarketplaceAssetDto } from './create-marketplace-asset.dto';
import { DomainEventsService } from '../events/domain-events.service';

const assetAuthors = new Set(['owner', 'admin', 'developer', 'researcher', 'business']);

@Injectable()
export class MarketplaceService {
  constructor(
    private readonly database: TenantDatabaseService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  list(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT id, asset_type AS "assetType", name, description, license, status,
                review_status AS "reviewStatus", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM marketplace_assets WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`, [tenantId],
      );
      return result.rows;
    });
  }

  create(principal: VaxiPrincipal, input: CreateMarketplaceAssetDto) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `INSERT INTO marketplace_assets (tenant_id, created_by, asset_type, name, description, license)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, asset_type AS "assetType", name, description, license, status,
                   review_status AS "reviewStatus", created_at AS "createdAt"`,
        [tenantId, principal.userId, input.assetType, input.name.trim(), input.description.trim(), input.license],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'marketplace_asset.created', 'marketplace_asset', $3, 'success')`, [tenantId, principal.userId, result.rows[0].id],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'marketplace_asset', aggregateId: result.rows[0].id,
        eventType: 'marketplace_asset.created', payload: { assetType: input.assetType, license: input.license },
      });
      return result.rows[0];
    });
  }

  submitForReview(principal: VaxiPrincipal, assetId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `UPDATE marketplace_assets SET status = 'pending_review', review_status = 'pending', updated_at = now()
         WHERE id = $1 AND tenant_id = $2 AND status = 'draft'
         RETURNING id, status, review_status AS "reviewStatus"`, [assetId, tenantId],
      );
      if (!result.rows[0]) {
        const exists = await client.query(`SELECT id FROM marketplace_assets WHERE id = $1 AND tenant_id = $2`, [assetId, tenantId]);
        if (!exists.rows[0]) throw new NotFoundException('Marketplace draft was not found in this workspace.');
        throw new ConflictException('Only a draft can be submitted for review.');
      }
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'marketplace_asset.review_requested', 'marketplace_asset', $3, 'success')`, [tenantId, principal.userId, assetId],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'marketplace_asset', aggregateId: assetId,
        eventType: 'marketplace_asset.review_requested', payload: { reviewStatus: result.rows[0].reviewStatus },
      });
      return { ...result.rows[0], publication: 'blocked_until_platform_review_and_billing_are_configured' };
    });
  }

  private requireAuthor(principal: VaxiPrincipal) {
    if (!assetAuthors.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot manage marketplace drafts.');
  }

  private requireTenant(principal: VaxiPrincipal) {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }
}
