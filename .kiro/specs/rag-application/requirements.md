# Requirements Document

## Introduction

A complete end-to-end Retrieval-Augmented Generation (RAG) application that allows users to upload PDF documents, extract and store their content as vector embeddings in Neon DB (PostgreSQL with pgvector), and then ask questions that are answered by a local LLM (LM Studio) using retrieved context.

The system is fully local except for the Neon DB cloud database — no external paid APIs are required.

## Glossary

- **RAG_System**: The full end-to-end application composed of Frontend, Backend, and Database
- **Frontend**: React (Vite) single-page application providing the chat UI
- **Backend**: Node.js Express server handling upload, embedding, retrieval, and LLM orchestration
- **Database**: Neon DB PostgreSQL instance with the pgvector extension enabled
- **LLM**: Local language model served via LM Studio at http://localhost:1234/v1 (OpenAI-compatible API)
- **Embedder**: Local embedding model `all-MiniLM-L6-v2` loaded via `@xenova/transformers`
- **Chunker**: Backend service that splits extracted PDF text into overlapping chunks
- **Chunk**: A segment of text approximately 500 characters with overlap to adjacent chunks
- **Embedding**: A fixed-length numeric vector representation of a Chunk produced by the Embedder
- **documents**: The PostgreSQL table storing id (uuid), content (text), embedding (vector), and metadata (jsonb)
- **Top-K**: The top 3–5 most semantically similar Chunks retrieved via pgvector cosine similarity search

## Requirements

### Requirement 1: File Upload

**User Story:** As a user, I want to upload a PDF document from the React UI, so that its content is available for question answering.

#### Acceptance Criteria

1. THE Frontend SHALL provide a file upload button that accepts files with the `.pdf` MIME type.
2. WHEN a user selects a PDF file and submits it, THE Frontend SHALL send the file to the Backend via a `multipart/form-data` POST request to `/upload`.
3. WHEN the `/upload` endpoint receives a valid PDF file, THE Backend SHALL extract all text content from the PDF using `pdf-parse`.
4. IF the uploaded file is not a valid PDF, THEN THE Backend SHALL return an HTTP 400 response with a descriptive error message.
5. IF the PDF text extraction fails, THEN THE Backend SHALL return an HTTP 500 response with a descriptive error message.

---

### Requirement 2: Text Chunking

**User Story:** As a developer, I want extracted PDF text split into overlapping chunks, so that embedding and retrieval operate at a meaningful granularity.

#### Acceptance Criteria

1. WHEN text is extracted from a PDF, THE Chunker SHALL split the text into segments of approximately 500 characters.
2. THE Chunker SHALL apply an overlap of at least 50 characters between consecutive Chunks so that context is not lost at boundaries.
3. THE Chunker SHALL discard any Chunk whose trimmed length is fewer than 20 characters.
4. WHEN chunking is complete, THE Chunker SHALL return an ordered array of Chunk strings to the calling service.

---

### Requirement 3: Embedding Generation

**User Story:** As a developer, I want each chunk converted into a vector embedding locally, so that semantic similarity search is possible without external APIs.

#### Acceptance Criteria

1. WHEN Chunks are produced, THE Embedder SHALL convert each Chunk into a numeric vector using the `all-MiniLM-L6-v2` model loaded via `@xenova/transformers`.
2. THE Embedder SHALL produce embeddings of dimension 384 for every Chunk.
3. IF the Embedder fails to generate an embedding for a Chunk, THEN THE Backend SHALL log the error and skip that Chunk without terminating the upload process.
4. WHEN a user query is received at `/ask`, THE Embedder SHALL convert the query text into an Embedding using the same `all-MiniLM-L6-v2` model.

---

### Requirement 4: Vector Storage

**User Story:** As a developer, I want chunks and their embeddings stored in Neon DB, so that they can be retrieved by semantic similarity.

#### Acceptance Criteria

1. THE Database SHALL have the `pgvector` extension enabled before any table operations occur.
2. THE Database SHALL contain a table named `documents` with columns: `id` (uuid, primary key, default gen_random_uuid()), `content` (text, not null), `embedding` (vector(384), not null), `metadata` (jsonb, default '{}').
3. THE Database SHALL have an HNSW or IVFFlat index on the `embedding` column to accelerate similarity queries.
4. WHEN Embeddings are generated for all Chunks of an uploaded PDF, THE Backend SHALL insert each (content, embedding, metadata) row into the `documents` table within a single database transaction.
5. THE metadata jsonb field SHALL include at minimum the source filename and chunk index for each stored Chunk.
6. IF the database insert transaction fails, THEN THE Backend SHALL roll back all inserts for that upload and return an HTTP 500 response.

---

### Requirement 5: Semantic Retrieval

**User Story:** As a user, I want my question to be matched against stored document chunks, so that the most relevant context is sent to the LLM.

#### Acceptance Criteria

1. WHEN a POST request is made to `/ask` with a `question` field in the JSON body, THE Backend SHALL embed the question using the Embedder.
2. THE Backend SHALL perform a cosine similarity search against the `documents` table using pgvector and return the top-K Chunks where K is between 3 and 5 (configurable via environment variable).
3. IF no documents are stored in the Database, THEN THE Backend SHALL return an HTTP 200 response with a message indicating no context is available.
4. THE Backend SHALL pass only the `content` field of each retrieved Chunk to the prompt construction step.

---

### Requirement 6: Prompt Construction and LLM Interaction

**User Story:** As a user, I want the retrieved context combined with my question and sent to the local LLM, so that I receive a grounded, accurate answer.

#### Acceptance Criteria

1. WHEN Top-K Chunks are retrieved, THE Backend SHALL construct a prompt that includes the retrieved context chunks and the user's question in a clearly delimited format.
2. THE Backend SHALL send the constructed prompt to the LLM at `http://localhost:1234/v1/chat/completions` using an OpenAI-compatible request format via `axios` or `fetch`.
3. IF the LLM endpoint is unreachable, THEN THE Backend SHALL return an HTTP 502 response with a descriptive error message.
4. WHEN the LLM returns a response, THE Backend SHALL extract the assistant message content and return it in a JSON response `{ "answer": "<text>" }` with HTTP 200.

---

### Requirement 7: Chat API Endpoint

**User Story:** As a frontend developer, I want a single `/ask` POST endpoint, so that the chat UI can retrieve LLM-generated answers.

#### Acceptance Criteria

1. THE Backend SHALL expose a `POST /ask` endpoint that accepts `application/json` with a required `question` string field.
2. IF the `question` field is missing or empty, THEN THE Backend SHALL return an HTTP 400 response with a descriptive error message.
3. WHEN the `/ask` endpoint completes successfully, THE Backend SHALL return HTTP 200 with `{ "answer": "<string>" }`.
4. THE Backend SHALL complete the `/ask` request-response cycle within 60 seconds; IF the LLM does not respond within that time, THEN THE Backend SHALL return an HTTP 504 response.

---

### Requirement 8: Chat User Interface

**User Story:** As a user, I want a clean chat interface in the browser, so that I can upload documents and ask questions without using command-line tools.

#### Acceptance Criteria

1. THE Frontend SHALL display a file upload area where users can select a PDF file and trigger the upload.
2. WHEN an upload is in progress, THE Frontend SHALL display a loading indicator and disable the upload button.
3. WHEN an upload succeeds, THE Frontend SHALL display a success message with the uploaded filename.
4. IF an upload fails, THE Frontend SHALL display the error message returned by the Backend.
5. THE Frontend SHALL display a text input box and an "Ask" button for submitting questions.
6. WHEN the "Ask" button is clicked, THE Frontend SHALL send the question to `POST /ask` and display the response in a chat-style message list.
7. WHILE a question is being processed, THE Frontend SHALL display a loading indicator and disable the "Ask" button.
8. IF the `/ask` request fails, THE Frontend SHALL display a human-readable error message in the chat.

---

### Requirement 9: Database Schema Initialisation

**User Story:** As a developer, I want the database schema set up automatically, so that the application can be started without manual SQL steps.

#### Acceptance Criteria

1. THE Backend SHALL include a SQL schema file that enables `pgvector`, creates the `documents` table, and creates the similarity search index.
2. WHEN the Backend starts, THE Backend SHALL execute the schema initialisation SQL if the `documents` table does not already exist.
3. IF schema initialisation fails, THEN THE Backend SHALL log the error and exit with a non-zero status code.

---

### Requirement 10: Configuration and Environment

**User Story:** As a developer, I want all sensitive and environment-specific values in a `.env` file, so that the application can be deployed to different environments without code changes.

#### Acceptance Criteria

1. THE RAG_System SHALL read the Neon DB connection string from the environment variable `DATABASE_URL`.
2. THE RAG_System SHALL read the LM Studio base URL from the environment variable `LLM_BASE_URL` (default: `http://localhost:1234/v1`).
3. THE RAG_System SHALL read the LM Studio model name from the environment variable `LLM_MODEL` (default: `local-model`).
4. THE RAG_System SHALL read the top-K retrieval count from the environment variable `TOP_K` (default: `5`).
5. THE RAG_System SHALL read the Backend server port from the environment variable `PORT` (default: `3001`).
6. THE Backend repository SHALL include a `.env.example` file listing all required and optional environment variables with placeholder values and inline comments.
