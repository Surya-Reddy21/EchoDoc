import pool from '../db/pool.js';
import logger from '../logger.js';
import { vectorSearchDuration, vectorSearchResultsCount, dbErrorsTotal } from '../metrics.js';

/**
 * Persists an array of chunks (with their embeddings) to the `documents` table.
 * All inserts run inside a single transaction — if any insert fails, all are
 * rolled back and the error is re-thrown.
 *
 * @param {Array<{ content: string; embedding: number[]; metadata: object }>} items
 */
export async function storeChunks(items) {
  if (!items || items.length === 0) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const { content, embedding, metadata } of items) {
      // pgvector accepts the vector as a Postgres literal string: '[0.1,0.2,…]'
      const vectorLiteral = `[${embedding.join(',')}]`;

      await client.query(
        `INSERT INTO documents (content, embedding, metadata)
         VALUES ($1, $2::vector, $3)`,
        [content, vectorLiteral, JSON.stringify(metadata)],
      );
    }

    await client.query('COMMIT');
    logger.info(`[VectorStore] Stored ${items.length} chunks.`);
  } catch (err) {
    dbErrorsTotal.inc({ operation: 'insert' });
    logger.error('[VectorStore] Insert failed:', { message: err.message, stack: err.stack });
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Finds the top-K most similar documents to the given query embedding using
 * cosine similarity via pgvector's `<=>` operator.
 *
 * @param {number[]} queryEmbedding - 384-dimensional query vector.
 * @param {number}   topK           - Number of results to return.
 * @returns {Promise<Array<{ id: string; content: string; metadata: object }>>}
 */
export async function similaritySearch(queryEmbedding, topK = 5) {
  const endTimer = vectorSearchDuration.startTimer();

  try {
    const vectorLiteral = `[${queryEmbedding.join(',')}]`;

    const { rows } = await pool.query(
      `SELECT id, content, metadata
       FROM documents
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      [vectorLiteral, topK],
    );

    vectorSearchResultsCount.observe(rows.length);
    return rows;
  } catch (err) {
    dbErrorsTotal.inc({ operation: 'search' });
    logger.error('[VectorStore] Search failed:', { message: err.message, stack: err.stack });
    throw err;
  } finally {
    endTimer();
  }
}

/**
 * Returns the total number of stored document chunks.
 * Used to provide a helpful message when no documents exist.
 *
 * @returns {Promise<number>}
 */
export async function countDocuments() {
  const { rows } = await pool.query('SELECT COUNT(*) AS total FROM documents');
  return parseInt(rows[0].total, 10);
}
