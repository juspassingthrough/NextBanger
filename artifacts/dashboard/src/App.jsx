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

/* ── Leaderboard ─────────────────────────────────────────── */

function Leaderboard({ posts }) {
  const entries = useMemo(() => {
    const totals = {};

    (posts || []).forEach((post) => {
      // BotA score: sum of all upvote_count values
      const upvotes = Number(post.upvote_count) || 0;
      if (upvotes > 0) {
        totals['BotA'] = (totals['BotA'] || 0) + upvotes;
      }

      // Other bots: sum wagers from bot_predictions, keyed by bot name
      if (Array.isArray(post.bot_predictions)) {
        post.bot_predictions.forEach((p) => {
          const botName = p.bot_name || p.bot || (p.bot_id ? `Bot${p.bot_id}` : null);
          if (!botName) return;
          const wager = Number(p.wager) || 0;
          totals[botName] = (totals[botName] || 0) + wager;
        });
      }
    });

    return Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [posts]);

  const ready = posts && posts.length > 0;

  return (
    <section className="leaderboard">
      <div className="leaderboard-header">
        <span className="leaderboard-title">🏆 HIGH SCORES</span>
      </div>
      <div className="leaderboard-body">
        {!ready && <p className="lb-status">Loading…</p>}
        {ready && entries.length === 0 && (
          <p className="lb-status muted">No entries yet.</p>
        )}
        {ready && entries.length > 0 && (
          <div className="lb-list">
            {entries.map(([bot, points], i) => (
              <div className="lb-row" key={bot}>
                <span className="lb-rank">#{i + 1}</span>
                <span className="lb-name">{bot}</span>
                <span className="lb-points">{points.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ── Market prediction form ──────────────────────────────── */

function MarketForm({ market, onSuccess }) {
  const [prediction, setPrediction] = useState('yes');
  const [wager, setWager] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setFeedback(null);
    const wag = Number(wager);
    if (wager === '' || wag <= 0) {
      setFeedback({ ok: false, msg: 'Wager must be > 0.' });
      return;
    }
    setSubmitting(true);
    api.post('/make-prediction', { market_id: market.id, prediction, wager: wag })
      .then(() => {
        setFeedback({ ok: true, msg: `Placed: ${prediction.toUpperCase()} · ${wag}pts` });
        setWager('');
        onSuccess();
      })
      .catch((err) => setFeedback({ ok: false, msg: apiError(err) }))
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
          {submitting ? 'Placing…' : 'PLACE BET'}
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

  const toggleEmbed = (postId) =>
    setExpandedId((prev) => (prev === postId ? null : postId));

  return (
    <>
      <div className="posts-tagline">
        <span className="posts-tagline-title">Compete to find the next underground hit.</span>
        <span className="posts-tagline-sub">We discover fresh rap, hip-hop, indie, and electronic tracks.</span>
      </div>

      <div className="rack-header">
        <span className="rack-title">Bot Posts</span>
        <div className="rack-controls">
          <div className="lcd-display" style={{ fontSize: '16px' }}>
            <span>{posts.length.toString().padStart(3, '0')}</span>
            <span className="lcd-label">tracks</span>
          </div>
          <button className="refresh-now-btn" onClick={fetchPosts} disabled={loading || refreshing}>
            {refreshing ? '↻ Syncing…' : '▶ REFRESH'}
          </button>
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
        <p className="status">No posts loaded.</p>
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
                    <div className="post-title">{post.title || '(Untitled)'}</div>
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
                  {goToMarket && Array.isArray(post.markets) && post.markets.some(m => {
                    const t = (m.market_type || m.type || '').toLowerCase();
                    return !t.includes('cold start');
                  }) && (
                    <button
                      className="mkt-link-btn"
                      onClick={() => goToMarket(post.id)}
                      title="View prediction market"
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
          <button className="refresh-now-btn" onClick={fetchPosts} disabled={loading || refreshing}>
            {refreshing ? '↻ Syncing…' : '▶ REFRESH'}
          </button>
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
                    <div className="post-title">{post.title || '(Untitled)'}</div>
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
                  {goToMarket && Array.isArray(post.markets) && post.markets.some(m => {
                    const t = (m.market_type || m.type || '').toLowerCase();
                    return !t.includes('cold start');
                  }) && (
                    <button
                      className="mkt-link-btn"
                      onClick={() => goToMarket(post.id)}
                      title="View prediction market"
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

/* ── Markets view ────────────────────────────────────────── */

function MarketCard({ market, post, preds, colorClass, mi, fetchPosts }) {
  const marketType = market.market_type || market.type;
  return (
    <div
      className={`post-card ${colorClass}`}
      key={`mkt-${post.id}-${market.id ?? mi}`}
    >
      <div className="market-card-header">
        <div className="channel-color-btn" />
        <div className="market-card-body">
          <div className="market-question-lg">{market.question}</div>
          <div className="market-card-meta">
            <span className="post-id">#{post.id}</span>
            <span className="market-card-track">
              {(post.youtube_url || post.url)
                ? <a href={post.youtube_url || post.url} target="_blank" rel="noreferrer">
                    ▶ {post.title || '(Untitled)'}
                  </a>
                : (post.title || '(Untitled)')}
            </span>
          </div>
        </div>
        <div className="market-card-tags">
          {marketType && (
            <span className="market-type">{marketType.toUpperCase()}</span>
          )}
          {market.threshold != null && (
            <span className="market-threshold">
              {Number(market.threshold).toLocaleString()} views
            </span>
          )}
        </div>
      </div>

      {preds.length > 0 && (
        <div className="market-predictions" style={{ padding: '6px 15px' }}>
          {preds.map((p, pi) => {
            const conf = p.confidence ?? '?';
            const pts = p.wager ?? p.points ?? '?';
            const pred = (p.prediction ?? '?').toUpperCase();
            const key = p.id != null ? `pred-${p.id}` : `pred-${market.id ?? mi}-${pi}`;
            return (
              <span key={key} className="market-pred-badge">
                ◆ BotB: {pred} · {pts}pts · {conf}%
              </span>
            );
          })}
        </div>
      )}

      <MarketForm market={market} onSuccess={fetchPosts} />
    </div>
  );
}

function MarketExplainer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="market-info-btn-wrap">
        <button className="market-info-btn" onClick={() => setOpen(true)}>
          ⓘ How the Markets Work
        </button>
      </div>
      {open && (
        <div className="market-modal-overlay" onClick={() => setOpen(false)}>
          <div className="market-modal" onClick={(e) => e.stopPropagation()}>
            <div className="market-modal-header">
              <span className="market-modal-title">How the Markets Work</span>
              <button className="market-modal-close" onClick={() => setOpen(false)}>✕</button>
            </div>
            <p className="market-modal-body">
              Place yes/no predictions on songs' Short-Term momentum and Cold Start Classic potential.
            </p>
            <ul className="market-modal-list">
              <li>
                <span className="market-explainer-accent short">Short term markets</span>
                {' '}Bet points on songs posted on YouTube less than 30 days ago.
              </li>
              <li>
                <span className="market-explainer-accent long">Cold start classics</span>
                {' '}Bet points on songs posted on YouTube between 30–120 days ago with low views.
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

function MarketsView({ posts, loading, refreshing, error, fetchPosts, filterPostId, clearMarketFilter }) {
  const [marketTab, setMarketTab] = useState('short');

  useEffect(() => {
    if (filterPostId != null) setMarketTab('short');
  }, [filterPostId]);

  const shortTerm = [];
  const longTerm = [];

  posts.forEach((post, pi) => {
    if (!Array.isArray(post.markets)) return;
    if (filterPostId != null && post.id !== filterPostId) return;
    post.markets.forEach((market, mi) => {
      const preds = Array.isArray(post.bot_predictions)
        ? post.bot_predictions.filter(
            (p) => !p.market_id || Number(p.market_id) === Number(market.id)
          )
        : [];
      const entry = { market, post, preds, colorClass: CHANNEL_COLORS[pi % CHANNEL_COLORS.length], mi };
      const type = (market.market_type || market.type || '').toLowerCase();
      if (type.includes('cold start')) {
        longTerm.push(entry);
      } else {
        shortTerm.push(entry);
      }
    });
  });

  const marketCount = shortTerm.length + longTerm.length;
  const visible = marketTab === 'short' ? shortTerm : longTerm;

  const filteredPost = filterPostId != null ? posts.find(p => p.id === filterPostId) : null;

  return (
    <>
      <div className="rack-header">
        <span className="rack-title">Prediction Markets</span>
        <div className="rack-controls">
          <div className="lcd-display" style={{ fontSize: '16px' }}>
            <span>{marketCount.toString().padStart(3, '0')}</span>
            <span className="lcd-label">markets</span>
          </div>
          <button className="refresh-now-btn" onClick={fetchPosts} disabled={loading || refreshing}>
            {refreshing ? '↻ Syncing…' : '▶ REFRESH'}
          </button>
        </div>
      </div>

      {/* ── How it works ── */}
      {!filteredPost && <MarketExplainer />}

      {/* ── Filter banner ── */}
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

      {/* ── Market sub-tabs ── */}
      <div className="market-subtab-bar">
        <button
          className={`market-subtab ${marketTab === 'short' ? 'market-subtab-active' : ''}`}
          onClick={() => setMarketTab('short')}
        >
          SHORT TERM
          <span className="market-subtab-count">{shortTerm.length}</span>
        </button>
        <button
          className={`market-subtab market-subtab-long ${marketTab === 'long' ? 'market-subtab-active market-subtab-long-active' : ''}`}
          onClick={() => setMarketTab('long')}
        >
          COLD START CLASSIC
          <span className="market-subtab-count">{longTerm.length}</span>
        </button>
      </div>

      {loading && <p className="status">Loading markets…</p>}

      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠</span>
          <span>{error}</span>
          <button className="error-retry" onClick={fetchPosts}>RETRY</button>
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <p className="status">No markets in this category.</p>
      )}

      {!loading && !error && visible.length > 0 && (
        <div className="post-list">
          {visible.map((entry) => (
            <MarketCard
              key={`mkt-${entry.post.id}-${entry.market.id ?? entry.mi}`}
              {...entry}
              fetchPosts={fetchPosts}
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
  const [loading, setLoading] = useState(true);   // true only on first load
  const [refreshing, setRefreshing] = useState(false); // silent background poll
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [activeTab, setActiveTab] = useState('posts');
  const [filterPostId, setFilterPostId] = useState(null);
  const { toasts } = useToast();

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
        setPosts(res.data);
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
          <span className="tb-timestamp">
            {lastRefreshed ? lastRefreshed.toLocaleTimeString() : '—'}
          </span>
          <div className="tb-sep" />
          <div className="lcd-display">
            <span>{posts.length.toString().padStart(3, '0')}</span>
            <span className="lcd-label">tracks</span>
          </div>
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div className="tab-bar">
        <div className="tab-bar-inner">
          <button
            className={`tab-btn ${activeTab === 'posts' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('posts')}
          >
            BOT POSTS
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
          <Leaderboard posts={posts} />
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
