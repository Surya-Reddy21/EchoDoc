import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import logger from './logger.js';
import { initDb } from './db/init.js';
import { register } from './metrics.js';
import uploadRouter from './routes/upload.js';
import askRouter from './routes/ask.js';

const app = express();
const PORT = process.env.PORT || 3001;

// ----------------- Metrics endpoint ─────────────────────────────────────────────
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use('/upload', uploadRouter);
app.use('/ask', askRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  logger.error('[Global Error]', { message: err.message, stack: err.stack });
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Bootstrap ──────────────────────────────────────────────────────────────────
async function bootstrap() {
  try {
    await initDb();
    app.listen(PORT, () => {
      logger.info(`✅ RAG backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    logger.error('❌ Failed to initialise database:', { message: err.message, stack: err.stack });
    process.exit(1);
  }
}

bootstrap();
