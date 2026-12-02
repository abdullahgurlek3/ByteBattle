# 02 — Data Model & API Contracts

## Core Entities & Schema

### `users`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | Unique user identifier |
| `username` | `VARCHAR(32)` (UNIQUE) | Public handle |
| `email` | `VARCHAR(255)` (UNIQUE) | Account email |
| `password_hash` | `TEXT` | Argon2id / bcrypt hash |
| `role` | `ENUM('USER', 'ADMIN')` | Authorization role |
| `created_at` | `TIMESTAMPTZ` | Registration timestamp |

### `problems`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` (PK) | Numeric problem ID (e.g., `1`) |
| `slug` | `VARCHAR(128)` (UNIQUE) | URL slug (e.g., `two-sum`) |
| `title` | `VARCHAR(255)` | Display title |
| `difficulty` | `ENUM('EASY', 'MEDIUM', 'HARD')` | Difficulty tier |
| `description_md` | `TEXT` | Markdown problem statement, examples, constraints |
| `starter_code` | `JSONB` | Map of `language -> starter template` |
| `driver_config` | `JSONB` | Function name, parameter types, return type, comparison mode |
| `time_limit_ms` | `INTEGER` | Base CPU/wall time limit per test case (e.g., `2000`) |
| `memory_limit_kb` | `INTEGER` | Base memory limit (e.g., `262144` for 256 MB) |
| `is_published` | `BOOLEAN` | Draft vs. visible to users |
| `created_at` | `TIMESTAMPTZ` | Creation timestamp |

### `tags` & `problem_tags`
- `tags`: `id (SERIAL PK)`, `slug (VARCHAR UNIQUE)`, `name (VARCHAR)`
- `problem_tags`: `problem_id (FK)`, `tag_id (FK)` — composite PK `(problem_id, tag_id)`.

### `test_cases`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | Test case ID |
| `problem_id` | `INTEGER` (FK) | References `problems.id` |
| `ordinal` | `INTEGER` | Execution order |
| `is_sample` | `BOOLEAN` | `true` = visible to user & used in "Run" |
| `input_data` | `TEXT` | JSON-encoded arguments or raw stdin (or object storage key for large inputs) |
| `expected_output` | `TEXT` | JSON-encoded expected return value or raw stdout |
| `explanation` | `TEXT` (NULLABLE) | Shown for sample cases |

### `submissions`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | Submission ID |
| `user_id` | `UUID` (FK) | References `users.id` |
| `problem_id` | `INTEGER` (FK) | References `problems.id` |
| `language` | `VARCHAR(24)` | e.g., `python3`, `cpp20`, `go`, `java17`, `ts`, `rust` |
| `source_code` | `TEXT` | Submitted code (max 64 KB) |
| `status` | `ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')` | Pipeline state |
| `verdict` | `ENUM('AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'OLE', 'IE')` | Null until completed |
| `runtime_ms` | `INTEGER` | Max or total execution time across test cases |
| `memory_kb` | `INTEGER` | Peak memory usage |
| `passed_count` | `INTEGER` | Number of passed test cases |
| `total_count` | `INTEGER` | Total test cases in suite |
| `failure_detail` | `JSONB` (NULLABLE) | Compiler error, stderr, or first failing test case (redacted for hidden cases if needed, or input/expected/actual) |
| `created_at` | `TIMESTAMPTZ` | Submission timestamp |

### `user_problem_status` (Materialized / Denormalized Progress)
- Composite PK `(user_id, problem_id)`
- `status`: `ENUM('ATTEMPTED', 'SOLVED')`
- `best_runtime_ms`, `best_memory_kb`, `last_submitted_at`

---

## REST & Streaming API

Base path: `/api/v1`

### Authentication
- `POST /auth/register` — `{ username, email, password }` -> `201 Created`
- `POST /auth/login` — `{ email, password }` -> `200 OK` (sets HTTP-only cookie or returns JWT access + refresh tokens)
- `POST /auth/logout` — Invalidates refresh token/session
- `GET /auth/me` — Returns current authenticated user profile

### Problems
- `GET /problems`
  - Query params: `page`, `limit`, `difficulty`, `tag`, `status` (`solved`/`unsolved`/`attempted`), `search`, `sort`
  - Returns paginated problem list with user's solve status and acceptance rate.
- `GET /problems/:slug`
  - Returns problem statement, constraints, tags, starter code map, sample test cases, and supported languages.

### Code Execution & Submissions
- `POST /problems/:slug/run`
  - Body: `{ language, code, customInputs?: string[] }`
  - Runs code against sample test cases (or user-provided custom inputs, capped at e.g. 5 cases).
  - Returns `202 Accepted` with `{ runId }` (ephemeral, stored in Redis with 10m TTL, not persisted as a formal submission).
- `GET /runs/:runId` (or SSE `/runs/:runId/stream`)
  - Returns per-testcase stdout, actual output, expected output, runtime, and status.
- `POST /problems/:slug/submit`
  - Body: `{ language, code }`
  - Persists `Submission` (`PENDING`) and enqueues judge job.
  - Returns `202 Accepted` with `{ submissionId }`.
- `GET /submissions/:id`
  - Returns full submission details and verdict.
- `GET /submissions/:id/stream` (SSE / WebSocket)
  - Streams state transitions (`PENDING` -> `RUNNING` -> `COMPLETED`) and final verdict payload.
- `GET /problems/:slug/submissions`
  - Returns the authenticated user's past submissions for that problem.

### User Profile
- `GET /users/:username`
  - Returns public profile, solved counts by difficulty (`easy`, `medium`, `hard`), acceptance rate, and recent accepted submissions.

### Admin (Problem Authoring)
- `POST /admin/problems` — Create problem + starter code + test cases.
- `PUT /admin/problems/:slug` — Update problem or test cases (invalidates worker test cache via version bump).
- `POST /admin/problems/:slug/validate` — Runs a reference solution against all test cases to verify `AC` before publishing.
