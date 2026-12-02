import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function createDatabase(dbPath = path.join(DATA_DIR, 'bytebattle.db')) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'USER',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS problems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
      description_md TEXT NOT NULL,
      starter_code_json TEXT NOT NULL,
      driver_config_json TEXT NOT NULL,
      time_limit_ms INTEGER NOT NULL DEFAULT 2000,
      memory_limit_kb INTEGER NOT NULL DEFAULT 262144,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS problem_tags (
      problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (problem_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS test_cases (
      id TEXT PRIMARY KEY,
      problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      ordinal INTEGER NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      input_data TEXT NOT NULL,
      expected_output TEXT NOT NULL,
      explanation TEXT
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      language TEXT NOT NULL,
      source_code TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
      verdict TEXT,
      runtime_ms INTEGER,
      memory_kb INTEGER,
      passed_count INTEGER DEFAULT 0,
      total_count INTEGER DEFAULT 0,
      failure_detail_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_problem_status (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('ATTEMPTED', 'SOLVED')),
      best_runtime_ms INTEGER,
      best_memory_kb INTEGER,
      last_submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, problem_id)
    );

    CREATE TABLE IF NOT EXISTS problem_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      active_seconds INTEGER NOT NULL DEFAULT 0,
      first_run_at TEXT,
      solved_at TEXT,
      last_heartbeat_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, problem_id)
    );
  `);

  return db;
}
