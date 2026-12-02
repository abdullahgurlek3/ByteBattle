# ByteBattle

**ByteBattle** is a LeetCode-style online coding and algorithmic problem-solving platform focused on **Java 21**. It features an in-browser CodeMirror 6 Java IDE, an isolated OpenJDK judge harness, real-time submission streaming over SSE, a catalog of 2,679 Java problems, and human performance analytics.

## Screenshots

### Java Problem Catalog
![ByteBattle Java Problem Catalog](./docs/screenshots/problem-catalog.png)

### Java 21 Coding Workspace
![ByteBattle Java 21 Coding Workspace](./docs/screenshots/java-workspace.jpg)

### Human Performance Analytics
![ByteBattle Profile Analytics](./docs/screenshots/profile-analytics.png)

## Features

- **Problem Catalog:** Search and filter by difficulty (`EASY`, `MEDIUM`, `HARD`), topic tags, and solve status, with paginated browsing.
- **Java 21 Code Editor:** Lazy-loaded CodeMirror 6 workspace (`class Solution`) with Java syntax highlighting, code folding, bracket matching/auto-closing, Java stdlib autocomplete snippets (`HashMap`, `ArrayDeque`, `PriorityQueue`, `ListNode`, `TreeNode`), inline `CE`/`RE` line diagnostics, configurable font size/tab width/word wrap, and `localStorage` draft persistence.
- **Sandboxed Java Judge:** Compiles and executes `Solution.java` with a generated `Main.java` harness, isolated `System.out`/`System.err` capture (`OLE` > 64 KB), `System.nanoTime()` per-case timing, and `AC` / `WA` / `TLE` / `MLE` / `RE` / `CE` / `OLE` verdicts.
- **Human Performance Analytics:** Toggleable live session timer with 30s heartbeats, daily streaks, first-try `AC` rate, median solve velocity by difficulty, verdict breakdown, topic mastery scores, practice recommendations, and `Beats X%` runtime percentiles.

## Tech Stack

- **Backend:** Node.js (ESM), Express 5, built-in `node:sqlite`, Server-Sent Events (SSE)
- **Judge:** OpenJDK (`javac` / `java`)
- **Frontend:** React 19, Vite 6, CodeMirror 6
- **Dataset Ingestion:** Python 3 (`scripts/ingest_leetcode.py`)

## Project Structure

```
ByteBattle/
├── backend/
│   ├── src/
│   │   ├── app.js          # REST API & SSE endpoints (/api/v1)
│   │   ├── auth.js         # scrypt password hashing & HMAC-SHA256 tokens
│   │   ├── analytics.js    # Session heartbeats, streaks, mastery & percentiles
│   │   ├── db.js           # SQLite schema initialization
│   │   ├── javaRunner.js   # Java compiler & sandboxed test harness
│   │   ├── seed.js         # Initial 8 curated Java problems
│   │   └── server.js       # HTTP server entrypoint
│   └── test/               # Judge, API, and analytics tests
├── frontend/
│   └── src/
│       ├── App.jsx         # Catalog, Workspace, and Profile Analytics UI
│       ├── JavaCodeEditor.jsx # CodeMirror 6 Java 21 editor component
│       ├── api.js          # API client
│       └── styles.css      # Dark-mode workspace styles
├── scripts/
│   └── ingest_leetcode.py  # Ingests newfacade/LeetCodeDataset JSONL into SQLite
└── specs/                  # Platform architecture, judge, dataset, editor & analytics specs
```

## Quick Start

### Prerequisites
- **Node.js** 22+ (for built-in `node:sqlite`)
- **JDK** 21+ (`javac` and `java` on `PATH`)
- **Python 3** (optional, for running dataset ingestion)

### Install & Run

```bash
# Install backend and frontend dependencies
npm --prefix backend install
npm --prefix frontend install

# Start the backend API (http://localhost:4000)
npm run dev:backend

# In a second terminal, start the frontend dev server (http://localhost:5173)
npm run dev:frontend
```

### Run Tests & Build

```bash
# Run backend judge, API, and analytics tests
npm test

# Build frontend production bundle
npm --prefix frontend run build
```

## Dataset

ByteBattle's problem catalog is populated from two sources:
1. **Curated Seed Problems ([backend/src/seed.js](./backend/src/seed.js)):** 8 foundational Java problems (`two-sum`, `valid-parentheses`, `valid-palindrome`, `binary-search`, `climbing-stairs`, `maximum-subarray`, `merge-two-sorted-lists`, `invert-binary-tree`).
2. **`newfacade/LeetCodeDataset` ([Hugging Face](https://huggingface.co/datasets/newfacade/LeetCodeDataset)):**
   - `LeetCodeDataset-train.jsonl` (2,641 records)
   - `LeetCodeDataset-test.jsonl` (228 records)
   - Ingested via [scripts/ingest_leetcode.py](./scripts/ingest_leetcode.py) (2,671 compatible single-method problems imported, 198 multi-class/unsupported design problems skipped).

**Total in `data/bytebattle.db`:** **2,679 problems** (`EASY`: 624, `MEDIUM`: 1,404, `HARD`: 651) and **38,336 test cases**.

To download and ingest the dataset on a fresh clone (`data/` is gitignored):

```bash
mkdir -p data/raw
curl -sL "https://huggingface.co/datasets/newfacade/LeetCodeDataset/resolve/main/LeetCodeDataset-train.jsonl" -o data/raw/LeetCodeDataset-train.jsonl
curl -sL "https://huggingface.co/datasets/newfacade/LeetCodeDataset/resolve/main/LeetCodeDataset-test.jsonl" -o data/raw/LeetCodeDataset-test.jsonl
node -e "import('./backend/src/db.js').then(async ({createDatabase}) => { const {seedDatabase} = await import('./backend/src/seed.js'); const db = createDatabase(); seedDatabase(db); })"
python3 scripts/ingest_leetcode.py
```

## Specifications

Detailed design documents live in [specs/README.md](./specs/README.md).
