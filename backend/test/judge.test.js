import test from 'node:test';
import assert from 'node:assert/strict';
import { executeJava } from '../src/javaRunner.js';

const twoSumDriver = {
  methodName: 'twoSum',
  params: [
    { name: 'nums', type: 'int[]' },
    { name: 'target', type: 'int' }
  ],
  returnType: 'int[]',
  compareMode: 'UNORDERED_ARRAY'
};

const twoSumCases = [
  { input: { nums: [2, 7, 11, 15], target: 9 }, expected: [0, 1] },
  { input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2] }
];

test('Java runner returns AC for valid Two Sum with stdout debug logs', async () => {
  const code = `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        System.out.println("debugging");
        Map<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int rem = target - nums[i];
            if (map.containsKey(rem)) return new int[]{map.get(rem), i};
            map.put(nums[i], i);
        }
        return new int[]{};
    }
}`;
  const res = await executeJava({ sourceCode: code, driverConfig: twoSumDriver, testCases: twoSumCases });
  assert.equal(res.verdict, 'AC');
  assert.equal(res.passedCount, 2);
  assert.equal(res.results[0].stdout.trim(), 'debugging');
});

test('Java runner returns WA for wrong answer', async () => {
  const code = `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        return new int[]{0, 0};
    }
}`;
  const res = await executeJava({ sourceCode: code, driverConfig: twoSumDriver, testCases: twoSumCases });
  assert.equal(res.verdict, 'WA');
  assert.equal(res.passedCount, 0);
});

test('Java runner returns CE for syntax error and package declaration', async () => {
  const syntaxErr = await executeJava({
    sourceCode: 'class Solution { public int[] twoSum(int[] nums, int target) { return ; } }',
    driverConfig: twoSumDriver,
    testCases: twoSumCases
  });
  assert.equal(syntaxErr.verdict, 'CE');

  const pkgErr = await executeJava({
    sourceCode: 'package foo;\nclass Solution { public int[] twoSum(int[] a, int b) { return new int[]{}; } }',
    driverConfig: twoSumDriver,
    testCases: twoSumCases
  });
  assert.equal(pkgErr.verdict, 'CE');
});

test('Java runner returns RE for uncaught runtime exception', async () => {
  const code = `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        int x = 1 / 0;
        return new int[]{x};
    }
}`;
  const res = await executeJava({ sourceCode: code, driverConfig: twoSumDriver, testCases: twoSumCases });
  assert.equal(res.verdict, 'RE');
});

test('Java runner returns TLE for infinite loop', async () => {
  const code = `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        while (true) {}
    }
}`;
  const res = await executeJava({
    sourceCode: code,
    driverConfig: twoSumDriver,
    testCases: [{ input: { nums: [1, 2], target: 3 }, expected: [0, 1] }],
    timeLimitMs: 300
  });
  assert.equal(res.verdict, 'TLE');
});

test('Java runner supports ListNode and TreeNode problems', async () => {
  const listRes = await executeJava({
    sourceCode: `
class Solution {
    public ListNode mergeTwoLists(ListNode l1, ListNode l2) {
        ListNode dummy = new ListNode(0), cur = dummy;
        while (l1 != null && l2 != null) {
            if (l1.val <= l2.val) { cur.next = l1; l1 = l1.next; }
            else { cur.next = l2; l2 = l2.next; }
            cur = cur.next;
        }
        cur.next = (l1 != null) ? l1 : l2;
        return dummy.next;
    }
}`,
    driverConfig: {
      methodName: 'mergeTwoLists',
      params: [
        { name: 'list1', type: 'ListNode' },
        { name: 'list2', type: 'ListNode' }
      ],
      returnType: 'ListNode',
      compareMode: 'EXACT'
    },
    testCases: [{ input: { list1: [1, 2, 4], list2: [1, 3, 4] }, expected: [1, 1, 2, 3, 4, 4] }]
  });
  assert.equal(listRes.verdict, 'AC');

  const treeRes = await executeJava({
    sourceCode: `
class Solution {
    public TreeNode invertTree(TreeNode root) {
        if (root == null) return null;
        TreeNode tmp = root.left;
        root.left = invertTree(root.right);
        root.right = invertTree(tmp);
        return root;
    }
}`,
    driverConfig: {
      methodName: 'invertTree',
      params: [{ name: 'root', type: 'TreeNode' }],
      returnType: 'TreeNode',
      compareMode: 'EXACT'
    },
    testCases: [{ input: { root: [4, 2, 7, 1, 3, 6, 9] }, expected: [4, 7, 2, 9, 6, 3, 1] }]
  });
  assert.equal(treeRes.verdict, 'AC');
});
