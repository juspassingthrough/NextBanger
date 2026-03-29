import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import './App.css';
import api from './api';

const CHANNEL_COLORS = ['ch0','ch1','ch2','ch3','ch4','ch5','ch6'];

function getYouTubeId(url) {
  if (!url) return null;
  const short = url.match(/youtu\.be\/([^?&/]+)/);
  if (short) return short[1];
  const watch = url.match(/[?&]v=([^?&]+)/);
  if (watch) return watch[1];
  const shorts = url.match(/\/shorts\/([^?&/]+)/);
  if (shorts) return shorts[1];
  return null;
}

function apiError(err) {
  const status = err.response?.status;
  const serverMsg = err.response?.data?.error || err.response?.data?.message;
  if (serverMsg) return serverMsg;
  if (status === 401) return 'Unauthorized.';
  if (status === 403) return 'Forbidden.';
  if (status === 500) return 'Server error — try again.';
  if (!err.response) return 'Network error — cannot reach server.';
  return err.message || 'Something went wrong.';
}

/* ── Toasts ──────────────────────────────────────────────── */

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

/* ── Auth modal ──────────────────────────────────────────── */

function AuthModal({ onClose, onLogin }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    const endpoint = mode === 'login' ? '/bet/login' : '/bet/register';
    api.post(endpoint, { username: username.trim(), password })
      .then((res) => {
        onLogin(res.data.user);
        onClose();
      })
      .catch((e) => setErr(e.response?.data?.error || 'Something went wrong'))
      .finally(() => setSubmitting(false));
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <div className="auth-modal" onClick={(e) => e.stopPropagation()}>
        <div className="auth-modal-header">
          <span className="auth-modal-title">
            {mode === 'login' ? 'Log In' : 'Create Account'}
          </span>
          <button className="market-modal-close" onClick={onClose}>✕</button>
        </div>
        {mode === 'register' && (
          <p className="auth-modal-note">New accounts start with 1,000 points.</p>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-label">
            Username
            <input
              className="auth-input"
              type="text"
              autoComplete="username"
              placeholder="Enter username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
            />
          </label>
          <label className="auth-label">
            Password
            <input
              className="auth-input"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </label>
          {err && <p className="auth-error">{err}</p>}
          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? '…' : mode === 'login' ? 'LOG IN' : 'REGISTER'}
          </button>
        </form>
        <div className="auth-toggle">
          {mode === 'login' ? (
            <>No account? <button onClick={() => { setMode('register'); setErr(null); }}>Register here</button></>
          ) : (
            <>Have an account? <button onClick={() => { setMode('login'); setErr(null); }}>Log in</button></>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Notification bell ───────────────────────────────────── */

function NotificationBell({ user, onPointsUpdate }) {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  const unread = notifications.length;

  const fetchNotifications = useCallback(() => {
    if (!user) return;
    api.get('/bet/notifications')
      .then((res) => {
        setNotifications(res.data.notifications || []);
        if (onPointsUpdate && res.data.points != null) {
          onPointsUpdate(res.data.points);
        }
      })
      .catch(() => {});
  }, [user, onPointsUpdate]);

  // Poll every 30 s; also fire immediately when user logs in
  useEffect(() => {
    if (!user) { setNotifications([]); return; }
    fetchNotifications();
    const id = setInterval(fetchNotifications, 30000);
    return () => clearInterval(id);
  }, [user, fetchNotifications]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleOpen = () => {
    const next = !open;
    setOpen(next);
    // Mark all read when opening
    if (next && unread > 0) {
      api.post('/bet/notifications/read').then(() => setNotifications([])).catch(() => {});
    }
  };

  if (!user) return null;

  return (
    <div className="notif-wrap" ref={dropdownRef}>
      <button className="notif-btn" onClick={handleOpen} title="Notifications">
        <span className="notif-icon">🔔</span>
        {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-header">MARKET RESULTS</div>
          {notifications.length === 0 ? (
            <p className="notif-empty">No settled markets yet — check back soon!</p>
          ) : (
            notifications.map((n) => {
              const betLabel  = n.userOption   === 'A' ? 'YES' : 'NO';
              const resLabel  = n.marketResult === 'A' ? 'YES' : 'NO';
              return (
                <div key={n.id} className={`notif-item ${n.won ? 'notif-win' : 'notif-loss'}`}>
                  <div className="notif-market">{n.marketTitle}</div>
                  <div className="notif-detail">
                    You bet <strong>{betLabel}</strong> · Settled <strong>{resLabel}</strong>
                  </div>
                  <div className={`notif-result ${n.won ? 'notif-won' : 'notif-lost'}`}>
                    {n.won
                      ? `🏆 WON +${n.payout.toLocaleString()} pts`
                      : `💀 LOST — better luck next time`}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* ── Leaderboard ─────────────────────────────────────────── */

function Leaderboard() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/bet/leaderboard')
      .then((res) => setEntries(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const medals = ['🥇', '🥈', '🥉'];

  return (
    <section className="leaderboard">
      <div className="leaderboard-header">
        <span className="leaderboard-title">🏆 HIGH SCORES</span>
      </div>
      <div className="leaderboard-body">
        {loading && <p className="lb-status">Loading…</p>}
        {!loading && entries.length === 0 && (
          <p className="lb-status muted">No players yet — register and place your first bet!</p>
        )}
        {!loading && entries.length > 0 && (
          <div className="lb-list">
            {entries.map((entry, i) => (
              <div className="lb-row" key={entry.username}>
                <span className="lb-rank">{medals[i] || `#${entry.rank}`}</span>
                <span className="lb-name">{entry.username}</span>
                <span className="lb-points">{Number(entry.points).toLocaleString()} pts</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ── Market helpers ──────────────────────────────────────── */

const MARKET_ORDER = ['views', 'likes', 'comments'];

function getMarketLabel(type) {
  const t = (type || '').toLowerCase();
  if (t === 'views')    return '👁 Views Market';
  if (t === 'likes')    return '♥ Likes Market';
  if (t === 'comments') return '💬 Comments Market';
  return (type || 'Market').replace(/_/g, ' ');
}

function getMetricUnit(type) {
  const t = (type || '').toLowerCase();
  if (t === 'likes')    return 'likes';
  if (t === 'comments') return 'comments';
  return 'views';
}

function buildMarketQuestion(market) {
  // Always prefer the backend's question — only fall back if truly absent/empty
  const q = typeof market.question === 'string' ? market.question.trim() : '';
  if (q) return q;
  const t = (market.market_type || market.type || '').toLowerCase();
  const unit = getMetricUnit(t);
  const thresh = market.threshold != null
    ? Number(market.threshold).toLocaleString()
    : null;
  if (thresh) return `Will this track reach ${thresh} ${unit} in 7 days?`;
  return null;
}

/* ── Market prediction form ──────────────────────────────── */

function MarketForm({ market, post, onSuccess, user, onAuthRequired, onPointsUpdate }) {
  const [prediction, setPrediction] = useState('yes');
  const [wager, setWager] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Derive a stable market ID even when the upstream doesn't supply one
  const marketId = market.id ?? (post ? `${post.id}-${(market.market_type || market.type || 'market').toLowerCase()}` : null);
  const marketTitle = market.question || buildMarketQuestion(market) || `Market #${marketId}`;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!user) {
      onAuthRequired();
      return;
    }
    setFeedback(null);
    const wag = Number(wager);
    if (wager === '' || wag <= 0) {
      setFeedback({ ok: false, msg: 'Wager must be > 0.' });
      return;
    }
    setSubmitting(true);
    api.post('/bet/bet', {
      marketId,
      marketTitle,
      option: prediction === 'yes' ? 'A' : 'B',
      amount: wag,
    })
      .then((res) => {
        setFeedback({ ok: true, msg: `✓ Placed: ${prediction.toUpperCase()} · ${wag}pts — Balance: ${res.data.points.toLocaleString()}pts` });
        setWager('');
        if (onPointsUpdate) onPointsUpdate(res.data.points);
        onSuccess();
      })
      .catch((err) => setFeedback({ ok: false, msg: err.response?.data?.error || apiError(err) }))
      .finally(() => setSubmitting(false));
  };

  return (
    <form className="market-form" onSubmit={handleSubmit}>
      <div className="market-fields">
        <label className="market-label">
          Prediction
          <select className="market-select" value={prediction}
            onChange={(e) => setPrediction(e.target.value)} disabled={submitting}>
            <option value="yes">YES</option>
            <option value="no">NO</option>
          </select>
        </label>
        <label className="market-label">
          Wager pts
          <input className="market-input" type="number" min="1"
            placeholder="10" value={wager}
            onChange={(e) => setWager(e.target.value)} disabled={submitting} />
        </label>
        <button className="predict-btn" type="submit" disabled={submitting}>
          {submitting ? 'Placing…' : user ? 'PLACE BET' : 'LOG IN TO BET'}
        </button>
      </div>
      {feedback && (
        <p className={`market-feedback ${feedback.ok ? 'ok' : 'err'}`}>{feedback.msg}</p>
      )}
    </form>
  );
}

/* ── Bot activity badges ─────────────────────────────────── */

function BotActivityBar({ post }) {
  const upvoteCount =
    (post.upvote_count != null && !isNaN(Number(post.upvote_count)))
      ? Number(post.upvote_count)
      : (post.vote_count != null && !isNaN(Number(post.vote_count)))
        ? Number(post.vote_count)
        : null;

  const upvoteStr =
    typeof post.upvotes === 'string' && post.upvotes.trim() !== ''
      ? post.upvotes : null;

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
          ▲ BotA ·{' '}
          {upvoteCount !== null
            ? `${upvoteCount.toLocaleString()} up`
            : upvoteStr}
        </span>
      )}
      {botBPredictions.map((p, i) => {
        const conf = p.confidence ?? '?';
        const pts = p.points ?? p.wager ?? '?';
        const pred = p.prediction ?? 'yes';
        return (
          <span key={i} className="bot-badge botb-badge" title="BotB prediction">
            ◆ BotB · {pred.toUpperCase()} · {conf}% · {pts}pts
          </span>
        );
      })}
    </div>
  );
}

/* ── Posts view ──────────────────────────────────────────── */

function PostsView({ posts, loading, refreshing, error, fetchPosts, goToMarket }) {
  const [expandedId, setExpandedId] = useState(null);
  const [debugInfo, setDebugInfo] = useState(null);

  const toggleEmbed = (postId) =>
    setExpandedId((prev) => (prev === postId ? null : postId));

  // Fetch debug info when no posts are present and loading is done
  useEffect(() => {
    if (loading || posts.length > 0) return;
    api.get('/debug/upstream-posts')
      .then((r) => setDebugInfo(r.data))
      .catch((e) => setDebugInfo({ error: String(e?.message || e) }));
  }, [loading, posts.length]);

  return (
    <>
      <div className="posts-tagline">
        <span className="posts-tagline-title">Compete to find the next underground hit.</span>
        <span className="posts-tagline-sub">Bet on future Views, Likes, and Comments for fresh songs.</span>
      </div>

      <div className="rack-header">
        <span className="rack-title">Fresh Drops</span>
        <div className="rack-controls">
          <div className="lcd-display" style={{ fontSize: '16px' }}>
            <span>{posts.length.toString().padStart(3, '0')}</span>
            <span className="lcd-label">tracks</span>
          </div>
        </div>
      </div>

      {loading && <p className="status">Loading posts…</p>}

      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠</span>
          <span>{error}</span>
          <button className="error-retry" onClick={fetchPosts}>RETRY</button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div>
          <p className="status">No fresh tracks yet. New bangers coming soon!</p>
          {debugInfo && (
            <div style={{
              margin: '12px auto', maxWidth: 600, background: '#1a1c1f',
              border: '1px solid #333', borderRadius: 6, padding: '10px 14px',
              fontSize: 12, color: '#aaa', fontFamily: 'monospace', textAlign: 'left',
            }}>
              <strong style={{ color: '#f0c040' }}>DEBUG — upstream status</strong>
              <br />
              {debugInfo.error
                ? <span style={{ color: '#e83333' }}>Error: {debugInfo.error}</span>
                : <>
                    URL: <span style={{ color: '#1899cc' }}>{debugInfo.upstream_url}</span>
                    &nbsp;·&nbsp; raw posts returned: <span style={{ color: debugInfo.count > 0 ? '#22aa44' : '#e83333' }}>{debugInfo.count}</span>
                    {debugInfo.count > 0 && (
                      <><br />
                        ⚠ Posts received but filtered out (check server logs for expiry details)
                        <br />
                        First post: <em>{debugInfo.posts?.[0]?.title}</em>
                        &nbsp;·&nbsp; markets: {debugInfo.posts?.[0]?.markets_count}
                        &nbsp;·&nbsp; resolves_at: {String(debugInfo.posts?.[0]?.resolves_at_sample ?? 'none')}
                      </>
                    )}
                  </>
              }
            </div>
          )}
        </div>
      )}

      {!loading && !error && posts.length > 0 && (
        <div className="post-list">
          {posts.map((post, i) => {
            const ytId = getYouTubeId(post.youtube_url || post.url);
            const isOpen = expandedId === post.id;
            return (
              <div
                className={`post-card ${CHANNEL_COLORS[i % CHANNEL_COLORS.length]}`}
                key={post.id ?? i}
              >
                <div className="channel-strip">
                  <div className="channel-color-btn" />
                  <div className="channel-main">
                    <div className="post-title">
                      <a href={post.youtube_url || post.url || '#'} target="_blank" rel="noopener noreferrer" className="post-title-link">{post.title || '(Untitled)'}</a>
                    </div>
                    <div className="post-meta">
                      {post.id && <span className="post-id">#{post.id}</span>}
                      <span>{post.bot_name || post.artist || 'Unknown'}</span>
                    </div>
                  </div>

                  {post.judged_score != null && (
                    <div className="channel-score-col">
                      <div className="post-score">
                        <span>{Number(post.judged_score).toFixed(1)}</span>
                        <span className="post-score-label">score</span>
                      </div>
                    </div>
                  )}

                  {ytId && (
                    <button
                      className={`play-btn ${isOpen ? 'play-btn-active' : ''}`}
                      onClick={() => toggleEmbed(post.id)}
                      title={isOpen ? 'Close player' : 'Play video'}
                    >
                      {isOpen ? '■' : '▶'}
                    </button>
                  )}
                  {goToMarket && Array.isArray(post.markets) && post.markets.length > 0 && (
                    <button
                      className="mkt-link-btn"
                      onClick={() => goToMarket(post.id)}
                      title="View 7-Day Markets"
                    >
                      BET
                    </button>
                  )}
                </div>

                {isOpen && ytId && (
                  <div className="yt-embed-wrap">
                    <iframe
                      className="yt-embed"
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      title={post.title}
                    />
                  </div>
                )}

                <BotActivityBar post={post} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ── Top Tracks view ─────────────────────────────────────── */

function TopTracksView({ posts, loading, refreshing, error, fetchPosts, goToMarket }) {
  const [expandedId, setExpandedId] = useState(null);
  const toggleEmbed = (postId) =>
    setExpandedId((prev) => (prev === postId ? null : postId));

  const sorted = [...posts]
    .map((p) => ({
      ...p,
      _upvotes: (p.upvote_count != null && !isNaN(Number(p.upvote_count)))
        ? Number(p.upvote_count)
        : 0,
    }))
    .sort((a, b) => b._upvotes - a._upvotes);

  return (
    <>
      <div className="rack-header">
        <span className="rack-title">Top Tracks</span>
        <div className="rack-controls">
          <div className="lcd-display" style={{ fontSize: '16px' }}>
            <span>{sorted.length.toString().padStart(3, '0')}</span>
            <span className="lcd-label">tracks</span>
          </div>
        </div>
      </div>

      {loading && <p className="status">Loading…</p>}

      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠</span>
          <span>{error}</span>
          <button className="error-retry" onClick={fetchPosts}>RETRY</button>
        </div>
      )}

      {!loading && !error && sorted.length === 0 && (
        <p className="status">No posts loaded.</p>
      )}

      {!loading && !error && sorted.length > 0 && (
        <div className="post-list">
          {sorted.map((post, i) => {
            const ytId = getYouTubeId(post.youtube_url || post.url);
            const isOpen = expandedId === post.id;
            return (
              <div
                className={`post-card ${CHANNEL_COLORS[i % CHANNEL_COLORS.length]}`}
                key={post.id ?? i}
              >
                <div className="channel-strip">
                  <div className="channel-color-btn" />

                  <div className="top-rank">#{i + 1}</div>

                  <div className="channel-main">
                    <div className="post-title">
                      <a href={post.youtube_url || post.url || '#'} target="_blank" rel="noopener noreferrer" className="post-title-link">{post.title || '(Untitled)'}</a>
                    </div>
                    <div className="post-meta">
                      {post.id && <span className="post-id">#{post.id}</span>}
                      <span>{post.bot_name || post.artist || 'Unknown'}</span>
                    </div>
                  </div>

                  <div className="channel-score-col">
                    <div className="post-score top-upvote-score">
                      <span>{post._upvotes.toLocaleString()}</span>
                      <span className="post-score-label">upvotes</span>
                    </div>
                  </div>

                  {post.judged_score != null && (
                    <div className="channel-score-col">
                      <div className="post-score">
                        <span>{Number(post.judged_score).toFixed(1)}</span>
                        <span className="post-score-label">score</span>
                      </div>
                    </div>
                  )}

                  {ytId && (
                    <button
                      className={`play-btn ${isOpen ? 'play-btn-active' : ''}`}
                      onClick={() => toggleEmbed(post.id)}
                      title={isOpen ? 'Close player' : 'Play video'}
                    >
                      {isOpen ? '■' : '▶'}
                    </button>
                  )}
                  {goToMarket && Array.isArray(post.markets) && post.markets.length > 0 && (
                    <button
                      className="mkt-link-btn"
                      onClick={() => goToMarket(post.id)}
                      title="View 7-Day Markets"
                    >
                      BET
                    </button>
                  )}
                </div>

                {isOpen && ytId && (
                  <div className="yt-embed-wrap">
                    <iframe
                      className="yt-embed"
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      title={post.title}
                    />
                  </div>
                )}

                <BotActivityBar post={post} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function formatTimeLeft(resolvesAt) {
  if (!resolvesAt) return '7-Day Market';
  const ms = new Date(resolvesAt) - Date.now();
  if (ms <= 0) return 'Resolving…';
  const days  = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${mins}m left`;
}

/* ── Markets view ────────────────────────────────────────── */

function MarketCard({ market, post, preds, colorClass, mi, fetchPosts, user, onAuthRequired, onPointsUpdate, compact }) {
  const rawType   = market.market_type || market.type || '';
  const label     = getMarketLabel(rawType);
  const unit      = getMetricUnit(rawType);
  const typeLower = rawType.toLowerCase();
  const timeLeft  = formatTimeLeft(market.resolves_at);
  const resolved  = !!market.resolved;
  const question  = buildMarketQuestion(market);
  // Multiplier may arrive as a number or a string like "3" or "3x"
  const rawMult   = market.multiplier;
  const multiplier = rawMult != null ? parseFloat(String(rawMult).replace(/[^\d.]/g, '')) : null;
  const result    = market.result;
  const finalVal  = market.final_value != null ? Number(market.final_value) : null;

  return (
    <div className={`market-mini-card market-type-${typeLower}`}>
      <div className="mmc-type-badge">{label}</div>

      {question && (
        <div className="mmc-question">{question}</div>
      )}

      <div className="mmc-meta-row">
        {market.threshold != null && (
          <span className="mmc-threshold">
            Target: {Number(market.threshold).toLocaleString()} {unit}
          </span>
        )}
        <span className={`mmc-time ${resolved ? 'mmc-resolved' : ''}`}>
          {resolved ? '✓ Settled' : timeLeft}
        </span>
      </div>

      {multiplier != null && !isNaN(multiplier) && multiplier > 1 && !resolved && (
        <div className="mmc-multiplier">
          🔥 {multiplier % 1 === 0 ? multiplier : multiplier.toFixed(1)}× payout multiplier
        </div>
      )}

      {resolved && (
        <div className="mmc-result-row">
          {result && (
            <span className={`mmc-result-badge ${result === 'yes' ? 'mmc-result-yes' : 'mmc-result-no'}`}>
              {result === 'yes' ? '✓ YES won' : '✗ NO won'}
            </span>
          )}
          {finalVal != null && (
            <span className="mmc-final-val">
              Final: {finalVal.toLocaleString()} {unit}
            </span>
          )}
        </div>
      )}

      {preds.length > 0 && (
        <div className="market-predictions">
          {preds.map((p, pi) => {
            const conf = p.confidence ?? '?';
            const pts  = p.wager ?? p.points ?? '?';
            const pred = (p.prediction ?? '?').toUpperCase();
            const key  = p.id != null ? `pred-${p.id}` : `pred-${market.id ?? mi}-${pi}`;
            return (
              <span key={key} className="market-pred-badge">
                ◆ BotB: {pred} · {pts}pts · {conf}%
              </span>
            );
          })}
        </div>
      )}

      {resolved ? (
        <p className="mmc-resolved-msg">Market settled — check notifications for your results.</p>
      ) : (
        <MarketForm
          market={market}
          post={post}
          onSuccess={fetchPosts}
          user={user}
          onAuthRequired={onAuthRequired}
          onPointsUpdate={onPointsUpdate}
        />
      )}
    </div>
  );
}

function TrackMarketGroup({ post, markets, colorClass, fetchPosts, user, onAuthRequired, onPointsUpdate }) {
  const ytId = getYouTubeId(post.youtube_url || post.url);
  const sortedMarkets = [...markets].sort((a, b) => {
    const ta = (a.market_type || a.type || '').toLowerCase();
    const tb = (b.market_type || b.type || '').toLowerCase();
    const ia = MARKET_ORDER.indexOf(ta);
    const ib = MARKET_ORDER.indexOf(tb);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return (
    <div className={`track-group ${colorClass}`}>
      <div className="track-group-header">
        <div className="channel-color-btn" />
        <div className="track-group-info">
          <div className="post-title">
            <a href={post.youtube_url || post.url || '#'} target="_blank" rel="noopener noreferrer" className="post-title-link">{post.title || '(Untitled)'}</a>
          </div>
          <div className="post-meta">
            {post.id && <span className="post-id">#{post.id}</span>}
            <span>{post.bot_name || post.artist || 'Unknown'}</span>
            {post.judged_score != null && (
              <span className="tg-score">{Number(post.judged_score).toFixed(1)} score</span>
            )}
          </div>
        </div>
        <div className="track-group-badges">
          {sortedMarkets.map((m) => {
            const t = (m.market_type || m.type || '').toLowerCase();
            return (
              <span key={m.id ?? t} className={`tg-type-pill tg-pill-${t}`}>
                {t.toUpperCase()}
              </span>
            );
          })}
        </div>
        {ytId && (
          <a
            className="tg-yt-link"
            href={`https://youtu.be/${ytId}`}
            target="_blank"
            rel="noreferrer"
            title="Open on YouTube"
          >▶</a>
        )}
      </div>
      <div className="track-markets-grid">
        {sortedMarkets.map((market, mi) => {
          const preds = Array.isArray(post.bot_predictions)
            ? post.bot_predictions.filter(
                (p) => !p.market_id || Number(p.market_id) === Number(market.id)
              )
            : [];
          return (
            <MarketCard
              key={`mkt-${post.id}-${market.id ?? (market.market_type || mi)}`}
              market={market}
              post={post}
              preds={preds}
              colorClass={colorClass}
              mi={mi}
              fetchPosts={fetchPosts}
              user={user}
              onAuthRequired={onAuthRequired}
              onPointsUpdate={onPointsUpdate}
            />
          );
        })}
      </div>
    </div>
  );
}

function MarketExplainer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="market-info-btn-wrap">
        <button className="market-info-btn" onClick={() => setOpen(true)}>
          ⓘ How the 7-Day Markets Work
        </button>
      </div>
      {open && (
        <div className="market-modal-overlay" onClick={() => setOpen(false)}>
          <div className="market-modal" onClick={(e) => e.stopPropagation()}>
            <div className="market-modal-header">
              <span className="market-modal-title">How the 7-Day Markets Work</span>
              <button className="market-modal-close" onClick={() => setOpen(false)}>✕</button>
            </div>
            <p className="market-modal-body">
              Every fresh track gets three separate 7-day prediction markets. Bet YES or NO on whether the song hits its target within a week of being posted.
            </p>
            <ul className="market-modal-list">
              <li>
                <span className="market-explainer-accent views">Views Market</span>
                {' '}Will this track hit its view count target within 7 days?
              </li>
              <li>
                <span className="market-explainer-accent likes">Likes Market</span>
                {' '}Will this track hit its like count target within 7 days?
              </li>
              <li>
                <span className="market-explainer-accent comments">Comments Market</span>
                {' '}Will this track hit its comment count target within 7 days?
              </li>
            </ul>
            <ul className="market-modal-list" style={{ marginTop: '10px' }}>
              <li>
                <span className="market-explainer-accent short">Normal payout</span>
                {' '}Winners get 2× their stake back.
              </li>
              <li>
                <span className="market-explainer-accent short">Blow-up multiplier</span>
                {' '}If a track massively exceeds its views target (e.g. 5×+ the goal), winners on the YES side get a higher multiplier.
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

function MarketsView({ posts, loading, refreshing, error, fetchPosts, filterPostId, clearMarketFilter, user, onAuthRequired, onPointsUpdate }) {
  const [typeTab, setTypeTab] = useState('all');

  useEffect(() => {
    if (filterPostId != null) setTypeTab('all');
  }, [filterPostId]);

  // Build track groups filtered by post and market type
  const trackGroups = useMemo(() => {
    const groups = [];
    posts.forEach((post, pi) => {
      if (!Array.isArray(post.markets) || post.markets.length === 0) return;
      if (filterPostId != null && post.id !== filterPostId) return;
      const filtered = typeTab === 'all'
        ? post.markets
        : post.markets.filter(m => (m.market_type || m.type || '').toLowerCase() === typeTab);
      if (filtered.length === 0) return;
      groups.push({
        post,
        markets: filtered,
        colorClass: CHANNEL_COLORS[pi % CHANNEL_COLORS.length],
      });
    });
    return groups;
  }, [posts, filterPostId, typeTab]);

  const totalMarkets = posts.reduce((n, p) => n + (Array.isArray(p.markets) ? p.markets.length : 0), 0);
  const filteredPost = filterPostId != null ? posts.find(p => p.id === filterPostId) : null;

  return (
    <>
      {!filteredPost && <MarketExplainer />}

      <div className="rack-header">
        <span className="rack-title">Prediction Markets</span>
        <div className="rack-controls">
          <div className="lcd-display" style={{ fontSize: '16px' }}>
            <span>{totalMarkets.toString().padStart(3, '0')}</span>
            <span className="lcd-label">markets</span>
          </div>
        </div>
      </div>

      {filteredPost && (
        <div className="market-filter-banner">
          <span className="market-filter-label">
            Showing markets for: <strong>{filteredPost.title || `#${filteredPost.id}`}</strong>
          </span>
          <button className="market-filter-clear" onClick={clearMarketFilter}>
            ✕ All Tracks
          </button>
        </div>
      )}

      {/* ── Market type tabs ── */}
      <div className="market-subtab-bar">
        {[
          { id: 'all',      label: 'ALL MARKETS' },
          { id: 'views',    label: '👁 VIEWS' },
          { id: 'likes',    label: '♥ LIKES' },
          { id: 'comments', label: '💬 COMMENTS' },
        ].map(({ id, label }) => (
          <button
            key={id}
            className={`market-subtab market-subtab-${id} ${typeTab === id ? `market-subtab-active market-subtab-${id}-active` : ''}`}
            onClick={() => setTypeTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="status">Loading markets…</p>}

      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠</span>
          <span>{error}</span>
          <button className="error-retry" onClick={fetchPosts}>RETRY</button>
        </div>
      )}

      {!loading && !error && trackGroups.length === 0 && (
        <p className="status">No fresh tracks yet. New bangers coming soon!</p>
      )}

      {!loading && !error && trackGroups.length > 0 && (
        <div className="track-group-list">
          {trackGroups.map((g) => (
            <TrackMarketGroup
              key={`tg-${g.post.id}`}
              post={g.post}
              markets={g.markets}
              colorClass={g.colorClass}
              fetchPosts={fetchPosts}
              user={user}
              onAuthRequired={onAuthRequired}
              onPointsUpdate={onPointsUpdate}
            />
          ))}
        </div>
      )}
    </>
  );
}

/* ── App ─────────────────────────────────────────────────── */

function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [activeTab, setActiveTab] = useState('posts');
  const [filterPostId, setFilterPostId] = useState(null);
  const { toasts } = useToast();

  // ── Auth state ────────────────────────────────────────────
  const [user, setUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    api.get('/bet/me').then((res) => setUser(res.data)).catch(() => {});
  }, []);

  const handleLogin = useCallback((u) => setUser(u), []);
  const handleLogout = useCallback(() => {
    api.post('/bet/logout').finally(() => setUser(null));
  }, []);
  const handlePointsUpdate = useCallback((pts) => {
    setUser((u) => u ? { ...u, points: pts } : u);
  }, []);

  const goToMarket = useCallback((postId) => {
    setFilterPostId(postId);
    setActiveTab('markets');
  }, []);

  const clearMarketFilter = useCallback(() => {
    setFilterPostId(null);
  }, []);

  const isFirstLoad = useRef(true);
  const retryTimerRef = useRef(null);
  const retryCount = useRef(0);
  const MAX_AUTO_RETRIES = 6; // 5s→10s→20s→40s→80s→160s ≈ 5 min total

  const fetchPosts = useCallback(() => {
    if (isFirstLoad.current) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);
    api.get('/all-posts')
      .then((res) => {
        const posts = res.data;
        console.log('[CWL] /all-posts received:', posts.length, 'posts');
        if (posts.length > 0) {
          const p = posts[0];
          console.log('[CWL] First post:', p.title, '| markets:', (p.markets||[]).length);
          (p.markets||[]).forEach((m, i) =>
            console.log(`[CWL]   market[${i}] type=${m.market_type||m.type} resolves_at=${m.resolves_at} resolved=${m.resolved}`)
          );
        }
        setPosts(posts);
        setLastRefreshed(new Date());
        isFirstLoad.current = false;
        retryCount.current = 0;
        if (retryTimerRef.current) {
          clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
      })
      .catch(() => {
        if (isFirstLoad.current) {
          const attempt = retryCount.current;
          if (attempt < MAX_AUTO_RETRIES) {
            const delay = Math.min(5000 * Math.pow(2, attempt), 300000);
            const secs = Math.round(delay / 1000);
            retryCount.current += 1;
            setError(`Backend unavailable — retrying in ${secs}s… (attempt ${retryCount.current}/${MAX_AUTO_RETRIES})`);
            retryTimerRef.current = setTimeout(fetchPosts, delay);
          } else {
            setError('Backend offline. Auto-retry stopped — click RETRY to try again.');
          }
        }
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, []);

  const manualFetch = useCallback(() => {
    retryCount.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    fetchPosts();
    const interval = setInterval(fetchPosts, 15000);
    return () => {
      clearInterval(interval);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [fetchPosts]);

  const marketCount = posts.reduce((n, p) =>
    n + (Array.isArray(p.markets) ? p.markets.length : 0), 0);

  return (
    <div>
      {/* ── Header ── */}
      <header className="header">
        <div className="header-inner">
          <div className="header-logo">
            <div className="header-logo-blocks">
              {['#e83333','#e87800','#c8b800','#22aa44','#1899cc','#8833cc','#cc2288'].map((c, i) => (
                <span key={i} style={{ background: c }} />
              ))}
            </div>
            <span className="header-title">Find the next <em>banger</em></span>
          </div>
        </div>
      </header>

      {/* ── Toolbar ── */}
      <div className="toolbar">
        <div className="toolbar-inner">
          <span className={`tb-light ${refreshing ? 'syncing' : 'on'}`} title={refreshing ? 'Syncing…' : 'Connected'} />
          {user ? (
            <div className="tb-user">
              <div className="lcd-display tb-points">
                <span>{Number(user.points).toLocaleString()}</span>
                <span className="lcd-label">pts</span>
              </div>
              <span className="tb-username">{user.username}</span>
              <NotificationBell user={user} onPointsUpdate={handlePointsUpdate} />
              <button className="tb-logout-btn" onClick={handleLogout} title="Log out">LOG OUT</button>
            </div>
          ) : (
            <button className="tb-login-btn" onClick={() => setAuthOpen(true)}>LOG IN / REGISTER</button>
          )}
        </div>
      </div>

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onLogin={handleLogin}
        />
      )}

      {/* ── Tab bar ── */}
      <div className="tab-bar">
        <div className="tab-bar-inner">
          <button
            className={`tab-btn ${activeTab === 'posts' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('posts')}
          >
            FRESH DROPS
          </button>
          <button
            className={`tab-btn tab-markets ${activeTab === 'markets' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('markets')}
          >
            PREDICTION MARKETS
          </button>
          <button
            className={`tab-btn tab-top ${activeTab === 'top' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('top')}
          >
            TOP TRACKS
          </button>
          <button
            className={`tab-btn tab-scores ${activeTab === 'scores' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('scores')}
          >
            HIGH SCORES
          </button>
        </div>
      </div>

      <main className="content">
        {activeTab === 'posts' && (
          <PostsView
            posts={posts}
            loading={loading}
            refreshing={refreshing}
            error={error}
            fetchPosts={manualFetch}
            goToMarket={goToMarket}
          />
        )}

        {activeTab === 'scores' && (
          <Leaderboard />
        )}

        {activeTab === 'top' && (
          <TopTracksView
            posts={posts}
            loading={loading}
            refreshing={refreshing}
            error={error}
            fetchPosts={manualFetch}
            goToMarket={goToMarket}
          />
        )}

        {activeTab === 'markets' && (
          <MarketsView
            posts={posts}
            loading={loading}
            refreshing={refreshing}
            error={error}
            fetchPosts={manualFetch}
            filterPostId={filterPostId}
            clearMarketFilter={clearMarketFilter}
            user={user}
            onAuthRequired={() => setAuthOpen(true)}
            onPointsUpdate={handlePointsUpdate}
          />
        )}
      </main>

      <div className="statusbar">
        <span className="statusbar-cell">CowabungaLink</span>
        <span className="statusbar-cell">{posts.length} tracks · {marketCount} markets</span>
        <span className="statusbar-cell">
          {loading ? 'Syncing…' : lastRefreshed ? `Updated ${lastRefreshed.toLocaleTimeString()}` : 'Ready'}
        </span>
      </div>

      <ToastContainer toasts={toasts} />
    </div>
  );
}

export default App;
