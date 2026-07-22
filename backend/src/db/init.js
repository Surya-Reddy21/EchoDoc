import pool from './pool.js';
import logger from '../logger.js';

/**
 * Initialises the database schema on startup.
 * - Enables the pgvector extension
 * - Creates the `documents` table (if not exists)
 * - Creates an HNSW index for fast cosine similarity search
 *
 * Exits the process with code 1 if initialisation fails.
 */
export async function initDb() {
  const client = await pool.connect();
  try {
    logger.info('[DB] Running schema initialisation…');

    await client.query('BEGIN');

    // Enable pgvector extension
    await client.query('CREATE EXTENSION IF NOT EXISTS vector');

    // Create documents table
    await client.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        content   TEXT        NOT NULL,
        embedding vector(384) NOT NULL,
        metadata  JSONB       NOT NULL DEFAULT '{}'
      )
    `);

    // HNSW index for cosine similarity (requires pgvector >= 0.5.0)
    // Falls back gracefully — if already exists, the IF NOT EXISTS guards it.
    await client.query(`
      CREATE INDEX IF NOT EXISTS documents_embedding_hnsw_idx
        ON documents
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64)
    `);

    await client.query('COMMIT');
    logger.info('[DB] Schema initialisation complete.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
