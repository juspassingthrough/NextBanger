import { useState, useEffect } from 'react';
import './App.css';
import api from './api';

function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get('/bot-posts')
      .then((res) => {
        setPosts(res.data);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load posts');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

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
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
