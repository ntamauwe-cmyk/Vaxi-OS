import { Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class KnowledgeEmbeddingsService {
  async embed(texts: string[]): Promise<number[][]> {
    const endpoint = process.env.VAXI_EMBEDDING_API_URL;
    const model = process.env.VAXI_EMBEDDING_MODEL;
    const key = process.env.VAXI_EMBEDDING_API_KEY;
    const dimensions = Number(process.env.VAXI_EMBEDDING_DIMENSIONS ?? 0);
    if (!endpoint || !model || !key || !Number.isInteger(dimensions) || dimensions < 1 || dimensions > 16_384) {
      throw new ServiceUnavailableException('VAXI embedding provider is not configured.');
    }
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new ServiceUnavailableException('VAXI embedding provider URL is invalid.');
    }
    if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('VAXI embedding provider must use HTTPS in production.');
    }
    if (texts.length < 1 || texts.length > 128 || texts.some((text) => !text || text.length > 8_000)) {
      throw new ServiceUnavailableException('VAXI embedding request is outside configured limits.');
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ model, input: texts, dimensions }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new ServiceUnavailableException('VAXI embedding provider could not be reached.');
    }
    if (!response.ok) throw new ServiceUnavailableException('VAXI embedding provider rejected the request.');

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ServiceUnavailableException('VAXI embedding provider returned invalid data.');
    }
    const rows = (data as { data?: Array<{ index?: number; embedding?: unknown }> })?.data;
    if (!Array.isArray(rows) || rows.length !== texts.length) {
      throw new ServiceUnavailableException('VAXI embedding provider returned an incomplete response.');
    }
    const vectors: number[][] = Array(texts.length);
    for (const row of rows) {
      if (!Number.isInteger(row.index) || row.index! < 0 || row.index! >= texts.length || vectors[row.index!]) {
        throw new ServiceUnavailableException('VAXI embedding provider returned invalid ordering.');
      }
      if (!Array.isArray(row.embedding) || row.embedding.length !== dimensions || row.embedding.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
        throw new ServiceUnavailableException('VAXI embedding provider returned an invalid vector.');
      }
      vectors[row.index!] = row.embedding as number[];
    }
    return vectors;
  }
}
