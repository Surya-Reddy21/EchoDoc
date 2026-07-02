import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { initDb } from './db/init.js';
import uploadRouter from './routes/upload.js';
import askRouter from './routes/ask.js';

const app = express();
const PORT = process.env.PORT || 3001;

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
  console.error('[Global Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Bootstrap ──────────────────────────────────────────────────────────────────
async function bootstrap() {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`✅ RAG backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to initialise database:', err.message);
    process.exit(1);
  }
}

bootstrap();
