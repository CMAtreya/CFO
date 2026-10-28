import { useEffect, useState } from 'react';
import './auth.css';
import LottieWrapper from './LottieWrapper';
import mycfoLogo from '../assets/ChatGPT Image May 13, 2026, 10_06_31 AM.png';
import { theme, secretQuestions } from '../utils/constants';
import { hashPassword, verifyPassword } from '../utils/formatters';
import { DB } from '../utils/db';
import { authenticateAndRestoreWithGoogle, restoreDatabaseFromGoogleDrive } from '../utils/googleDriveSync';
import MigrationRestoreModal from './MigrationRestoreModal';
import ChooseBackupModal from './ChooseBackupModal';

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

export const AuthScreen = ({ onAuthenticated, onNavigateToRegister }) => {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    secretQuestion: secretQuestions[0],
    secretAnswer: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleProgress, setGoogleProgress] = useState('');
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [forgotQuestion, setForgotQuestion] = useState(secretQuestions[0]);
  const [showPassword, setShowPassword] = useState(false);
  const [entered, setEntered] = useState(false);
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
        if (window.electronAPI?.getSystemInfo) {
          const data = await window.electronAPI.getSystemInfo();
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

  const clearTransientState = () => {
    setError('');
    setSuccess('');
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogin = async () => {
    clearTransientState();
    setLoading(true);

    try {
      const api = window.api || window.electronAPI;
      if (api && api.login) {
        const res = await api.login({ username: form.username, password: form.password });
        if (res && res.success) {
          onAuthenticated(res.username || form.username);
        } else {
          setError(res?.error || 'Invalid username or password');
        }
        return;
      }

      const res = await DB.loginWebUser({ username: form.username, password: form.password });
      if (res && res.success) {
        onAuthenticated(res.username || form.username);
      } else {
        setError(res?.error || 'Invalid username or password');
      }
    } catch (err) {
      setError('Login failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async () => {
    clearTransientState();

    if (!form.username.trim()) {
      setError('Username is required');
      return;
    }
    if (form.password.length < 4) {
      setError('Password must be at least 4 characters');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const api = window.api || window.electronAPI;
      if (api && api.register) {
        const res = await api.register({
          username: form.username.trim(),
          password: form.password
        });
        if (res && res.success) {
          const loginRes = await api.login({ username: form.username.trim(), password: form.password });
          if (loginRes && loginRes.success) {
            onAuthenticated(loginRes.username || form.username.trim(), 'dashboard', true);
          } else {
            setMode('signin');
            setSuccess('Account created successfully! Please log in.');
          }
        } else {
          setError(res?.error || 'Registration failed');
        }
        return;
      }

      const res = await DB.registerWebUser({
        username: form.username.trim(),
        password: form.password,
        secretQuestion: form.secretQuestion,
        secretAnswer: form.secretAnswer
      });

      if (res && res.success) {
        const loginRes = await DB.loginWebUser({ username: form.username.trim(), password: form.password });
        if (loginRes && loginRes.success) {
          onAuthenticated(loginRes.username || form.username.trim(), 'dashboard', true);
        } else {
          setMode('signin');
          setSuccess('Account created successfully! Please log in.');
        }
      } else {
        setError(res?.error || 'Setup failed');
      }
    } catch (err) {
      setError('Setup failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    clearTransientState();

    if (form.password.length < 4) {
      setError('Password must be at least 4 characters');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!form.secretAnswer.trim()) {
      setError('Answer is required');
      return;
    }

    setLoading(true);

    try {
      const auth = await DB.getAuth();
      if (!auth) {
        setError('No account found');
        return;
      }

      const answerHash = await hashPassword(form.secretAnswer.toLowerCase().trim());

      if (answerHash === auth.secretAnswer) {
        const newPasswordHash = await hashPassword(form.password);
        await DB.setAuth({
          ...auth,
          passwordHash: newPasswordHash,
        });

        setSuccess('Password reset successful. Please sign in with your new password.');
        setMode('signin');
        setForm((prev) => ({
          ...prev,
          password: '',
          confirmPassword: '',
          secretAnswer: '',
        }));
      } else {
        setError('Incorrect answer to secret question');
      }
    } catch (err) {
      setError('Reset failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = async (nextMode) => {
    if (loading) return;

    setMode(nextMode);
    clearTransientState();
    setShowPassword(false);

    if (nextMode === 'forgot') {
      try {
        const auth = await DB.getAuth();
        setForgotQuestion(auth?.secretQuestion || secretQuestions[0]);
      } catch {
        setForgotQuestion(secretQuestions[0]);
      }
    }

    setForm((prev) => ({
      ...prev,
      password: '',
      confirmPassword: '',
      secretAnswer: '',
      secretQuestion: nextMode === 'signup' ? secretQuestions[0] : prev.secretQuestion,
    }));
  };

  const handleGoogleAuth = async () => {
    clearTransientState();
    setGoogleLoading(true);
    setGoogleProgress('Signing in with Google...');

    try {
      const result = await authenticateAndRestoreWithGoogle({
        isSignUp: mode === 'signup',
        onProgress: (msg) => setGoogleProgress(msg)
      });

      if (result && result.success) {
        if (result.autoRestored) {
          setSuccess(`Welcome back! Automatically restored ${result.restoredCount} records from Google Drive. Entering workspace...`);
        } else {
          setSuccess(`Signed in as ${result.userProfile?.email || result.username}! Entering private workspace...`);
        }

        setTimeout(() => {
          if (onAuthenticated) {
            onAuthenticated(result.username, 'dashboard', result.isNewSignup);
          }
        }, 500);
      }
    } catch (err) {
      console.error('Google Auth error:', err);
      let errMsg = err.message || 'Google authentication failed';
      const curOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      if (errMsg.includes('origin') || errMsg.includes('401') || errMsg.includes('invalid_client')) {
        errMsg = `Google OAuth Error: Origin '${curOrigin}' is not registered in Google Cloud Console. Add '${curOrigin}' to 'Authorized JavaScript origins' for OAuth Client ID. You can also sign in below with your password.`;
      }
      setError(errMsg);
    } finally {
      setGoogleLoading(false);
      setGoogleProgress('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'signin') return handleLogin();
    if (mode === 'signup') return handleSetup();
    return handleForgotPassword();
  };

  const ctaLabel =
    mode === 'signin'
      ? loading
        ? 'Signing in...'
        : 'Access Vault'
      : mode === 'signup'
        ? loading
          ? 'Creating...'
          : 'Create Account'
        : loading
          ? 'Resetting...'
          : 'Reset Password';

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
          <h2>Quantifying the Art of Preservation.</h2>
          <p>Advanced algorithmic intelligence for discreet intergenerational wealth management.</p>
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
              <button className={mode === 'signin' ? 'active' : ''} onClick={() => switchMode('signin')} type="button">
                SIGN IN
              </button>
              <button
                className={mode === 'signup' ? 'active' : ''}
                onClick={() => {
                  if (onNavigateToRegister) {
                    onNavigateToRegister();
                  } else {
                    switchMode('signup');
                  }
                }}
                type="button"
              >
                CREATE ACCOUNT
              </button>
            </div>

            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  className="google-auth-btn"
                  onClick={handleGoogleAuth}
                  disabled={googleLoading || loading}
                >
                  <GoogleIcon />
                  <span>{googleLoading ? 'Connecting to Google...' : (mode === 'signup' ? 'Sign up with Google' : 'Continue with Google')}</span>
                </button>

                {googleProgress && (
                  <div className="google-progress-pill">
                    <span className="google-spinner" />
                    <span>{googleProgress}</span>
                  </div>
                )}

                <div className="auth-divider">
                  <span>or continue with password</span>
                </div>
              </>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-field">
                <label>Email or Institutional ID</label>
                <input
                  value={form.username}
                  onChange={(e) => updateField('username', e.target.value)}
                  placeholder="name@familyoffice.com"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="form-field">
                <div className="field-row">
                  <label>Access Key</label>
                  {mode === 'signin' && (
                    <button className="link-btn" type="button" onClick={() => switchMode('forgot')}>
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="password-wrap">
                  <input
                    value={form.password}
                    onChange={(e) => updateField('password', e.target.value)}
                    placeholder="••••••••"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                  />
                  <button type="button" className="password-eye" onClick={() => setShowPassword((s) => !s)}>
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {mode !== 'signin' && (
                <div className="form-field">
                  <label>Confirm Access Key</label>
                  <input
                    value={form.confirmPassword}
                    onChange={(e) => updateField('confirmPassword', e.target.value)}
                    placeholder="••••••••"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                  />
                </div>
              )}

              {mode === 'signup' && (
                <>
                  <div className="form-field">
                    <label>Recovery Question</label>
                    <select
                      value={form.secretQuestion}
                      onChange={(e) => updateField('secretQuestion', e.target.value)}
                    >
                      {secretQuestions.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label>Recovery Answer</label>
                    <input
                      value={form.secretAnswer}
                      onChange={(e) => updateField('secretAnswer', e.target.value)}
                      placeholder="Type your answer"
                      autoComplete="off"
                      required
                    />
                  </div>
                </>
              )}

              {mode === 'forgot' && (
                <>
                  <div className="secret-box">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
                    </svg>
                    <div>
                      <div className="secret-title">Secret Recovery Option</div>
                      <div className="secret-subtitle">Question: {forgotQuestion}</div>
                    </div>
                  </div>

                  <div className="form-field">
                    <label>Recovery Answer</label>
                    <input
                      value={form.secretAnswer}
                      onChange={(e) => updateField('secretAnswer', e.target.value)}
                      placeholder="Type your answer"
                      autoComplete="off"
                      required
                    />
                  </div>
                </>
              )}

              {error && <div className="alert error">{error}</div>}
              {success && <div className="alert success">{success}</div>}

              <button className="cta" type="submit" disabled={loading}>
                {ctaLabel}
              </button>

              {mode === 'signin' && onNavigateToRegister && (
                <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '13px' }}>
                  <span style={{ color: '#5f6c65' }}>New to MyCFO? </span>
                  <button
                    type="button"
                    onClick={onNavigateToRegister}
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
                    Create an account
                  </button>
                </div>
              )}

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
          onRestored={(user) => onAuthenticated(user, 'dashboard', false)}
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
