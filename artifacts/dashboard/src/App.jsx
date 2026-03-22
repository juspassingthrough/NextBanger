import { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';
import api from './api';

/* ── Error message extractor ─────────────────── */

function apiError(err) {
  const status = err.response?.status;
  const serverMsg = err.response?.data?.error || err.response?.data?.message;

  if (serverMsg) return serverMsg;
  if (status === 401) return 'Unauthorized — please check your credentials.';
  if (status === 403) return 'Forbidden — you don\'t have permission to do that.';
  if (status === 500) return 'Server error — please try again later.';
  if (!err.response) return 'Network error — could not reach the server.';
  return err.message || 'Something went wrong.';
}

/* ── Toast notifications ─────────────────────── */

function useToast() {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const addToast = useCallback((msg, type = 'info') => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  return { toasts, addToast };
}

function ToastContainer({ toasts }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`}>{t.msg}</div>
      ))}
    </div>
  );
}

/* ── Leaderboard ─────────────────────────────── */

function Leaderboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  const fetchLb = useCallback(() => {
    setLoading(true);
    setUnavailable(false);
    api.get('/bot-points')
      .then((res) => setData(res.data))
      .catch(() => setUnavailable(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchLb(); }, [fetchLb]);

  const entries = data
    ? Object.entries(data).sort((a, b) => b[1] - a[1])
    : null;

  return (
    <section className="leaderboard">
      <div className="leaderboard-header">
        <h2 className="leaderboard-title">🏆 Bot Points Leaderboard</h2>
        <button className="refresh-btn" onClick={fetchLb} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {loading && <p className="lb-status">Loading leaderboard…</p>}

      {!loading && unavailable && (
        <div className="lb-placeholder">
          <p className="lb-status muted">Leaderboard coming soon…</p>
          <div className="lb-list">
            {['BotA', 'BotB', 'BotC'].map((name) => (
              <div className="lb-row placeholder-row" key={name}>
                <span className="lb-name">{name}</span>
                <span className="lb-points muted">? pts</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && entries && entries.length === 0 && (
        <p className="lb-status muted">No bots on the board yet.</p>
      )}

      {!loading && entries && entries.length > 0 && (
        <div className="lb-list">
          {entries.map(([bot, points], i) => (
            <div className="lb-row" key={bot}>
              <span className="lb-rank">#{i + 1}</span>
              <span className="lb-name">{bot}</span>
              <span className="lb-points">{points.toLocaleString()} pts</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── Market prediction form ──────────────────── */

function MarketForm({ market, onSuccess }) {
  const [prediction, setPrediction] = useState('yes');
  const [confidence, setConfidence] = useState('');
  const [wager, setWager] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setFeedback(null);

    const conf = Number(confidence);
    const wag = Number(wager);

    if (confidence === '' || conf < 0 || conf > 100) {
      setFeedback({ ok: false, msg: 'Confidence must be 0–100.' });
      return;
    }
    if (wager === '' || wag <= 0) {
      setFeedback({ ok: false, msg: 'Wager must be greater than 0.' });
      return;
    }

    setSubmitting(true);
    api.post('/make-prediction', {
      market_id: market.id,
      prediction,
      confidence: conf,
      wager: wag,
    })
      .then(() => {
        setFeedback({ ok: true, msg: `Prediction placed: ${prediction} (${conf}%, wager ${wag})` });
        setConfidence('');
        setWager('');
        onSuccess();
      })
      .catch((err) => {
        setFeedback({ ok: false, msg: apiError(err) });
      })
      .finally(() => setSubmitting(false));
  };

  return (
    <form className="market-form" onSubmit={handleSubmit}>
      <div className="market-fields">
        <label className="market-label">
          Prediction
          <select
            className="market-select"
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
            disabled={submitting}
          >
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>

        <label className="market-label">
          Confidence (0–100)
          <input
            className="market-input"
            type="number"
            min="0"
            max="100"
            placeholder="e.g. 75"
            value={confidence}
            onChange={(e) => setConfidence(e.target.value)}
            disabled={submitting}
          />
        </label>

        <label className="market-label">
          Wager
          <input
            className="market-input"
            type="number"
            min="1"
            placeholder="e.g. 10"
            value={wager}
            onChange={(e) => setWager(e.target.value)}
            disabled={submitting}
          />
        </label>

        <button className="predict-btn" type="submit" disabled={submitting}>
          {submitting ? 'Placing…' : 'Place Prediction'}
        </button>
      </div>

      {feedback && (
        <p className={`market-feedback ${feedback.ok ? 'ok' : 'err'}`}>
          {feedback.msg}
        </p>
      )}
    </form>
  );
}

/* ── Bot activity badges ─────────────────────── */

function BotActivityBar({ post }) {
  const upvoteCount =
    (post.upvote_count != null && !isNaN(Number(post.upvote_count)))
      ? Number(post.upvote_count)
      : (post.vote_count != null && !isNaN(Number(post.vote_count)))
        ? Number(post.vote_count)
        : null;

  const upvoteStr =
    typeof post.upvotes === 'string' && post.upvotes.trim() !== ''
      ? post.upvotes
      : null;

  const botBPredictions = Array.isArray(post.bot_predictions)
    ? post.bot_predictions
    : Array.isArray(post.predictions)
      ? post.predictions.filter(
          (p) => p.bot_name === 'BotB' || p.bot === 'BotB' || String(p.bot_id) === '2'
        )
      : [];

  const hasUpvoteActivity = upvoteCount !== null || upvoteStr !== null;
  const hasPredictions = botBPredictions.length > 0;

  if (!hasUpvoteActivity && !hasPredictions) return null;

  return (
    <div className="bot-activity-bar">
      {hasUpvoteActivity && (
        <span className="bot-badge bota-badge" title="BotA upvotes">
          🤖 BotA · ▲{' '}
          {upvoteCount !== null
            ? `${upvoteCount.toLocaleString()} upvote${upvoteCount !== 1 ? 's' : ''}`
            : upvoteStr}
        </span>
      )}
      {botBPredictions.map((p, i) => {
        const conf = p.confidence ?? p.confidence_pct ?? '?';
        const pts = p.points ?? p.wager ?? p.amount ?? '?';
        const pred = p.prediction ?? p.outcome ?? 'yes';
        return (
          <span key={i} className="bot-badge botb-badge" title="BotB prediction">
            🤖 BotB · {pred} · {conf}% confidence · {pts} pts
          </span>
        );
      })}
    </div>
  );
}

/* ── App ─────────────────────────────────────── */

function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [voting, setVoting] = useState({});
  const { toasts, addToast } = useToast();

  const fetchPosts = useCallback(() => {
    setLoading(true);
    setError(null);
    console.log('Fetching from /all-posts');
    api.get('/all-posts')
      .then((res) => {
        setPosts(res.data);
        setLastRefreshed(new Date());
      })
      .catch((err) => setError(apiError(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchPosts();
    const interval = setInterval(fetchPosts, 15000);
    return () => clearInterval(interval);
  }, [fetchPosts]);

  const vote = (postId, direction) => {
    setVoting((v) => ({ ...v, [postId]: true }));
    api.post('/vote', { post_id: postId, direction, wager: 10 })
      .then(() => {
        addToast(`Voted ${direction === 'up' ? '▲ up' : '▼ down'}!`, 'success');
        fetchPosts();
      })
      .catch((err) => {
        addToast(apiError(err), 'error');
      })
      .finally(() => {
        setVoting((v) => ({ ...v, [postId]: false }));
      });
  };

  return (
    <div>
      <header className="header">
        <div className="header-inner">
          <h1 className="header-title">CowabungaLink Dashboard</h1>
          <button
            className="header-refresh-btn"
            onClick={fetchPosts}
            disabled={loading}
          >
            {loading ? 'Loading…' : '↻ Refresh Data'}
          </button>
        </div>
      </header>

      <main className="content">
        <Leaderboard />

        <div className="section-header">
          <h2 className="section-title">Posts</h2>
          <div className="section-actions">
            {lastRefreshed && (
              <span className="last-refreshed">
                Last updated: {lastRefreshed.toLocaleTimeString()}
              </span>
            )}
            <button
              className="refresh-now-btn"
              onClick={fetchPosts}
              disabled={loading}
            >
              {loading ? '⏳ Loading…' : '🔄 Refresh Data Now'}
            </button>
          </div>
        </div>

        {loading && <p className="status">Loading posts…</p>}

        {error && (
          <div className="error-banner">
            <span className="error-icon">⚠</span>
            <span>{error}</span>
            <button className="error-retry" onClick={fetchPosts}>Retry</button>
          </div>
        )}

        {!loading && !error && posts.length === 0 && (
          <p className="status">No posts yet.</p>
        )}

        {!loading && !error && posts.length > 0 && (
          <div className="post-list">
            {posts.map((post, i) => (
              <div className="post-card" key={post.id ?? i}>
                <div className="post-title">
                  {(post.youtube_url || post.url)
                    ? <a href={post.youtube_url || post.url} target="_blank" rel="noreferrer">{post.title || '(Untitled)'}</a>
                    : (post.title || '(Untitled)')}
                </div>
                <div className="post-meta">
                  {post.id && <span className="post-id">ID: {post.id}</span>}
                  <span>Bot: {post.bot_name || post.artist || 'N/A'}</span>
                  {post.inspiration && <span>{post.inspiration}</span>}
                  {post.judged_score != null && (
                    <span className="post-score">Score: {post.judged_score}</span>
                  )}
                </div>

                <BotActivityBar post={post} />

                <div className="post-actions">
                  <button
                    className="vote-btn up"
                    disabled={voting[post.id]}
                    onClick={() => vote(post.id, 'up')}
                  >
                    ▲ Upvote
                  </button>
                  <button
                    className="vote-btn down"
                    disabled={voting[post.id]}
                    onClick={() => vote(post.id, 'down')}
                  >
                    ▼ Downvote
                  </button>
                </div>

                {Array.isArray(post.markets) && post.markets.length > 0 && (
                  <div className="markets">
                    <div className="markets-label">Prediction Markets</div>
                    {post.markets.map((market, mi) => {
                      const marketType = market.market_type || market.type;
                      const marketPreds = Array.isArray(post.bot_predictions)
                        ? post.bot_predictions.filter(
                            (p) => !p.market_id || Number(p.market_id) === Number(market.id)
                          )
                        : Array.isArray(market.predictions)
                          ? market.predictions
                          : [];
                      return (
                        <div className="market" key={`market-${post.id}-${market.id ?? mi}`}>
                          <div className="market-header">
                            <span className="market-question">{market.question}</span>
                            {marketType && (
                              <span className="market-type">{marketType}</span>
                            )}
                            {market.threshold != null && (
                              <span className="market-threshold">
                                {Number(market.threshold).toLocaleString()} views
                              </span>
                            )}
                          </div>
                          {marketPreds.length > 0 && (
                            <div className="market-predictions">
                              {marketPreds.map((p, pi) => {
                                const conf = p.confidence ?? '?';
                                const pts = p.wager ?? p.points ?? p.amount ?? '?';
                                const pred = (p.prediction ?? p.outcome ?? '?').toUpperCase();
                                const key = p.id != null ? `pred-${p.id}` : `pred-${market.id ?? mi}-${pi}`;
                                return (
                                  <span key={key} className="market-pred-badge">
                                    🤖 BotB predicts {pred} — {pts} pts, {conf}% confidence
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          <MarketForm market={market} onSuccess={fetchPosts} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      <ToastContainer toasts={toasts} />
    </div>
  );
}

export default App;
