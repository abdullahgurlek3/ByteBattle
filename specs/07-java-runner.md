# 07 — Java Language Runner & Harness Specification

## Scope

For the MVP, ByteBattle's in-browser editor and judge engine **only support Java** (`java21`, OpenJDK 21 LTS). All starter code, driver harnesses, compilation, and sandbox execution are tailored to Java.

---

## Runtime & Compiler Environment

| Component | Specification |
| :--- | :--- |
| **JDK** | OpenJDK 21 LTS (headless JRE/JDK) |
| **Compiler** | `javac --release 21 -encoding UTF-8` |
| **Runtime** | `java` (Server VM) |
| **Language ID** | `java` (or `java21`) |
| **Max Source Size** | `64 KB` |
| **Compile Timeout** | `10s` wall-clock |
| **Compile Memory Cap** | `512 MB` |

---

## User Code Contract

Users write a `Solution` class in `Solution.java` (matching standard LeetCode Java conventions):

```java
class Solution {
    public int[] twoSum(int[] nums, int target) {
        // user implementation
    }
}
```

### Rules & Pre-Imports
- **No `package` declaration:** User code must not declare a `package` (reject with `CE` or strip/validate).
- **Non-public `Solution` class:** `class Solution` (package-private) so it can coexist with `public class Main` in the same package/directory, or compiled as `Solution.java` alongside `Main.java`.
- **Standard Imports:** The generated `Solution.java` wrapper (or editor starter template) pre-imports:
  - `java.util.*`
  - `java.util.stream.*`
  - `java.math.*`
  - `java.io.*`
- **Built-in Data Structure Helpers:** Provided automatically in the package when referenced by `driver_config`:
  - `ListNode` (`int val; ListNode next;`)
  - `TreeNode` (`int val; TreeNode left; TreeNode right;`)
  - `Node` (graph/N-ary/random-pointer variants per problem metadata)

---

## Driver Harness (`Main.java`)

The Judge Worker generates `Main.java` from the problem's `driver_config` and compiles `Main.java` + `Solution.java` together:

1. **Input Deserialization:**
   - Reads test case inputs from `input.json` (or `stdin` line-delimited JSON).
   - Parses JSON values into exact Java types (using a lightweight bundled JSON parser such as minimal `org.json` / Jackson / custom zero-dependency parser on the classpath).
2. **Output Isolation:**
   - Captures `System.out` and `System.err` into bounded buffers (max `64 KB`; exceeding triggers `OLE`) so `System.out.println(...)` debugging by the user does not corrupt the return value.
   - Writes the serialized return value to a dedicated result file (`result.json`) or FD.
3. **Batch Execution vs. Per-Case:**
   - For a **Run** or **Submit** job, `Main.java` executes all test cases in a single JVM invocation (or short batches) to avoid paying JVM cold-start overhead (`~150–300ms`) on every test case.
   - Measures per-test-case execution time with `System.nanoTime()` around `solution.<method>(...)` (excluding JSON I/O).
   - Stops immediately on the first failing test case (`WA`, `TLE`, `RE`, `MLE`, `OLE`) during `Submit`, or runs all sample/custom cases during `Run`.

### Type Mapping (`driver_config` → Java)

| `driver_config` Type | Java Type | Serialization Notes |
| :--- | :--- | :--- |
| `int` / `long` | `int` / `long` | JSON number |
| `double` | `double` | JSON number (`NaN`/`Infinity` rejected as `WA`) |
| `boolean` | `boolean` | JSON boolean |
| `string` | `String` | JSON string |
| `int[]` / `long[]` / `String[]` | `int[]` / `long[]` / `String[]` | JSON array |
| `int[][]` | `int[][]` | 2D JSON array |
| `List<Integer>` / `List<List<Integer>>` | `List<Integer>` / `List<List<Integer>>` | JSON array |
| `ListNode` | `ListNode` | Level/linear JSON array `[1,2,3]` ↔ linked list |
| `TreeNode` | `TreeNode` | LeetCode BFS level-order JSON array `[1,null,2,3]` ↔ binary tree |

---

## JVM Sandbox & Resource Limits

Running a JVM inside a strict Linux sandbox (`nsjail` / `isolate` / container) requires specific tuning because the JVM pre-allocates virtual memory and spawns GC/JIT threads:

- **Heap & Memory Flags:**
  - `-Xms32m`
  - `-Xmx<memory_limit_mb>m` (e.g., `-Xmx256m` or `-Xmx512m` based on problem `memory_limit_kb`)
  - `-XX:+ExitOnOutOfMemoryError` (ensures `MLE` / `RE` exits immediately instead of hanging)
  - `-XX:MaxMetaspaceSize=64m`
- **CPU & Threading Flags:**
  - `-XX:ActiveProcessorCount=1` (prevents GC/ForkJoinPool from spawning dozens of threads)
  - `-XX:+UseSerialGC` (single-threaded GC minimizes thread count and memory overhead)
  - `-XX:CICompilerCount=1`
- **Sandbox `pids.max`:**
  - Set cgroup `pids.max` to `32` (not `1`, because the JVM requires internal threads for GC, JIT, signal dispatcher, and reference handler).
- **Virtual Memory (`RLIMIT_AS`):**
  - Do **not** tightly cap `RLIMIT_AS` (JVM reserves large virtual address spaces for compressed oops / metaspace); enforce actual physical memory via **cgroup v2 `memory.max`** and **`memory.peak`**.
- **Security:**
  - Network disabled (`CLONE_NEWNET`).
  - Read-only rootfs; `/work` tmpfs (`64 MB`) for `.java` / `.class` / `input.json` / `result.json`.
  - `seccomp-bpf` blocks socket creation, `execve` (after `java` starts, or disallowed via class/syscall policy), and host filesystem access.

---

## Compilation & Error Handling

- **Compilation Error (`CE`):**
  - Run `javac` inside the sandbox.
  - Capture `stderr`, strip internal `/work/` path prefixes so line numbers align with the user's editor, and truncate to `8 KB`.
- **Runtime Error (`RE`):**
  - Capture uncaught exception stack traces (`Exception in thread "main" ...`), filter out `Main.java` harness frames, and surface clean stack traces referencing `Solution.java`.
