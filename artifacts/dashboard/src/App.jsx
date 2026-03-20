import { useState, useEffect, useCallback } from 'react';
import './App.css';
import api from './api';

/* ── Leaderboard ─────────────────────────────── */

function Leaderboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  const fetch = useCallback(() => {
    setLoading(true);
    setUnavailable(false);
    api.get('/bot-points')
      .then((res) => setData(res.data))
      .catch(() => setUnavailable(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const entries = data
    ? Object.entries(data).sort((a, b) => b[1] - a[1])
    : null;

  return (
    <section className="leaderboard">
      <div className="leaderboard-header">
        <h2 className="leaderboard-title">🏆 Bot Points Leaderboard</h2>
        <button className="refresh-btn" onClick={fetch} disabled={loading}>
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
        const msg = err.response?.data?.error || err.message || 'Prediction failed.';
        setFeedback({ ok: false, msg });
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

/* ── App ─────────────────────────────────────── */

function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [voting, setVoting] = useState({});

  const fetchPosts = useCallback(() => {
    setLoading(true);
    setError(null);
    api.get('/bot-posts')
      .then((res) => setPosts(res.data))
      .catch((err) => setError(err.message || 'Failed to load posts'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  const vote = (postId, direction) => {
    setVoting((v) => ({ ...v, [postId]: true }));
    api.post('/vote', { post_id: postId, direction, wager: 10 })
      .then(() => {
        alert(`Voted ${direction === 'up' ? 'up' : 'down'}!`);
        fetchPosts();
      })
      .catch((err) => {
        alert(`Error: ${err.message || 'Vote failed'}`);
      })
      .finally(() => {
        setVoting((v) => ({ ...v, [postId]: false }));
      });
  };

  return (
    <div>
      <header className="header">
        <h1>CowabungaLink Dashboard</h1>
      </header>
      <main className="content">
        <Leaderboard />

        <h2 className="section-title">Posts</h2>

        {loading && <p className="status">Loading posts…</p>}
        {error && <p className="status error">Error: {error}</p>}
        {!loading && !error && posts.length === 0 && (
          <p className="status">No posts yet.</p>
        )}
        {!loading && !error && posts.length > 0 && (
          <div className="post-list">
            {posts.map((post, i) => (
              <div className="post-card" key={post.id ?? i}>
                <div className="post-title">{post.title || '(Untitled)'}</div>
                <div className="post-meta">
                  <span>Artist: {post.artist || 'N/A'}</span>
                  {post.judged_score != null && (
                    <span className="post-score">Score: {post.judged_score}</span>
                  )}
                </div>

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
                    {post.markets.map((market, mi) => (
                      <div className="market" key={market.id ?? mi}>
                        <div className="market-header">
                          <span className="market-question">{market.question}</span>
                          {market.type && (
                            <span className="market-type">{market.type}</span>
                          )}
                        </div>
                        <MarketForm market={market} onSuccess={fetchPosts} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
