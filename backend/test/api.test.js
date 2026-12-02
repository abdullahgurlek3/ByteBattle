import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { createApp } from '../src/app.js';

function startTestServer() {
  const db = createDatabase(':memory:');
  seedDatabase(db);
  const app = createApp(db);
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/api/v1` });
    });
  });
}

test('API auth, problem catalog, Java-only guard, and submit lifecycle', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Register user
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tester', email: 'tester@example.com', password: 'password123' })
    });
    assert.equal(regRes.status, 201);
    const { token } = await regRes.json();
    assert.ok(token);

    // 2. List problems
    const listRes = await fetch(`${baseUrl}/problems?difficulty=EASY`);
    assert.equal(listRes.status, 200);
    const { problems } = await listRes.json();
    assert.ok(problems.length >= 5);

    // 3. Reject non-Java language
    const badLangRes = await fetch(`${baseUrl}/problems/two-sum/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python3', code: 'print(1)' })
    });
    assert.equal(badLangRes.status, 400);

    // 4. Submit valid Java solution
    const subRes = await fetch(`${baseUrl}/problems/two-sum/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        language: 'java',
        code: `class Solution {
          public int[] twoSum(int[] nums, int target) {
            Map<Integer, Integer> m = new HashMap<>();
            for (int i = 0; i < nums.length; i++) {
              if (m.containsKey(target - nums[i])) return new int[]{m.get(target - nums[i]), i};
              m.put(nums[i], i);
            }
            return new int[]{};
          }
        }`
      })
    });
    assert.equal(subRes.status, 202);
    const { submissionId } = await subRes.json();

    // Poll submission until completed
    let finalSub = null;
    for (let i = 0; i < 30; i++) {
      const s = await fetch(`${baseUrl}/submissions/${submissionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      }).then((r) => r.json());
      if (s.submission.status === 'COMPLETED' || s.submission.status === 'FAILED') {
        finalSub = s.submission;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(finalSub);
    assert.equal(finalSub.verdict, 'AC');
    assert.equal(finalSub.passedCount, 5);

    // 5. Verify profile solved count
    const profRes = await fetch(`${baseUrl}/users/tester`).then((r) => r.json());
    assert.equal(profRes.solved.EASY, 1);
  } finally {
    server.close();
  }
});
