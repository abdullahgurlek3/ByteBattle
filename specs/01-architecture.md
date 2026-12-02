# 01 — System Architecture

## High-Level Components

```
+-------------------+        HTTPS / WSS        +----------------------+
|   Web Client      | <-----------------------> |     API Gateway /    |
|  (SPA + Editor)   |                           |   Backend Service    |
+-------------------+                           +----------+-----------+
                                                           |
                     +--------------------+----------------+----------------+
                     |                    |                                 |
                     v                    v                                 v
           +-----------------+  +-------------------+            +--------------------+
           |   PostgreSQL    |  |   Redis / Cache   |            |   Message Queue    |
           | (Users, Probs,  |  | (Rate limits,     |            | (Run & Submit jobs)|
           |  Submissions)   |  |  Pub/Sub status)  |            +---------+----------+
           +-----------------+  +-------------------+                      |
                                                                           v
                                                                 +--------------------+
                                                                 |   Judge Workers    |
                                                                 | (Sandboxed Runner) |
                                                                 +---------+----------+
                                                                           |
                                                                           v
                                                                 +--------------------+
                                                                 |   Object Storage   |
                                                                 | (Large test suites)|
                                                                 +--------------------+
```

### 1. Web Client (Frontend)
- Single-page application serving the problem catalog, split-pane coding workspace, and user profile.
- Embeds a code editor (e.g., Monaco Editor) with language-specific starter templates, auto-indent, and keyboard shortcuts (`Cmd/Ctrl + Enter` to Run, `Cmd/Ctrl + Shift + Enter` to Submit).
- Subscribes to submission status updates via WebSocket or Server-Sent Events (SSE), with polling fallback.

### 2. Backend Service (API)
- Handles authentication, problem metadata queries, submission creation, and result retrieval.
- Validates request payloads, enforces per-user rate limits, and persists `PENDING` submission records before enqueuing jobs.
- Publishes real-time verdict updates received from workers to connected clients via Redis Pub/Sub.

### 3. Message Queue
- Decouples HTTP request handling from CPU-intensive code compilation and execution.
- Supports two priority lanes:
  - **Interactive (`run`)**: High-priority queue for "Run Code" against sample/custom test cases (target latency < 2s).
  - **Judging (`submit`)**: Standard-priority queue for full test-suite evaluation.
- Provides dead-letter queue (DLQ) handling and visibility timeouts for crashed workers.

### 4. Judge Workers
- Stateless worker processes that pull jobs from the queue, fetch test cases, compile user code (if applicable), and execute it inside isolated sandboxes.
- Horizontally scalable based on queue depth.
- Report structured execution results (verdict, runtime ms, memory KB, stdout/stderr, failing test case details) back to the Backend/DB and publish completion events.

### 5. Storage Layer
- **PostgreSQL**: Primary relational store for users, problems, tags, submissions, and user progress.
- **Redis**: Rate-limiting counters, short-lived "Run Code" results, problem metadata cache, and Pub/Sub for live submission status.
- **Object Storage (S3-compatible)**: Stores large test-case input/output bundles to keep the relational database lean; workers cache fetched test bundles locally with version/hash invalidation.

## Submission Lifecycle

1. User clicks **Submit** in the workspace.
2. Client sends `POST /api/v1/submissions` with `{ problemId, language, code }`.
3. API authenticates the user, checks rate limits, validates problem & language support, inserts a `Submission` row with status `PENDING`, and enqueues a job onto the `submit` queue.
4. API immediately returns `202 Accepted` with `{ submissionId, status: "PENDING" }`.
5. Client opens/uses an SSE or WebSocket subscription for `submissionId`.
6. A Judge Worker pops the job, marks status `RUNNING`, compiles the code with the language harness, and executes test cases sequentially (stopping early on first non-`AC` verdict, or running all if configured).
7. Worker writes the final verdict, runtime, memory, and failure details to PostgreSQL and publishes a `submission.completed` event to Redis Pub/Sub.
8. Backend pushes the final result to the Web Client, which renders the verdict and updates the user's solved status.
