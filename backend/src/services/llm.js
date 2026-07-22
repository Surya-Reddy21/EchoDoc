import axios from 'axios';
import logger from '../logger.js';
import { llmInferenceDuration, llmTokensTotal, llmErrorsTotal } from '../metrics.js';

const LLM_BASE_URL = process.env.LLM_BASE_URL || 'http://localhost:1234/v1';
const LLM_MODEL    = process.env.LLM_MODEL    || 'local-model';

/**
 * Sends a RAG prompt to the local LM Studio instance and returns the
 * assistant's reply text.
 *
 * @param {string[]} contextChunks - Retrieved document chunks.
 * @param {string}   question      - The user's question.
 * @returns {Promise<string>}      - The LLM's answer.
 */
export async function askLlm(contextChunks, question) {
  const context = contextChunks
    .map((chunk, i) => `[${i + 1}] ${chunk}`)
    .join('\n\n');

  const systemPrompt = `You are a helpful assistant that answers questions based only on the provided context.
If the answer is not in the context, say "I don't have enough information to answer that question."
Do not make up information.`;

  const userPrompt = `Context:
${context}

Question: ${question}

Answer:`;

  const endTimer = llmInferenceDuration.startTimer();
  let response;

  try {
    response = await axios.post(
      `${LLM_BASE_URL}/chat/completions`,
      {
        model: LLM_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user',   content: userPrompt   },
        ],
        temperature: 0.2,
        max_tokens: 1024,
      },
      {
        timeout: 60_000, // 60-second hard timeout
        headers: { 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    llmErrorsTotal.inc();
    logger.error('[LLM] LM Studio request failed:', { message: err.message, stack: err.stack });

    if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
      const error = new Error(
        'Cannot reach LM Studio. Make sure it is running at ' + LLM_BASE_URL,
      );
      error.status = 502;
      throw error;
    }
    if (err.code === 'ECONNABORTED' || err.response?.status === 504) {
      const error = new Error('LM Studio did not respond within 60 seconds.');
      error.status = 504;
      throw error;
    }
    throw err;
  } finally {
    endTimer();
  }

  const usage = response.data?.usage || null;
  if (usage) {
    if (typeof usage.prompt_tokens === 'number') {
      llmTokensTotal.inc({ type: 'prompt' }, usage.prompt_tokens);
    }
    if (typeof usage.completion_tokens === 'number') {
      llmTokensTotal.inc({ type: 'completion' }, usage.completion_tokens);
    }
  }

  const answer = response.data?.choices?.[0]?.message?.content;
  if (!answer) {
    llmErrorsTotal.inc();
    logger.error('[LLM] LLM returned an unexpected response format.');
    throw new Error('LLM returned an unexpected response format.');
  }

  return answer.trim();
}
