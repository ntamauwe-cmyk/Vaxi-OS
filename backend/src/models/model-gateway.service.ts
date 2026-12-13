import { BadGatewayException, BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException, HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SecretClient } from '@azure/keyvault-secrets';
import type Redis from 'ioredis';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import { AZURE_KEY_VAULT_CLIENT, REDIS_CLIENT } from '../tokens';
import type { CreateProviderConnectionDto } from './create-provider-connection.dto';
import type { GenerateModelDto } from './generate-model.dto';
import { vaxiMetrics } from '../telemetry';
import { DomainEventsService } from '../events/domain-events.service';

const providerAdmins = new Set(['owner', 'admin']);
const generationRoles = new Set(['owner', 'admin', 'developer', 'researcher']);
const logger = new Logger('ModelGatewayService');
const reserveModelUsageScript = `
local requests = tonumber(redis.call('GET', KEYS[1]) or '0')
local outputTokens = tonumber(redis.call('GET', KEYS[2]) or '0')
local requestLimit = tonumber(ARGV[1])
local outputLimit = tonumber(ARGV[2])
local reserve = tonumber(ARGV[3])
if requests + 1 > requestLimit or outputTokens + reserve > outputLimit then
  return {0, requests, outputTokens}
end
requests = redis.call('INCR', KEYS[1])
if requests == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[4]) end
outputTokens = redis.call('INCRBY', KEYS[2], reserve)
if outputTokens == reserve then redis.call('PEXPIRE', KEYS[2], ARGV[4]) end
return {1, requests, outputTokens}
`;
const officialEndpoints: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta',
  deepseek: 'https://api.deepseek.com/v1',
  mistral: 'https://api.mistral.ai/v1',
  xai: 'https://api.x.ai/v1',
  cohere: 'https://api.cohere.com/v2',
};

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
type Completion = { text: string; usage: { inputTokens?: number; outputTokens?: number } };

async function boundedJson(response: Response, maximumBytes = 2 * 1024 * 1024): Promise<any> {
  if (!response.body) throw new BadGatewayException('The model provider returned an empty response.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maximumBytes) {
        await reader.cancel();
        throw new BadGatewayException('The model provider response exceeded the VAXI size limit.');
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const body = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8');
    return JSON.parse(body);
  } catch {
    throw new BadGatewayException('The model provider returned invalid response data.');
  }
}

@Injectable()
export class ModelGatewayService {
  constructor(
    private readonly database: TenantDatabaseService,
    @Inject(AZURE_KEY_VAULT_CLIENT) private readonly keyVault: SecretClient | null,
    @Inject(REDIS_CLIENT) private readonly redis: Redis | null,
    private readonly domainEvents: DomainEventsService,
  ) {}

  async listProviders(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT connection.id, connection.provider, connection.display_name AS "displayName",
                connection.status, connection.created_at AS "createdAt",
                model.id AS "modelRegistryId", model.provider_model_id AS "providerModelId",
                model.display_name AS "modelDisplayName", model.status AS "modelStatus"
         FROM provider_connections connection
         LEFT JOIN model_registry model ON model.provider_connection_id = connection.id AND model.tenant_id = connection.tenant_id
         WHERE connection.tenant_id = $1
         ORDER BY connection.created_at DESC, model.display_name LIMIT 300`, [tenantId],
      );
      const connections = new Map<string, any>();
      for (const row of result.rows) {
        if (!connections.has(row.id)) connections.set(row.id, {
          id: row.id, provider: row.provider, displayName: row.displayName, status: row.status,
          createdAt: row.createdAt, models: [],
        });
        if (row.modelRegistryId) connections.get(row.id).models.push({
          id: row.modelRegistryId, providerModelId: row.providerModelId,
          displayName: row.modelDisplayName, status: row.modelStatus,
        });
      }
      return [...connections.values()];
    });
  }

  async listModels(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT model.id, model.provider_model_id AS "providerModelId", model.display_name AS "displayName",
                connection.provider, connection.display_name AS "connectionName"
         FROM model_registry model JOIN provider_connections connection
           ON connection.id = model.provider_connection_id AND connection.tenant_id = model.tenant_id
         WHERE model.tenant_id = $1 AND model.status = 'active' AND connection.status = 'active'
         ORDER BY connection.provider, model.display_name LIMIT 200`, [tenantId],
      );
      return result.rows;
    });
  }

  async usage(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    if (!this.redis) throw new ServiceUnavailableException('VAXI workspace model budgets are not configured.');
    const dateKey = new Date().toISOString().slice(0, 10);
    const requestLimit = this.integerSetting('VAXI_MAX_MODEL_REQUESTS_PER_TENANT_DAILY', 100, 1, 100_000);
    const outputTokenLimit = this.integerSetting('VAXI_MAX_MODEL_OUTPUT_TOKENS_PER_TENANT_DAILY', 50_000, 1_000, 10_000_000);
    try {
      const [requests, outputTokens] = await this.redis.mget(
        `vaxi:model-budget:${tenantId}:${dateKey}:requests`,
        `vaxi:model-budget:${tenantId}:${dateKey}:output-tokens`,
      );
      const requestCount = Number(requests ?? 0);
      const outputTokenCount = Number(outputTokens ?? 0);
      return {
        date: dateKey,
        requests: requestCount,
        requestLimit,
        outputTokens: outputTokenCount,
        outputTokenLimit,
        requestsRemaining: Math.max(0, requestLimit - requestCount),
        outputTokensRemaining: Math.max(0, outputTokenLimit - outputTokenCount),
      };
    } catch {
      throw new ServiceUnavailableException('VAXI could not read workspace model budget.');
    }
  }

  async createProvider(principal: VaxiPrincipal, input: CreateProviderConnectionDto) {
    const tenantId = this.requireTenant(principal);
    this.requireRole(principal, providerAdmins, 'Only workspace owners and admins can configure model providers.');
    if (!this.keyVault) throw new ServiceUnavailableException('Azure Key Vault is not configured for provider credentials.');
    if (!input.displayName.trim() || input.models.some((model) => !model.displayName.trim())) {
      throw new BadRequestException('Provider and model display names cannot be blank.');
    }
    const secretName = `vaxi-${tenantId.replaceAll('-', '')}-${input.provider}-${input.secretAlias.toLowerCase()}`;
    try {
      const secret = await this.keyVault.getSecret(secretName);
      if (!secret.value || secret.properties.enabled === false) {
        throw new BadRequestException('The configured Key Vault secret is empty or disabled.');
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      logger.warn('Provider setup could not read the tenant-scoped Key Vault secret.');
      throw new ServiceUnavailableException(`Create and enable the Key Vault secret ${secretName} before adding this provider.`);
    }
    return this.database.withTenant(principal, tenantId, async (client) => {
      try {
        const connection = await client.query(
          `INSERT INTO provider_connections
            (tenant_id, provider, display_name, secret_reference, status, created_by)
           VALUES ($1, $2, $3, $4, 'active', $5)
           RETURNING id, provider, display_name AS "displayName", status, created_at AS "createdAt"`,
          [tenantId, input.provider, input.displayName.trim(), secretName, principal.userId],
        );
        const models = [];
        for (const model of input.models) {
          const result = await client.query(
            `INSERT INTO model_registry
              (tenant_id, provider_connection_id, provider_model_id, display_name, capabilities, policy, status)
             VALUES ($1, $2, $3, $4, '["chat"]'::jsonb, $5::jsonb, 'active')
             RETURNING id, provider_model_id AS "providerModelId", display_name AS "displayName", status`,
            [tenantId, connection.rows[0].id, model.providerModelId, model.displayName.trim(), JSON.stringify({ maxOutputTokens: 4_096 })],
          );
          models.push(result.rows[0]);
        }
        await client.query(
          `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
           VALUES ($1, $2, 'model_provider.configured', 'provider_connection', $3, 'success', $4::jsonb)`,
          [tenantId, principal.userId, connection.rows[0].id, JSON.stringify({ provider: input.provider, modelCount: models.length })],
        );
        return { ...connection.rows[0], models };
      } catch (error: any) {
        if (error?.code === '23505') throw new ConflictException('A provider with this name or model ID already exists in this workspace.');
        throw error;
      }
    });
  }

  async disableProvider(principal: VaxiPrincipal, providerConnectionId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireRole(principal, providerAdmins, 'Only workspace owners and admins can disable model providers.');
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `UPDATE provider_connections SET status = 'disabled', updated_at = now()
         WHERE id = $1 AND tenant_id = $2 RETURNING id`, [providerConnectionId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('Provider connection was not found in this workspace.');
      await client.query(
        `UPDATE model_registry SET status = 'disabled' WHERE provider_connection_id = $1 AND tenant_id = $2`,
        [providerConnectionId, tenantId],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'model_provider.disabled', 'provider_connection', $3, 'success')`,
        [tenantId, principal.userId, providerConnectionId],
      );
      return { id: providerConnectionId, status: 'disabled' };
    });
  }

  async enableProvider(principal: VaxiPrincipal, providerConnectionId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireRole(principal, providerAdmins, 'Only workspace owners and admins can enable model providers.');
    if (!this.keyVault) throw new ServiceUnavailableException('Azure Key Vault is not configured for provider credentials.');
    const connection = await this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT secret_reference AS "secretReference" FROM provider_connections WHERE id = $1 AND tenant_id = $2`,
        [providerConnectionId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('Provider connection was not found in this workspace.');
      return result.rows[0];
    });
    try {
      const secret = await this.keyVault.getSecret(connection.secretReference);
      if (!secret.value || secret.properties.enabled === false) throw new Error('secret_unavailable');
    } catch {
      throw new ServiceUnavailableException('The provider credential cannot be enabled because its Key Vault secret is unavailable.');
    }
    return this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(`UPDATE provider_connections SET status = 'active', updated_at = now() WHERE id = $1 AND tenant_id = $2`, [providerConnectionId, tenantId]);
      await client.query(`UPDATE model_registry SET status = 'active' WHERE provider_connection_id = $1 AND tenant_id = $2`, [providerConnectionId, tenantId]);
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'model_provider.enabled', 'provider_connection', $3, 'success')`,
        [tenantId, principal.userId, providerConnectionId],
      );
      return { id: providerConnectionId, status: 'active' };
    });
  }

  async generate(principal: VaxiPrincipal, input: GenerateModelDto) {
    const tenantId = this.requireTenant(principal);
    this.requireRole(principal, generationRoles, 'Your workspace role cannot run paid model requests.');
    if (!input.messages.some((message) => message.role === 'user')) {
      throw new BadRequestException('Add at least one user message before generating a response.');
    }
    const totalCharacters = input.messages.reduce((sum, message) => sum + message.content.length, 0);
    if (totalCharacters > 30_000) throw new BadRequestException('Combined prompt content cannot exceed 30,000 characters.');
    const selected = await this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT model.id, model.provider_model_id AS "providerModelId", model.display_name AS "modelDisplayName",
                model.capabilities, model.policy, connection.provider,
                connection.secret_reference AS "secretReference", connection.status AS "connectionStatus"
         FROM model_registry model JOIN provider_connections connection
           ON connection.id = model.provider_connection_id AND connection.tenant_id = model.tenant_id
         WHERE model.id = $1 AND model.tenant_id = $2 AND model.status = 'active'`,
        [input.modelRegistryId, tenantId],
      );
      if (!result.rows[0] || result.rows[0].connectionStatus !== 'active') {
        throw new NotFoundException('An active model was not found in this workspace.');
      }
      return result.rows[0];
    });
    if (!(selected.capabilities as string[]).includes('chat')) throw new BadRequestException('This model is not registered for chat generation.');
    if (!this.keyVault) throw new ServiceUnavailableException('Azure Key Vault is not configured for provider credentials.');

    let credential: string;
    try {
      const secret = await this.keyVault.getSecret(selected.secretReference);
      if (!secret.value || secret.properties.enabled === false) throw new Error('secret_unavailable');
      credential = secret.value;
    } catch {
      throw new ServiceUnavailableException('The configured provider credential is unavailable in Azure Key Vault.');
    }
    const policy = (selected.policy ?? {}) as { maxOutputTokens?: number };
    const maxAllowed = Math.min(8_192, Math.max(1, Number(policy.maxOutputTokens ?? 4_096)));
    const maxTokens = Math.min(input.maxTokens ?? Math.min(2_048, maxAllowed), maxAllowed);
    const budgetDate = await this.reserveUsage(tenantId, maxTokens);
    const requestId = randomUUID();
    const startedAt = Date.now();
    let completion: Completion;
    try {
      completion = await this.callProvider(selected.provider, selected.providerModelId, credential, input.messages, maxTokens, input.temperature ?? 0.2);
      vaxiMetrics.modelRequest(selected.provider, 'success', Date.now() - startedAt, completion.usage.outputTokens);
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const statusCode = error instanceof HttpException ? error.getStatus() : 502;
      vaxiMetrics.modelRequest(selected.provider, 'error', durationMs);
      try {
        await this.database.withTenant(principal, tenantId, async (client) => {
          await client.query(
            `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
             VALUES ($1, $2, 'model.generation.failed', 'model_registry', $3, 'failure', $4::jsonb)`,
            [tenantId, principal.userId, selected.id, JSON.stringify({ provider: selected.provider, model: selected.providerModelId, durationMs, statusCode })],
          );
          await this.domainEvents.append(client, {
            tenantId, actorId: principal.userId, aggregateType: 'model_request', aggregateId: requestId,
            eventType: 'model_request.failed',
            payload: { modelRegistryId: selected.id, provider: selected.provider, durationMs, statusCode },
          });
        });
      } catch {
        logger.warn('Model failure audit could not be persisted; request and prompt data are omitted.');
      }
      throw error;
    }
    const durationMs = Date.now() - startedAt;
    await this.reconcileOutputUsage(tenantId, budgetDate, maxTokens, completion.usage.outputTokens);

    await this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'model.generation.completed', 'model_registry', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, selected.id, JSON.stringify({
          provider: selected.provider, model: selected.providerModelId, durationMs,
          inputTokens: completion.usage.inputTokens ?? null, outputTokens: completion.usage.outputTokens ?? null,
        })],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'model_request', aggregateId: requestId,
        eventType: 'model_request.completed',
        payload: {
          modelRegistryId: selected.id, provider: selected.provider, durationMs,
          inputTokens: completion.usage.inputTokens ?? null, outputTokens: completion.usage.outputTokens ?? null,
        },
      });
    });
    return {
      output: completion.text,
      provider: selected.provider,
      model: selected.providerModelId,
      displayName: selected.modelDisplayName,
      durationMs,
      usage: completion.usage,
      evaluation: { status: 'not_run' as const },
    };
  }

  private async reserveUsage(tenantId: string, outputTokens: number): Promise<string> {
    if (!this.redis) throw new ServiceUnavailableException('VAXI workspace model budgets are not configured.');
    const maxRequests = this.integerSetting('VAXI_MAX_MODEL_REQUESTS_PER_TENANT_DAILY', 100, 1, 100_000);
    const maxOutputTokens = this.integerSetting('VAXI_MAX_MODEL_OUTPUT_TOKENS_PER_TENANT_DAILY', 50_000, 1_000, 10_000_000);
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const expiresAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const ttl = Math.max(1, expiresAt - now.getTime());
    try {
      const result = await this.redis.eval(
        reserveModelUsageScript,
        2,
        `vaxi:model-budget:${tenantId}:${dateKey}:requests`,
        `vaxi:model-budget:${tenantId}:${dateKey}:output-tokens`,
        maxRequests,
        maxOutputTokens,
        outputTokens,
        ttl,
      ) as Array<number | string>;
      if (Number(result[0]) !== 1) throw new HttpException('This workspace has reached its daily model request or output-token budget.', 429);
      return dateKey;
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 429) throw error;
      throw new ServiceUnavailableException('VAXI could not reserve workspace model budget.');
    }
  }

  private async reconcileOutputUsage(tenantId: string, dateKey: string, reservedTokens: number, actualTokens?: number) {
    if (!this.redis || !Number.isInteger(actualTokens) || actualTokens! < 0 || actualTokens! > reservedTokens) return;
    const delta = actualTokens! - reservedTokens;
    try {
      await this.redis.incrby(`vaxi:model-budget:${tenantId}:${dateKey}:output-tokens`, delta);
    } catch {
      logger.warn('Workspace model budget reconciliation failed; the conservative reservation is retained.');
    }
  }

  private integerSetting(name: string, fallback: number, minimum: number, maximum: number): number {
    const value = Number(process.env[name] ?? fallback);
    return Number.isInteger(value) && value >= minimum && value <= maximum ? value : fallback;
  }

  private async callProvider(provider: string, model: string, secretValue: string, messages: ChatMessage[], maxTokens: number, temperature: number): Promise<Completion> {
    if (provider === 'cohere' && temperature > 1) {
      throw new BadRequestException('Cohere temperature cannot exceed 1.');
    }
    const signal = AbortSignal.timeout(60_000);
    let url: URL;
    let headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' };
    let body: Record<string, unknown>;

    if (provider === 'anthropic') {
      url = new URL('https://api.anthropic.com/v1/messages');
      headers = { ...headers, 'x-api-key': secretValue, 'anthropic-version': '2023-06-01' };
      body = {
        model, max_tokens: maxTokens,
        system: messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n\n'),
        messages: messages.filter((message) => message.role !== 'system').map((message) => ({ role: message.role, content: message.content })),
      };
    } else if (provider === 'google') {
      url = new URL(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`);
      headers['x-goog-api-key'] = secretValue;
      body = {
        systemInstruction: { parts: messages.filter((message) => message.role === 'system').map((message) => ({ text: message.content })) },
        contents: messages.filter((message) => message.role !== 'system').map((message) => ({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] })),
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      };
    } else if (provider === 'cohere') {
      url = new URL('https://api.cohere.com/v2/chat');
      headers.authorization = `Bearer ${secretValue}`;
      body = { model, messages, max_tokens: maxTokens, temperature, stream: false };
    } else {
      let endpoint: string | undefined = officialEndpoints[provider];
      let apiKey = secretValue;
      let apiVersion = process.env.AZURE_OPENAI_API_VERSION;
      if (provider === 'microsoft') {
        let config: { apiKey?: string; endpoint?: string; apiVersion?: string } = {};
        try { config = JSON.parse(secretValue); } catch { /* key can be held in Key Vault while endpoint stays in server configuration */ }
        apiKey = config.apiKey ?? secretValue;
        endpoint = config.endpoint ?? process.env.AZURE_OPENAI_ENDPOINT;
        apiVersion = config.apiVersion ?? apiVersion;
        if (!endpoint || !apiVersion) throw new ServiceUnavailableException('Azure OpenAI endpoint and API version configuration are missing.');
        const azureEndpoint = new URL(endpoint);
        if (azureEndpoint.protocol !== 'https:' || !/\.(openai\.azure\.com|cognitiveservices\.azure\.com)$/.test(azureEndpoint.hostname)) {
          throw new ServiceUnavailableException('Azure OpenAI endpoint must use a verified Azure OpenAI host.');
        }
        url = new URL(`/openai/deployments/${encodeURIComponent(model)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`, azureEndpoint);
        headers['api-key'] = apiKey;
        body = { messages, max_tokens: maxTokens, temperature };
      } else {
        if (provider === 'meta') endpoint = process.env.VAXI_META_OPENAI_COMPATIBLE_URL;
        if (!endpoint) throw new ServiceUnavailableException(`VAXI has no approved server endpoint configured for ${provider}.`);
        const base = new URL(endpoint);
        if (base.protocol !== 'https:') throw new ServiceUnavailableException('Model provider endpoints must use HTTPS.');
        url = new URL('chat/completions', `${base.toString().replace(/\/$/, '')}/`);
        headers.authorization = `Bearer ${apiKey}`;
        body = { model, messages, max_tokens: maxTokens, temperature, stream: false };
      }
    }

    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal, redirect: 'error' });
    } catch {
      throw new ServiceUnavailableException('The configured model provider could not be reached.');
    }
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) throw new ServiceUnavailableException('The model provider is temporarily unavailable or rate limited.');
      throw new BadGatewayException('The model provider rejected this request. Check its server-side model and credential configuration.');
    }
    const data = await boundedJson(response);
    let text = '';
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    if (provider === 'anthropic') {
      text = Array.isArray(data.content) ? data.content.filter((part: any) => part.type === 'text').map((part: any) => part.text).join('') : '';
      inputTokens = data.usage?.input_tokens;
      outputTokens = data.usage?.output_tokens;
    } else if (provider === 'google') {
      text = data.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? '').join('') ?? '';
      inputTokens = data.usageMetadata?.promptTokenCount;
      outputTokens = data.usageMetadata?.candidatesTokenCount;
    } else if (provider === 'cohere') {
      text = data.message?.content?.filter((part: any) => typeof part.text === 'string').map((part: any) => part.text).join('') ?? '';
      inputTokens = data.usage?.billed_units?.input_tokens;
      outputTokens = data.usage?.billed_units?.output_tokens;
    } else {
      const content = data.choices?.[0]?.message?.content;
      text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((part: any) => part.text ?? '').join('') : '';
      inputTokens = data.usage?.prompt_tokens;
      outputTokens = data.usage?.completion_tokens;
    }
    if (!text.trim()) throw new BadGatewayException('The model provider did not return text output.');
    return {
      text,
      usage: {
        ...(Number.isFinite(inputTokens) ? { inputTokens } : {}),
        ...(Number.isFinite(outputTokens) ? { outputTokens } : {}),
      },
    };
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }

  private requireRole(principal: VaxiPrincipal, roles: Set<string>, message: string) {
    if (!roles.has(principal.tenantRole ?? '')) throw new ForbiddenException(message);
  }
}
