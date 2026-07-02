/**
 * Splits a long text string into overlapping chunks.
 *
 * @param {string} text       - The full extracted text.
 * @param {number} chunkSize  - Target chunk size in characters (default 500).
 * @param {number} overlap    - Overlap between consecutive chunks (default 50).
 * @returns {string[]}        - Ordered array of non-trivial chunk strings.
 */
export function chunkText(text, chunkSize = 500, overlap = 50) {
  if (!text || typeof text !== 'string') return [];

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const chunk = text.slice(start, end).trim();

    // Discard chunks that are too short to be meaningful
    if (chunk.length >= 20) {
      chunks.push(chunk);
    }

    // Advance by (chunkSize - overlap) so consecutive chunks share `overlap` chars
    start += chunkSize - overlap;
  }

  return chunks;
}
