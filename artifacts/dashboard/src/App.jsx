import { useState, useEffect, useCallback } from 'react';
import './App.css';
import api from './api';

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

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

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
        {loading && <p className="status">Loading posts...</p>}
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
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
