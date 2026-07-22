import { Router } from 'express';
import logger from '../logger.js';
import { askRequestDuration, askRequestsTotal } from '../metrics.js';
import { embed } from '../services/embedder.js';
import { similaritySearch, countDocuments } from '../services/vectorStore.js';
import { askLlm } from '../services/llm.js';

const router = Router();

const TOP_K = parseInt(process.env.TOP_K || '5', 10);

/**
 * POST /ask
 * Body: { "question": "What is ...?" }
 * Returns: { "answer": "..." }
 */
router.post('/', async (req, res) => {
  const endTimer = askRequestDuration.startTimer();

  const respond = (statusCode, payload) => {
    askRequestsTotal.inc({ status: statusCode >= 400 ? 'error' : 'success' });
    endTimer();
    return res.status(statusCode).json(payload);
  };

  try {
    const { question } = req.body;

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return respond(400, { error: '`question` field is required and must be a non-empty string.' });
    }

    const trimmedQuestion = question.trim();
    logger.info(`[Ask] Question: "${trimmedQuestion}"`);

    // Guard: no documents uploaded yet
    let docCount;
    try {
      docCount = await countDocuments();
    } catch (err) {
      logger.error('[Ask] DB count error:', { message: err.message, stack: err.stack });
      return respond(500, { error: 'Database error while checking documents.' });
    }

    if (docCount === 0) {
      return respond(200, {
        answer: 'No documents have been uploaded yet. Please upload a PDF first.',
      });
    }

    // 1. Embed the question
    let queryEmbedding;
    try {
      queryEmbedding = await embed(trimmedQuestion);
    } catch (err) {
      logger.error('[Ask] Embedding error:', { message: err.message, stack: err.stack });
      return respond(500, { error: 'Failed to generate query embedding.' });
    }

    // 2. Retrieve top-K similar chunks
    let chunks;
    try {
      chunks = await similaritySearch(queryEmbedding, TOP_K);
    } catch (err) {
      logger.error('[Ask] Similarity search error:', { message: err.message, stack: err.stack });
      return respond(500, { error: 'Failed to retrieve relevant documents.' });
    }

    if (chunks.length === 0) {
      return respond(200, {
        answer: 'No relevant context was found for your question.',
      });
    }

    logger.info(`[Ask] Retrieved ${chunks.length} chunks for context.`);

    // 3. Ask the LLM
    let answer;
    try {
      answer = await askLlm(
        chunks.map((c) => c.content),
        trimmedQuestion,
      );
    } catch (err) {
      logger.error('[Ask] LLM error:', { message: err.message, stack: err.stack });
      const status = err.status || 500;
      return respond(status, { error: err.message });
    }

    return respond(200, { answer });
  } catch (err) {
    logger.error('[Ask] Unexpected error:', { message: err.message, stack: err.stack });
    return respond(500, { error: 'Internal server error.' });
  }
});

export default router;
