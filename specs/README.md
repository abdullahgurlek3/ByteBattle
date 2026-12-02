# ByteBattle — Platform Specifications

**ByteBattle** is a LeetCode-style online coding and algorithmic problem-solving platform. Users can browse curated coding challenges, write solutions in an in-browser IDE, run code against sample and custom test cases, submit solutions for automated judging in isolated sandboxes, and track their progress.

## Goals

- **Fast, reliable judging:** Sub-second feedback for "Run" (sample/custom tests) and deterministic, isolated evaluation for "Submit" (full hidden test suite).
- **Java-first execution (MVP):** The in-browser editor and judge engine target **Java (OpenJDK 21)** exclusively for MVP, with multi-language support planned post-MVP.
- **Secure execution:** Untrusted user code runs inside strictly resource-limited, network-isolated sandboxes.
- **Clean developer UX:** Split-pane coding workspace with syntax highlighting, keyboard shortcuts, clear diffs on failed test cases, and submission history.

## Scope & Phases

### Phase 1 — MVP
- User authentication (sign up, sign in, session/JWT management).
- Problem catalog with difficulty levels (`Easy`, `Medium`, `Hard`), topic tags, search, and solved/attempted status.
- Interactive problem workspace (problem description, constraints, examples, code editor, language switcher, custom test runner).
- Asynchronous submission pipeline with queue + sandboxed judge workers.
- Submission history and detailed per-testcase verdict reporting (for sample tests) and aggregate/first-failure reporting (for hidden tests).
- User profile with solved counts by difficulty and recent submissions.

### Phase 2 — Post-MVP
- Editorial solutions & user discussion threads per problem.
- Timed contests, ELO/rating system, and live leaderboards.
- Study plans / curated problem lists and daily challenges.
- Code execution metrics (runtime & memory percentile distribution charts).
- OAuth2 social login (GitHub, Google).

## Specification Index

| Document | Description |
| :--- | :--- |
| [01-architecture.md](./01-architecture.md) | System components, submission lifecycle, and scaling topology |
| [02-data-model-and-api.md](./02-data-model-and-api.md) | Database entities, schemas, and REST / WebSocket API contracts |
| [03-judge-and-sandbox.md](./03-judge-and-sandbox.md) | Language harnesses, verdicts, resource limits, and sandbox isolation |
| [04-frontend-and-ux.md](./04-frontend-and-ux.md) | Pages, split-pane workspace layout, editor features, and user flows |
| [05-security-and-nfr.md](./05-security-and-nfr.md) | Threat model, rate limiting, observability, and testing strategy |
| [06-dataset.md](./06-dataset.md) | Public coding datasets, ETL ingestion pipeline, quality gates, and licensing |
| [07-java-runner.md](./07-java-runner.md) | Java-only editor & judge runner: OpenJDK 21, `Solution` harness, JVM flags, and sandbox limits |
| [08-performance-tracing.md](./08-performance-tracing.md) | Human performance tracking: solve velocity, accuracy, topic mastery, percentiles, and streaks |
| [09-code-editor.md](./09-code-editor.md) | Java 21 code editor: syntax, completions, inline diagnostics, shortcuts, and persistence |
