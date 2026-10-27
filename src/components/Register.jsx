import React, { useState, useEffect } from 'react';
import mycfoLogo from '../assets/ChatGPT Image May 13, 2026, 10_06_31 AM.png';
import LottieWrapper from './LottieWrapper';
import { DB } from '../utils/db';
import { authenticateAndRestoreWithGoogle } from '../utils/googleDriveSync';
import MigrationRestoreModal from './MigrationRestoreModal';
import './auth.css';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" style={{ flexShrink: 0 }} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
    />
  </svg>
);

export const RegisterScreen = ({ onNavigateToLogin, onAuthenticated, theme = { text: '#181C1A' } }) => {
  const [entered, setEntered] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleProgress, setGoogleProgress] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);

  const [systemInfo, setSystemInfo] = useState({
    networkText: 'CHECKING',
    latencyText: '--',
    hostText: '--',
    uptimeText: '--',
    memoryText: '--',
  });

  const formatUptime = (seconds) => {
    const s = Number(seconds || 0);
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    return `${hours}h ${mins}m`;
  };

  useEffect(() => {
    const t = setTimeout(() => setEntered(true), 70);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let alive = true;

    const updateSystemInfo = async () => {
      const started = performance.now();

      try {
        const api = window.api || window.electronAPI;
        if (api && api.getSystemInfo) {
          const data = await api.getSystemInfo();
          const latency = Math.max(1, Math.round(performance.now() - started));
          const usedPct = data.totalMemBytes
            ? Math.round(((data.totalMemBytes - data.freeMemBytes) / data.totalMemBytes) * 100)
            : null;

          if (!alive) return;
          setSystemInfo({
            networkText: data.connected ? 'ONLINE' : 'OFFLINE',
            latencyText: `${latency} ms`,
            hostText: `${data.hostname} · ${String(data.platform).toUpperCase()} · ${data.cpuCount} CPU`,
            uptimeText: formatUptime(data.uptimeSec),
            memoryText: usedPct === null ? '--' : `${usedPct}% used`,
          });
          return;
        }

        const latency = Math.max(1, Math.round(performance.now() - started));
        if (!alive) return;
        setSystemInfo({
          networkText: navigator.onLine ? 'ONLINE' : 'OFFLINE',
          latencyText: `${latency} ms`,
          hostText: 'BROWSER MODE',
          uptimeText: '--',
          memoryText: '--',
        });
      } catch {
        if (!alive) return;
        setSystemInfo({
          networkText: 'UNAVAILABLE',
          latencyText: '--',
          hostText: 'SYSTEM API ERROR',
          uptimeText: '--',
          memoryText: '--',
        });
      }
    };

    updateSystemInfo();
    const id = setInterval(updateSystemInfo, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const handleUsernameChange = (val) => {
    setUsername(val);
    if (val.trim().length < 3) {
      setUsernameError('Username must be at least 3 characters.');
    } else {
      setUsernameError('');
    }
  };

  const handlePasswordChange = (val) => {
    setPassword(val);
    if (val.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
    } else {
      setPasswordError('');
    }
    if (confirmPassword && val !== confirmPassword) {
      setConfirmError('Passwords do not match.');
    } else {
      setConfirmError('');
    }
  };

  const handleConfirmChange = (val) => {
    setConfirmPassword(val);
    if (val !== password) {
      setConfirmError('Passwords do not match.');
    } else {
      setConfirmError('');
    }
  };

  const isValid =
    username.trim().length >= 3 &&
    password.length >= 6 &&
    confirmPassword === password &&
    !usernameError &&
    !passwordError &&
    !confirmError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValid) return;

    setLoading(true);
    setFormError('');
    setFormSuccess('');

    try {
      const cleanU = username.trim();
      const api = window.api || window.electronAPI;
      if (api && api.register) {
        const res = await api.register({ username: cleanU, password });
        if (res && res.success) {
          setFormSuccess('Account created! Entering Family Office profile...');
          const loginRes = await api.login({ username: cleanU, password });
          if (loginRes && loginRes.success) {
            setTimeout(() => {
              if (onAuthenticated) {
                onAuthenticated(loginRes.username || cleanU, 'owners', true);
              } else {
                onNavigateToLogin();
              }
            }, 600);
          } else {
            onNavigateToLogin();
          }
        } else {
          setFormError(res?.error || 'Registration failed');
        }
      } else {
        const res = await DB.registerWebUser({ username: cleanU, password });
        if (res && res.success) {
          setFormSuccess('Account created! Entering Family Office profile...');
          const loginRes = await DB.loginWebUser({ username: cleanU, password });
          if (loginRes && loginRes.success) {
            setTimeout(() => {
              if (onAuthenticated) {
                onAuthenticated(loginRes.username || cleanU, 'owners', true);
              } else {
                onNavigateToLogin();
              }
            }, 600);
          } else {
            onNavigateToLogin();
          }
        } else {
          setFormError(res?.error || 'Registration failed');
        }
      }
    } catch (err) {
      setFormError('Registration failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setFormError('');
    setFormSuccess('');
    setGoogleLoading(true);
    setGoogleProgress('Connecting with Google...');

    try {
      const result = await authenticateAndRestoreWithGoogle({
        isSignUp: true,
        onProgress: (msg) => setGoogleProgress(msg)
      });

      if (result && result.success) {
        if (result.autoRestored) {
          setFormSuccess(`Welcome back! Automatically restored ${result.restoredCount} records from Google Drive. Entering workspace...`);
        } else {
          setFormSuccess(`Signed in as ${result.userProfile?.email || result.username}! Entering Family Office profile...`);
        }

        setTimeout(() => {
          if (onAuthenticated) {
            onAuthenticated(result.username, result.autoRestored ? 'dashboard' : 'owners', result.isNewSignup);
          } else if (onNavigateToLogin) {
            onNavigateToLogin();
          }
        }, 500);
      }
    } catch (err) {
      console.error('Google Sign-up error:', err);
      setFormError(err.message || 'Google sign-up failed');
    } finally {
      setGoogleLoading(false);
      setGoogleProgress('');
    }
  };

  return (
    <div className="auth-shell" style={{ color: theme.text }}>
      <section className="auth-left">
        <svg className="auth-svg-bg" viewBox="0 0 1200 800" aria-hidden="true">
          <path d="M0,500 C240,380 420,620 680,520 C850,455 960,360 1200,430" />
          <path d="M0,610 C280,520 430,760 740,650 C940,580 1050,500 1200,560" />
        </svg>

        <div className="node-wrap">
          <div className="node-circle">
            <LottieWrapper
              path="https://assets10.lottiefiles.com/packages/lf20_tll0j4bb.json"
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>

        <div className="headline">
          <h2>Preserve what you build.</h2>
          <p>Create a secure, private per-user database workspace for your family office portfolio.</p>
        </div>

        <div className="bottom-bar">
          <div className="col">
            <div className="label">Network Status</div>
            <div className="value">{systemInfo.networkText}</div>
          </div>
          <div className="col split">
            <div className="label">Latency</div>
            <div className="value">{systemInfo.latencyText}</div>
          </div>
          <div className="col split">
            <div className="label">Host</div>
            <div className="value">{systemInfo.hostText}</div>
          </div>
          <div className="col split">
            <div className="label">Uptime / Memory</div>
            <div className="value">{systemInfo.uptimeText} · {systemInfo.memoryText}</div>
          </div>
        </div>
      </section>

      <main className="auth-right">
        <header>
          <img className="auth-logo" src={mycfoLogo} alt="MyCFO logo" />
        </header>

        <div className="auth-content">
          <div className={`auth-box ${entered ? 'enter' : ''}`}>
            <h1>Your Private Wealth Workspace</h1>
            <p className="subtitle">Securely access your family office intelligence and private portfolio.</p>

            <div className="auth-toggle">
              <button className="" onClick={onNavigateToLogin} type="button">
                SIGN IN
              </button>
              <button className="active" type="button">
                CREATE ACCOUNT
              </button>
            </div>

            <button
              type="button"
              className="google-auth-btn"
              onClick={handleGoogleAuth}
              disabled={googleLoading || loading}
            >
              <GoogleIcon />
              <span>{googleLoading ? 'Connecting to Google...' : 'Sign up with Google'}</span>
            </button>

            {googleProgress && (
              <div className="google-progress-pill">
                <span className="google-spinner" />
                <span>{googleProgress}</span>
              </div>
            )}

            <div className="auth-divider">
              <span>or create account with password</span>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-field">
                <label>Email or Institutional ID</label>
                <input
                  value={username}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  placeholder="name@familyoffice.com"
                  autoComplete="username"
                  required
                />
                {usernameError && (
                  <span style={{ color: '#ba1a1a', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                    {usernameError}
                  </span>
                )}
              </div>

              <div className="form-field">
                <label>Access Key</label>
                <div className="password-wrap">
                  <input
                    value={password}
                    onChange={(e) => handlePasswordChange(e.target.value)}
                    placeholder="••••••••"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                  />
                  <button type="button" className="password-eye" onClick={() => setShowPassword((s) => !s)}>
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {passwordError && (
                  <span style={{ color: '#ba1a1a', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                    {passwordError}
                  </span>
                )}
              </div>

              <div className="form-field">
                <label>Confirm Access Key</label>
                <input
                  value={confirmPassword}
                  onChange={(e) => handleConfirmChange(e.target.value)}
                  placeholder="••••••••"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                />
                {confirmError && (
                  <span style={{ color: '#ba1a1a', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                    {confirmError}
                  </span>
                )}
              </div>

              {formError && <div className="alert error">{formError}</div>}
              {formSuccess && <div className="alert success">{formSuccess}</div>}

              <button className="cta" type="submit" disabled={loading || !isValid}>
                {loading ? 'Creating...' : 'Create Account'}
              </button>

              <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '13px' }}>
                <span style={{ color: '#5f6c65' }}>Already have an account? </span>
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0a422d',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    padding: 0,
                    textDecoration: 'underline'
                  }}
                >
                  Sign in
                </button>
              </div>

              <div style={{ textAlign: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                <button
                  type="button"
                  onClick={() => setShowRestoreModal(true)}
                  style={{
                    background: 'rgba(0, 69, 50, 0.04)',
                    border: '1px solid rgba(0, 69, 50, 0.12)',
                    color: '#004532',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0, 69, 50, 0.08)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(0, 69, 50, 0.04)')}
                >
                  <span className="material-symbols-outlined text-[15px]">cloud_sync</span>
                  <span>Restore from Backup (Google Drive / Local File)</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        <MigrationRestoreModal
          isOpen={showRestoreModal}
          onClose={() => setShowRestoreModal(false)}
          onRestored={(user) => {
            if (onAuthenticated) onAuthenticated(user, 'dashboard', false);
            else if (onNavigateToLogin) onNavigateToLogin();
          }}
        />

        <footer className="footer-links">
          <span>Legal</span>
          <span>Privacy</span>
          <span>Recovery Protocol</span>
          <span>Security Architecture</span>
        </footer>
      </main>
    </div>
  );
};
