# 09 — Code Editor Specification

## Overview

The ByteBattle Code Editor is the primary interactive surface inside `/problems/:slug`. For MVP, it is locked to **Java 21** (`class Solution`) and designed to feel fast, distraction-free, and familiar to developers using desktop IDEs.

---

## Engine & Rendering

- **Target Engine:** Monaco Editor (`@monaco-editor/react`) or CodeMirror 6 (`@codemirror/lang-java`), lazy-loaded on `/problems/:slug` so the `/problems` catalog bundle stays lean.
- **Fallback Mode:** Synchronized monospace `<textarea>` with a line-number gutter (`line-nums`) for zero-bundle-overhead environments.
- **Typography & Theme:**
  - Monospace font stack (`JetBrains Mono`, `SFMono-Regular`, `Consolas`, `Menlo`, `monospace`), default `13px–14px`, line height `1.5`.
  - Dark theme (`#13161d` surface) matching the ByteBattle workspace, with optional Light theme toggle.

---

## Java 21 Editing Capabilities

1. **Syntax Highlighting:** Full Java 21 tokenization (including `var`, `record`, `switch` expressions, text blocks `"""`, annotations, and Javadoc).
2. **Smart Indentation & Brackets:**
   - `Tab` inserts `4` spaces (or user-configured tab size); `Shift + Tab` outdents selected lines.
   - Auto-closing pairs: `()`, `[]`, `{}`, `""`, `''`, and matching bracket highlighting.
   - Auto-indent on `Enter` inside `{ ... }` blocks.
3. **Standard Library Completions & Snippets:**
   - Lightweight client-side completions for common Java interview classes and methods (`Map`, `HashMap`, `Set`, `HashSet`, `List`, `ArrayList`, `Queue`, `ArrayDeque`, `PriorityQueue`, `Stack`, `StringBuilder`, `Arrays`, `Collections`, `Math`, `System.out.println`).
   - Context-aware snippets for `ListNode` and `TreeNode` when used by the problem's `driver_config`.
4. **Inline Error Diagnostics:**
   - Compilation errors (`CE`) and runtime exceptions (`RE`) returned by the Java judge include adjusted line numbers (`Solution.java:<line>`).
   - The editor parses `<line>` and renders inline gutter markers + red squiggly underlines with hover tooltips showing the `javac` or exception message.

---

## State, Persistence & Controls

- **Draft Auto-Save:** Code changes are persisted to `localStorage` under `bb_draft_<problemSlug>_java` (debounced `300ms`), surviving page reloads.
- **Reset to Starter Code:**Toolbar **Reset** button restores `problem.starterCode.java` (with confirmation if the user has modified the buffer).
- **Load Past Submission:** Clicking a row in the **Submissions** tab loads that submission's `sourceCode` into the editor without overwriting until confirmed or edited.
- **Editor Preferences (`localStorage`):**
  - Font size (`12px`–`18px`)
  - Tab width (`2` or `4` spaces)
  - Keybinding mode (`Standard`, `Vim`, `Emacs`)
  - Word wrap (`on` | `off`)

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Cmd/Ctrl + Enter` (or `Cmd/Ctrl + '`) | **Run** against sample/custom test cases |
| `Cmd/Ctrl + Shift + Enter` | **Submit** to full judge suite |
| `Cmd/Ctrl + /` | Toggle `//` line comment |
| `Tab` / `Shift + Tab` | Indent / outdent line or selection |
| `Alt + Up` / `Alt + Down` | Move current line up/down |
| `Cmd/Ctrl + F` | Find / replace within editor |

---

## Accessibility & Performance

- **Focus Management:** Toolbar controls (`Reset`, `Run`, `Submit`, `Timer`) are reachable via `Tab` without trapping focus inside the editor when `Esc` is pressed (or via explicit `aria-label` shortcuts).
- **Bundle Budget:** Editor chunk must be code-split from the main app shell and load in `< 500ms` on broadband.
- **Large Buffers:** Smooth typing at `60fps` for files up to the `64 KB` submission limit.
