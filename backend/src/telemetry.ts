import { metrics } from '@opentelemetry/api';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';

const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim().replace(/\/+$/, '');
const sdk = endpoint ? new NodeSDK({
  serviceName: process.env.OTEL_SERVICE_NAME?.trim() || 'vaxi-api',
  traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
  metricReaders: [new PeriodicExportingMetricReader({
    exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
    exportIntervalMillis: 15_000,
  })],
  instrumentations: [getNodeAutoInstrumentations({
    '@opentelemetry/instrumentation-http': {
      disableOutgoingRequestInstrumentation: true,
      requestHook: (span, request) => {
        if (!('url' in request) || typeof request.url !== 'string') return;
        const path = request.url.split('?')[0] || '/';
        span.setAttribute('http.target', path);
        span.setAttribute('url.path', path);
        span.setAttribute('url.query', '');
        const host = request.headers.host;
        if (typeof host === 'string') span.setAttribute('url.full', `http://${host}${path}`);
      },
    },
    '@opentelemetry/instrumentation-ioredis': { enabled: false },
    '@opentelemetry/instrumentation-fs': { enabled: false },
  })],
}) : null;

if (sdk) {
  sdk.start();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => { void sdk.shutdown().catch(() => undefined); });
  }
}

const meter = metrics.getMeter('vaxi-api', '0.1.0');
const modelRequests = meter.createCounter('vaxi.model.requests', { description: 'Model gateway request outcomes.' });
const modelLatency = meter.createHistogram('vaxi.model.request.duration', { unit: 'ms', description: 'Model gateway request duration.' });
const modelOutputTokens = meter.createCounter('vaxi.model.output_tokens', { unit: '{token}', description: 'Provider-reported model output tokens.' });
const agentRuns = meter.createCounter('vaxi.agent.runs', { description: 'Workspace agent run outcomes.' });
const trainingJobs = meter.createCounter('vaxi.training.jobs', { description: 'Workspace training job lifecycle changes.' });
const evaluations = meter.createCounter('vaxi.evaluations', { description: 'Workspace response evaluation outcomes.' });

export const vaxiMetrics = {
  modelRequest(provider: string, status: 'success' | 'error', durationMs: number, outputTokens?: number) {
    const attributes = { provider, status };
    modelRequests.add(1, attributes);
    modelLatency.record(durationMs, attributes);
    if (outputTokens && outputTokens > 0) modelOutputTokens.add(outputTokens, { provider });
  },
  agentRun(status: 'success' | 'error') { agentRuns.add(1, { status }); },
  trainingJob(action: 'created' | 'queued' | 'completed' | 'cancelled') { trainingJobs.add(1, { action }); },
  evaluation(status: 'judged' | 'human_review_required' | 'error') { evaluations.add(1, { status }); },
};
