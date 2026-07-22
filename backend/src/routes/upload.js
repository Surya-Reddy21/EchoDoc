import { Router } from 'express';
import multer from 'multer';
// pdf-parse must be imported from its lib path to avoid an ESM/test-file conflict
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import logger from '../logger.js';
import { uploadDuration, uploadsTotal, chunksStoredTotal } from '../metrics.js';
import { chunkText } from '../services/chunker.js';
import { embedBatch } from '../services/embedder.js';
import { storeChunks } from '../services/vectorStore.js';

const router = Router();

const startUploadMetrics = (req, _res, next) => {
  req.__uploadEndTimer = uploadDuration.startTimer();
  next();
};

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
 * Accepts multipart/form-data with a `files` field containing one or more PDFs.
 * Extracts text, chunks it, embeds each chunk, and stores the results in the database.
 */
router.post('/', startUploadMetrics, upload.array('files', 10), async (req, res) => {
  const endTimer = req.__uploadEndTimer || (() => {});

  const respond = (statusCode, payload) => {
    uploadsTotal.inc({ status: statusCode >= 400 ? 'error' : 'success' });
    endTimer();
    return res.status(statusCode).json(payload);
  };

  const files = Array.isArray(req.files) ? req.files : [];

  // multer's fileFilter error surfaces here
  if (files.length === 0) {
    return respond(400, { error: 'No PDF files provided.' });
  }

  let totalChunksStored = 0;
  const processedFiles = [];

  for (const file of files) {
    const filename = file.originalname;
    logger.info(`[Upload] Processing file: ${filename}`);

    // 1. Extract text from PDF buffer
    let pdfData;
    try {
      pdfData = await pdfParse(file.buffer);
    } catch (err) {
      logger.error('[Upload] PDF parse error:', { message: err.message, stack: err.stack });
      continue;
    }

    const rawText = pdfData.text;
    if (!rawText || rawText.trim().length === 0) {
      logger.warn(`[Upload] Skipping "${filename}" because it contains no extractable text.`);
      continue;
    }

    // 2. Chunk the text
    const chunks = chunkText(rawText);
    logger.info(`[Upload] Created ${chunks.length} chunks from "${filename}"`);

    if (chunks.length === 0) {
      logger.warn(`[Upload] Skipping "${filename}" because no meaningful chunks were produced.`);
      continue;
    }

    // 3. Embed all chunks (failures are logged and skipped, not fatal)
    const embeddingResults = await embedBatch(chunks);
    const validResults = embeddingResults.filter(Boolean);

    if (validResults.length === 0) {
      logger.warn(`[Upload] All chunks failed to embed for "${filename}".`);
      continue;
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
      logger.error('[Upload] DB store error:', { message: err.message, stack: err.stack });
      continue;
    }

    totalChunksStored += items.length;
    processedFiles.push({ filename, chunksStored: items.length });
  }

  if (processedFiles.length === 0) {
    return respond(400, { error: 'None of the provided PDF files could be processed.' });
  }

  chunksStoredTotal.inc(totalChunksStored);

  return respond(200, {
    message: `Successfully processed ${processedFiles.length} file(s).`,
    filesProcessed: processedFiles.length,
    chunksStored: totalChunksStored,
  });
});

// Handle multer errors (file type, size limits)
router.use((err, req, res, _next) => {
  const endTimer = req.__uploadEndTimer || (() => {});
  uploadsTotal.inc({ status: 'error' });
  endTimer();

  if (err.message) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(500).json({ error: 'Upload failed.' });
});

export default router;
