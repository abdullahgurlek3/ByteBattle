# 08 — Human Performance Tracking & Analytics Specification

## Goals

Help users measure and improve their algorithmic problem-solving performance over time across five dimensions:
1. **Speed:** How quickly a user solves problems by difficulty.
2. **Accuracy:** First-try acceptance rate and common failure patterns (`WA`, `TLE`, `RE`, `CE`).
3. **Topic Mastery:** Strengths and weak areas across algorithm/data-structure tags.
4. **Solution Efficiency:** How a user's Java `AC` runtime and memory compare against other submissions (`Beats X%`).
5. **Consistency:** Daily practice streaks and long-term activity heatmap.

---

## Tracked Metrics

### 1. Solve Velocity & Time-on-Problem
- **Session Active Time (`active_seconds`):** Accumulated while the user has `/problems/:slug` focused (paused automatically after 5 minutes of inactivity).
- **`time_to_first_run_sec`:** Elapsed active time from opening a problem to the first `Run` click.
- **`time_to_solve_sec`:** Elapsed active time from opening an unsolved problem to the first `AC` submission.
- **Aggregates:** Median and p75 solve time grouped by `EASY`, `MEDIUM`, and `HARD`.

### 2. Attempt & Verdict Accuracy
- **First-Try Acceptance Rate:** Percentage of solved problems where the user's very first `Submit` returned `AC`.
- **Attempts to `AC`:** Average number of `Submit` calls before achieving `AC`.
- **Verdict Breakdown:** Counts and percentages of `AC`, `WA`, `TLE`, `MLE`, `RE`, and `CE` — helps users spot recurring habits (e.g., high `TLE` rate → asymptotic complexity; high `RE` rate → edge-case/null handling).

### 3. Topic / Tag Mastery
For each tag (e.g., `Array`, `Dynamic Programming`, `Tree`, `Binary Search`, `Graph`):
- `solved_count / total_problems_with_tag`
- `acceptance_rate`
- `median_solve_time_sec`
- **Mastery Score (0–100):** Weighted combination of solved ratio, acceptance rate, and difficulty mix; surfaces weakest tags with "Recommended Next Problem" links.

### 4. Solution Efficiency (Java Percentiles)
For every `AC` submission on a problem:
- **Runtime Percentile (`Beats X%`):** Percentage of `AC` Java submissions for that problem with `runtime_ms >= user.runtime_ms`.
- **Memory Percentile (`Beats Y%`):** Percentage of `AC` Java submissions for that problem with `memory_kb >= user.memory_kb`.

### 5. Consistency & Streaks
- **Current Streak & Longest Streak:** Consecutive UTC/local calendar days with at least one `AC` submission.
- **365-Day Activity Heatmap:** Daily submission/solve counts.

---

## Data Model Additions

### `problem_sessions`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | Session ID |
| `user_id` | `UUID` (FK) | References `users.id` |
| `problem_id` | `INTEGER` (FK) | References `problems.id` |
| `active_seconds` | `INTEGER` | Accumulated focused coding time |
| `first_run_at` | `TIMESTAMPTZ` | Timestamp of first `Run` |
| `solved_at` | `TIMESTAMPTZ` | Timestamp of first `AC` |
| `last_heartbeat_at` | `TIMESTAMPTZ` | Used to cap idle gaps |

### `problem_efficiency_stats` (or Bucketed Histogram)
- Stores aggregated `runtime_ms` and `memory_kb` distributions per `problem_id` (Java `AC` submissions) so `Beats X%` percentiles compute in `O(1)` without scanning all historical submissions.

---

## API Contracts

- **`POST /api/v1/problems/:slug/session/heartbeat`**
  - Called every 30s while the editor tab is active and focused.
  - Increments `active_seconds` (capped at `30s` per heartbeat).
- **`GET /api/v1/users/:username/analytics`**
  - Query params: `range` (`30d` | `90d` | `365d` | `all`)
  - Returns:
    - `streaks`: `{ current, longest, activeDays }`
    - `heatmap`: `Array<{ date, submissions, solved }>`
    - `velocity`: `{ EASY: medianSec, MEDIUM: medianSec, HARD: medianSec }`
    - `accuracy`: `{ firstTryRate, avgAttemptsToAc, verdictCounts }`
    - `topicMastery`: `Array<{ tag, name, solved, total, masteryScore, medianSolveSec }>`
    - `recommendations`: Top 3 unsolved problems from weakest tags
- **`GET /api/v1/submissions/:id`** (Extended)
  - For `AC` submissions, includes `runtimePercentile`, `memoryPercentile`, and `solveTimeSec`.

---

## Frontend UI

### Profile Analytics Dashboard (`/profile/:username`)
- **Top Summary Cards:** Current/longest streak, total solved (`Easy`/`Medium`/`Hard`), first-try `AC` rate, and median solve time.
- **Activity Heatmap:** GitHub-style 52-week contribution grid.
- **Verdict Distribution & Velocity:** Bar/donut breakdown of `AC`/`WA`/`TLE`/`RE`/`CE` and solve-time trend.
- **Topic Mastery Panel:** Progress bars per tag sorted from lowest to highest mastery, with a one-click **Practice** button for weak areas.

### Workspace Feedback (`/problems/:slug`)
- **Live Session Timer:** Subtle, toggleable timer in the editor header (`04:12`) that pauses when the tab loses focus.
- **Accepted Banner:** Displays `Runtime: 2 ms (Beats 94.2%)`, `Memory: 42.1 MB (Beats 81.5%)`, and `Solved in 06:45`.
