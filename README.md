# RAG Application

A complete end-to-end **Retrieval-Augmented Generation** (RAG) application.

Upload PDF documents → extract & embed text → store in Neon DB (pgvector) → ask questions answered by a local LLM via LM Studio.

```
┌──────────────┐   PDF upload    ┌─────────────────────────────────────────────┐
│  React (Vite)│ ──────────────► │  Express Backend                            │
│  Chat UI     │ ◄────────────── │  /upload  →  pdf-parse → chunk → embed      │
│              │   LLM answer    │           →  pgvector INSERT                 │
│              │                 │  /ask     →  embed query → pgvector search   │
└──────────────┘                 │           →  LM Studio (local LLM)          │
                                 └──────────────────┬──────────────────────────┘
                                                    │ pg driver (SSL)
                                          ┌─────────▼──────────┐
                                          │   Neon DB           │
                                          │   PostgreSQL        │
                                          │   + pgvector        │
                                          └────────────────────┘
```

---

## Tech Stack

| Layer      | Technology                              |
|------------|-----------------------------------------|
| Frontend   | React 18, Vite, CSS Modules             |
| Backend    | Node.js 18+, Express                    |
| Embeddings | `@xenova/transformers` (all-MiniLM-L6-v2, runs locally) |
| LLM        | LM Studio — OpenAI-compatible local API |
| Database   | Neon DB (PostgreSQL + pgvector)         |
| PDF        | `pdf-parse`                             |
| File upload| `multer`                                |

---

## Prerequisites

1. **Node.js 18+** — [nodejs.org](https://nodejs.org)
2. **Neon DB account** — [neon.tech](https://neon.tech) (free tier works)
3. **LM Studio** — [lmstudio.ai](https://lmstudio.ai) with a model loaded and the local server running

---

## Project Structure

```
POC-RAG/
├── backend/
│   ├── src/
│   │   ├── index.js              # Express entry point
│   │   ├── db/
│   │   │   ├── pool.js           # pg connection pool
│   │   │   └── init.js           # Schema auto-initialisation
│   │   ├── routes/
│   │   │   ├── upload.js         # POST /upload
│   │   │   └── ask.js            # POST /ask
│   │   └── services/
│   │       ├── chunker.js        # Text → overlapping chunks
│   │       ├── embedder.js       # @xenova/transformers pipeline
│   │       ├── vectorStore.js    # pgvector INSERT + search
│   │       └── llm.js            # LM Studio API call
│   ├── schema.sql                # Standalone SQL schema
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx / App.module.css
    │   ├── index.css
    │   └── components/
    │       ├── FileUpload.jsx / .module.css
    │       ├── ChatMessage.jsx / .module.css
    │       └── ChatInput.jsx / .module.css
    ├── index.html
    ├── vite.config.js
    └── package.json
```

---

## Setup & Run

### 1. Clone / open the project

```bash
cd POC-RAG
```

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

Edit `.env` and fill in your values:

```env
# Your Neon DB connection string (from Neon dashboard → Connection Details)
DATABASE_URL=postgresql://user:password@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require

# LM Studio — leave as-is if using default port
LLM_BASE_URL=http://localhost:1234/v1

# The model name shown in LM Studio (e.g. "mistral-7b-instruct-v0.1.Q4_K_M")
LLM_MODEL=local-model

TOP_K=5
PORT=3001
```

### 3. Install backend dependencies

```bash
# still in backend/
npm install
```

> The first `npm install` will download the `@xenova/transformers` package.
> The **model weights** (~90 MB, int8 quantized) are downloaded automatically
> the first time the server starts and embeds something. They are cached in
> `~/.cache/huggingface/` and are not re-downloaded on subsequent starts.

### 4. Start the backend

```bash
npm start
# or for auto-restart on file changes:
npm run dev
```

You should see:

```
[DB] Running schema initialisation…
[DB] Schema initialisation complete.
✅ RAG backend running on http://localhost:3001
```

### 5. Install and start the frontend

```bash
cd ../frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### 6. Start LM Studio

1. Open LM Studio
2. Load any instruction-tuned model (e.g. Mistral 7B Instruct, Llama 3 8B)
3. Go to **Local Server** tab → click **Start Server**
4. Ensure the server is on port `1234`

---

## Usage

1. **Upload a PDF** — drag-and-drop or click the upload area in the sidebar
2. Wait for "Successfully processed" confirmation
3. **Ask a question** in the chat input and press Enter
4. The app retrieves the most relevant chunks and the LLM answers based on them

---

## API Reference

### `POST /upload`

Uploads and processes a PDF document.

| Field | Type            | Description        |
|-------|-----------------|--------------------|
| file  | multipart/form  | PDF file (≤ 50 MB) |

**Response 200:**
```json
{ "message": "Successfully processed \"doc.pdf\".", "chunksStored": 42 }
```

---

### `POST /ask`

Asks a question against uploaded documents.

**Request body:**
```json
{ "question": "What is the main topic of the document?" }
```

**Response 200:**
```json
{ "answer": "The document is about…" }
```

---

## Environment Variables

| Variable       | Default                        | Description                       |
|----------------|--------------------------------|-----------------------------------|
| `DATABASE_URL` | *(required)*                   | Neon DB PostgreSQL connection URL |
| `LLM_BASE_URL` | `http://localhost:1234/v1`     | LM Studio local server base URL   |
| `LLM_MODEL`    | `local-model`                  | Model name as shown in LM Studio  |
| `TOP_K`        | `5`                            | Number of chunks retrieved per query |
| `PORT`         | `3001`                         | Express server port               |

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `DATABASE_URL environment variable is not set` | Copy `.env.example` to `.env` and fill in your Neon connection string |
| `Cannot reach LM Studio` | Make sure LM Studio's local server is running on port 1234 |
| `Only PDF files are accepted` | Ensure the file has a `.pdf` extension and valid MIME type |
| Model download slow on first run | Normal — `all-MiniLM-L6-v2` (~90 MB) is downloaded once and cached |
| `CREATE EXTENSION vector` fails | Your Neon DB plan supports pgvector — ensure you are on a Neon project, not a plain PG instance |
