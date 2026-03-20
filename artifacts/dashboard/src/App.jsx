import { useState, useEffect } from 'react';
import './App.css';
import api from './api';

function App() {
  const [apiStatus, setApiStatus] = useState('loading');
  const [apiMessage, setApiMessage] = useState('Connecting...');

  useEffect(() => {
    api.get('/healthz')
      .then((res) => {
        setApiStatus('connected');
        setApiMessage(`API responded: ${JSON.stringify(res.data)}`);
      })
      .catch((err) => {
        setApiStatus('error');
        setApiMessage(err.message || 'Could not reach the API');
      });
  }, []);

  return (
    <div className="app">
      <header className="header">
        <span className="header-logo">Dashboard</span>
        <span className="header-subtitle">Vite + React</span>
      </header>

      <main className="main">
        <div className="welcome-banner">
          <h1>Hello, World!</h1>
          <p>Your dashboard is up and running. Start editing App.jsx to build your app.</p>
        </div>

        <div className="status-card">
          <div className={`status-indicator ${apiStatus}`} />
          <div className="status-text">
            {apiStatus === 'loading' && 'Checking API connection...'}
            {apiStatus === 'connected' && 'API connected'}
            {apiStatus === 'error' && 'API unreachable'}
            <small>{apiMessage}</small>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="label">Users</div>
            <div className="value">1,284</div>
            <div className="change">+12% this week</div>
          </div>
          <div className="stat-card">
            <div className="label">Requests</div>
            <div className="value">48.3k</div>
            <div className="change">+5% this week</div>
          </div>
          <div className="stat-card">
            <div className="label">Uptime</div>
            <div className="value">99.9%</div>
            <div className="change">Last 30 days</div>
          </div>
          <div className="stat-card">
            <div className="label">Avg. Response</div>
            <div className="value">142ms</div>
            <div className="change">-8ms vs last week</div>
          </div>
        </div>

        <div className="info-section">
          <h2>Getting Started</h2>
          <p style={{ fontSize: 14, color: '#4a4a6a', lineHeight: '1.7' }}>
            Edit <code>src/App.jsx</code> to build your dashboard.
            API calls are centralised in <code>src/api.js</code> which points to{' '}
            <code>http://24.144.81.106:3000/api</code>.
          </p>
        </div>
      </main>
    </div>
  );
}

export default App;
