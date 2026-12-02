# 05 — Security & Non-Functional Requirements

## Security

### 1. Untrusted Code Execution
- **Never** execute user-submitted code on the API server or in an unsandboxed worker process.
- Isolate compilation as well as execution (compilers like `g++` or `rustc` can be abused via `#include "/etc/passwd"`, template bombs, or proc-macros).
  - Apply compiler flags/limits: e.g., `-ftemplate-depth=128`, compilation timeout (`10s`), compilation memory cap (`512 MB`), and block reading files outside the workspace.
- Strip or sanitize environment variables inside the sandbox so no secrets (`DATABASE_URL`, `AWS_SECRET_ACCESS_KEY`, Redis credentials) are reachable.

### 2. API & Abuse Prevention
- **Rate Limiting (Redis sliding window):**
  - `POST /run`: max 10 requests / minute / user.
  - `POST /submit`: max 5 requests / minute / user.
  - `POST /auth/login`: max 10 attempts / 15 minutes / IP + account.
- **Payload Limits:**
  - Max source code size: `64 KB`.
  - Max custom test case input size: `16 KB` per case.
- **Authentication & Authorization:**
  - Passwords hashed with Argon2id (or bcrypt cost >= 12).
  - Short-lived JWT access tokens (15m) + HTTP-only, `Secure`, `SameSite=Lax` refresh cookies.
  - Strict ownership checks on `GET /runs/:runId` and `GET /submissions/:id` (unless submissions are explicitly marked public).

## Performance & Scalability

- **Latency Targets:**
  - Problem catalog & detail API: `p95 < 100ms` (backed by Redis cache).
  - `Run Code` end-to-end (enqueue -> result): `p95 < 2.5s` for interpreted languages, `< 4s` for compiled.
- **Horizontal Scaling:**
  - Judge workers are stateless and scale independently from the API tier via queue depth autoscaling.
  - Pre-warmed base container/sandbox images and cached problem test bundles on worker nodes minimize cold-start overhead.
- **Queue Protection:**
  - Separate `run` and `submit` queues so heavy submission bursts do not starve interactive `Run Code` requests.
  - Reject new jobs with `429 Too Many Requests` / `503 Service Unavailable` if queue depth exceeds safe capacity.

## Reliability & Observability

- **Idempotency & Retries:**
  - Worker crashes mid-job result in visibility-timeout redelivery up to 2 retries; persistent failures transition the submission to `FAILED` / `IE` so the client never hangs indefinitely.
- **Metrics (Prometheus / OpenTelemetry):**
  - Queue depth & job wait time (`run` vs `submit`).
  - Sandbox execution duration by language and verdict distribution (`AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`, `IE`).
  - Alerting on `IE` rate > 1% or queue wait time > 10s.
- **Structured Logging:**
  - Correlate `requestId`, `submissionId`, `userId`, and `workerId` across API, queue, and worker logs.

## Testing Strategy

1. **Unit Tests:** Driver/harness serialization & deserialization, output comparators (`EXACT`, `UNORDERED_ARRAY`, `FLOAT_TOLERANCE`), verdict mapping.
2. **Sandbox Escape & Resource Limit Tests:** Automated suite verifying that:
   - Infinite loops trigger `TLE`.
   - Excessive allocations trigger `MLE`.
   - Fork bombs (`:(){ :|:& };:` / `os.fork()`) are blocked.
   - Network calls (`socket`, `curl`, DNS) fail immediately.
   - Filesystem reads outside `/work` (e.g., `/etc/shadow`) are denied.
   - Massive stdout triggers `OLE`.
3. **Integration / E2E Tests:** Full `POST /submit` -> Worker -> SSE stream -> DB persistence flow for every supported language.
