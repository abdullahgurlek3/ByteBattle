import crypto from 'node:crypto';

export const SEED_PROBLEMS = [
  {
    slug: 'two-sum',
    title: 'Two Sum',
    difficulty: 'EASY',
    tags: ['array', 'hash-table'],
    description_md: `Given an array of integers \`nums\` and an integer \`target\`, return *indices of the two numbers such that they add up to \`target\`*.

You may assume that each input would have **exactly one solution**, and you may not use the *same* element twice.

You can return the answer in any order.

### Example 1:
\`\`\`
Input: nums = [2,7,11,15], target = 9
Output: [0,1]
Explanation: Because nums[0] + nums[1] == 9, we return [0, 1].
\`\`\`

### Example 2:
\`\`\`
Input: nums = [3,2,4], target = 6
Output: [1,2]
\`\`\`

### Constraints:
- \`2 <= nums.length <= 10^4\`
- \`-10^9 <= nums[i] <= 10^9\`
- \`-10^9 <= target <= 10^9\`
- Only one valid answer exists.`,
    starter_code: {
      java: `class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'twoSum',
      params: [
        { name: 'nums', type: 'int[]' },
        { name: 'target', type: 'int' }
      ],
      returnType: 'int[]',
      compareMode: 'UNORDERED_ARRAY'
    },
    testCases: [
      { isSample: true, input: { nums: [2, 7, 11, 15], target: 9 }, expected: [0, 1], explanation: 'nums[0] + nums[1] == 9' },
      { isSample: true, input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2], explanation: 'nums[1] + nums[2] == 6' },
      { isSample: false, input: { nums: [3, 3], target: 6 }, expected: [0, 1] },
      { isSample: false, input: { nums: [-1, -2, -3, -4, -5], target: -8 }, expected: [2, 4] },
      { isSample: false, input: { nums: [0, 4, 3, 0], target: 0 }, expected: [0, 3] }
    ]
  },
  {
    slug: 'valid-parentheses',
    title: 'Valid Parentheses',
    difficulty: 'EASY',
    tags: ['string', 'stack'],
    description_md: `Given a string \`s\` containing just the characters \`'('\`, \`')'\`, \`'{'\`, \`'}'\`, \`'['\` and \`']'\`, determine if the input string is valid.

An input string is valid if:
1. Open brackets must be closed by the same type of brackets.
2. Open brackets must be closed in the correct order.
3. Every close bracket has a corresponding open bracket of the same type.

### Example 1:
\`\`\`
Input: s = "()"
Output: true
\`\`\`

### Example 2:
\`\`\`
Input: s = "()[]{}"
Output: true
\`\`\`

### Example 3:
\`\`\`
Input: s = "(]"
Output: false
\`\`\`

### Constraints:
- \`1 <= s.length <= 10^4\`
- \`s\` consists of parentheses only \`'()[]{}'\`.`,
    starter_code: {
      java: `class Solution {\n    public boolean isValid(String s) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'isValid',
      params: [{ name: 's', type: 'String' }],
      returnType: 'boolean',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { s: '()' }, expected: true },
      { isSample: true, input: { s: '()[]{}' }, expected: true },
      { isSample: true, input: { s: '(]' }, expected: false },
      { isSample: false, input: { s: '([)]' }, expected: false },
      { isSample: false, input: { s: '{[]}' }, expected: true },
      { isSample: false, input: { s: ']' }, expected: false }
    ]
  },
  {
    slug: 'valid-palindrome',
    title: 'Valid Palindrome',
    difficulty: 'EASY',
    tags: ['string', 'two-pointers'],
    description_md: `A phrase is a **palindrome** if, after converting all uppercase letters into lowercase letters and removing all non-alphanumeric characters, it reads the same forward and backward. Alphanumeric characters include letters and numbers.

Given a string \`s\`, return \`true\` *if it is a **palindrome**, or \`false\` otherwise*.

### Example 1:
\`\`\`
Input: s = "A man, a plan, a canal: Panama"
Output: true
Explanation: "amanaplanacanalpanama" is a palindrome.
\`\`\`

### Example 2:
\`\`\`
Input: s = "race a car"
Output: false
\`\`\`

### Constraints:
- \`1 <= s.length <= 2 * 10^5\`
- \`s\` consists only of printable ASCII characters.`,
    starter_code: {
      java: `class Solution {\n    public boolean isPalindrome(String s) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'isPalindrome',
      params: [{ name: 's', type: 'String' }],
      returnType: 'boolean',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { s: 'A man, a plan, a canal: Panama' }, expected: true },
      { isSample: true, input: { s: 'race a car' }, expected: false },
      { isSample: false, input: { s: ' ' }, expected: true },
      { isSample: false, input: { s: '0P' }, expected: false }
    ]
  },
  {
    slug: 'binary-search',
    title: 'Binary Search',
    difficulty: 'EASY',
    tags: ['array', 'binary-search'],
    description_md: `Given an array of integers \`nums\` which is sorted in ascending order, and an integer \`target\`, write a function to search \`target\` in \`nums\`. If \`target\` exists, then return its index. Otherwise, return \`-1\`.

You must write an algorithm with \`O(log n)\` runtime complexity.

### Example 1:
\`\`\`
Input: nums = [-1,0,3,5,9,12], target = 9
Output: 4
\`\`\`

### Example 2:
\`\`\`
Input: nums = [-1,0,3,5,9,12], target = 2
Output: -1
\`\`\`

### Constraints:
- \`1 <= nums.length <= 10^4\`
- All integers in \`nums\` are unique and sorted in ascending order.`,
    starter_code: {
      java: `class Solution {\n    public int search(int[] nums, int target) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'search',
      params: [
        { name: 'nums', type: 'int[]' },
        { name: 'target', type: 'int' }
      ],
      returnType: 'int',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { nums: [-1, 0, 3, 5, 9, 12], target: 9 }, expected: 4 },
      { isSample: true, input: { nums: [-1, 0, 3, 5, 9, 12], target: 2 }, expected: -1 },
      { isSample: false, input: { nums: [5], target: 5 }, expected: 0 },
      { isSample: false, input: { nums: [5], target: -5 }, expected: -1 }
    ]
  },
  {
    slug: 'climbing-stairs',
    title: 'Climbing Stairs',
    difficulty: 'EASY',
    tags: ['dynamic-programming', 'math'],
    description_md: `You are climbing a staircase. It takes \`n\` steps to reach the top.

Each time you can either climb \`1\` or \`2\` steps. In how many distinct ways can you climb to the top?

### Example 1:
\`\`\`
Input: n = 2
Output: 2
Explanation: There are two ways to climb to the top: (1+1) and (2).
\`\`\`

### Example 2:
\`\`\`
Input: n = 3
Output: 3
\`\`\`

### Constraints:
- \`1 <= n <= 45\``,
    starter_code: {
      java: `class Solution {\n    public int climbStairs(int n) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'climbStairs',
      params: [{ name: 'n', type: 'int' }],
      returnType: 'int',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { n: 2 }, expected: 2 },
      { isSample: true, input: { n: 3 }, expected: 3 },
      { isSample: false, input: { n: 1 }, expected: 1 },
      { isSample: false, input: { n: 10 }, expected: 89 },
      { isSample: false, input: { n: 45 }, expected: 1836311903 }
    ]
  },
  {
    slug: 'maximum-subarray',
    title: 'Maximum Subarray',
    difficulty: 'MEDIUM',
    tags: ['array', 'dynamic-programming'],
    description_md: `Given an integer array \`nums\`, find the subarray with the largest sum, and return *its sum*.

### Example 1:
\`\`\`
Input: nums = [-2,1,-3,4,-1,2,1,-5,4]
Output: 6
Explanation: The subarray [4,-1,2,1] has the largest sum 6.
\`\`\`

### Example 2:
\`\`\`
Input: nums = [1]
Output: 1
\`\`\`

### Constraints:
- \`1 <= nums.length <= 10^5\`
- \`-10^4 <= nums[i] <= 10^4\``,
    starter_code: {
      java: `class Solution {\n    public int maxSubArray(int[] nums) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'maxSubArray',
      params: [{ name: 'nums', type: 'int[]' }],
      returnType: 'int',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { nums: [-2, 1, -3, 4, -1, 2, 1, -5, 4] }, expected: 6 },
      { isSample: true, input: { nums: [1] }, expected: 1 },
      { isSample: false, input: { nums: [5, 4, -1, 7, 8] }, expected: 23 },
      { isSample: false, input: { nums: [-5, -2, -9] }, expected: -2 }
    ]
  },
  {
    slug: 'merge-two-sorted-lists',
    title: 'Merge Two Sorted Lists',
    difficulty: 'EASY',
    tags: ['linked-list', 'recursion'],
    description_md: `You are given the heads of two sorted linked lists \`list1\` and \`list2\`.

Merge the two lists into one **sorted** list. The list should be made by splicing together the nodes of the first two lists.

Return *the head of the merged linked list*.

### Example 1:
\`\`\`
Input: list1 = [1,2,4], list2 = [1,3,4]
Output: [1,1,2,3,4,4]
\`\`\`

### Example 2:
\`\`\`
Input: list1 = [], list2 = []
Output: []
\`\`\`

### Constraints:
- The number of nodes in both lists is in the range \`[0, 50]\`.
- \`-100 <= Node.val <= 100\``,
    starter_code: {
      java: `/**\n * Definition for singly-linked list.\n * public class ListNode {\n *     int val;\n *     ListNode next;\n *     ListNode() {}\n *     ListNode(int val) { this.val = val; }\n *     ListNode(int val, ListNode next) { this.val = val; this.next = next; }\n * }\n */\nclass Solution {\n    public ListNode mergeTwoLists(ListNode list1, ListNode list2) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'mergeTwoLists',
      params: [
        { name: 'list1', type: 'ListNode' },
        { name: 'list2', type: 'ListNode' }
      ],
      returnType: 'ListNode',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { list1: [1, 2, 4], list2: [1, 3, 4] }, expected: [1, 1, 2, 3, 4, 4] },
      { isSample: true, input: { list1: [], list2: [] }, expected: [] },
      { isSample: false, input: { list1: [], list2: [0] }, expected: [0] },
      { isSample: false, input: { list1: [-10, -5, 0], list2: [-8, 3] }, expected: [-10, -8, -5, 0, 3] }
    ]
  },
  {
    slug: 'invert-binary-tree',
    title: 'Invert Binary Tree',
    difficulty: 'EASY',
    tags: ['tree', 'dfs', 'bfs'],
    description_md: `Given the \`root\` of a binary tree, invert the tree, and return *its root*.

### Example 1:
\`\`\`
Input: root = [4,2,7,1,3,6,9]
Output: [4,7,2,9,6,3,1]
\`\`\`

### Example 2:
\`\`\`
Input: root = [2,1,3]
Output: [2,3,1]
\`\`\`

### Constraints:
- The number of nodes in the tree is in the range \`[0, 100]\`.
- \`-100 <= Node.val <= 100\``,
    starter_code: {
      java: `/**\n * Definition for a binary tree node.\n * public class TreeNode {\n *     int val;\n *     TreeNode left;\n *     TreeNode right;\n *     TreeNode() {}\n *     TreeNode(int val) { this.val = val; }\n *     TreeNode(int val, TreeNode left, TreeNode right) {\n *         this.val = val;\n *         this.left = left;\n *         this.right = right;\n *     }\n * }\n */\nclass Solution {\n    public TreeNode invertTree(TreeNode root) {\n        \n    }\n}`
    },
    driver_config: {
      methodName: 'invertTree',
      params: [{ name: 'root', type: 'TreeNode' }],
      returnType: 'TreeNode',
      compareMode: 'EXACT'
    },
    testCases: [
      { isSample: true, input: { root: [4, 2, 7, 1, 3, 6, 9] }, expected: [4, 7, 2, 9, 6, 3, 1] },
      { isSample: true, input: { root: [2, 1, 3] }, expected: [2, 3, 1] },
      { isSample: false, input: { root: [] }, expected: [] },
      { isSample: false, input: { root: [1, 2] }, expected: [1, null, 2] }
    ]
  }
];

function formatTagName(slug) {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function seedDatabase(db) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM problems').get();
  if (existing.cnt > 0) return;

  const insertProblem = db.prepare(`
    INSERT INTO problems (slug, title, difficulty, description_md, starter_code_json, driver_config_json, time_limit_ms, memory_limit_kb)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTag = db.prepare('INSERT OR IGNORE INTO tags (slug, name) VALUES (?, ?)');
  const getTag = db.prepare('SELECT id FROM tags WHERE slug = ?');
  const linkTag = db.prepare('INSERT OR IGNORE INTO problem_tags (problem_id, tag_id) VALUES (?, ?)');
  const insertTest = db.prepare(`
    INSERT INTO test_cases (id, problem_id, ordinal, is_sample, input_data, expected_output, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const p of SEED_PROBLEMS) {
      const res = insertProblem.run(
        p.slug,
        p.title,
        p.difficulty,
        p.description_md,
        JSON.stringify(p.starter_code),
        JSON.stringify(p.driver_config),
        2000,
        262144
      );
      const problemId = Number(res.lastInsertRowid);

      for (const tagSlug of p.tags) {
        insertTag.run(tagSlug, formatTagName(tagSlug));
        const tag = getTag.get(tagSlug);
        linkTag.run(problemId, tag.id);
      }

      p.testCases.forEach((tc, idx) => {
        insertTest.run(
          crypto.randomUUID(),
          problemId,
          idx + 1,
          tc.isSample ? 1 : 0,
          JSON.stringify(tc.input),
          JSON.stringify(tc.expected),
          tc.explanation ?? null
        );
      });
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
