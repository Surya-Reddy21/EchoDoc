import { Router } from 'express';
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
  const { question } = req.body;

  if (!question || typeof question !== 'string' || question.trim().length === 0) {
    return res.status(400).json({ error: '`question` field is required and must be a non-empty string.' });
  }

  const trimmedQuestion = question.trim();
  console.log(`[Ask] Question: "${trimmedQuestion}"`);

  // Guard: no documents uploaded yet
  let docCount;
  try {
    docCount = await countDocuments();
  } catch (err) {
    console.error('[Ask] DB count error:', err.message);
    return res.status(500).json({ error: 'Database error while checking documents.' });
  }

  if (docCount === 0) {
    return res.status(200).json({
      answer: 'No documents have been uploaded yet. Please upload a PDF first.',
    });
  }

  // 1. Embed the question
  let queryEmbedding;
  try {
    queryEmbedding = await embed(trimmedQuestion);
  } catch (err) {
    console.error('[Ask] Embedding error:', err.message);
    return res.status(500).json({ error: 'Failed to generate query embedding.' });
  }

  // 2. Retrieve top-K similar chunks
  let chunks;
  try {
    chunks = await similaritySearch(queryEmbedding, TOP_K);
  } catch (err) {
    console.error('[Ask] Similarity search error:', err.message);
    return res.status(500).json({ error: 'Failed to retrieve relevant documents.' });
  }

  if (chunks.length === 0) {
    return res.status(200).json({
      answer: 'No relevant context was found for your question.',
    });
  }

  console.log(`[Ask] Retrieved ${chunks.length} chunks for context.`);

  // 3. Ask the LLM
  let answer;
  try {
    answer = await askLlm(
      chunks.map((c) => c.content),
      trimmedQuestion,
    );
  } catch (err) {
    console.error('[Ask] LLM error:', err.message);
    const status = err.status || 500;
    return res.status(status).json({ error: err.message });
  }

  return res.status(200).json({ answer });
});

export default router;
