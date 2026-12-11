import { BadRequestException, ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import type { CreateAgentDto } from './create-agent.dto';
import type { RunAgentDto } from './run-agent.dto';
import { ModelGatewayService } from '../models/model-gateway.service';
import { vaxiMetrics } from '../telemetry';
import { DomainEventsService } from '../events/domain-events.service';

const agentAuthors = new Set(['owner', 'admin', 'developer', 'researcher']);

@Injectable()
export class AgentsService {
  constructor(
    private readonly database: TenantDatabaseService,
    private readonly modelGateway: ModelGatewayService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  list(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT agent.id, agent.name, agent.purpose, agent.risk_tier AS "riskTier",
                agent.status, agent.version, agent.created_at AS "createdAt",
                count(node.id)::int AS "nodeCount"
         FROM agents agent LEFT JOIN agent_nodes node
           ON node.agent_id = agent.id AND node.tenant_id = agent.tenant_id
         WHERE agent.tenant_id = $1
         GROUP BY agent.id
         ORDER BY agent.created_at DESC
         LIMIT 100`,
        [tenantId],
      );
      return result.rows;
    });
  }

  get(principal: VaxiPrincipal, agentId: string) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT id, name, purpose, instructions, risk_tier AS "riskTier", status,
                version, created_at AS "createdAt"
         FROM agents WHERE id = $1 AND tenant_id = $2`,
        [agentId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('Agent was not found in this workspace.');
      const [nodes, edges] = await Promise.all([
        client.query(
          `SELECT id, node_type AS "nodeType", position
           FROM agent_nodes WHERE agent_id = $1 AND tenant_id = $2 ORDER BY created_at`,
          [agentId, tenantId],
        ),
        client.query(
          `SELECT id, source_node_id AS "sourceNodeId", target_node_id AS "targetNodeId",
                  source_port AS "sourcePort", target_port AS "targetPort"
           FROM agent_edges WHERE agent_id = $1 AND tenant_id = $2 ORDER BY created_at`,
          [agentId, tenantId],
        ),
      ]);
      return { ...result.rows[0], nodes: nodes.rows, edges: edges.rows, executionEnabled: false };
    });
  }

  async remove(principal: VaxiPrincipal, agentId: string) {
    const tenantId = this.requireTenant(principal);
    if (!agentAuthors.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot remove agents.');
    return this.database.withTenant(principal, tenantId, async (client) => {
      const deleted = await client.query(
        `DELETE FROM agents WHERE id = $1 AND tenant_id = $2 RETURNING id`, [agentId, tenantId],
      );
      if (!deleted.rows[0]) throw new NotFoundException('Agent was not found in this workspace.');
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'agent.deleted', 'agent', $3, 'success')`, [tenantId, principal.userId, agentId],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'agent', aggregateId: agentId,
        eventType: 'agent.deleted', payload: { deleted: true },
      });
      return { id: agentId, deleted: true };
    });
  }

  async activate(principal: VaxiPrincipal, agentId: string) {
    const tenantId = this.requireTenant(principal);
    if (!['owner', 'admin'].includes(principal.tenantRole ?? '')) throw new ForbiddenException('Only workspace owners and admins can activate agents.');
    return this.database.withTenant(principal, tenantId, async (client) => {
      const selected = await client.query(
        `SELECT id, risk_tier AS "riskTier" FROM agents WHERE id = $1 AND tenant_id = $2 FOR UPDATE`, [agentId, tenantId],
      );
      const agent = selected.rows[0];
      if (!agent) throw new NotFoundException('Agent was not found in this workspace.');
      if (agent.riskTier === 'elevated') throw new BadRequestException('Elevated-risk agents require a human approval service, which is not configured.');
      const nodes = await client.query(`SELECT node_type AS type FROM agent_nodes WHERE agent_id = $1 AND tenant_id = $2`, [agentId, tenantId]);
      const unsupported = nodes.rows.filter((node) => node.type !== 'Prompt');
      if (unsupported.length) throw new BadRequestException('Only Prompt nodes can be activated until the required tool services are configured.');
      const result = await client.query(
        `UPDATE agents SET status = 'active', updated_at = now(), version = version + 1
         WHERE id = $1 AND tenant_id = $2 RETURNING id, status, version`, [agentId, tenantId],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'agent.activated', 'agent', $3, 'success')`, [tenantId, principal.userId, agentId],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'agent', aggregateId: agentId,
        eventType: 'agent.activated', payload: { status: result.rows[0].status, version: result.rows[0].version },
      });
      return result.rows[0];
    });
  }

  async run(principal: VaxiPrincipal, agentId: string, input: RunAgentDto) {
    const tenantId = this.requireTenant(principal);
    if (!agentAuthors.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot run agents.');
    const agent = await this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT id, name, purpose, instructions, risk_tier AS "riskTier", status
         FROM agents WHERE id = $1 AND tenant_id = $2`, [agentId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('Agent was not found in this workspace.');
      if (result.rows[0].status !== 'active') throw new BadRequestException('Activate this agent before running it.');
      const nodes = await client.query(`SELECT node_type FROM agent_nodes WHERE agent_id = $1 AND tenant_id = $2`, [agentId, tenantId]);
      if (!nodes.rows.length || nodes.rows.some((node) => node.node_type !== 'Prompt')) {
        throw new BadRequestException('This agent contains nodes without configured secure execution services.');
      }
      return result.rows[0];
    });
    const system = [
      `You are the VAXI workspace agent "${agent.name}".`,
      `Purpose: ${agent.purpose}`,
      agent.instructions ? `Instructions: ${agent.instructions}` : '',
      'Stay within this purpose. Do not claim that tools, data sources, or actions were accessed unless they appear in the conversation.',
    ].filter(Boolean).join('\n');
    let result: Awaited<ReturnType<ModelGatewayService['generate']>>;
    try {
      result = await this.modelGateway.generate(principal, {
        modelRegistryId: input.modelRegistryId,
        messages: [{ role: 'system', content: system }, { role: 'user', content: input.input }],
        maxTokens: 2_048,
        temperature: 0.2,
      });
    } catch (error) {
      vaxiMetrics.agentRun('error');
      try {
        const statusCode = error instanceof HttpException ? error.getStatus() : 502;
        await this.database.withTenant(principal, tenantId, async (client) => {
          await client.query(
            `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
             VALUES ($1, $2, 'agent.run_failed', 'agent', $3, 'failure', $4::jsonb)`,
            [tenantId, principal.userId, agentId, JSON.stringify({ statusCode })],
          );
          await this.domainEvents.append(client, {
            tenantId, actorId: principal.userId, aggregateType: 'agent', aggregateId: agentId,
            eventType: 'agent.run_failed', payload: { statusCode },
          });
        });
      } catch {
        // Preserve the original failure without persisting prompts or provider messages.
      }
      throw error;
    }
    vaxiMetrics.agentRun('success');
    await this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'agent.run_completed', 'agent', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, agentId, JSON.stringify({ model: result.model, provider: result.provider, durationMs: result.durationMs })],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'agent', aggregateId: agentId,
        eventType: 'agent.run_completed',
        payload: { model: result.model, provider: result.provider, durationMs: result.durationMs },
      });
    });
    return { agentId, agentName: agent.name, ...result };
  }

  create(principal: VaxiPrincipal, input: CreateAgentDto) {
    const tenantId = this.requireTenant(principal);
    if (!agentAuthors.has(principal.tenantRole ?? '')) {
      throw new ForbiddenException('Your workspace role cannot create agents.');
    }

    const nodes = input.nodes ?? [];
    const edges = input.edges ?? [];
    const nodeClientIds = new Set(nodes.map((node) => node.clientId));
    if (nodeClientIds.size !== nodes.length) throw new BadRequestException('Agent node identifiers must be unique.');
    for (const edge of edges) {
      if (!nodeClientIds.has(edge.sourceClientId) || !nodeClientIds.has(edge.targetClientId)) {
        throw new BadRequestException('Every workflow connection must reference nodes in this agent.');
      }
      if (edge.sourceClientId === edge.targetClientId) throw new BadRequestException('A workflow node cannot connect to itself.');
    }

    return this.database.withTenant(principal, tenantId, async (client) => {
      const agentId = randomUUID();
      const created = await client.query(
        `INSERT INTO agents (id, tenant_id, created_by, name, purpose, instructions, risk_tier)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, purpose, risk_tier AS "riskTier", status, version, created_at AS "createdAt"`,
        [agentId, tenantId, principal.userId, input.name, input.purpose, input.instructions ?? '', input.riskTier],
      );
      const nodeIds = new Map<string, string>();
      for (const node of nodes) {
        const id = randomUUID();
        nodeIds.set(node.clientId, id);
        await client.query(
          `INSERT INTO agent_nodes (id, tenant_id, agent_id, node_type, position)
           VALUES ($1, $2, $3, $4, $5::jsonb)`,
          [id, tenantId, agentId, node.nodeType, JSON.stringify({ x: node.x, y: node.y })],
        );
      }
      for (const edge of edges) {
        await client.query(
          `INSERT INTO agent_edges
            (tenant_id, agent_id, source_node_id, target_node_id, source_port, target_port)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [tenantId, agentId, nodeIds.get(edge.sourceClientId), nodeIds.get(edge.targetClientId), edge.sourcePort ?? 'output', edge.targetPort ?? 'input'],
        );
      }
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'agent.created', 'agent', $3, 'success')`,
        [tenantId, principal.userId, agentId],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'agent', aggregateId: agentId,
        eventType: 'agent.created', payload: { riskTier: input.riskTier, nodeCount: nodes.length },
      });
      return { ...created.rows[0], nodeCount: nodes.length, executionEnabled: false };
    });
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }
}
