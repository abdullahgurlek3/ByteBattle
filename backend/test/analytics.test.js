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

test('Human performance analytics tracks heartbeats, velocity, accuracy, topic mastery, and percentiles', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'learner', email: 'learner@example.com', password: 'password123' })
    });
    const { token } = await regRes.json();

    // Send 2 session heartbeats (25s + 20s = 45s)
    await fetch(`${baseUrl}/problems/two-sum/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ seconds: 25 })
    });
    const hb2 = await fetch(`${baseUrl}/problems/two-sum/session/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ seconds: 20 })
    }).then((r) => r.json());
    assert.equal(hb2.activeSeconds, 45);

    // Submit AC solution for two-sum
    const subRes = await fetch(`${baseUrl}/problems/two-sum/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
    }).then((r) => r.json());

    let finalSub = null;
    for (let i = 0; i < 30; i++) {
      const s = await fetch(`${baseUrl}/submissions/${subRes.submissionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      }).then((r) => r.json());
      if (s.submission.status === 'COMPLETED') {
        finalSub = s.submission;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    assert.equal(finalSub.verdict, 'AC');
    assert.equal(finalSub.solveTimeSec, 45);
    assert.equal(finalSub.runtimePercentile, 100);

    // Fetch user analytics
    const analytics = await fetch(`${baseUrl}/users/learner/analytics`).then((r) => r.json());
    assert.equal(analytics.streaks.current, 1);
    assert.equal(analytics.streaks.longest, 1);
    assert.equal(analytics.accuracy.firstTryRate, 100);
    assert.equal(analytics.accuracy.verdictCounts.AC, 1);
    assert.equal(analytics.velocity.EASY, 45);
    assert.ok(analytics.topicMastery.some((t) => t.tag === 'array' && t.solved === 1));
    assert.ok(analytics.recommendations.length > 0);
  } finally {
    server.close();
  }
});
