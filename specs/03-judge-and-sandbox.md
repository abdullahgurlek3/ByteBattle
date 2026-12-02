# 03 — Judge Engine & Sandbox Specification

## Supported Languages (MVP)

For MVP, **only Java (`java`, OpenJDK 21 LTS)** is enabled in the editor and judge. See [07-java-runner.md](./07-java-runner.md) for the complete Java compilation, `Solution` harness, type mapping, and JVM sandbox specification.

| Language | ID | Compiler / Runtime | Time Multiplier | Memory Multiplier | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Java | `java` | OpenJDK 21 LTS | `1.5x` | `2.0x` (JVM overhead) | **MVP (Active)** |
| Python 3 | `python3` | CPython 3.12+ | `2.5x` | `1.5x` | Post-MVP |
| JavaScript | `javascript` | Node.js 20 LTS | `2.0x` | `1.5x` | Post-MVP |
| TypeScript | `typescript` | `tsc` / Node.js 20+ | `2.0x` | `1.5x` | Post-MVP |
| Go | `go` | Go 1.22+ | `1.2x` | `1.2x` | Post-MVP |
| C++ | `cpp` | `g++ -O2 -std=c++20` | `1.0x` | `1.0x` | Post-MVP |
| Rust | `rust` | `rustc -O` (2021 edition) | `1.0x` | `1.0x` | Post-MVP |

*Multipliers are applied to the problem's base `time_limit_ms` and `memory_limit_kb` to ensure algorithmic parity across interpreted and compiled languages.*

## Harness & Execution Model

ByteBattle uses a **LeetCode-style function-signature harness** (with optional raw `stdin`/`stdout` mode for special problems):

1. **Starter Code:** The user writes a class/function (e.g., `class Solution: def twoSum(self, nums: List[int], target: int) -> List[int]:`).
2. **Driver Injection:** Before compilation/execution, the Judge Worker wraps the user's code with a language-specific generated driver:
   - Reads test case inputs from `stdin` (or a local input file) in JSON format.
   - Deserializes arguments into native types (including helpers for `ListNode`, `TreeNode`, etc.).
   - Invokes the user's function and measures execution time (excluding deserialization/startup overhead where feasible, or per-batch).
   - Serializes the return value to a dedicated result pipe/file (separate from `stdout` so user `print`/`console.log` statements do not corrupt output comparison!).
3. **Output Comparison:**
   - `EXACT`: Deep JSON equality (or trimmed string equality).
   - `UNORDERED_ARRAY`: Sorts top-level or nested arrays before comparison (for problems where any order is valid).
   - `FLOAT_TOLERANCE`: Numeric comparison within `1e-5` relative/absolute error.
   - `CUSTOM_CHECKER`: Optional problem-specific validator script for multi-valid-answer problems.

## Verdicts

| Code | Meaning | Description |
| :--- | :--- | :--- |
| `AC` | Accepted | All test cases passed within time and memory limits. |
| `WA` | Wrong Answer | Program exited cleanly, but output did not match expected output. |
| `TLE` | Time Limit Exceeded | Execution exceeded per-test-case CPU time or overall wall-clock timeout. |
| `MLE` | Memory Limit Exceeded | Peak RSS / cgroup memory usage exceeded the limit. |
| `RE` | Runtime Error | Non-zero exit code, uncaught exception, or signal (`SIGSEGV`, `SIGFPE`, `SIGABRT`). |
| `CE` | Compilation Error | Compiler or syntax check failed (compiler stderr returned to user, truncated to 8 KB). |
| `OLE` | Output Limit Exceeded | User `stdout`/`stderr` exceeded 64 KB (prevents log-flooding DoS). |
| `IE` | Internal Error | Unexpected judge infrastructure failure (retried automatically before surfacing). |

## Sandbox Isolation & Security

Every compilation and execution step **must** run inside an isolated, ephemeral sandbox (e.g., `isolate`, `nsjail`, Firecracker microVM, or rootless gVisor/Kata container):

- **Filesystem:** Read-only root filesystem; writable `/tmp` or `/work` tmpfs capped at 64 MB (`noexec` on `/tmp` if separate from build dir). No access to host files, other submissions, or hidden test cases.
- **Network:** Completely disabled (`CLONE_NEWNET` with no external interfaces).
- **Process & Syscall Limits:**
  - `seccomp-bpf` allowlist blocking dangerous syscalls (`ptrace`, `mount`, `kexec_load`, `reboot`, socket creation).
  - `RLIMIT_NPROC` / cgroup `pids.max` set to `1` for single-threaded languages (or small cap like `32` for JVM/Go runtime threads) to block fork bombs.
  - `RLIMIT_FSIZE` capped to prevent disk exhaustion.
- **Resource Accounting:**
  - `cgroups v2` for accurate peak memory (`memory.peak`) and CPU time (`cpu.stat`) measurement.
  - Hard wall-clock watchdog (`2 * time_limit_ms + startup_grace`) to kill sleeping/blocked processes (e.g., `sleep(100)`).
- **Ephemeral Cleanup:** Sandbox working directory and container state are destroyed immediately after each job completes.
