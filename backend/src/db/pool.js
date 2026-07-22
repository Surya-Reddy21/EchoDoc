import pg from 'pg';
import dotenv from 'dotenv';
import logger from '../logger.js';

dotenv.config({ path: '.env' });

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set.');
}

/**
 * Shared connection pool for all database operations.
 * Neon DB requires SSL; the connection string should include ?sslmode=require.
 */
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  logger.error('[DB Pool] Unexpected error on idle client:', { message: err.message, stack: err.stack });
});

export default pool;
