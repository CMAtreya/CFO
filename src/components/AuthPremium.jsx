import { useState, useEffect } from 'react';
import { theme } from '../utils/constants';
import { hashPassword, verifyPassword } from '../utils/formatters';
import { DB } from '../utils/db';
import '../styles/AuthPremium.css';

export const AuthPremium = ({ onAuthenticated }) => {
  const [mode, setMode] = useState('signup'); // 'login', 'signup', 'forgot'
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    confirmPassword: '',
    password: '',
    secretAnswer: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Track mouse for glow effect
  useEffect(() => {
    const handleMouseMove = (e) => {
      setMousePosition({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Generate floating particles
  const [particles, setParticles] = useState([]);
  useEffect(() => {
    const newParticles = Array.from({ length: 20 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      duration: 3 + Math.random() * 7,
      delay: Math.random() * 2,
    }));
    setParticles(newParticles);
  }, []);

  const handleSignUp = async () => {
    setError('');
    
    if (!form.fullName.trim()) {
      setError('Full name is required');
      return;
    }
    if (!form.email.trim()) {
      setError('Email is required');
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
      const passwordHash = await hashPassword(form.password);
      const secretAnswerHash = form.secretAnswer ? await hashPassword(form.secretAnswer.toLowerCase().trim()) : await hashPassword('verified');

      await DB.setAuth({
        username: form.email,
        passwordHash,
        secretQuestion: 'Vault Created',
        secretAnswer: secretAnswerHash,
        createdAt: new Date().toISOString(),
      });

      onAuthenticated();
    } catch (err) {
      setError('Setup failed: ' + err.message);
    }
    setLoading(false);
  };

  const handleLogin = async () => {
    setError('');
    setLoading(true);

    try {
      const auth = await DB.getAuth();
      
      if (!auth) {
        setMode('signup');
        setLoading(false);
        return;
      }

      // verifyPassword expects (plainPassword, storedHash)
      const valid = await verifyPassword(form.password, auth.passwordHash);

      if (valid && form.email === auth.username) {
        onAuthenticated();
      } else {
        setError('Invalid credentials');
      }
    } catch (err) {
      setError('Login failed: ' + err.message);
    }
    
    setLoading(false);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      if (mode === 'login') handleLogin();
      else if (mode === 'signup') handleSignUp();
    }
  };

  return (
    <div className="auth-premium-container">
      {/* Animated Background Gradient Orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] rounded-full radial-glow blur-[100px]"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full secondary-glow blur-[120px]"></div>
        <div className="absolute top-1/2 right-1/4 w-[40%] h-[40%] rounded-full accent-glow blur-[100px] opacity-0 animate-pulse-glow"></div>
      </div>

      {/* Floating Particles */}
      <div className="fixed inset-0 pointer-events-none z-0">
        {particles.map((particle) => (
          <div
            key={particle.id}
            className="floating-particle"
            style={{
              left: `${particle.x}%`,
              top: `${particle.y}%`,
              animation: `float ${particle.duration}s ease-in-out ${particle.delay}s infinite`,
            }}
          />
        ))}
      </div>

      {/* Top Header Bar */}
      <header className="fixed top-0 left-0 w-full z-50 glass-header">
        <div className="max-w-[1440px] mx-auto px-8 h-20 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-black tracking-tighter text-primary-glow">MyCFO</span>
            <span className="text-xs uppercase tracking-widest text-outline-variant opacity-60">VAULT</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-xs uppercase font-bold tracking-widest text-outline-variant">
            <a href="#" className="hover:text-primary-glow transition-colors duration-300">Solutions</a>
            <a href="#" className="hover:text-primary-glow transition-colors duration-300">Wealth Strategy</a>
            <a href="#" className="hover:text-primary-glow transition-colors duration-300">Contact Advisor</a>
          </div>
          <div className="flex items-center gap-4 pl-6 border-l border-white/10">
            <span className="text-primary-glow cursor-pointer hover:scale-110 transition-transform">?</span>
            <span className="text-primary-glow cursor-pointer hover:scale-110 transition-transform">🔒</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex h-screen w-full relative z-10 mt-20">
        {/* Left Panel - Story */}
        <section className="hidden lg:flex flex-col justify-between w-1/2 p-16 relative backdrop-blur-sm border-r border-white/5">
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="inline-block px-4 py-2 rounded-full glass-pane text-xs uppercase tracking-widest font-bold text-primary-glow border border-primary-glow/30">
                🔐 Secure. Private. Powerful.
              </div>
            </div>
            <div className="space-y-6">
              <h1 className="text-5xl font-black leading-tight text-white">
                Your family's wealth.
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-glow to-secondary-glow">One secure command center.</span>
              </h1>
              <p className="text-lg text-on-surface-variant opacity-80 leading-relaxed max-w-xl">
                Join the exclusive MyCFO network and take complete control of your family's financial future in one unified, secure, and intelligent dashboard.
              </p>
            </div>
          </div>

          {/* Trust Badges */}
          <div className="space-y-6">
            <div className="flex gap-3 opacity-70">
              <div className="flex -space-x-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="w-10 h-10 rounded-full border-2 border-surface bg-gradient-to-br from-primary-glow/30 to-secondary-glow/30 flex items-center justify-center text-xs font-bold text-primary-glow"
                  >
                    {i}
                  </div>
                ))}
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest font-bold text-outline-variant">Trusted by</p>
                <p className="text-sm font-bold text-on-surface">2,000+ Family Offices</p>
              </div>
            </div>
            <div className="text-xs uppercase tracking-widest font-bold text-outline-variant opacity-60">
              SECURE DIGITAL VAULT TECHNOLOGY
            </div>
          </div>

          {/* Background Dashboard Visual */}
          <div className="absolute inset-0 z-[-1] opacity-15 pointer-events-none">
            <svg className="w-full h-full" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="dashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#00f2fe', stopOpacity: 0.3 }} />
                  <stop offset="100%" style={{ stopColor: '#00dce6', stopOpacity: 0.1 }} />
                </linearGradient>
              </defs>
              {/* Animated Chart Lines */}
              <polyline
                points="50,350 100,280 150,320 200,200 250,240 300,150 350,180"
                fill="none"
                stroke="url(#dashGrad)"
                strokeWidth="2"
                className="animate-chart-draw"
              />
              <circle cx="50" cy="350" r="4" fill="#00f2fe" opacity="0.6" />
              <circle cx="350" cy="180" r="4" fill="#00f2fe" opacity="0.6" />
            </svg>
          </div>
        </section>

        {/* Right Panel - Auth Form */}
        <section className="w-full lg:w-1/2 flex items-center justify-center relative px-6 py-12">
          <div className="w-full max-w-md">
            <div className="glass-pane-form p-8 rounded-2xl relative overflow-hidden group">
              {/* Glow effect on hover */}
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none bg-gradient-to-br from-primary-glow/10 to-transparent rounded-2xl"></div>

              {/* Content */}
              <div className="relative z-10">
                {/* Header */}
                <div className="text-center mb-8">
                  <div className="lg:hidden text-2xl font-black tracking-tighter text-primary-glow mb-4">MyCFO</div>
                  <h2 className="text-4xl font-black text-white mb-2">
                    {mode === 'signup' ? 'Create Private Vault' : 'Access Your Vault'}
                  </h2>
                  <p className="text-sm text-on-surface-variant">
                    {mode === 'signup' 
                      ? 'Join the exclusive MyCFO network' 
                      : 'Welcome back to your financial command center'}
                  </p>
                </div>

                {/* Form */}
                <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); mode === 'signup' ? handleSignUp() : handleLogin(); }}>
                  {/* Full Name Field (Signup only) */}
                  {mode === 'signup' && (
                    <div className="form-field-group">
                      <label className="form-label">Full Name</label>
                      <div className="form-input-wrapper">
                        <span className="form-icon">👤</span>
                        <input
                          type="text"
                          value={form.fullName}
                          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                          onFocus={() => setFocusedField('fullName')}
                          onBlur={() => setFocusedField(null)}
                          onKeyPress={handleKeyPress}
                          placeholder="Enter your full name"
                          className="form-input"
                        />
                      </div>
                    </div>
                  )}

                  {/* Email Field */}
                  <div className="form-field-group">
                    <label className="form-label">Digital ID / Email</label>
                    <div className="form-input-wrapper">
                      <span className="form-icon">📧</span>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        onFocus={() => setFocusedField('email')}
                        onBlur={() => setFocusedField(null)}
                        onKeyPress={handleKeyPress}
                        placeholder="identity@vault.mycfo.com"
                        className="form-input"
                      />
                    </div>
                  </div>

                  {/* Password Fields */}
                  {mode === 'signup' && (
                    <>
                      <div className="form-field-group">
                        <label className="form-label">Confirm Access Key</label>
                        <div className="form-input-wrapper">
                          <span className="form-icon">🔐</span>
                          <input
                            type="password"
                            value={form.confirmPassword}
                            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                            onFocus={() => setFocusedField('confirmPassword')}
                            onBlur={() => setFocusedField(null)}
                            onKeyPress={handleKeyPress}
                            placeholder="••••••••••••"
                            className="form-input"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div className="form-field-group">
                    <div className="flex justify-between items-center mb-2">
                      <label className="form-label">Access Key</label>
                      {mode === 'login' && (
                        <a href="#" className="text-xs font-bold text-secondary-glow hover:text-secondary-fixed transition-colors">
                          Forgot Access Key?
                        </a>
                      )}
                    </div>
                    <div className="form-input-wrapper relative">
                      <span className="form-icon">🔑</span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        onFocus={() => setFocusedField('password')}
                        onBlur={() => setFocusedField(null)}
                        onKeyPress={handleKeyPress}
                        placeholder="••••••••••••"
                        className="form-input"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-outline-variant hover:text-primary-glow transition-colors"
                      >
                        {showPassword ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>

                  {/* Checkbox */}
                  {mode === 'signup' && (
                    <div className="flex items-center gap-3 py-3">
                      <input type="checkbox" id="verify" className="w-4 h-4 rounded cursor-pointer accent-primary-glow" />
                      <label htmlFor="verify" className="text-xs font-medium text-on-surface-variant cursor-pointer">
                        Verify device for 30 days
                      </label>
                    </div>
                  )}

                  {/* Error Message */}
                  {error && (
                    <div className="p-4 rounded-lg bg-error/10 border border-error/30 text-error text-sm font-medium animate-slide-down">
                      {error}
                    </div>
                  )}

                  {/* CTA Button */}
                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={loading}
                      className="cta-button w-full"
                    >
                      <span>{loading ? 'Processing...' : (mode === 'signup' ? 'REQUEST ACCESS' : 'SIGN IN')}</span>
                      <span className="button-arrow">→</span>
                    </button>
                  </div>
                </form>

                {/* Footer Links */}
                <div className="mt-8 pt-6 border-t border-white/10 text-center">
                  <p className="text-xs text-on-surface-variant">
                    {mode === 'signup' ? 'Already have a vault?' : "Don't have a vault?"}{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode(mode === 'signup' ? 'login' : 'signup');
                        setError('');
                        setForm({ fullName: '', email: '', confirmPassword: '', password: '', secretAnswer: '' });
                      }}
                      className="font-bold text-primary-glow hover:text-primary-fixed transition-colors ml-2"
                    >
                      {mode === 'signup' ? 'Sign In' : 'Sign Up'}
                    </button>
                  </p>
                </div>
              </div>
            </div>

            {/* Legal Links */}
            <div className="mt-8 flex justify-center gap-6 text-xs uppercase tracking-widest font-bold text-outline-variant opacity-50 hover:opacity-100 transition-opacity">
              <a href="#" className="hover:text-primary-glow transition-colors">Privacy</a>
              <a href="#" className="hover:text-primary-glow transition-colors">Security</a>
              <a href="#" className="hover:text-primary-glow transition-colors">Terms</a>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Footer */}
      <footer className="fixed bottom-0 w-full py-6 bg-transparent z-40 pointer-events-none">
        <div className="flex flex-col md:flex-row justify-between items-center px-8 w-full gap-4 text-xs uppercase tracking-widest font-bold text-outline-variant opacity-50">
          <div className="hidden md:flex gap-6">
            <a href="#" className="hover:text-primary-glow transition-colors pointer-events-auto">Privacy Policy</a>
            <a href="#" className="hover:text-primary-glow transition-colors pointer-events-auto">Security Standards</a>
            <a href="#" className="hover:text-primary-glow transition-colors pointer-events-auto">Terms of Service</a>
            <a href="#" className="hover:text-primary-glow transition-colors pointer-events-auto">Legal Disclosures</a>
          </div>
          <div className="text-center md:text-right">
            © 2024 MyCFO. Member FINRA/SIPC. Secure Digital Vault Technology.
          </div>
        </div>
      </footer>
    </div>
  );
};
