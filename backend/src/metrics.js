// backend/src/metrics.js
//
// Central place for all Prometheus metric definitions.
// Import the specific metrics you need in each service/route file.

import client from 'prom-client';

const register = new client.Registry();

// Free system metrics: CPU, memory, event loop lag, GC stats.
// Useful on its own for showing resource usage on a local-LLM box.
client.collectDefaultMetrics({ register });

// ---------- /ask end-to-end ----------
const askRequestDuration = new client.Histogram({
  name: 'ask_request_duration_seconds',
  help: 'Total time from question received to answer returned',
  buckets: [0.5, 1, 2, 3, 5, 8, 13, 20, 30],
});

const askRequestsTotal = new client.Counter({
  name: 'ask_requests_total',
  help: 'Total /ask requests',
  labelNames: ['status'], // 'success' | 'error'
});

// ---------- /upload ----------
const uploadDuration = new client.Histogram({
  name: 'upload_duration_seconds',
  help: 'Time to process and store an uploaded PDF',
  buckets: [0.5, 1, 2, 5, 10, 20, 40],
});

const uploadsTotal = new client.Counter({
  name: 'uploads_total',
  help: 'Total upload attempts',
  labelNames: ['status'],
});

const chunksStoredTotal = new client.Counter({
  name: 'chunks_stored_total',
  help: 'Total chunks stored across all uploads',
});

// ---------- embedder.js ----------
const embeddingDuration = new client.Histogram({
  name: 'embedding_duration_seconds',
  help: 'Time to embed a single chunk or query',
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2],
});

const embeddingErrorsTotal = new client.Counter({
  name: 'embedding_errors_total',
  help: 'Total embedding failures',
});

// ---------- vectorStore.js ----------
const vectorSearchDuration = new client.Histogram({
  name: 'vector_search_duration_seconds',
  help: 'pgvector similarity search time',
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
});

const vectorSearchResultsCount = new client.Histogram({
  name: 'vector_search_results_count',
  help: 'Number of chunks returned per search (tune TOP_K against this)',
  buckets: [0, 1, 2, 3, 5, 8, 10, 20],
});

const dbErrorsTotal = new client.Counter({
  name: 'db_errors_total',
  help: 'Total Postgres/pgvector errors',
  labelNames: ['operation'], // 'insert' | 'search'
});

// ---------- llm.js ----------
const llmInferenceDuration = new client.Histogram({
  name: 'llm_inference_duration_seconds',
  help: 'LM Studio local inference time',
  buckets: [0.5, 1, 2, 5, 10, 20, 30, 60],
});

const llmTokensTotal = new client.Counter({
  name: 'llm_tokens_total',
  help: 'Total tokens processed by the local LLM',
  labelNames: ['type'], // 'prompt' | 'completion'
});

const llmErrorsTotal = new client.Counter({
  name: 'llm_errors_total',
  help: 'Total LLM call failures (e.g. LM Studio unreachable)',
});

// Register everything
[
  askRequestDuration, askRequestsTotal,
  uploadDuration, uploadsTotal, chunksStoredTotal,
  embeddingDuration, embeddingErrorsTotal,
  vectorSearchDuration, vectorSearchResultsCount, dbErrorsTotal,
  llmInferenceDuration, llmTokensTotal, llmErrorsTotal,
].forEach((metric) => register.registerMetric(metric));

export {
  register,
  askRequestDuration,
  askRequestsTotal,
  uploadDuration,
  uploadsTotal,
  chunksStoredTotal,
  embeddingDuration,
  embeddingErrorsTotal,
  vectorSearchDuration,
  vectorSearchResultsCount,
  dbErrorsTotal,
  llmInferenceDuration,
  llmTokensTotal,
  llmErrorsTotal,
};