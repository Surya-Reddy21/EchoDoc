import { pipeline } from '@xenova/transformers';
import logger from '../logger.js';
import { embeddingDuration, embeddingErrorsTotal } from '../metrics.js';

const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';

/** Lazily-initialised pipeline singleton (avoids reloading the model). */
let _pipeline = null;

async function getPipeline() {
  if (!_pipeline) {
    logger.info(`[Embedder] Loading model… ${MODEL_NAME}`);
    _pipeline = await pipeline('feature-extraction', MODEL_NAME, {
      quantized: true,   // uses int8 quantized weights — smaller and faster
    });
    logger.info('[Embedder] Model ready.');
  }
  return _pipeline;
}

/**
 * Converts a single text string into a 384-dimensional embedding vector.
 *
 * @param {string} text - Input text to embed.
 * @returns {Promise<number[]>} - The embedding as a plain JS number array.
 */
export async function embed(text) {
  const endTimer = embeddingDuration.startTimer();

  try {
    const extractor = await getPipeline();

    // mean_pooling + normalisation produces semantically rich sentence vectors
    const output = await extractor(text, { pooling: 'mean', normalize: true });

    // output.data is a Float32Array; convert to regular Array for pg compatibility
    return Array.from(output.data);
  } catch (err) {
    embeddingErrorsTotal.inc();
    throw err;
  } finally {
    endTimer();
  }
}

/**
 * Embeds an array of texts, skipping any that fail without aborting the batch.
 *
 * @param {string[]} texts
 * @returns {Promise<Array<{ text: string; embedding: number[] } | null>>}
 *   Array of results in the same order; failed items are `null`.
 */
export async function embedBatch(texts) {
  return Promise.all(
    texts.map(async (text) => {
      try {
        const embedding = await embed(text);
        return { text, embedding };
      } catch (err) {
        logger.error('[Embedder] Failed to embed chunk:', { message: err.message, stack: err.stack });
        return null;
      }
    }),
  );
}
