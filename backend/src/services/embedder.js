import { pipeline } from '@xenova/transformers';

const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';

/** Lazily-initialised pipeline singleton (avoids reloading the model). */
let _pipeline = null;

async function getPipeline() {
  if (!_pipeline) {
    console.log('[Embedder] Loading model…', MODEL_NAME);
    _pipeline = await pipeline('feature-extraction', MODEL_NAME, {
      quantized: true,   // uses int8 quantized weights — smaller and faster
    });
    console.log('[Embedder] Model ready.');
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
  const extractor = await getPipeline();

  // mean_pooling + normalisation produces semantically rich sentence vectors
  const output = await extractor(text, { pooling: 'mean', normalize: true });

  // output.data is a Float32Array; convert to regular Array for pg compatibility
  return Array.from(output.data);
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
        console.error('[Embedder] Failed to embed chunk:', err.message);
        return null;
      }
    }),
  );
}
