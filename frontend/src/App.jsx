import React, { Suspense, useEffect, useRef, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const JavaCodeEditor = React.lazy(() => import('./JavaCodeEditor.jsx'));

function renderMarkdown(md) {
  const lines = md.split('\n');
  const elements = [];
  let inCode = false;
  let codeBuf = [];
  let key = 0;

  const formatInline = (text) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={i}>{part.slice(1, -1)}</code>;
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={i}>{part.slice(1, -1)}</em>;
      }
      return part;
    });
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inCode) {
        elements.push(
          <pre key={key++}>
            <code>{codeBuf.join('\n')}</code>
          </pre>
        );
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (line.startsWith('### ')) {
      elements.push(<h3 key={key++}>{formatInline(line.slice(4))}</h3>);
    } else if (line.startsWith('- ')) {
      elements.push(
        <div key={key++} style={{ paddingLeft: 14, marginBottom: 4 }}>
          • {formatInline(line.slice(2))}
        </div>
      );
    } else if (line.trim() === '') {
      elements.push(<div key={key++} style={{ height: 8 }} />);
    } else {
      elements.push(
        <p key={key++} style={{ margin: '6px 0' }}>
          {formatInline(line)}
        </p>
      );
    }
  }
  return elements;
}

function AuthModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ username, email, password });
      setToken(data.token);
      onSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{mode === 'login' ? 'Sign In to ByteBattle' : 'Create Account'}</h2>
        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="form-group">
              <label>Username</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="java_ninja"
              />
            </div>
          )}
          <div className="form-group">
            <label>Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="dev@example.com"
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••"
            />
          </div>
          {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
          <button className="btn btn-accent" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register'}
          </button>
        </form>
        <div style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
          {mode === 'login' ? (
            <>
              No account?{' '}
              <span
                style={{ color: 'var(--accent)', cursor: 'pointer' }}
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
              >
                Register
              </span>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <span
                style={{ color: 'var(--accent)', cursor: 'pointer' }}
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
              >
                Sign In
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ProblemListPage({ onOpenProblem, user }) {
  const [problems, setProblems] = useState([]);
  const [tags, setTags] = useState([]);
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const pageSize = 50;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listProblems({ search, difficulty, tag })
      .then((data) => {
        if (!cancelled) {
          setProblems(data.problems);
          setTags(data.tags);
          setPage(1);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [search, difficulty, tag, user]);

  const totalPages = Math.max(1, Math.ceil(problems.length / pageSize));
  const pagedProblems = problems.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Java Problem Set</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Practice algorithms and data structures using Java 21.
          </p>
        </div>
      </div>

      <div className="filters">
        <input
          className="input"
          placeholder="Search by ID or title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
          <option value="">All Difficulties</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
        <select className="select" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">All Tags</option>
          {tags.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th style={{ width: 60 }}>Status</th>
              <th>Title</th>
              <th>Tags</th>
              <th style={{ width: 120 }}>Difficulty</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                  Loading problems...
                </td>
              </tr>
            ) : problems.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                  No problems match your filters.
                </td>
              </tr>
            ) : (
              pagedProblems.map((p) => (
                <tr key={p.id} onClick={() => onOpenProblem(p.slug)}>
                  <td style={{ fontWeight: 700 }}>
                    {p.userStatus === 'SOLVED' ? (
                      <span style={{ color: 'var(--green)' }}>✓</span>
                    ) : p.userStatus === 'ATTEMPTED' ? (
                      <span style={{ color: 'var(--yellow)' }}>~</span>
                    ) : (
                      <span style={{ color: 'var(--border)' }}>—</span>
                    )}
                  </td>
                  <td style={{ fontWeight: 500 }}>
                    {p.id}. {p.title}
                  </td>
                  <td>
                    {p.tags.map((t) => (
                      <span key={t.slug} className="tag-chip">
                        {t.name}
                      </span>
                    ))}
                  </td>
                  <td>
                    <span className={`badge diff-${p.difficulty}`}>{p.difficulty}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && problems.length > pageSize && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          <span>
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, problems.length)} of {problems.length} problems
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span style={{ alignSelf: 'center' }}>
              Page {page} / {totalPages}
            </span>
            <button className="btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatDuration(sec) {
  if (sec == null) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function WorkspacePage({ slug, user, onRequireAuth }) {
  const [problem, setProblem] = useState(null);
  const [leftTab, setLeftTab] = useState('description');
  const [consoleTab, setConsoleTab] = useState('testcase');
  const [code, setCode] = useState('');
  const [cases, setCases] = useState([]);
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [submissions, setSubmissions] = useState([]);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [submitResult, setSubmitResult] = useState(null);
  const [error, setError] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [editorPrefs, setEditorPrefs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bb_editor_prefs') || '{}');
    } catch {
      return {};
    }
  });
  const fontSize = editorPrefs.fontSize ?? 13;
  const tabSize = editorPrefs.tabSize ?? 4;
  const wordWrap = editorPrefs.wordWrap ?? false;

  function updatePrefs(patch) {
    const next = { fontSize, tabSize, wordWrap, ...patch };
    setEditorPrefs(next);
    localStorage.setItem('bb_editor_prefs', JSON.stringify(next));
  }

  useEffect(() => {
    let cancelled = false;
    setProblem(null);
    setRunResult(null);
    setSubmitResult(null);
    setError('');
    api.getProblem(slug).then(({ problem: p }) => {
      if (cancelled) return;
      setProblem(p);
      const draftKey = `bb_draft_${p.slug}_java`;
      const saved = localStorage.getItem(draftKey);
      setCode(saved ?? p.starterCode.java ?? '');
      setCases(p.sampleCases.map((c) => ({ inputText: JSON.stringify(c.input, null, 2), expected: c.expected })));
      setSelectedCaseIdx(0);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (user && problem && leftTab === 'submissions') {
      api.listProblemSubmissions(problem.slug).then((d) => setSubmissions(d.submissions));
    }
  }, [user, problem, leftTab]);

  // Live session timer + 30s heartbeat when logged in and tab is visible
  useEffect(() => {
    setElapsedSec(0);
  }, [slug]);

  useEffect(() => {
    if (!problem || timerPaused) return;
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setElapsedSec((s) => s + 1);
      }
    }, 1000);

    let hb = null;
    if (user) {
      hb = setInterval(() => {
        if (document.visibilityState === 'visible') {
          api.sendHeartbeat(problem.slug, 30).then((d) => {
            if (d?.activeSeconds != null) setElapsedSec(d.activeSeconds);
          }).catch(() => {});
        }
      }, 30000);
    }
    return () => {
      clearInterval(tick);
      if (hb) clearInterval(hb);
    };
  }, [problem, user, timerPaused]);

  function updateCode(next) {
    setCode(next);
    if (problem) {
      localStorage.setItem(`bb_draft_${problem.slug}_java`, next);
    }
  }

  function handleReset() {
    if (!problem) return;
    const starter = problem.starterCode.java || '';
    if (code !== starter && !window.confirm('Reset code to the starter template? Unsaved changes will be lost.')) {
      return;
    }
    updateCode(starter);
  }

  function handleEditorKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.target;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = code.substring(0, start) + '    ' + code.substring(end);
      updateCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 4;
      });
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) handleSubmit();
      else handleRun();
    }
  }

  async function handleRun() {
    if (!problem || running || submitting) return;
    setError('');
    setRunning(true);
    setConsoleTab('result');
    setSubmitResult(null);
    setRunResult({ status: 'RUNNING' });

    try {
      const customCases = cases.map((c) => ({
        input: JSON.parse(c.inputText),
        expected: c.expected
      }));
      const { runId } = await api.runCode(problem.slug, {
        language: 'java',
        code,
        customCases
      });

      const poll = async () => {
        const res = await api.getRun(runId);
        if (res.status === 'PENDING' || res.status === 'RUNNING') {
          setTimeout(poll, 250);
        } else {
          setRunResult(res);
          setRunning(false);
        }
      };
      setTimeout(poll, 250);
    } catch (err) {
      setError(err.message);
      setRunResult(null);
      setRunning(false);
    }
  }

  async function handleSubmit() {
    if (!problem || running || submitting) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    setConsoleTab('result');
    setRunResult(null);
    setSubmitResult({ status: 'PENDING' });

    try {
      const { submissionId } = await api.submitCode(problem.slug, {
        language: 'java',
        code
      });
      const token = getToken();
      const es = new EventSource(`/api/v1/submissions/${submissionId}/stream?token=${encodeURIComponent(token)}`);
      es.onmessage = (ev) => {
        const payload = JSON.parse(ev.data);
        setSubmitResult(payload);
        if (payload.status === 'COMPLETED' || payload.status === 'FAILED') {
          es.close();
          setSubmitting(false);
          if (leftTab === 'submissions') {
            api.listProblemSubmissions(problem.slug).then((d) => setSubmissions(d.submissions));
          }
        }
      };
      es.onerror = () => {
        es.close();
        setSubmitting(false);
      };
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  if (!problem) {
    return <div className="container" style={{ color: 'var(--muted)' }}>Loading problem...</div>;
  }

  const activeErrorText =
    submitResult?.failureDetail?.error ||
    runResult?.failureDetail?.error ||
    runResult?.results?.find((r) => r.error)?.error ||
    '';

  return (
    <div className="workspace">
      <div className="pane-left">
        <div className="tabs">
          <div className="tab-group">
            <button
              className={`tab ${leftTab === 'description' ? 'active' : ''}`}
              onClick={() => setLeftTab('description')}
            >
              Description
            </button>
            <button
              className={`tab ${leftTab === 'submissions' ? 'active' : ''}`}
              onClick={() => setLeftTab('submissions')}
            >
              Submissions
            </button>
          </div>
        </div>

        <div className="pane-scroll">
          {leftTab === 'description' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  {problem.id}. {problem.title}
                </h2>
                <span className={`badge diff-${problem.difficulty}`}>{problem.difficulty}</span>
              </div>
              <div style={{ marginBottom: 14 }}>
                {problem.tags.map((t) => (
                  <span key={t.slug} className="tag-chip">
                    {t.name}
                  </span>
                ))}
              </div>
              {renderMarkdown(problem.descriptionMd)}
            </>
          ) : !user ? (
            <div style={{ color: 'var(--muted)' }}>
              Please <span style={{ color: 'var(--accent)', cursor: 'pointer' }} onClick={onRequireAuth}>sign in</span> to view your submission history.
            </div>
          ) : submissions.length === 0 ? (
            <div style={{ color: 'var(--muted)' }}>No submissions yet for this problem.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Verdict</th>
                  <th>Tests</th>
                  <th>Runtime</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => {
                      updateCode(s.sourceCode);
                      setSubmitResult(s);
                      setRunResult(null);
                      setConsoleTab('result');
                    }}
                  >
                    <td className={`verdict-${s.verdict || 'WA'}`} style={{ fontSize: 13 }}>
                      {s.verdict || s.status}
                    </td>
                    <td>
                      {s.passedCount}/{s.totalCount}
                    </td>
                    <td>{s.runtimeMs != null ? `${s.runtimeMs} ms` : '—'}</td>
                    <td style={{ color: 'var(--muted)', fontSize: 12 }}>{s.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="pane-right">
        <div className="tabs">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="badge" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--accent)' }}>
              Java 21
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }}>
            <button
              className="btn"
              onClick={() => setTimerPaused((p) => !p)}
              title={timerPaused ? 'Resume timer' : 'Pause timer'}
              style={{ fontFamily: 'var(--mono)', fontSize: 12 }}
            >
              {timerPaused ? '▶' : '⏸'} {formatDuration(elapsedSec)}
            </button>
            <button
              className="btn"
              onClick={() => setShowPrefs((s) => !s)}
              title="Editor settings"
              aria-label="Editor settings"
            >
              ⚙
            </button>
            <button className="btn" onClick={handleReset} title="Reset to starter code">
              Reset
            </button>
            {showPrefs && (
              <div
                style={{
                  position: 'absolute',
                  top: '110%',
                  right: 0,
                  zIndex: 30,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 12,
                  width: 210,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                  fontSize: 12
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>Font Size</span>
                  <select
                    className="select"
                    style={{ padding: '2px 6px', fontSize: 12 }}
                    value={fontSize}
                    onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                  >
                    {[12, 13, 14, 15, 16, 18].map((sz) => (
                      <option key={sz} value={sz}>{sz}px</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span>Tab Size</span>
                  <select
                    className="select"
                    style={{ padding: '2px 6px', fontSize: 12 }}
                    value={tabSize}
                    onChange={(e) => updatePrefs({ tabSize: Number(e.target.value) })}
                  >
                    <option value={2}>2 spaces</option>
                    <option value={4}>4 spaces</option>
                  </select>
                </div>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span>Word Wrap</span>
                  <input
                    type="checkbox"
                    checked={wordWrap}
                    onChange={(e) => updatePrefs({ wordWrap: e.target.checked })}
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="editor-wrap">
          <Suspense
            fallback={
              <div style={{ padding: 16, color: 'var(--muted)', fontSize: 13 }}>
                Loading Java 21 editor...
              </div>
            }
          >
            <JavaCodeEditor
              value={code}
              onChange={updateCode}
              onRun={handleRun}
              onSubmit={handleSubmit}
              errorText={activeErrorText}
              fontSize={fontSize}
              tabSize={tabSize}
              wordWrap={wordWrap}
            />
          </Suspense>
        </div>

        <div className="console-pane">
          <div className="tabs">
            <div className="tab-group">
              <button
                className={`tab ${consoleTab === 'testcase' ? 'active' : ''}`}
                onClick={() => setConsoleTab('testcase')}
              >
                Testcase
              </button>
              <button
                className={`tab ${consoleTab === 'result' ? 'active' : ''}`}
                onClick={() => setConsoleTab('result')}
              >
                Test Result
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={handleRun} disabled={running || submitting}>
                {running ? 'Running...' : 'Run'}
              </button>
              <button className="btn btn-primary" onClick={handleSubmit} disabled={running || submitting}>
                {submitting ? 'Judging...' : 'Submit'}
              </button>
            </div>
          </div>

          <div className="console-body">
            {error && <div style={{ color: 'var(--red)', marginBottom: 8 }}>{error}</div>}

            {consoleTab === 'testcase' && cases.length > 0 && (
              <>
                <div className="case-pills">
                  {cases.map((_, idx) => (
                    <button
                      key={idx}
                      className={`case-pill ${selectedCaseIdx === idx ? 'active' : ''}`}
                      onClick={() => setSelectedCaseIdx(idx)}
                    >
                      Case {idx + 1}
                    </button>
                  ))}
                  {cases.length < 5 && (
                    <button
                      className="case-pill"
                      onClick={() => {
                        setCases([...cases, { inputText: cases[0].inputText, expected: null }]);
                        setSelectedCaseIdx(cases.length);
                      }}
                    >
                      + Add
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Input (JSON):</div>
                <textarea
                  className="input"
                  style={{ width: '100%', fontFamily: 'var(--mono)', minHeight: 96 }}
                  value={cases[selectedCaseIdx]?.inputText || ''}
                  onChange={(e) => {
                    const next = [...cases];
                    next[selectedCaseIdx] = { ...next[selectedCaseIdx], inputText: e.target.value, expected: null };
                    setCases(next);
                  }}
                />
              </>
            )}

            {consoleTab === 'result' && (
              <>
                {!runResult && !submitResult && (
                  <div style={{ color: 'var(--muted)' }}>
                    Run your Java code against sample cases or Submit to judge against all test cases.
                  </div>
                )}

                {runResult && (runResult.status === 'PENDING' || runResult.status === 'RUNNING') && (
                  <div style={{ color: 'var(--muted)' }}>Compiling & running Java 21...</div>
                )}

                {runResult && runResult.status === 'COMPLETED' && (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
                      <span className={`verdict-${runResult.verdict}`}>
                        {runResult.verdict === 'AC' ? 'Accepted' : runResult.verdict}
                      </span>
                      <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                        Runtime: {runResult.runtimeMs} ms
                      </span>
                    </div>

                    {runResult.verdict === 'CE' ? (
                      <div className="kv-box" style={{ color: 'var(--red)' }}>
                        {runResult.failureDetail?.error}
                      </div>
                    ) : runResult.results?.length > 0 ? (
                      <>
                        <div className="case-pills">
                          {runResult.results.map((r, idx) => (
                            <button
                              key={idx}
                              className={`case-pill ${selectedCaseIdx === idx ? 'active' : ''} ${
                                r.status === 'AC' ? 'pass' : 'fail'
                              }`}
                              onClick={() => setSelectedCaseIdx(idx)}
                            >
                              Case {idx + 1} ({r.status})
                            </button>
                          ))}
                        </div>
                        {(() => {
                          const r = runResult.results[selectedCaseIdx] || runResult.results[0];
                          return (
                            <>
                              {r.stdout && (
                                <>
                                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Stdout:</div>
                                  <div className="kv-box">{r.stdout}</div>
                                </>
                              )}
                              {r.error && (
                                <>
                                  <div style={{ fontSize: 12, color: 'var(--red)' }}>Error:</div>
                                  <div className="kv-box" style={{ color: 'var(--red)' }}>{r.error}</div>
                                </>
                              )}
                              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Output:</div>
                              <div className="kv-box">{JSON.stringify(r.actual)}</div>
                              {r.expected !== null && r.expected !== undefined && (
                                <>
                                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Expected:</div>
                                  <div className="kv-box">{JSON.stringify(r.expected)}</div>
                                </>
                              )}
                            </>
                          );
                        })()}
                      </>
                    ) : (
                      <div className="kv-box" style={{ color: 'var(--red)' }}>
                        {runResult.failureDetail?.error || 'Execution failed'}
                      </div>
                    )}
                  </>
                )}

                {submitResult && (
                  <>
                    {(submitResult.status === 'PENDING' || submitResult.status === 'RUNNING') && (
                      <div style={{ color: 'var(--muted)' }}>Judging submission ({submitResult.status})...</div>
                    )}
                    {(submitResult.status === 'COMPLETED' || submitResult.status === 'FAILED') && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
                          <span className={`verdict-${submitResult.verdict}`}>
                            {submitResult.verdict === 'AC' ? 'Accepted' : submitResult.verdict}
                          </span>
                          <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                            {submitResult.passedCount} / {submitResult.totalCount} testcases passed
                          </span>
                          {submitResult.runtimeMs != null && (
                            <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                              Runtime: {submitResult.runtimeMs} ms
                              {submitResult.runtimePercentile != null ? ` (Beats ${submitResult.runtimePercentile}%)` : ''}
                            </span>
                          )}
                          {submitResult.verdict === 'AC' && submitResult.solveTimeSec != null && (
                            <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                              Solved in {formatDuration(submitResult.solveTimeSec)}
                            </span>
                          )}
                        </div>
                        {submitResult.failureDetail && (
                          <div className="kv-box" style={{ color: submitResult.verdict === 'CE' || submitResult.verdict === 'RE' ? 'var(--red)' : 'var(--text)' }}>
                            {submitResult.failureDetail.error ? (
                              submitResult.failureDetail.error
                            ) : (
                              <>
                                <div>Input: {JSON.stringify(submitResult.failureDetail.input)}</div>
                                <div>Output: {JSON.stringify(submitResult.failureDetail.actual)}</div>
                                <div>Expected: {JSON.stringify(submitResult.failureDetail.expected)}</div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfilePage({ username, onOpenProblem }) {
  const [profile, setProfile] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getProfile(username), api.getAnalytics(username)])
      .then(([p, a]) => {
        setProfile(p);
        setAnalytics(a);
      })
      .catch((err) => setError(err.message));
  }, [username]);

  if (error) return <div className="container" style={{ color: 'var(--red)' }}>{error}</div>;
  if (!profile || !analytics) return <div className="container" style={{ color: 'var(--muted)' }}>Loading profile...</div>;

  const totalVerdicts = Object.values(analytics.accuracy.verdictCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="container">
      <h1 style={{ marginTop: 0 }}>{profile.user.username}</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 20 }}>
        <div className="table-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Current Streak</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6, color: 'var(--accent)' }}>
            {analytics.streaks.current}d
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Longest: {analytics.streaks.longest}d</div>
        </div>
        <div className="table-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>First-Try AC Rate</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6, color: 'var(--green)' }}>
            {analytics.accuracy.firstTryRate}%
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Avg attempts: {analytics.accuracy.avgAttemptsToAc || '—'}
          </div>
        </div>
        <div className="table-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Median Solve Time</div>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8, fontFamily: 'var(--mono)' }}>
            {formatDuration(analytics.velocity.EASY)} / {formatDuration(analytics.velocity.MEDIUM)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Easy / Medium</div>
        </div>
        <div className="table-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Active Days</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>
            {analytics.streaks.activeDays}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total days with AC</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
        {(['EASY', 'MEDIUM', 'HARD']).map((d) => (
          <div key={d} className="table-card" style={{ padding: 16 }}>
            <div className={`badge diff-${d}`}>{d}</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 8 }}>
              {profile.solved[d]} <span style={{ fontSize: 14, color: 'var(--muted)' }}>/ {profile.totals[d]}</span>
            </div>
          </div>
        ))}
      </div>

      {totalVerdicts > 0 && (
        <>
          <h3>Verdict Breakdown</h3>
          <div className="table-card" style={{ padding: 16, marginBottom: 24 }}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              {Object.entries(analytics.accuracy.verdictCounts)
                .filter(([, cnt]) => cnt > 0)
                .map(([verdict, cnt]) => (
                  <div key={verdict} style={{ minWidth: 90 }}>
                    <span className={`verdict-${verdict}`} style={{ fontSize: 14 }}>{verdict}</span>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{cnt}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {Math.round((cnt / totalVerdicts) * 100)}%
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      {analytics.topicMastery.length > 0 && (
        <>
          <h3>Topic Mastery (Weakest First)</h3>
          <div className="table-card" style={{ marginBottom: 24 }}>
            <table>
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Solved</th>
                  <th>Accuracy</th>
                  <th>Median Time</th>
                  <th style={{ width: 180 }}>Mastery</th>
                </tr>
              </thead>
              <tbody>
                {analytics.topicMastery.slice(0, 10).map((t) => (
                  <tr key={t.tag}>
                    <td style={{ fontWeight: 500 }}>{t.name}</td>
                    <td>{t.solved} / {t.total}</td>
                    <td>{t.acceptanceRate}%</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>{formatDuration(t.medianSolveSec)}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, height: 8, background: 'var(--surface-2)', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ width: `${t.masteryScore}%`, height: '100%', background: t.masteryScore >= 60 ? 'var(--green)' : 'var(--accent)' }} />
                        </div>
                        <span style={{ fontSize: 12, width: 32 }}>{t.masteryScore}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {analytics.recommendations.length > 0 && (
        <>
          <h3>Recommended Next Practice</h3>
          <div className="table-card" style={{ marginBottom: 24 }}>
            <table>
              <tbody>
                {analytics.recommendations.map((r) => (
                  <tr key={r.id} onClick={() => onOpenProblem(r.slug)}>
                    <td style={{ fontWeight: 500 }}>{r.id}. {r.title}</td>
                    <td style={{ width: 120 }}><span className={`badge diff-${r.difficulty}`}>{r.difficulty}</span></td>
                    <td style={{ width: 100, textAlign: 'right', color: 'var(--accent)', fontSize: 13 }}>Practice →</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h3>Recent Submissions</h3>
      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>Problem</th>
              <th>Verdict</th>
              <th>Runtime</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {profile.recentSubmissions.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ color: 'var(--muted)', textAlign: 'center' }}>No submissions yet.</td>
              </tr>
            ) : (
              profile.recentSubmissions.map((s) => (
                <tr key={s.id} onClick={() => onOpenProblem(s.slug)}>
                  <td>{s.title}</td>
                  <td className={`verdict-${s.verdict || 'WA'}`} style={{ fontSize: 13 }}>{s.verdict}</td>
                  <td>{s.runtime_ms != null ? `${s.runtime_ms} ms` : '—'}</td>
                  <td style={{ color: 'var(--muted)', fontSize: 12 }}>{s.created_at}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState({ page: 'problems', slug: null });
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    if (getToken()) {
      api
        .me()
        .then((d) => setUser(d.user))
        .catch(() => setToken(null));
    }
  }, []);

  return (
    <>
      <nav className="navbar">
        <div className="nav-left">
          <div className="brand" onClick={() => setRoute({ page: 'problems', slug: null })}>
            <span>⚡ ByteBattle</span>
          </div>
          <span
            className={`nav-link ${route.page === 'problems' ? 'active' : ''}`}
            onClick={() => setRoute({ page: 'problems', slug: null })}
          >
            Problems
          </span>
          {user && (
            <span
              className={`nav-link ${route.page === 'profile' ? 'active' : ''}`}
              onClick={() => setRoute({ page: 'profile', slug: user.username })}
            >
              Profile
            </span>
          )}
        </div>
        <div className="nav-right">
          {user ? (
            <>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{user.username}</span>
              <button
                className="btn"
                onClick={() => {
                  setToken(null);
                  setUser(null);
                }}
              >
                Sign Out
              </button>
            </>
          ) : (
            <button className="btn btn-accent" onClick={() => setShowAuth(true)}>
              Sign In
            </button>
          )}
        </div>
      </nav>

      {route.page === 'problems' && (
        <ProblemListPage
          user={user}
          onOpenProblem={(slug) => setRoute({ page: 'workspace', slug })}
        />
      )}
      {route.page === 'workspace' && (
        <WorkspacePage
          slug={route.slug}
          user={user}
          onRequireAuth={() => setShowAuth(true)}
        />
      )}
      {route.page === 'profile' && (
        <ProfilePage
          username={route.slug}
          onOpenProblem={(slug) => setRoute({ page: 'workspace', slug })}
        />
      )}

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={(u) => {
            setUser(u);
            setShowAuth(false);
          }}
        />
      )}
    </>
  );
}
