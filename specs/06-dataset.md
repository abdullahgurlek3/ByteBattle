# 06 — Dataset & Problem Ingestion Specification

## Overview

To bootstrap ByteBattle's problem catalog and validate the judge engine, we can ingest existing open coding-problem datasets during development and testing, then curate or author original problems for production.

---

## Candidate Public Datasets

The following publicly available datasets were identified for LeetCode-style (function-signature) and competitive programming (`stdin`/`stdout`) problems:

| Dataset | Source / Repo | Scale | Format | Execution Style | License / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **LeetCodeDataset** | Hugging Face: `newfacade/LeetCodeDataset` | LeetCode problems w/ 100+ tests each | JSONL (`.jsonl`) | Function-signature (Python starter + test cases) | Research/benchmark use; underlying statements originate from LeetCode |
| **LiveCodeBench** | Hugging Face: `livecodebench/code_generation_lite` | Continuously updated | JSONL / Parquet | Mixed (LeetCode function-signature & AtCoder/Codeforces `stdin`/`stdout`) | MIT (toolkit); underlying problems bound to origin platforms |
| **APPS** | Hugging Face: `codeparrot/apps` / GitHub: `hendrycks/apps` | 10,000 problems (`5k` train / `5k` test) | JSON (`.json`) | Mixed (`starter_code` or `stdin`/`stdout`) | MIT (code/framework); sourced from Codeforces, Kattis, Codewars |
| **TACO** | Hugging Face: `BAAI/TACO` | 26,000+ problems | Arrow / Parquet / JSON | Mixed (aggregates APPS, CodeContests, LeetCode, CodeChef) | Open research / non-exclusive; includes `time_limit` & `memory_limit` |
| **CodeContests** | GCS: `gs://dm-code_contests` / HF mirrors | Thousands of contest problems | `.riegeli` (Protobuf) / Parquet | `stdin` / `stdout` | Apache 2.0; includes public, private, and generated tests + C++/Python/Java solutions |

### Recommended Primary Source for MVP Dev/Test
**`newfacade/LeetCodeDataset`** is the best fit for ByteBattle's LeetCode-style function-signature model:
- Native fields map cleanly to ByteBattle's schema:
  - `task_id` → `problems.slug`
  - `question_id` → external reference / `problems.id`
  - `difficulty` (`Easy`/`Medium`/`Hard`) → `problems.difficulty`
  - `tags` → `tags` + `problem_tags`
  - `problem_description` → `problems.description_md`
  - `starter_code` → `problems.starter_code` (Python provided; other languages generated from `driver_config`)
  - `input_output` → `test_cases` (100+ cases per problem; first 2–3 marked `is_sample = true`)

**`livecodebench/code_generation_lite`** is a strong secondary source because it explicitly separates `public_test_cases` and `private_test_cases` and includes `platform` and `contest_date` metadata.

---

## Ingestion Pipeline (ETL)

A CLI/batch ingestion script (`scripts/ingest_dataset.py` or `cmd/ingest`) transforms raw dataset records into ByteBattle's database schema:

```
[Raw JSONL / Parquet]
        │
        ▼
  1. Parse & Filter (skip image-dependent statements, missing starter_code, or empty tests)
        │
        ▼
  2. Normalize Schema (map difficulty, slugify tags, split sample vs. hidden test_cases)
        │
        ▼
  3. Extract Driver Config (infer function name, param types, return type from starter_code)
        │
        ▼
  4. Validate in Judge (run dataset's reference solution against all test_cases -> must return AC)
        │
        ▼
  5. Upsert to PostgreSQL & Object Storage (set is_published = true only after validation passes)
```

### Key Normalization Rules
1. **Slug Uniqueness:** Normalize `task_id` to lowercase kebab-case; skip or merge duplicates across datasets.
2. **Sample vs. Hidden Split:** Mark the first 2–3 test cases (or `public_test_cases` in LiveCodeBench) as `is_sample = true` and the remainder as `is_sample = false`.
3. **Large Test Suites:** If a problem's serialized `test_cases` exceed `1 MB`, store the full bundle in Object Storage (S3) and keep only metadata + sample cases in PostgreSQL.
4. **Java Starter Generation:** Where a dataset only provides Python `starter_code` (e.g., `LeetCodeDataset`), derive `driver_config` (function name, typed parameters, return type) to auto-generate the Java `class Solution` starter template (`java21`) for the editor. (Other languages remain optional/post-MVP.)

---

## Quality Gates

Before any ingested problem is marked `is_published = true`:
- **Statement check:** `description_md` contains no broken relative image links (`<img>` / `![]()` pointing to external/missing assets).
- **Schema check:** Valid `difficulty`, at least 1 tag, at least 2 sample test cases, and at least 10 total test cases.
- **Judge verification:** At least one reference solution from the dataset passes all test cases with verdict `AC` inside the ByteBattle sandbox within `time_limit_ms` and `memory_limit_kb`.

---

## Licensing & Production Considerations

- **Development & Benchmarking:** Public datasets (`LeetCodeDataset`, `APPS`, `TACO`, `LiveCodeBench`, `CodeContests`) may be used freely for local development, judge benchmarking, and integration testing.
- **Public / Commercial Launch:** Scraped problem statements from third-party commercial platforms (such as LeetCode) may be subject to those platforms' Terms of Service and copyright. Before launching publicly, replace or supplement scraped entries with:
  1. **Original ByteBattle problems** authored via `/admin/problems`.
  2. **Permissively licensed problem archives** (e.g., CC-BY / CC-BY-SA contest problems with explicit attribution).
