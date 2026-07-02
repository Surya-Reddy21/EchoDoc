import { Router } from 'express';
import multer from 'multer';
// pdf-parse must be imported from its lib path to avoid an ESM/test-file conflict
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { chunkText } from '../services/chunker.js';
import { embedBatch } from '../services/embedder.js';
import { storeChunks } from '../services/vectorStore.js';

const router = Router();

// Store file in memory — no disk writes needed; we only need the buffer.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter(_req, file, cb) {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are accepted.'));
    }
  },
});

/**
 * POST /upload
 * Accepts a multipart/form-data request with a `file` field containing a PDF.
 * Extracts text, chunks it, embeds each chunk, and stores in the database.
 */
router.post('/', upload.single('file'), async (req, res) => {
  // multer's fileFilter error surfaces here
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file provided.' });
  }

  const filename = req.file.originalname;
  console.log(`[Upload] Processing file: ${filename}`);

  // 1. Extract text from PDF buffer
  let pdfData;
  try {
    pdfData = await pdfParse(req.file.buffer);
  } catch (err) {
    console.error('[Upload] PDF parse error:', err.message);
    return res.status(500).json({ error: 'Failed to extract text from PDF.' });
  }

  const rawText = pdfData.text;
  if (!rawText || rawText.trim().length === 0) {
    return res.status(400).json({ error: 'The PDF contains no extractable text.' });
  }

  // 2. Chunk the text
  const chunks = chunkText(rawText);
  console.log(`[Upload] Created ${chunks.length} chunks from "${filename}"`);

  if (chunks.length === 0) {
    return res.status(400).json({ error: 'No meaningful text chunks were produced from the PDF.' });
  }

  // 3. Embed all chunks (failures are logged and skipped, not fatal)
  const embeddingResults = await embedBatch(chunks);
  const validResults = embeddingResults.filter(Boolean);

  if (validResults.length === 0) {
    return res.status(500).json({ error: 'All chunks failed to embed.' });
  }

  // 4. Prepare items for storage
  const items = validResults.map(({ text, embedding }, idx) => ({
    content: text,
    embedding,
    metadata: { source: filename, chunkIndex: idx },
  }));

  // 5. Persist to Neon DB (transactional)
  try {
    await storeChunks(items);
  } catch (err) {
    console.error('[Upload] DB store error:', err.message);
    return res.status(500).json({ error: 'Failed to store document chunks in the database.' });
  }

  return res.status(200).json({
    message: `Successfully processed "${filename}".`,
    chunksStored: items.length,
  });
});

// Handle multer errors (file type, size limits)
router.use((err, _req, res, _next) => {
  if (err.message) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(500).json({ error: 'Upload failed.' });
});

export default router;
