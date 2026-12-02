import crypto from 'node:crypto';

function ensureSession(db, userId, problemId) {
  let row = db
    .prepare('SELECT * FROM problem_sessions WHERE user_id = ? AND problem_id = ?')
    .get(userId, problemId);
  if (!row) {
    const id = crypto.randomUUID();
    db.prepare(
      'INSERT INTO problem_sessions (id, user_id, problem_id, active_seconds) VALUES (?, ?, ?, 0)'
    ).run(id, userId, problemId);
    row = db.prepare('SELECT * FROM problem_sessions WHERE id = ?').get(id);
  }
  return row;
}

export function recordHeartbeat(db, userId, problemId, seconds = 30) {
  const clamped = Math.max(1, Math.min(30, Math.round(Number(seconds) || 30)));
  const session = ensureSession(db, userId, problemId);
  // Stop accumulating active_seconds once the problem is already solved
  if (!session.solved_at) {
    db.prepare(
      `UPDATE problem_sessions
       SET active_seconds = active_seconds + ?, last_heartbeat_at = datetime('now')
       WHERE id = ?`
    ).run(clamped, session.id);
  }
  return db.prepare('SELECT * FROM problem_sessions WHERE id = ?').get(session.id);
}

export function markFirstRun(db, userId, problemId) {
  const session = ensureSession(db, userId, problemId);
  if (!session.first_run_at) {
    db.prepare("UPDATE problem_sessions SET first_run_at = datetime('now') WHERE id = ?").run(
      session.id
    );
  }
}

export function markSolved(db, userId, problemId) {
  const session = ensureSession(db, userId, problemId);
  if (!session.solved_at) {
    db.prepare("UPDATE problem_sessions SET solved_at = datetime('now') WHERE id = ?").run(
      session.id
    );
  }
  return db.prepare('SELECT * FROM problem_sessions WHERE id = ?').get(session.id);
}

export function getSubmissionEfficiency(db, problemId, runtimeMs, memoryKb, userId) {
  const stats = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN runtime_ms >= ? THEN 1 ELSE 0 END) AS slower_or_equal,
         SUM(CASE WHEN memory_kb >= ? THEN 1 ELSE 0 END) AS higher_or_equal_mem
       FROM submissions
       WHERE problem_id = ? AND verdict = 'AC' AND runtime_ms IS NOT NULL`
    )
    .get(runtimeMs ?? 0, memoryKb ?? 0, problemId);

  const total = stats?.total || 0;
  const runtimePercentile =
    total > 0 ? Math.round(((stats.slower_or_equal || 0) / total) * 1000) / 10 : 100;
  const memoryPercentile =
    total > 0 ? Math.round(((stats.higher_or_equal_mem || 0) / total) * 1000) / 10 : 100;

  const session = db
    .prepare('SELECT active_seconds FROM problem_sessions WHERE user_id = ? AND problem_id = ?')
    .get(userId, problemId);

  return {
    runtimePercentile,
    memoryPercentile,
    solveTimeSec: session ? session.active_seconds : null
  };
}

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

function computeStreaks(solvedDatesSet) {
  if (solvedDatesSet.size === 0) return { current: 0, longest: 0, activeDays: 0 };

  const sortedDays = [...solvedDatesSet].sort();
  let longest = 1;
  let run = 1;

  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1] + 'T00:00:00Z');
    const curr = new Date(sortedDays[i] + 'T00:00:00Z');
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let current = 0;
  if (solvedDatesSet.has(todayStr) || solvedDatesSet.has(yesterdayStr)) {
    let cursor = new Date((solvedDatesSet.has(todayStr) ? todayStr : yesterdayStr) + 'T00:00:00Z');
    while (solvedDatesSet.has(cursor.toISOString().slice(0, 10))) {
      current++;
      cursor = new Date(cursor.getTime() - 86400000);
    }
  }

  return { current, longest, activeDays: solvedDatesSet.size };
}

export function computeUserAnalytics(db, userId, range = '365d') {
  const daysBack = range === '30d' ? 30 : range === '90d' ? 90 : range === 'all' ? 3650 : 365;
  const cutoffIso = new Date(Date.now() - daysBack * 86400000).toISOString().slice(0, 10);

  const subs = db
    .prepare(
      `SELECT s.id, s.problem_id, s.verdict, s.created_at, p.difficulty
       FROM submissions s
       JOIN problems p ON p.id = s.problem_id
       WHERE s.user_id = ? AND s.status = 'COMPLETED'
       ORDER BY s.created_at ASC`
    )
    .all(userId);

  // Verdict counts & heatmap
  const verdictCounts = { AC: 0, WA: 0, TLE: 0, MLE: 0, RE: 0, CE: 0, OLE: 0 };
  const heatmapMap = new Map();
  const solvedDays = new Set();
  const attemptsBeforeAc = new Map(); // problem_id -> { count, solved }

  for (const s of subs) {
    if (s.verdict && s.verdict in verdictCounts) verdictCounts[s.verdict]++;
    const day = s.created_at.slice(0, 10);
    if (day >= cutoffIso) {
      if (!heatmapMap.has(day)) heatmapMap.set(day, { date: day, submissions: 0, solved: 0 });
      const entry = heatmapMap.get(day);
      entry.submissions++;
      if (s.verdict === 'AC') entry.solved++;
    }
    if (s.verdict === 'AC') solvedDays.add(day);

    if (!attemptsBeforeAc.has(s.problem_id)) {
      attemptsBeforeAc.set(s.problem_id, { count: 0, solved: false });
    }
    const track = attemptsBeforeAc.get(s.problem_id);
    if (!track.solved) {
      track.count++;
      if (s.verdict === 'AC') track.solved = true;
    }
  }

  const solvedTracks = [...attemptsBeforeAc.values()].filter((t) => t.solved);
  const firstTryCount = solvedTracks.filter((t) => t.count === 1).length;
  const firstTryRate =
    solvedTracks.length > 0 ? Math.round((firstTryCount / solvedTracks.length) * 1000) / 10 : 0;
  const avgAttemptsToAc =
    solvedTracks.length > 0
      ? Math.round(
          (solvedTracks.reduce((acc, t) => acc + t.count, 0) / solvedTracks.length) * 10
        ) / 10
      : 0;

  // Solve velocity by difficulty
  const sessionRows = db
    .prepare(
      `SELECT ps.active_seconds, ps.problem_id, p.difficulty
       FROM problem_sessions ps
       JOIN problems p ON p.id = ps.problem_id
       WHERE ps.user_id = ? AND ps.solved_at IS NOT NULL AND ps.active_seconds > 0`
    )
    .all(userId);

  const timesByDiff = { EASY: [], MEDIUM: [], HARD: [] };
  const solveSecByProblem = new Map();
  for (const row of sessionRows) {
    if (timesByDiff[row.difficulty]) timesByDiff[row.difficulty].push(row.active_seconds);
    solveSecByProblem.set(row.problem_id, row.active_seconds);
  }
  const velocity = {
    EASY: median(timesByDiff.EASY),
    MEDIUM: median(timesByDiff.MEDIUM),
    HARD: median(timesByDiff.HARD)
  };

  // Topic Mastery
  const tagTotals = db
    .prepare(
      `SELECT t.slug, t.name, COUNT(pt.problem_id) AS total
       FROM tags t
       JOIN problem_tags pt ON pt.tag_id = t.id
       JOIN problems p ON p.id = pt.problem_id AND p.is_published = 1
       GROUP BY t.id`
    )
    .all();

  const tagSolvedRows = db
    .prepare(
      `SELECT pt.tag_id, t.slug, ups.problem_id
       FROM user_problem_status ups
       JOIN problem_tags pt ON pt.problem_id = ups.problem_id
       JOIN tags t ON t.id = pt.tag_id
       WHERE ups.user_id = ? AND ups.status = 'SOLVED'`
    )
    .all(userId);

  const solvedProblemsByTag = new Map();
  for (const r of tagSolvedRows) {
    if (!solvedProblemsByTag.has(r.slug)) solvedProblemsByTag.set(r.slug, []);
    solvedProblemsByTag.get(r.slug).push(r.problem_id);
  }

  // Per-tag submission accuracy
  const tagSubRows = db
    .prepare(
      `SELECT t.slug, s.verdict
       FROM submissions s
       JOIN problem_tags pt ON pt.problem_id = s.problem_id
       JOIN tags t ON t.id = pt.tag_id
       WHERE s.user_id = ? AND s.status = 'COMPLETED'`
    )
    .all(userId);
  const tagAcc = new Map();
  for (const r of tagSubRows) {
    if (!tagAcc.has(r.slug)) tagAcc.set(r.slug, { ac: 0, total: 0 });
    const stat = tagAcc.get(r.slug);
    stat.total++;
    if (r.verdict === 'AC') stat.ac++;
  }

  const topicMastery = tagTotals
    .map((t) => {
      const solvedList = solvedProblemsByTag.get(t.slug) || [];
      const solved = solvedList.length;
      const acc = tagAcc.get(t.slug);
      const acceptanceRate = acc && acc.total > 0 ? Math.round((acc.ac / acc.total) * 100) : 0;
      const solveTimes = solvedList.map((pid) => solveSecByProblem.get(pid)).filter((v) => v != null);
      const solvedRatio = t.total > 0 ? solved / t.total : 0;
      const masteryScore = Math.min(
        100,
        Math.round(solvedRatio * 60 + (acceptanceRate / 100) * 40)
      );
      return {
        tag: t.slug,
        name: t.name,
        solved,
        total: t.total,
        acceptanceRate,
        masteryScore,
        medianSolveSec: median(solveTimes)
      };
    })
    .filter((t) => t.solved > 0 || tagAcc.has(t.tag))
    .sort((a, b) => a.masteryScore - b.masteryScore);

  // Recommendations from weakest tags (or general Easy problems if none attempted yet)
  const weakTags = topicMastery.slice(0, 3).map((t) => t.tag);
  let recommendations = [];
  if (weakTags.length > 0) {
    const placeholders = weakTags.map(() => '?').join(',');
    recommendations = db
      .prepare(
        `SELECT DISTINCT p.id, p.slug, p.title, p.difficulty
         FROM problems p
         JOIN problem_tags pt ON pt.problem_id = p.id
         JOIN tags t ON t.id = pt.tag_id
         WHERE p.is_published = 1
           AND t.slug IN (${placeholders})
           AND p.id NOT IN (SELECT problem_id FROM user_problem_status WHERE user_id = ? AND status = 'SOLVED')
         ORDER BY CASE p.difficulty WHEN 'EASY' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, p.id ASC
         LIMIT 3`
      )
      .all(...weakTags, userId);
  } else {
    recommendations = db
      .prepare(
        `SELECT id, slug, title, difficulty
         FROM problems
         WHERE is_published = 1 AND difficulty = 'EASY'
         ORDER BY id ASC
         LIMIT 3`
      )
      .all();
  }

  return {
    streaks: computeStreaks(solvedDays),
    heatmap: [...heatmapMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    velocity,
    accuracy: { firstTryRate, avgAttemptsToAc, verdictCounts },
    topicMastery,
    recommendations
  };
}
