import React, { useState } from 'react';
import mycfoLogo from '../assets/ChatGPT Image May 13, 2026, 10_06_31 AM.png';

export const LockScreen = ({ username, onUnlock }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;

    setLoading(true);
    setError('');

    try {
      if (window.api) {
        const res = await window.api.unlock({ password });
        if (res.success) {
          onUnlock();
        } else {
          setError(res.error || 'Incorrect password. Try again.');
        }
      } else {
        setError('Incorrect password. Try again.');
      }
    } catch (err) {
      setError('Unlock failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(244, 246, 245, 0.85)',
        backdropFilter: 'blur(20px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        className="glass-card"
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '40px',
          borderRadius: '16px',
          border: '1px solid rgba(186, 201, 194, 0.4)',
          background: '#ffffff',
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.08)',
          textAlign: 'center',
        }}
      >
        <img
          src={mycfoLogo}
          alt="MyCFO logo"
          style={{ height: '48px', marginBottom: '32px' }}
        />

        <h2 style={{ fontSize: '24px', fontWeight: 600, color: '#181C1A', margin: '0 0 8px' }}>
          Session Locked
        </h2>
        <p style={{ fontSize: '14px', color: '#5f6c65', margin: '0 0 24px' }}>
          Logged in as <strong style={{ color: '#181C1A' }}>{username}</strong>
        </p>

        <form onSubmit={handleSubmit} style={{ textAlign: 'left' }}>
          <div className="form-field" style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5f6c65', marginBottom: '8px' }}>
              Re-enter your password to continue
            </label>
            <div className="password-wrap" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Access Key"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                style={{
                  width: '100%',
                  padding: '12px 44px 12px 14px',
                  borderRadius: '8px',
                  border: '1px solid rgba(111, 121, 115, 0.28)',
                  background: '#fcfdfc',
                  color: '#181c1a',
                  fontSize: '14px',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                className="password-eye"
                onClick={() => setShowPassword((s) => !s)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'none',
                  border: 'none',
                  color: '#0a422d',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && (
            <div
              className="alert error"
              style={{
                background: 'rgba(186, 26, 26, 0.05)',
                border: '1px solid rgba(186, 26, 26, 0.2)',
                color: '#ba1a1a',
                padding: '10px 14px',
                borderRadius: '6px',
                fontSize: '13px',
                marginBottom: '20px',
              }}
            >
              {error}
            </div>
          )}

          <button
            className="cta"
            type="submit"
            disabled={loading || !password}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '8px',
              border: 'none',
              background: '#0a422d',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 0.2s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#062d1e')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#0a422d')}
          >
            {loading ? 'Unlocking...' : 'Unlock Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
};
