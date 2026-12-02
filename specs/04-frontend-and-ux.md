# 04 — Frontend & UX Specification

## Key Pages & Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Landing / Problem Explorer (or redirect to `/problems`) |
| `/problems` | Filterable, searchable catalog of coding problems |
| `/problems/:slug` | Split-pane coding workspace |
| `/profile/:username` | User progress dashboard, stats, and recent submissions |
| `/login`, `/register` | Authentication flows |

## 1. Problem Catalog (`/problems`)
- **Summary Header:** Progress bar showing solved counts (`Easy`, `Medium`, `Hard`) for the logged-in user.
- **Filters & Search:**
  - Search by problem ID or title (debounced).
  - Filter by Difficulty (`Easy`, `Medium`, `Hard`), Status (`Todo`, `Solved`, `Attempted`), and Topic Tags (multi-select).
  - Sort by ID, Title, Acceptance Rate, or Difficulty.
- **Table Columns:** Status icon (`✓` / `~`), ID & Title, Tags (collapsible), Acceptance %, Difficulty badge.

## 2. Split-Pane Coding Workspace (`/problems/:slug`)

```
+----------------------------------+----------------------------------+
| [Description] [Submissions]      | Language: [Java 21]     [Reset]  |
|----------------------------------|----------------------------------|
| 1. Two Sum              [Easy]   | class Solution {                 |
|                                  |   public int[] twoSum(int[] nums,|
| Given an array of integers...    |       int target) { ... }        |
|                                  |                                  |
| Example 1:                       |                                  |
| Input: nums = [2,7,11,15], ...   |----------------------------------|
| Output: [0,1]                    | [Testcase] [Test Result]         |
|                                  | Case 1 | Case 2 | +              |
| Constraints:                     | nums = [2,7,11,15], target = 9   |
| - 2 <= nums.length <= 10^4       |                                  |
|                                  |          [ Run ]   [ Submit ]    |
+----------------------------------+----------------------------------+
```

### Left Pane (Information)
- **Tabs:**
  - **Description:** Rendered Markdown with syntax-highlighted code blocks, examples, constraints, and collapsible hints.
  - **Submissions:** User's submission history for this problem (verdict, language, runtime, memory, timestamp). Clicking a row opens the submitted code and detailed result.
- **Footer:** Quick prev/next problem navigation.

### Right Pane (Editor & Console)
- **Editor:**
  - Powered by Monaco Editor (or CodeMirror 6) with syntax highlighting, bracket matching, auto-indent, and optional Vim/Emacs keybindings.
  - **Language:** Locked to **Java 21** for MVP (displayed as a static badge/selector), preserving unsaved drafts per problem in `localStorage`.
  - **Reset Button:** Restores starter code with a confirmation prompt.
  - **Keyboard Shortcuts:**
    - `Cmd/Ctrl + '` or `Cmd/Ctrl + Enter` -> **Run**
    - `Cmd/Ctrl + Shift + Enter` -> **Submit**
- **Bottom Console (Collapsible & Resizable):**
  - **Testcase Tab:** Switch between sample cases (`Case 1`, `Case 2`, ...) or add/edit custom test cases (up to 5).
  - **Test Result Tab:**
    - For **Run**: Shows per-case `Accepted` / `Wrong Answer` / `Runtime Error`, `stdout`, `Input`, `Output`, and `Expected` side-by-side.
    - For **Submit**: Shows live status (`Pending` -> `Running` -> Final Verdict), `X / Y` test cases passed, runtime (ms), memory (MB), and on failure, the compiler error or first failing test case details.

## 3. Accessibility & Responsiveness
- Resizable splitters between left/right panes and editor/console.
- Mobile/tablet fallback: tabbed view switching between `Description`, `Code`, and `Result`.
- Dark mode (default) and Light mode theme support with accessible contrast ratios (WCAG AA).
