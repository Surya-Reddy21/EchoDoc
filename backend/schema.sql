-- =============================================================================
-- RAG Application — Neon DB Schema
-- Run this once in your Neon SQL Editor, or let the backend auto-run it.
-- =============================================================================

-- 1. Enable pgvector extension (requires Neon DB — it ships with pgvector)
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Documents table
--    id        : UUID primary key, auto-generated
--    content   : The raw text chunk
--    embedding : 384-dimensional vector (all-MiniLM-L6-v2 output dimension)
--    metadata  : Flexible JSONB payload (source filename, chunk index, etc.)
CREATE TABLE IF NOT EXISTS documents (
  id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  content   TEXT        NOT NULL,
  embedding vector(384) NOT NULL,
  metadata  JSONB       NOT NULL DEFAULT '{}'
);

-- 3. HNSW index for fast approximate nearest-neighbour cosine search
--    HNSW is available in pgvector >= 0.5.0 (Neon supports it natively)
CREATE INDEX IF NOT EXISTS documents_embedding_hnsw_idx
  ON documents
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Optional: IVFFlat index (use instead of HNSW for pgvector < 0.5.0)
-- CREATE INDEX IF NOT EXISTS documents_embedding_ivfflat_idx
--   ON documents
--   USING ivfflat (embedding vector_cosine_ops)
--   WITH (lists = 100);
