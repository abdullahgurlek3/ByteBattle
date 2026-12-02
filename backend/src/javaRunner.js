import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MAX_SOURCE_BYTES = 64 * 1024;
const COMPILE_TIMEOUT_MS = 10_000;
const MAX_ERROR_BYTES = 8 * 1024;
const JAVA_TIME_MULTIPLIER = 1.5;
const JVM_STARTUP_GRACE_MS = 2000;

const PRE_IMPORTS = [
  'import java.util.*;',
  'import java.util.stream.*;',
  'import java.math.*;',
  'import java.io.*;'
].join('\n');

const LIST_NODE_JAVA = `
public class ListNode {
    public int val;
    public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}
`;

const TREE_NODE_JAVA = `
public class TreeNode {
    public int val;
    public TreeNode left;
    public TreeNode right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
`;

function runProcess(cmd, args, { cwd, timeoutMs, stdinData }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < 1024 * 1024) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 256 * 1024) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message, timedOut });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });

    if (stdinData !== undefined) {
      child.stdin.write(stdinData);
    }
    child.stdin.end();
  });
}

function buildDeserializationExpr(type, jsonValExpr) {
  switch (type) {
    case 'int':
      return `((Number) ${jsonValExpr}).intValue()`;
    case 'long':
      return `((Number) ${jsonValExpr}).longValue()`;
    case 'double':
      return `((Number) ${jsonValExpr}).doubleValue()`;
    case 'boolean':
      return `((Boolean) ${jsonValExpr}).booleanValue()`;
    case 'String':
      return `(String) ${jsonValExpr}`;
    case 'int[]':
      return `toIntArray((List<?>) ${jsonValExpr})`;
    case 'long[]':
      return `toLongArray((List<?>) ${jsonValExpr})`;
    case 'double[]':
      return `toDoubleArray((List<?>) ${jsonValExpr})`;
    case 'boolean[]':
      return `toBooleanArray((List<?>) ${jsonValExpr})`;
    case 'String[]':
      return `toStringArray((List<?>) ${jsonValExpr})`;
    case 'int[][]':
      return `toInt2DArray((List<?>) ${jsonValExpr})`;
    case 'List<Integer>':
      return `toIntList((List<?>) ${jsonValExpr})`;
    case 'List<String>':
      return `toStringList((List<?>) ${jsonValExpr})`;
    case 'List<List<Integer>>':
      return `toInt2DList((List<?>) ${jsonValExpr})`;
    case 'List<List<String>>':
      return `toString2DList((List<?>) ${jsonValExpr})`;
    case 'ListNode':
      return `toListNode((List<?>) ${jsonValExpr})`;
    case 'TreeNode':
      return `toTreeNode((List<?>) ${jsonValExpr})`;
    default:
      throw new Error(`Unsupported Java parameter type: ${type}`);
  }
}

function buildSerializationExpr(type, valExpr) {
  switch (type) {
    case 'int':
    case 'long':
    case 'double':
    case 'boolean':
    case 'String':
      return `toJson(${valExpr})`;
    case 'int[]':
      return `intArrayToJson(${valExpr})`;
    case 'long[]':
      return `longArrayToJson(${valExpr})`;
    case 'double[]':
      return `doubleArrayToJson(${valExpr})`;
    case 'boolean[]':
      return `booleanArrayToJson(${valExpr})`;
    case 'String[]':
      return `stringArrayToJson(${valExpr})`;
    case 'int[][]':
      return `int2DArrayToJson(${valExpr})`;
    case 'List<Integer>':
      return `intListToJson(${valExpr})`;
    case 'List<String>':
      return `stringListToJson(${valExpr})`;
    case 'List<List<Integer>>':
      return `int2DListToJson(${valExpr})`;
    case 'List<List<String>>':
      return `string2DListToJson(${valExpr})`;
    case 'ListNode':
      return `listNodeToJson(${valExpr})`;
    case 'TreeNode':
      return `treeNodeToJson(${valExpr})`;
    default:
      throw new Error(`Unsupported Java return type: ${type}`);
  }
}

function generateMainJava(driverConfig, stopOnFailure) {
  const { methodName, params, returnType, compareMode = 'EXACT' } = driverConfig;
  const allTypes = [...params.map((p) => p.type), returnType];
  const usesListNode = allTypes.includes('ListNode');
  const usesTreeNode = allTypes.includes('TreeNode');
  const argDecls = params
    .map((p, i) => `Object rawArg${i} = inputMap.get("${p.name}");\n            ${p.type} arg${i} = ${buildDeserializationExpr(p.type, `rawArg${i}`)};`)
    .join('\n            ');
  const callArgs = params.map((_, i) => `arg${i}`).join(', ');
  const serializedActual = buildSerializationExpr(returnType, 'result');

  return `import java.util.*;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;

public class Main {
    private static final int MAX_STDOUT_BYTES = 65536;

    public static void main(String[] args) throws Exception {
        String rawInput = Files.readString(Path.of("cases.json"), StandardCharsets.UTF_8);
        List<?> cases = (List<?>) new JsonParser(rawInput).parse();
        boolean stopOnFailure = ${stopOnFailure ? 'true' : 'false'};
        String compareMode = "${compareMode}";

        PrintStream origOut = System.out;
        PrintStream origErr = System.err;

        List<String> caseResults = new ArrayList<>();
        for (int idx = 0; idx < cases.size(); idx++) {
            Map<?, ?> tc = (Map<?, ?>) cases.get(idx);
            Map<?, ?> inputMap = (Map<?, ?>) tc.get("input");
            Object expectedRaw = tc.get("expected");
            String expectedJson = expectedRaw == null ? "null" : toJsonGeneric(expectedRaw);

            ${argDecls}

            ByteArrayOutputStream outBuf = new ByteArrayOutputStream();
            PrintStream capOut = new PrintStream(outBuf, true, StandardCharsets.UTF_8);
            System.setOut(capOut);
            System.setErr(capOut);

            long t0 = System.nanoTime();
            String status = "AC";
            String actualJson = "null";
            String errorMsg = null;

            try {
                Solution sol = new Solution();
                ${returnType} result = sol.${methodName}(${callArgs});
                long elapsedMs = Math.max(1, (System.nanoTime() - t0) / 1_000_000L);
                capOut.flush();
                if (outBuf.size() > MAX_STDOUT_BYTES) {
                    status = "OLE";
                    errorMsg = "Output limit exceeded (> 64 KB)";
                } else {
                    actualJson = ${serializedActual};
                    if (expectedRaw != null && !compareJson(actualJson, expectedJson, compareMode)) {
                        status = "WA";
                    }
                }
                String userStdout = outBuf.toString(StandardCharsets.UTF_8);
                caseResults.add(buildResultJson(idx, status, elapsedMs, actualJson, expectedJson, userStdout, errorMsg));
            } catch (OutOfMemoryError oom) {
                throw oom;
            } catch (Throwable t) {
                long elapsedMs = Math.max(1, (System.nanoTime() - t0) / 1_000_000L);
                capOut.flush();
                status = "RE";
                StringWriter sw = new StringWriter();
                t.printStackTrace(new PrintWriter(sw));
                errorMsg = sw.toString();
                if (errorMsg.length() > 4096) errorMsg = errorMsg.substring(0, 4096);
                String userStdout = outBuf.toString(StandardCharsets.UTF_8);
                caseResults.add(buildResultJson(idx, status, elapsedMs, "null", expectedJson, userStdout, errorMsg));
            } finally {
                System.setOut(origOut);
                System.setErr(origErr);
            }

            if (stopOnFailure && !"AC".equals(status)) {
                break;
            }
        }

        Files.writeString(Path.of("result.json"), "[" + String.join(",", caseResults) + "]", StandardCharsets.UTF_8);
    }

    private static boolean compareJson(String actual, String expected, String mode) {
        if ("UNORDERED_ARRAY".equals(mode)) {
            try {
                List<?> a = (List<?>) new JsonParser(actual).parse();
                List<?> b = (List<?>) new JsonParser(expected).parse();
                if (a.size() != b.size()) return false;
                List<String> sa = new ArrayList<>();
                List<String> sb = new ArrayList<>();
                for (Object o : a) sa.add(toJsonGeneric(o));
                for (Object o : b) sb.add(toJsonGeneric(o));
                Collections.sort(sa);
                Collections.sort(sb);
                return sa.equals(sb);
            } catch (Exception e) {
                return actual.equals(expected);
            }
        }
        return actual.equals(expected);
    }

    private static String buildResultJson(int idx, String status, long runtimeMs, String actualJson, String expectedJson, String stdout, String errorMsg) {
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\\"index\\":").append(idx).append(",");
        sb.append("\\"status\\":").append(quote(status)).append(",");
        sb.append("\\"runtimeMs\\":").append(runtimeMs).append(",");
        sb.append("\\"actual\\":").append(actualJson).append(",");
        sb.append("\\"expected\\":").append(expectedJson).append(",");
        sb.append("\\"stdout\\":").append(quote(stdout)).append(",");
        sb.append("\\"error\\":").append(errorMsg == null ? "null" : quote(errorMsg));
        sb.append("}");
        return sb.toString();
    }

    private static int[] toIntArray(List<?> list) {
        int[] arr = new int[list.size()];
        for (int i = 0; i < list.size(); i++) arr[i] = ((Number) list.get(i)).intValue();
        return arr;
    }

    private static long[] toLongArray(List<?> list) {
        long[] arr = new long[list.size()];
        for (int i = 0; i < list.size(); i++) arr[i] = ((Number) list.get(i)).longValue();
        return arr;
    }

    private static double[] toDoubleArray(List<?> list) {
        double[] arr = new double[list.size()];
        for (int i = 0; i < list.size(); i++) arr[i] = ((Number) list.get(i)).doubleValue();
        return arr;
    }

    private static boolean[] toBooleanArray(List<?> list) {
        boolean[] arr = new boolean[list.size()];
        for (int i = 0; i < list.size(); i++) arr[i] = ((Boolean) list.get(i)).booleanValue();
        return arr;
    }

    private static String[] toStringArray(List<?> list) {
        String[] arr = new String[list.size()];
        for (int i = 0; i < list.size(); i++) arr[i] = (String) list.get(i);
        return arr;
    }

    private static int[][] toInt2DArray(List<?> list) {
        int[][] arr = new int[list.size()][];
        for (int i = 0; i < list.size(); i++) arr[i] = toIntArray((List<?>) list.get(i));
        return arr;
    }

    private static List<Integer> toIntList(List<?> list) {
        List<Integer> res = new ArrayList<>(list.size());
        for (Object o : list) res.add(((Number) o).intValue());
        return res;
    }

    private static List<String> toStringList(List<?> list) {
        List<String> res = new ArrayList<>(list.size());
        for (Object o : list) res.add((String) o);
        return res;
    }

    private static List<List<Integer>> toInt2DList(List<?> list) {
        List<List<Integer>> res = new ArrayList<>(list.size());
        for (Object o : list) res.add(toIntList((List<?>) o));
        return res;
    }

    private static List<List<String>> toString2DList(List<?> list) {
        List<List<String>> res = new ArrayList<>(list.size());
        for (Object o : list) res.add(toStringList((List<?>) o));
        return res;
    }

${usesListNode ? `    private static ListNode toListNode(List<?> list) {
        ListNode dummy = new ListNode(0);
        ListNode cur = dummy;
        for (Object o : list) {
            cur.next = new ListNode(((Number) o).intValue());
            cur = cur.next;
        }
        return dummy.next;
    }` : ''}

${usesTreeNode ? `    private static TreeNode toTreeNode(List<?> list) {
        if (list == null || list.isEmpty() || list.get(0) == null) return null;
        TreeNode root = new TreeNode(((Number) list.get(0)).intValue());
        Queue<TreeNode> q = new ArrayDeque<>();
        q.add(root);
        int i = 1;
        while (!q.isEmpty() && i < list.size()) {
            TreeNode node = q.poll();
            if (i < list.size() && list.get(i) != null) {
                node.left = new TreeNode(((Number) list.get(i)).intValue());
                q.add(node.left);
            }
            i++;
            if (i < list.size() && list.get(i) != null) {
                node.right = new TreeNode(((Number) list.get(i)).intValue());
                q.add(node.right);
            }
            i++;
        }
        return root;
    }` : ''}

    private static String toJson(int v) { return Integer.toString(v); }
    private static String toJson(long v) { return Long.toString(v); }
    private static String toJson(double v) { return Double.isFinite(v) ? Double.toString(v) : "null"; }
    private static String toJson(boolean v) { return Boolean.toString(v); }
    private static String toJson(String v) { return v == null ? "null" : quote(v); }

    private static String intArrayToJson(int[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String longArrayToJson(long[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String doubleArrayToJson(double[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(Double.isFinite(arr[i]) ? Double.toString(arr[i]) : "null");
        }
        return sb.append("]").toString();
    }

    private static String booleanArrayToJson(boolean[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String stringArrayToJson(String[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i] == null ? "null" : quote(arr[i]));
        }
        return sb.append("]").toString();
    }

    private static String int2DArrayToJson(int[][] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(intArrayToJson(arr[i]));
        }
        return sb.append("]").toString();
    }

    private static String intListToJson(List<Integer> list) {
        if (list == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(list.get(i));
        }
        return sb.append("]").toString();
    }

    private static String stringListToJson(List<String> list) {
        if (list == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(list.get(i) == null ? "null" : quote(list.get(i)));
        }
        return sb.append("]").toString();
    }

    private static String int2DListToJson(List<List<Integer>> list) {
        if (list == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(intListToJson(list.get(i)));
        }
        return sb.append("]").toString();
    }

    private static String string2DListToJson(List<List<String>> list) {
        if (list == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(stringListToJson(list.get(i)));
        }
        return sb.append("]").toString();
    }

${usesListNode ? `    private static String listNodeToJson(ListNode head) {
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        int guard = 0;
        while (head != null && guard++ < 100000) {
            if (!first) sb.append(",");
            first = false;
            sb.append(head.val);
            head = head.next;
        }
        return sb.append("]").toString();
    }` : ''}

${usesTreeNode ? `    private static String treeNodeToJson(TreeNode root) {
        if (root == null) return "[]";
        List<String> out = new ArrayList<>();
        Queue<TreeNode> q = new LinkedList<>();
        q.add(root);
        while (!q.isEmpty()) {
            TreeNode n = q.poll();
            if (n == null) {
                out.add("null");
            } else {
                out.add(Integer.toString(n.val));
                q.add(n.left);
                q.add(n.right);
            }
        }
        int end = out.size() - 1;
        while (end >= 0 && "null".equals(out.get(end))) end--;
        return "[" + String.join(",", out.subList(0, end + 1)) + "]";
    }` : ''}

    private static String toJsonGeneric(Object o) {
        if (o == null) return "null";
        if (o instanceof Boolean || o instanceof Number) return o.toString();
        if (o instanceof String s) return quote(s);
        if (o instanceof List<?> list) {
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < list.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(toJsonGeneric(list.get(i)));
            }
            return sb.append("]").toString();
        }
        if (o instanceof Map<?, ?> map) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : map.entrySet()) {
                if (!first) sb.append(",");
                first = false;
                sb.append(quote(String.valueOf(e.getKey()))).append(":").append(toJsonGeneric(e.getValue()));
            }
            return sb.append("}").toString();
        }
        return quote(String.valueOf(o));
    }

    private static String quote(String s) {
        StringBuilder sb = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\\\\"");
                case '\\\\' -> sb.append("\\\\\\\\");
                case '\\b' -> sb.append("\\\\b");
                case '\\f' -> sb.append("\\\\f");
                case '\\n' -> sb.append("\\\\n");
                case '\\r' -> sb.append("\\\\r");
                case '\\t' -> sb.append("\\\\t");
                default -> {
                    if (c < 0x20) sb.append(String.format("\\\\u%04x", (int) c));
                    else sb.append(c);
                }
            }
        }
        return sb.append("\\"").toString();
    }

    static class JsonParser {
        private final String s;
        private int pos = 0;
        JsonParser(String s) { this.s = s; }

        Object parse() {
            skipWs();
            Object v = parseValue();
            skipWs();
            return v;
        }

        private void skipWs() {
            while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) pos++;
        }

        private Object parseValue() {
            skipWs();
            if (pos >= s.length()) throw new RuntimeException("Unexpected EOF");
            char c = s.charAt(pos);
            return switch (c) {
                case '{' -> parseObject();
                case '[' -> parseArray();
                case '"' -> parseString();
                case 't', 'f' -> parseBoolean();
                case 'n' -> parseNull();
                default -> parseNumber();
            };
        }

        private Map<String, Object> parseObject() {
            Map<String, Object> map = new LinkedHashMap<>();
            pos++;
            skipWs();
            if (s.charAt(pos) == '}') { pos++; return map; }
            while (true) {
                skipWs();
                String key = parseString();
                skipWs();
                if (s.charAt(pos) != ':') throw new RuntimeException("Expected ':'");
                pos++;
                Object val = parseValue();
                map.put(key, val);
                skipWs();
                char c = s.charAt(pos++);
                if (c == '}') break;
                if (c != ',') throw new RuntimeException("Expected ',' or '}'");
            }
            return map;
        }

        private List<Object> parseArray() {
            List<Object> list = new ArrayList<>();
            pos++;
            skipWs();
            if (s.charAt(pos) == ']') { pos++; return list; }
            while (true) {
                list.add(parseValue());
                skipWs();
                char c = s.charAt(pos++);
                if (c == ']') break;
                if (c != ',') throw new RuntimeException("Expected ',' or ']'");
            }
            return list;
        }

        private String parseString() {
            pos++;
            StringBuilder sb = new StringBuilder();
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') return sb.toString();
                if (c == '\\\\') {
                    char esc = s.charAt(pos++);
                    switch (esc) {
                        case '"', '\\\\', '/' -> sb.append(esc);
                        case 'b' -> sb.append('\\b');
                        case 'f' -> sb.append('\\f');
                        case 'n' -> sb.append('\\n');
                        case 'r' -> sb.append('\\r');
                        case 't' -> sb.append('\\t');
                        case 'u' -> {
                            int cp = Integer.parseInt(s.substring(pos, pos + 4), 16);
                            sb.append((char) cp);
                            pos += 4;
                        }
                        default -> throw new RuntimeException("Invalid escape: " + esc);
                    }
                } else {
                    sb.append(c);
                }
            }
            throw new RuntimeException("Unterminated string");
        }

        private Boolean parseBoolean() {
            if (s.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
            if (s.startsWith("false", pos)) { pos += 5; return Boolean.FALSE; }
            throw new RuntimeException("Invalid boolean");
        }

        private Object parseNull() {
            if (s.startsWith("null", pos)) { pos += 4; return null; }
            throw new RuntimeException("Invalid null");
        }

        private Number parseNumber() {
            int start = pos;
            if (s.charAt(pos) == '-') pos++;
            while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            boolean isFloat = false;
            if (pos < s.length() && s.charAt(pos) == '.') {
                isFloat = true;
                pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            if (pos < s.length() && (s.charAt(pos) == 'e' || s.charAt(pos) == 'E')) {
                isFloat = true;
                pos++;
                if (pos < s.length() && (s.charAt(pos) == '+' || s.charAt(pos) == '-')) pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            String num = s.substring(start, pos);
            if (isFloat) return Double.parseDouble(num);
            long l = Long.parseLong(num);
            if (l >= Integer.MIN_VALUE && l <= Integer.MAX_VALUE) return (int) l;
            return l;
        }
    }
}
`;
}

function sanitizeErrors(text, workDir, lineOffset) {
  let cleaned = text.replaceAll(workDir + path.sep, '').replaceAll(workDir + '/', '');
  if (lineOffset > 0) {
    cleaned = cleaned.replace(/Solution\.java:(\d+)/g, (_, lineStr) => {
      const adjusted = Math.max(1, Number(lineStr) - lineOffset);
      return `Solution.java:${adjusted}`;
    });
  }
  return cleaned.slice(0, MAX_ERROR_BYTES);
}

/**
 * Execute Java user code against test cases in an isolated temp workspace.
 * @param {object} opts
 * @param {string} opts.sourceCode
 * @param {object} opts.driverConfig
 * @param {Array<{input: object, expected: any}>} opts.testCases
 * @param {number} [opts.timeLimitMs=2000]
 * @param {number} [opts.memoryLimitKb=262144]
 * @param {boolean} [opts.stopOnFailure=true]
 */
export async function executeJava({
  sourceCode,
  driverConfig,
  testCases,
  timeLimitMs = 2000,
  memoryLimitKb = 262144,
  stopOnFailure = true
}) {
  if (typeof sourceCode !== 'string' || Buffer.byteLength(sourceCode, 'utf8') > MAX_SOURCE_BYTES) {
    return {
      verdict: 'CE',
      runtimeMs: 0,
      memoryKb: 0,
      passedCount: 0,
      totalCount: testCases.length,
      results: [],
      failureDetail: { error: 'Source code exceeds 64 KB limit.' }
    };
  }

  if (/^\s*package\s+[a-zA-Z0-9_.]+\s*;/m.test(sourceCode)) {
    return {
      verdict: 'CE',
      runtimeMs: 0,
      memoryKb: 0,
      passedCount: 0,
      totalCount: testCases.length,
      results: [],
      failureDetail: { error: 'Package declarations are not allowed in Solution.java.' }
    };
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-java-'));
  try {
    const hasImports = /^\s*import\s+/m.test(sourceCode);
    const wrappedSolution = hasImports ? sourceCode : `${PRE_IMPORTS}\n${sourceCode}`;
    const lineOffset = hasImports ? 0 : PRE_IMPORTS.split('\n').length;

    fs.writeFileSync(path.join(workDir, 'Solution.java'), wrappedSolution, 'utf8');
    fs.writeFileSync(path.join(workDir, 'Main.java'), generateMainJava(driverConfig, stopOnFailure), 'utf8');
    fs.writeFileSync(path.join(workDir, 'cases.json'), JSON.stringify(testCases), 'utf8');

    const compileFiles = ['Main.java', 'Solution.java'];
    const allTypes = [...driverConfig.params.map((p) => p.type), driverConfig.returnType];
    if (allTypes.includes('ListNode')) {
      fs.writeFileSync(path.join(workDir, 'ListNode.java'), LIST_NODE_JAVA, 'utf8');
      compileFiles.push('ListNode.java');
    }
    if (allTypes.includes('TreeNode')) {
      fs.writeFileSync(path.join(workDir, 'TreeNode.java'), TREE_NODE_JAVA, 'utf8');
      compileFiles.push('TreeNode.java');
    }

    const compileRes = await runProcess(
      'javac',
      ['-encoding', 'UTF-8', '-J-Xmx512m', ...compileFiles],
      { cwd: workDir, timeoutMs: COMPILE_TIMEOUT_MS }
    );

    if (compileRes.timedOut) {
      return {
        verdict: 'CE',
        runtimeMs: 0,
        memoryKb: 0,
        passedCount: 0,
        totalCount: testCases.length,
        results: [],
        failureDetail: { error: 'Compilation timed out.' }
      };
    }

    if (compileRes.code !== 0) {
      return {
        verdict: 'CE',
        runtimeMs: 0,
        memoryKb: 0,
        passedCount: 0,
        totalCount: testCases.length,
        results: [],
        failureDetail: { error: sanitizeErrors(compileRes.stderr || compileRes.stdout, workDir, lineOffset) }
      };
    }

    const memoryMb = Math.max(64, Math.min(512, Math.ceil((memoryLimitKb * 2) / 1024)));
    const wallTimeoutMs = Math.ceil(timeLimitMs * JAVA_TIME_MULTIPLIER * Math.max(1, testCases.length)) + JVM_STARTUP_GRACE_MS;

    const runRes = await runProcess(
      'java',
      [
        '-Xms32m',
        `-Xmx${memoryMb}m`,
        '-XX:+ExitOnOutOfMemoryError',
        '-XX:ActiveProcessorCount=1',
        '-XX:+UseSerialGC',
        '-XX:CICompilerCount=2',
        'Main'
      ],
      { cwd: workDir, timeoutMs: wallTimeoutMs }
    );

    if (runRes.timedOut) {
      return {
        verdict: 'TLE',
        runtimeMs: timeLimitMs,
        memoryKb: 0,
        passedCount: 0,
        totalCount: testCases.length,
        results: [],
        failureDetail: { error: 'Time Limit Exceeded' }
      };
    }

    if (
      runRes.code !== 0 &&
      (runRes.stderr.includes('OutOfMemoryError') || runRes.stdout.includes('OutOfMemoryError'))
    ) {
      return {
        verdict: 'MLE',
        runtimeMs: 0,
        memoryKb: memoryMb * 1024,
        passedCount: 0,
        totalCount: testCases.length,
        results: [],
        failureDetail: { error: 'Memory Limit Exceeded (Java heap exhausted)' }
      };
    }

    const resultPath = path.join(workDir, 'result.json');
    if (!fs.existsSync(resultPath)) {
      return {
        verdict: 'RE',
        runtimeMs: 0,
        memoryKb: 0,
        passedCount: 0,
        totalCount: testCases.length,
        results: [],
        failureDetail: { error: sanitizeErrors(runRes.stderr || runRes.stdout || 'Process exited abnormally', workDir, lineOffset) }
      };
    }

    const rawResults = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    const results = rawResults.map((r) => ({
      ...r,
      error: r.error ? sanitizeErrors(r.error, workDir, lineOffset) : null
    }));

    let passedCount = 0;
    let maxRuntimeMs = 0;
    let finalVerdict = 'AC';
    let failureDetail = null;

    for (const r of results) {
      maxRuntimeMs = Math.max(maxRuntimeMs, r.runtimeMs);
      if (r.status === 'AC') {
        passedCount++;
      } else if (finalVerdict === 'AC') {
        finalVerdict = r.status;
        failureDetail = {
          testCaseIndex: r.index,
          input: testCases[r.index]?.input,
          expected: r.expected,
          actual: r.actual,
          stdout: r.stdout,
          error: r.error
        };
      }
    }

    return {
      verdict: finalVerdict,
      runtimeMs: maxRuntimeMs,
      memoryKb: 32768,
      passedCount,
      totalCount: testCases.length,
      results,
      failureDetail
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
