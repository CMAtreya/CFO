// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Main Application Entry Point (FIXED)
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect } from 'react';
import { AuthScreen } from './components/Auth';
import { RegisterScreen } from './components/Register';
import { LockScreen } from './components/LockScreen';
import { GlobalStyles, Header } from './components/Layout';
import DashboardNew from './components/DashboardNew';
import AssetWorkspace from './components/AssetWorkspace';
import InterestCalculator from './components/InterestCalculator';
import ProfilePage from './components/ProfilePage';
import FinancialHealthScore from './components/FinancialHealthScore';
import { EdgeBackButton, SectionNavigationContext, Toast } from './components/SharedComponents';
import { useToast } from './hooks/useToast';
import { DB, isElectronApp } from './utils/db';
import { theme } from './utils/constants';

import FDSection from './components/FDSection';

// Import all sections from MyCFO.jsx
import {
  SavingsSection, StocksSection, MFSection,
  RetiralsSection,
  PropertySection, LoansSection, InsuranceSection,
  SnapshotsSection, ReportsSection,
  OwnersSection, SettingsSection
} from './MyCFO';
import RetirementSection from './components/RetirementSection';
import BondsSection from './components/BondsSection';
import CommoditiesSection from './components/CommoditiesSection';
import PMSSection from './components/PMSSection';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [dbReady, setDbReady] = useState(!isElectronApp);
  const [active, setActive] = useState('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [topTab, setTopTab] = useState('portfolio');
  const [owners, setOwners] = useState([]);  // ← FIXED: Added this line
  const { toast, showToast, hideToast } = useToast();

  const [authPage, setAuthPage] = useState('login');
  const [isLocked, setIsLocked] = useState(false);
  const [currentUser, setCurrentUser] = useState(localStorage.getItem('mycfo_current_user') || '');

  // Activity reporting throttler
  const reportActivity = () => {
    if (!window.api) return;
    window.api.activity();
  };

  // Check auth & load DB on mount
  useEffect(() => {
    const init = async () => {
      // Clear session on Electron startup since main process memory is cleared
      if (isElectronApp) {
        sessionStorage.removeItem('mycfo_session');
        setIsAuthenticated(false);
        setDbReady(true);
        setCheckingAuth(false);
        return;
      }

      // Check if auth exists
      const auth = await DB.getAuth();
      const hasSession = sessionStorage.getItem('mycfo_session') === 'true';
      if (auth && hasSession) {
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }

      const ownersData = DB.get("owners");
      setOwners(ownersData);
      console.log("📊 Loaded owners on mount:", ownersData);
      setCheckingAuth(false);
    };

    init();

    // Listen for session expiry from main process
    if (window.api && window.api.onSessionExpired) {
      const removeListener = window.api.onSessionExpired(() => {
        setIsLocked(true);
      });

      // Throttle activity events
      let lastActivityTime = 0;
      const handleActivityEvent = () => {
        const now = Date.now();
        if (now - lastActivityTime > 10000) { // at most once every 10 seconds
          lastActivityTime = now;
          reportActivity();
        }
      };

      const events = ['mousemove', 'keydown', 'click', 'scroll'];
      events.forEach(ev => window.addEventListener(ev, handleActivityEvent));

      return () => {
        if (typeof removeListener === 'function') removeListener();
        events.forEach(ev => window.removeEventListener(ev, handleActivityEvent));
      };
    }
  }, []);

  const handleAuthenticated = async (username) => {
    const finalUsername = username || 'CFO Executive';
    setCurrentUser(finalUsername);
    localStorage.setItem('mycfo_current_user', finalUsername);
    sessionStorage.setItem('mycfo_session', 'true');
    if (isElectronApp) {
      setDbReady(false);
      await DB.loadAll();
      setDbReady(true);
    }
    setIsAuthenticated(true);
    setOwners(DB.get('owners'));
  };

  // Loading splash
  if (!dbReady || checkingAuth) {
    return (
      <div style={{
        display: 'flex',
        height: '100vh',
        background: theme.bg,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
      }}>
        <GlobalStyles />
        <div className="syne" style={{ fontSize: 32, fontWeight: 800, color: theme.accent, marginBottom: 12 }}>
          MyCFO
        </div>
        <div style={{ fontSize: 14, color: theme.textMuted, marginBottom: 24 }}>
          Loading your financial data…
        </div>
        <div style={{ width: 200, height: 3, background: theme.border, borderRadius: 2, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            background: theme.accent,
            borderRadius: 2,
            animation: 'loadBar 1.2s ease-in-out infinite',
          }} />
        </div>
        <style>{`
          @keyframes loadBar {
            0%{width:0;margin-left:0}
            50%{width:60%;margin-left:20%}
            100%{width:0;margin-left:100%}
          }
        `}</style>
      </div>
    );
  }

  // Auth screen
  if (!isAuthenticated) {
    return (
      <>
        <GlobalStyles />
        {authPage === 'register' ? (
          <RegisterScreen onNavigateToLogin={() => setAuthPage('login')} />
        ) : (
          <AuthScreen
            onAuthenticated={handleAuthenticated}
            onNavigateToRegister={() => setAuthPage('register')}
          />
        )}
      </>
    );
  }

  // Main App - All sections wired up
  const commonProps = { owners, showToast };

  const sections = {
    dashboard: <DashboardNew owners={owners} onNavigateToSection={setActive} onNavigateToTab={setTopTab} showToast={showToast} />,
    profile: <ProfilePage owners={owners} setOwners={setOwners} onNavigateToSection={setActive} />,
    savings: <SavingsSection {...commonProps} />,
    fd: <FDSection {...commonProps} />,
    stocks: <StocksSection {...commonProps} />,
    mf: <MFSection {...commonProps} />,
    retirals: <RetiralsSection {...commonProps} />,
    bonds: <BondsSection {...commonProps} />,
    commodities: <CommoditiesSection {...commonProps} />,
    pms: <PMSSection {...commonProps} />,
    property: <PropertySection {...commonProps} />,
    loans: <LoansSection {...commonProps} />,
    insurance: <InsuranceSection {...commonProps} />,
    snapshots: <SnapshotsSection {...commonProps} />,
    reports: <ReportsSection 
      owners={owners} 
      setOwners={setOwners}  // ← ADD THIS LINE
      showToast={showToast} 
    />,
    retirement: <RetirementSection {...commonProps} />,
    owners: <OwnersSection owners={owners} setOwners={setOwners} showToast={showToast} />,
    settings: <SettingsSection {...commonProps} />,
  };

  const renderSection = () => {
    if (topTab === 'portfolio' && active === 'dashboard') {
      return <DashboardNew owners={owners} onNavigateToSection={setActive} onNavigateToTab={setTopTab} showToast={showToast} />;
    }

    if (topTab === 'finscore' && active === 'dashboard') {
      return <FinancialHealthScore owners={owners} compact={false} />;
    }

    if (topTab === 'assets' && active === 'dashboard') {
      return <AssetWorkspace onNavigateToSection={setActive} />;
    }

    if (topTab === 'loan' && active === 'dashboard') {
      return <LoansSection {...commonProps} />;
    }

    if (topTab === 'insurance' && active === 'dashboard') {
      return <InsuranceSection {...commonProps} />;
    }

    if (topTab === 'retirement' && active === 'dashboard') {
      return <RetirementSection {...commonProps} />;
    }

    if (topTab === 'report' && active === 'dashboard') {
      return <ReportsSection 
        owners={owners} 
        setOwners={setOwners}
        showToast={showToast} 
      />;
    }

    if (active === 'dashboard' && topTab === 'interest') {
      return <InterestCalculator />;
    }

    if (active === 'dashboard' && topTab === 'maturities') {
      return <FDSection {...commonProps} />;
    }

    if (active === 'dashboard' && topTab === 'snapshots') {
      return <SnapshotsSection {...commonProps} />;
    }

    if (sections[active]) {
      return sections[active];
    }
    return (
      <div className="empty-state">
        <div className="empty-icon">🚧</div>
        <div className="empty-text">Section: {active}</div>
        <div className="empty-sub">This section is under construction</div>
      </div>
    );
  };

  return (
    <SectionNavigationContext.Provider value={{ goBack: () => {
      if (active === 'dashboard' && topTab !== 'portfolio') {
        setTopTab('portfolio');
        return;
      }
      setActive('dashboard');
    } }}>
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: theme.bg }}>
      <GlobalStyles />
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        width: '100%'
      }}>
        <Header
          sidebarWidth={0}
          onProfileClick={() => setActive('profile')}
          onLogoClick={() => {
            setActive('dashboard');
            setTopTab('portfolio');
          }}
          activeTopTab={topTab}
          onTopTabChange={(tab) => {
            setActive('dashboard');
            setTopTab(tab);
          }}
          isElectron={isElectronApp}
          onLogout={async () => {
            try {
              if (window.api && window.api.logout) {
                await window.api.logout();
              }
            } catch (err) {
              console.error('Logout IPC failed:', err);
            }
            sessionStorage.removeItem('mycfo_session');
            setActive('dashboard');
            setTopTab('portfolio');
            setAuthPage('login');
            setIsAuthenticated(false);
          }}
        />
        <div style={{ 
            flex: 1, 
            overflowY: 'auto', 
            padding: (active === 'retirals' || active === 'retirement' || (active === 'dashboard' && topTab === 'retirement')) ? '0' : 'clamp(12px, 2vw, 28px) clamp(16px, 3vw, 40px)',
            paddingTop: (active === 'retirals' || active === 'retirement' || (active === 'dashboard' && topTab === 'retirement')) ? '64px' : '88px'
          }}>
        {renderSection()}
        </div>
        <EdgeBackButton show={active !== 'dashboard' || topTab !== 'portfolio'} />
      </div>
      {toast && <Toast key={toast.key} msg={toast.msg} type={toast.type} onDone={hideToast} />}
      {isLocked && <LockScreen username={currentUser} onUnlock={() => setIsLocked(false)} />}
    </div>
    </SectionNavigationContext.Provider>
  );
}
