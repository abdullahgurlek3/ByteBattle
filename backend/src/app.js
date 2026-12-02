import express from 'express';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { hashPassword, verifyPassword, signToken, verifyToken } from './auth.js';
import { executeJava } from './javaRunner.js';
import {
  recordHeartbeat,
  markFirstRun,
  markSolved,
  getSubmissionEfficiency,
  computeUserAnalytics
} from './analytics.js';

export function createApp(db) {
  const app = express();
  const events = new EventEmitter();
  events.setMaxListeners(200);

  // Ephemeral store for "Run Code" results (10 min TTL)
  const runStore = new Map();

  app.use(express.json({ limit: '128kb' }));
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // Optional auth middleware (attaches req.user if valid Bearer token present)
  app.use((req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const payload = verifyToken(authHeader.slice(7));
      if (payload) {
        req.user = payload;
      }
    }
    next();
  });

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    next();
  }

  // Health
  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', language: 'java21' });
  });

  // Auth routes
  app.post('/api/v1/auth/register', (req, res) => {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Username, email, and password (min 6 chars) are required.' });
    }
    const cleanUser = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(cleanUser, cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'Username or email already exists.' });
    }

    const id = crypto.randomUUID();
    const passwordHash = hashPassword(password);
    db.prepare('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)').run(
      id,
      cleanUser,
      cleanEmail,
      passwordHash
    );
    const token = signToken({ id, username: cleanUser, email: cleanEmail, role: 'USER' });
    res.status(201).json({
      token,
      user: { id, username: cleanUser, email: cleanEmail, role: 'USER' }
    });
  });

  app.post('/api/v1/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const user = db
      .prepare('SELECT id, username, email, password_hash, role FROM users WHERE email = ?')
      .get(String(email).trim().toLowerCase());
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signToken({ id: user.id, username: user.username, email: user.email, role: user.role });
    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email, role: user.role }
    });
  });

  app.get('/api/v1/auth/me', requireAuth, (req, res) => {
    const user = db
      .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
      .get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  });

  // Problems catalog
  app.get('/api/v1/problems', (req, res) => {
    const { difficulty, tag, search, status } = req.query;
    const rows = db
      .prepare(`
        SELECT p.id, p.slug, p.title, p.difficulty, p.created_at
        FROM problems p
        WHERE p.is_published = 1
        ORDER BY p.id ASC
      `)
      .all();

    const tagRows = db
      .prepare(`
        SELECT pt.problem_id, t.slug, t.name
        FROM problem_tags pt
        JOIN tags t ON t.id = pt.tag_id
      `)
      .all();
    const tagsByProblem = new Map();
    for (const tr of tagRows) {
      if (!tagsByProblem.has(tr.problem_id)) tagsByProblem.set(tr.problem_id, []);
      tagsByProblem.get(tr.problem_id).push({ slug: tr.slug, name: tr.name });
    }

    const statusByProblem = new Map();
    if (req.user) {
      const stRows = db
        .prepare('SELECT problem_id, status FROM user_problem_status WHERE user_id = ?')
        .all(req.user.id);
      for (const s of stRows) statusByProblem.set(s.problem_id, s.status);
    }

    let items = rows.map((p) => ({
      ...p,
      tags: tagsByProblem.get(p.id) || [],
      userStatus: statusByProblem.get(p.id) || null
    }));

    if (difficulty) {
      const diffUpper = String(difficulty).toUpperCase();
      items = items.filter((p) => p.difficulty === diffUpper);
    }
    if (tag) {
      const tagSlug = String(tag).toLowerCase();
      items = items.filter((p) => p.tags.some((t) => t.slug === tagSlug));
    }
    if (search) {
      const q = String(search).toLowerCase();
      items = items.filter(
        (p) => p.title.toLowerCase().includes(q) || String(p.id) === q || p.slug.includes(q)
      );
    }
    if (status && req.user) {
      const stUpper = String(status).toUpperCase();
      if (stUpper === 'TODO') items = items.filter((p) => !p.userStatus);
      else items = items.filter((p) => p.userStatus === stUpper);
    }

    const allTags = db.prepare('SELECT slug, name FROM tags ORDER BY name ASC').all();
    res.json({ problems: items, tags: allTags });
  });

  // Problem detail
  app.get('/api/v1/problems/:slug', (req, res) => {
    const problem = db
      .prepare('SELECT * FROM problems WHERE slug = ? AND is_published = 1')
      .get(req.params.slug);
    if (!problem) return res.status(404).json({ error: 'Problem not found' });

    const tags = db
      .prepare(`
        SELECT t.slug, t.name
        FROM problem_tags pt
        JOIN tags t ON t.id = pt.tag_id
        WHERE pt.problem_id = ?
      `)
      .all(problem.id);

    const sampleCases = db
      .prepare(`
        SELECT id, ordinal, input_data, expected_output, explanation
        FROM test_cases
        WHERE problem_id = ? AND is_sample = 1
        ORDER BY ordinal ASC
      `)
      .all(problem.id)
      .map((tc) => ({
        id: tc.id,
        ordinal: tc.ordinal,
        input: JSON.parse(tc.input_data),
        expected: JSON.parse(tc.expected_output),
        explanation: tc.explanation
      }));

    res.json({
      problem: {
        id: problem.id,
        slug: problem.slug,
        title: problem.title,
        difficulty: problem.difficulty,
        descriptionMd: problem.description_md,
        starterCode: JSON.parse(problem.starter_code_json),
        driverConfig: JSON.parse(problem.driver_config_json),
        timeLimitMs: problem.time_limit_ms,
        memoryLimitKb: problem.memory_limit_kb,
        supportedLanguages: ['java'],
        tags,
        sampleCases
      }
    });
  });

  // Run Code (sample or custom cases, Java only)
  app.post('/api/v1/problems/:slug/run', (req, res) => {
    const { language = 'java', code, customCases } = req.body || {};
    if (language !== 'java') {
      return res.status(400).json({ error: 'Only Java ("java") is supported.' });
    }
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: 'Source code is required.' });
    }

    const problem = db
      .prepare('SELECT * FROM problems WHERE slug = ? AND is_published = 1')
      .get(req.params.slug);
    if (!problem) return res.status(404).json({ error: 'Problem not found' });

    let testCases;
    if (Array.isArray(customCases) && customCases.length > 0) {
      if (customCases.length > 5) {
        return res.status(400).json({ error: 'Maximum 5 custom test cases allowed.' });
      }
      testCases = customCases.map((c) => ({ input: c.input, expected: c.expected ?? null }));
    } else {
      testCases = db
        .prepare('SELECT input_data, expected_output FROM test_cases WHERE problem_id = ? AND is_sample = 1 ORDER BY ordinal ASC')
        .all(problem.id)
        .map((tc) => ({
          input: JSON.parse(tc.input_data),
          expected: JSON.parse(tc.expected_output)
        }));
    }

    const runId = crypto.randomUUID();
    if (req.user) {
      markFirstRun(db, req.user.id, problem.id);
    }
    const record = { id: runId, status: 'PENDING', createdAt: Date.now() };
    runStore.set(runId, record);
    setTimeout(() => runStore.delete(runId), 10 * 60 * 1000).unref();

    res.status(202).json({ runId, status: 'PENDING' });

    setImmediate(async () => {
      record.status = 'RUNNING';
      try {
        const result = await executeJava({
          sourceCode: code,
          driverConfig: JSON.parse(problem.driver_config_json),
          testCases,
          timeLimitMs: problem.time_limit_ms,
          memoryLimitKb: problem.memory_limit_kb,
          stopOnFailure: false
        });
        record.status = 'COMPLETED';
        Object.assign(record, result);
      } catch (err) {
        record.status = 'FAILED';
        record.verdict = 'IE';
        record.failureDetail = { error: err.message };
      }
    });
  });

  app.get('/api/v1/runs/:runId', (req, res) => {
    const rec = runStore.get(req.params.runId);
    if (!rec) return res.status(404).json({ error: 'Run not found or expired' });
    res.json(rec);
  });

  // Submit Code (full hidden + sample test suite, Java only)
  app.post('/api/v1/problems/:slug/submit', requireAuth, (req, res) => {
    const { language = 'java', code } = req.body || {};
    if (language !== 'java') {
      return res.status(400).json({ error: 'Only Java ("java") is supported.' });
    }
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: 'Source code is required.' });
    }

    const problem = db
      .prepare('SELECT * FROM problems WHERE slug = ? AND is_published = 1')
      .get(req.params.slug);
    if (!problem) return res.status(404).json({ error: 'Problem not found' });

    const testCases = db
      .prepare('SELECT input_data, expected_output FROM test_cases WHERE problem_id = ? ORDER BY ordinal ASC')
      .all(problem.id)
      .map((tc) => ({
        input: JSON.parse(tc.input_data),
        expected: JSON.parse(tc.expected_output)
      }));

    const submissionId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO submissions (id, user_id, problem_id, language, source_code, status, total_count)
      VALUES (?, ?, ?, 'java', ?, 'PENDING', ?)
    `).run(submissionId, req.user.id, problem.id, code, testCases.length);

    res.status(202).json({ submissionId, status: 'PENDING' });

    setImmediate(async () => {
      const emitState = (payload) => events.emit(`sub:${submissionId}`, payload);

      db.prepare("UPDATE submissions SET status = 'RUNNING' WHERE id = ?").run(submissionId);
      emitState({ id: submissionId, status: 'RUNNING' });

      try {
        const result = await executeJava({
          sourceCode: code,
          driverConfig: JSON.parse(problem.driver_config_json),
          testCases,
          timeLimitMs: problem.time_limit_ms,
          memoryLimitKb: problem.memory_limit_kb,
          stopOnFailure: true
        });

        db.prepare(`
          UPDATE submissions
          SET status = 'COMPLETED',
              verdict = ?,
              runtime_ms = ?,
              memory_kb = ?,
              passed_count = ?,
              total_count = ?,
              failure_detail_json = ?
          WHERE id = ?
        `).run(
          result.verdict,
          result.runtimeMs,
          result.memoryKb,
          result.passedCount,
          result.totalCount,
          result.failureDetail ? JSON.stringify(result.failureDetail) : null,
          submissionId
        );

        const nextStatus = result.verdict === 'AC' ? 'SOLVED' : 'ATTEMPTED';
        const prev = db
          .prepare('SELECT status, best_runtime_ms, best_memory_kb FROM user_problem_status WHERE user_id = ? AND problem_id = ?')
          .get(req.user.id, problem.id);

        if (!prev) {
          db.prepare(`
            INSERT INTO user_problem_status (user_id, problem_id, status, best_runtime_ms, best_memory_kb)
            VALUES (?, ?, ?, ?, ?)
          `).run(
            req.user.id,
            problem.id,
            nextStatus,
            result.verdict === 'AC' ? result.runtimeMs : null,
            result.verdict === 'AC' ? result.memoryKb : null
          );
        } else {
          const mergedStatus = prev.status === 'SOLVED' || nextStatus === 'SOLVED' ? 'SOLVED' : 'ATTEMPTED';
          const bestRt =
            result.verdict === 'AC'
              ? prev.best_runtime_ms == null
                ? result.runtimeMs
                : Math.min(prev.best_runtime_ms, result.runtimeMs)
              : prev.best_runtime_ms;
          const bestMem =
            result.verdict === 'AC'
              ? prev.best_memory_kb == null
                ? result.memoryKb
                : Math.min(prev.best_memory_kb, result.memoryKb)
              : prev.best_memory_kb;
          db.prepare(`
            UPDATE user_problem_status
            SET status = ?, best_runtime_ms = ?, best_memory_kb = ?, last_submitted_at = datetime('now')
            WHERE user_id = ? AND problem_id = ?
          `).run(mergedStatus, bestRt, bestMem, req.user.id, problem.id);
        }

        let efficiency = {};
        if (result.verdict === 'AC') {
          markSolved(db, req.user.id, problem.id);
          efficiency = getSubmissionEfficiency(
            db,
            problem.id,
            result.runtimeMs,
            result.memoryKb,
            req.user.id
          );
        }

        emitState({
          id: submissionId,
          status: 'COMPLETED',
          verdict: result.verdict,
          runtimeMs: result.runtimeMs,
          memoryKb: result.memoryKb,
          passedCount: result.passedCount,
          totalCount: result.totalCount,
          failureDetail: result.failureDetail,
          ...efficiency
        });
      } catch (err) {
        db.prepare(`
          UPDATE submissions SET status = 'FAILED', verdict = 'IE', failure_detail_json = ? WHERE id = ?
        `).run(JSON.stringify({ error: err.message }), submissionId);
        emitState({ id: submissionId, status: 'FAILED', verdict: 'IE', failureDetail: { error: err.message } });
      }
    });
  });

  app.get('/api/v1/submissions/:id', requireAuth, (req, res) => {
    const sub = db.prepare('SELECT * FROM submissions WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!sub) return res.status(404).json({ error: 'Submission not found' });
    const efficiency =
      sub.verdict === 'AC'
        ? getSubmissionEfficiency(db, sub.problem_id, sub.runtime_ms, sub.memory_kb, req.user.id)
        : {};
    res.json({
      submission: {
        id: sub.id,
        problemId: sub.problem_id,
        language: sub.language,
        sourceCode: sub.source_code,
        status: sub.status,
        verdict: sub.verdict,
        runtimeMs: sub.runtime_ms,
        memoryKb: sub.memory_kb,
        passedCount: sub.passed_count,
        totalCount: sub.total_count,
        failureDetail: sub.failure_detail_json ? JSON.parse(sub.failure_detail_json) : null,
        createdAt: sub.created_at,
        ...efficiency
      }
    });
  });

  // SSE stream for submission updates
  app.get('/api/v1/submissions/:id/stream', (req, res) => {
    const tokenParam = req.query.token;
    const user = req.user || (tokenParam ? verifyToken(String(tokenParam)) : null);
    if (!user) return res.status(401).json({ error: 'Authentication required' });

    const sub = db.prepare('SELECT * FROM submissions WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!sub) return res.status(404).json({ error: 'Submission not found' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent({
      id: sub.id,
      status: sub.status,
      verdict: sub.verdict,
      runtimeMs: sub.runtime_ms,
      memoryKb: sub.memory_kb,
      passedCount: sub.passed_count,
      totalCount: sub.total_count,
      failureDetail: sub.failure_detail_json ? JSON.parse(sub.failure_detail_json) : null
    });

    if (sub.status === 'COMPLETED' || sub.status === 'FAILED') {
      return res.end();
    }

    const listener = (payload) => {
      sendEvent(payload);
      if (payload.status === 'COMPLETED' || payload.status === 'FAILED') {
        events.off(`sub:${sub.id}`, listener);
        res.end();
      }
    };
    events.on(`sub:${sub.id}`, listener);

    req.on('close', () => {
      events.off(`sub:${sub.id}`, listener);
    });
  });

  app.get('/api/v1/problems/:slug/submissions', requireAuth, (req, res) => {
    const problem = db.prepare('SELECT id FROM problems WHERE slug = ?').get(req.params.slug);
    if (!problem) return res.status(404).json({ error: 'Problem not found' });

    const rows = db
      .prepare(`
        SELECT id, language, status, verdict, runtime_ms, memory_kb, passed_count, total_count, source_code, failure_detail_json, created_at
        FROM submissions
        WHERE user_id = ? AND problem_id = ?
        ORDER BY created_at DESC
        LIMIT 30
      `)
      .all(req.user.id, problem.id)
      .map((s) => ({
        id: s.id,
        language: s.language,
        status: s.status,
        verdict: s.verdict,
        runtimeMs: s.runtime_ms,
        memoryKb: s.memory_kb,
        passedCount: s.passed_count,
        totalCount: s.total_count,
        sourceCode: s.source_code,
        failureDetail: s.failure_detail_json ? JSON.parse(s.failure_detail_json) : null,
        createdAt: s.created_at
      }));

    res.json({ submissions: rows });
  });

  app.get('/api/v1/users/:username', (req, res) => {
    const user = db
      .prepare('SELECT id, username, created_at FROM users WHERE username = ?')
      .get(req.params.username);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const counts = db
      .prepare(`
        SELECT p.difficulty, COUNT(*) AS cnt
        FROM user_problem_status ups
        JOIN problems p ON p.id = ups.problem_id
        WHERE ups.user_id = ? AND ups.status = 'SOLVED'
        GROUP BY p.difficulty
      `)
      .all(user.id);

    const solved = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const c of counts) solved[c.difficulty] = c.cnt;

    const totalByDiff = db
      .prepare('SELECT difficulty, COUNT(*) AS cnt FROM problems WHERE is_published = 1 GROUP BY difficulty')
      .all();
    const totals = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const t of totalByDiff) totals[t.difficulty] = t.cnt;

    const recentSubmissions = db
      .prepare(`
        SELECT s.id, p.slug, p.title, s.verdict, s.runtime_ms, s.created_at
        FROM submissions s
        JOIN problems p ON p.id = s.problem_id
        WHERE s.user_id = ?
        ORDER BY s.created_at DESC
        LIMIT 15
      `)
      .all(user.id);

    res.json({ user, solved, totals, recentSubmissions });
  });

  // Session heartbeat for human solve-time tracking
  app.post('/api/v1/problems/:slug/session/heartbeat', requireAuth, (req, res) => {
    const problem = db
      .prepare('SELECT id FROM problems WHERE slug = ? AND is_published = 1')
      .get(req.params.slug);
    if (!problem) return res.status(404).json({ error: 'Problem not found' });
    const seconds = req.body?.seconds ?? 30;
    const session = recordHeartbeat(db, req.user.id, problem.id, seconds);
    res.json({
      activeSeconds: session.active_seconds,
      solvedAt: session.solved_at
    });
  });

  // Human performance analytics dashboard
  app.get('/api/v1/users/:username/analytics', (req, res) => {
    const user = db
      .prepare('SELECT id, username FROM users WHERE username = ?')
      .get(req.params.username);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const range = String(req.query.range || '365d');
    const analytics = computeUserAnalytics(db, user.id, range);
    res.json({ username: user.username, range, ...analytics });
  });

  return app;
}
