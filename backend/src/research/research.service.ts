import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import type { VaxiPrincipal } from '../auth/identity.service';
import { ModelGatewayService } from '../models/model-gateway.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import { DomainEventsService } from '../events/domain-events.service';
import { GenerateResearchArtifactDto } from './research.dto';

const researchRoles = new Set(['owner', 'admin', 'developer', 'researcher']);
const sources = [
  { id: 'openai', name: 'OpenAI News', url: 'https://openai.com/news/rss.xml' },
  { id: 'deepmind', name: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml' },
  { id: 'huggingface', name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml' },
  { id: 'arxiv-ai', name: 'arXiv AI', url: 'https://export.arxiv.org/rss/cs.AI' },
];
const manualSources = [
  { name: 'Anthropic', url: 'https://www.anthropic.com/research', mode: 'Official research page · manual review' },
  { name: 'Microsoft Research', url: 'https://www.microsoft.com/en-us/research/', mode: 'Official research page · manual review' },
  { name: 'Meta AI', url: 'https://ai.meta.com/research/', mode: 'Official research page · manual review' },
  { name: 'NVIDIA', url: 'https://www.nvidia.com/en-us/research/', mode: 'Official research page · manual review' },
];
const parser = new XMLParser({ ignoreAttributes: false, processEntities: false, htmlEntities: true, maxNestedTags: 30, trimValues: true });
type ResearchItem = { id: string; source: string; title: string; link: string; publishedAt: string | null; excerpt: string };

@Injectable()
export class ResearchService {
  constructor(
    private readonly models: ModelGatewayService,
    private readonly database: TenantDatabaseService,
    private readonly domainEvents: DomainEventsService = new DomainEventsService(),
  ) {}

  async feeds(principal: VaxiPrincipal) {
    this.authorize(principal);
    const settled = await Promise.all(sources.map(async (source) => {
      try {
        const response = await fetch(source.url, { headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(7000), redirect: 'error' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const contentLength = Number(response.headers.get('content-length') ?? 0);
        if (contentLength > 1_000_000) throw new Error('Feed exceeds the size limit');
        const xml = await response.text();
        if (Buffer.byteLength(xml, 'utf8') > 1_000_000) throw new Error('Feed exceeds the size limit');
        const document = parser.parse(xml);
        const raw = document?.rss?.channel?.item ?? document?.feed?.entry ?? document?.RDF?.item ?? [];
        const entries = (Array.isArray(raw) ? raw : [raw]).slice(0, 25).map((entry: any) => this.normalizeItem(source.id, entry)).filter((entry: ResearchItem | null): entry is ResearchItem => !!entry);
        await this.remember(principal, entries);
        return { source: source.name, status: 'connected', items: entries };
      } catch {
        return { source: source.name, status: 'unavailable', items: [] as ResearchItem[] };
      }
    }));
    return { sources: [...settled, ...manualSources.map((source) => ({ source: source.name, status: 'manual', url: source.url, mode: source.mode, items: [] as ResearchItem[] }))], refreshedAt: new Date().toISOString() };
  }

  async generate(principal: VaxiPrincipal, input: GenerateResearchArtifactDto) {
    this.authorize(principal);
    const ids = input.sourceItemIds.split(',').map((id) => id.trim()).filter(Boolean);
    if (!ids.length || ids.length > 5 || new Set(ids).size !== ids.length || ids.some((id) => !/^[a-f0-9-]{36}$/i.test(id))) throw new BadRequestException('Select one to five distinct feed items.');
    const found = await this.recall(principal, ids);
    const entries = ids.map((id) => {
      const entry = found.get(id);
      if (!entry) throw new BadRequestException('A selected source expired. Refresh feeds and select it again.');
      return entry;
    });
    const instructions = input.format === 'summary'
      ? 'Create a concise, accurate research summary from only the supplied sources.'
      : input.format === 'tutorial'
        ? 'Create a practical tutorial grounded only in the supplied sources. Label any inference and do not invent claims.'
        : 'Create an executive research report grounded only in the supplied sources. Separate evidence, implications, and open questions.';
    const sourceText = entries.map((entry, index) => `[${index + 1}] ${entry.title}\nSource: ${entry.source}\nPublished: ${entry.publishedAt ?? 'date unavailable'}\nURL: ${entry.link}\nExcerpt: ${entry.excerpt}`).join('\n\n');
    const runId = randomUUID();
    const tenantId = principal.tenantId!;
    const runPayload = { format: input.format, modelId: input.modelId, sourceCount: entries.length };
    await this.recordRun(principal, tenantId, runId, 'research_run.started', runPayload);
    let result: Awaited<ReturnType<ModelGatewayService['generate']>>;
    try {
      result = await this.models.generate(principal, {
        modelRegistryId: input.modelId,
        messages: [
          { role: 'system', content: `${instructions} Use bracket citations such as [1] that match the source list. State when information is insufficient. Do not claim independent verification.` },
          { role: 'user', content: `Title: ${input.title.trim()}\n\n${sourceText}` },
        ],
        maxTokens: 1800,
        temperature: 0.2,
      });
    } catch (error) {
      await this.recordRun(principal, tenantId, runId, 'research_run.failed', runPayload);
      throw error;
    }
    await this.recordRun(principal, tenantId, runId, 'research_run.completed', runPayload);
    return { title: input.title.trim(), format: input.format, content: result.output, citations: entries.map((entry, index) => ({ number: index + 1, title: entry.title, source: entry.source, url: entry.link, publishedAt: entry.publishedAt })) };
  }

  private recordRun(
    principal: VaxiPrincipal,
    tenantId: string,
    runId: string,
    eventType: 'research_run.started' | 'research_run.completed' | 'research_run.failed',
    payload: Record<string, string | number | boolean | null>,
  ) {
    return this.database.withTenant(principal, tenantId, (client) => this.domainEvents.append(client, {
      tenantId, actorId: principal.userId, aggregateType: 'research_run', aggregateId: runId, eventType, payload,
    }));
  }

  private authorize(principal: VaxiPrincipal) {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    if (!researchRoles.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot use research generation.');
  }

  private async remember(principal: VaxiPrincipal, entries: ResearchItem[]) {
    if (!entries.length) return;
    const tenantId = principal.tenantId!;
    await this.database.withTenant(principal, tenantId, async (client) => {
      for (const entry of entries) {
        await client.query(
          `INSERT INTO research_feed_items (tenant_id, user_id, item_id, source, title, link, published_at, excerpt)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (tenant_id, user_id, item_id) DO NOTHING`,
          [tenantId, principal.userId, entry.id, entry.source, entry.title, entry.link, entry.publishedAt, entry.excerpt],
        );
      }
    });
  }

  private async recall(principal: VaxiPrincipal, ids: string[]): Promise<Map<string, ResearchItem>> {
    const tenantId = principal.tenantId!;
    const rows = await this.database.withTenant(principal, tenantId, async (client) => (await client.query(
      `SELECT item_id AS id, source, title, link, published_at AS "publishedAt", excerpt
       FROM research_feed_items
       WHERE tenant_id = $1 AND user_id = $2 AND item_id = ANY($3::uuid[]) AND expires_at > now()`,
      [tenantId, principal.userId, ids],
    )).rows);
    return new Map(rows.map((row: any) => [row.id, { ...row, publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null } as ResearchItem]));
  }

  private normalizeItem(source: string, entry: any): ResearchItem | null {
    const title = this.text(entry.title?.['#text'] ?? entry.title);
    const link = this.text(typeof entry.link === 'object' ? entry.link['@_href'] ?? entry.link['#text'] : entry.link ?? entry.id ?? entry.guid);
    if (!title || !link) return null;
    let safeLink: URL;
    try { safeLink = new URL(link); } catch { return null; }
    if (safeLink.protocol !== 'https:') return null;
    const excerpt = this.text(entry.description ?? entry.summary ?? entry.content?.['#text'] ?? entry.content ?? '');
    const published = this.text(entry.pubDate ?? entry.published ?? entry.updated ?? '');
    const publishedAt = published && !Number.isNaN(Date.parse(published)) ? new Date(published).toISOString() : null;
    return { id: crypto.randomUUID(), source, title: title.slice(0, 300), link: safeLink.toString(), publishedAt, excerpt: excerpt.slice(0, 2500) };
  }

  private text(value: unknown): string {
    if (typeof value !== 'string' && typeof value !== 'number') return '';
    return String(value).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim();
  }
}
