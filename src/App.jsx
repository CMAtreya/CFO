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
import OnboardingWalkthrough from './components/OnboardingWalkthrough';
import { useToast } from './hooks/useToast';
import { DB, isElectronApp } from './utils/db';
import { theme } from './utils/constants';
import { restoreAllFamilyMembers } from './utils/avatarHelper';
import { switchUserSyncSession } from './utils/googleDriveSync';

import FDSection from './components/FDSection';
import MFSection from './components/MFSection';
import SavingsSection from './components/SavingsSection';

import LoansSection from './components/LoansSection';
import InsuranceSection from './components/InsuranceSection';

import OwnersSection from './components/OwnersSection';
import SnapshotsSection from './components/SnapshotsSection';

// Import remaining sections from MyCFO.jsx
import {
  StocksSection,
  RetiralsSection
} from './MyCFO';
import SettingsSection from './components/SettingsSection';
import RetirementSection from './components/RetirementSection';
import BondsSection from './components/BondsSection';
import CommoditiesSection from './components/CommoditiesSection';
import PMSSection from './components/PMSSection';
import PropertySection from './components/PropertySection';
import ReportsSection from './components/ReportsSection';
import CustomAssetPage from './components/CustomAssetPage';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [dbReady, setDbReady] = useState(!isElectronApp);
  const [active, setActiveState] = useState(() => sessionStorage.getItem('mycfo_active_section') || 'dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [topTab, setTopTabState] = useState(() => sessionStorage.getItem('mycfo_active_tab') || 'portfolio');
  const [owners, setOwners] = useState([]);
  const { toast, showToast, hideToast } = useToast();

  const setActive = (section) => {
    setActiveState(section);
    sessionStorage.setItem('mycfo_active_section', section);
  };

  const setTopTab = (tab) => {
    setTopTabState(tab);
    sessionStorage.setItem('mycfo_active_tab', tab);
  };

  const [authPage, setAuthPage] = useState('login');
  const [isLocked, setIsLocked] = useState(false);
  const [currentUser, setCurrentUser] = useState(localStorage.getItem('mycfo_current_user') || '');
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check and trigger one-time onboarding walkthrough (strictly on new user sign up, never on regular login)
  const checkAndTriggerOnboarding = (username, isExplicitNewSignup = false) => {
    try {
      // Walkthrough only launches automatically on new signup, not on login
      if (!isExplicitNewSignup) {
        return;
      }
      const user = username || currentUser || 'guest';
      const userKey = user.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const localCompleted = typeof localStorage !== 'undefined' && localStorage.getItem(`mycfo_u_${userKey}_onboarding_completed`) === 'true';
      const dbStatus = DB.getObj('onboarding_walkthrough_status', null);

      if (!localCompleted && !dbStatus?.completed) {
        setShowOnboarding(true);
      }
    } catch (e) {
      console.error('Error evaluating onboarding status:', e);
    }
  };

  const handleCompleteOnboarding = ({ skipped } = {}) => {
    const user = DB.getCurrentUser() || currentUser || 'guest';
    const userKey = user.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    
    // Save completion state permanently in local storage & DB
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`mycfo_u_${userKey}_onboarding_completed`, 'true');
    }
    DB.setObj('onboarding_walkthrough_status', {
      completed: true,
      completedAt: new Date().toISOString(),
      skipped: !!skipped,
      user: user
    });
    
    setShowOnboarding(false);
    showToast(
      skipped 
        ? 'Onboarding tour dismissed. You can relaunch anytime from Settings.' 
        : 'Onboarding completed! Welcome to your Private Family Office.', 
      'success'
    );
  };

  // Activity reporting throttler
  const reportActivity = () => {
    if (!window.api) return;
    window.api.activity();
  };

  // Check auth & load DB on mount
  useEffect(() => {
    const init = async () => {
      try {
        if (isElectronApp && window.api && window.api.getSession) {
          const session = await window.api.getSession();
          if (session && session.authenticated) {
            const username = session.username || 'CFO Executive';
            setCurrentUser(username);
            sessionStorage.setItem('mycfo_session', 'true');
            DB.setCurrentUser(username);
            await DB.loadAll(username);
            let ownersData = DB.get('owners');
            if (!Array.isArray(ownersData) || ownersData.length === 0) {
              const defaultOwner = [{ id: 'owner_1', name: username, relationship: 'Self', is_primary: 1, age: 35 }];
              await DB.set('owners', defaultOwner);
              ownersData = defaultOwner;
            }
            setOwners(ownersData);
            if (session.isLocked) {
              setIsLocked(true);
            }
            setIsAuthenticated(true);
            setDbReady(true);
            setCheckingAuth(false);
            checkAndTriggerOnboarding(username, false);
            return;
          } else {
            sessionStorage.removeItem('mycfo_session');
            setIsAuthenticated(false);
            setDbReady(true);
            setCheckingAuth(false);
            return;
          }
        }

        // Web mode fallback
        const auth = await DB.getAuth();
        const hasSession = sessionStorage.getItem('mycfo_session') === 'true';
        if (auth && hasSession) {
          const savedUser = localStorage.getItem('mycfo_current_user') || 'CFO Executive';
          setCurrentUser(savedUser);
          DB.setCurrentUser(savedUser);
          await DB.loadAll(savedUser);
          let ownersData = DB.get("owners");
          if (!Array.isArray(ownersData) || ownersData.length === 0) {
            const defaultOwner = [{ id: 'owner_1', name: savedUser, relationship: 'Self', is_primary: 1, age: 35 }];
            await DB.set('owners', defaultOwner);
            ownersData = defaultOwner;
          }
          setOwners(ownersData);
          setIsAuthenticated(true);
          checkAndTriggerOnboarding(savedUser, false);
        } else {
          setIsAuthenticated(false);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
        setIsAuthenticated(false);
      } finally {
        setCheckingAuth(false);
        setDbReady(true);
      }
    };

    init();

    // Listen for owners update events
    const handleOwnersUpdate = (e) => {
      if (e?.detail && Array.isArray(e.detail)) {
        setOwners(e.detail);
      } else {
        const refreshed = DB.get('owners') || [];
        setOwners(refreshed);
      }
    };
    window.addEventListener('mycfo:owners-updated', handleOwnersUpdate);

    // Listen for manual onboarding trigger
    const handleStartOnboarding = () => {
      setShowOnboarding(true);
    };
    window.addEventListener('mycfo:start-onboarding', handleStartOnboarding);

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
        window.removeEventListener('mycfo:owners-updated', handleOwnersUpdate);
        window.removeEventListener('mycfo:start-onboarding', handleStartOnboarding);
        if (typeof removeListener === 'function') removeListener();
        events.forEach(ev => window.removeEventListener(ev, handleActivityEvent));
      };
    }

    return () => {
      window.removeEventListener('mycfo:owners-updated', handleOwnersUpdate);
      window.removeEventListener('mycfo:start-onboarding', handleStartOnboarding);
    };
  }, []);

  const handleAuthenticated = async (username, targetSection = null, isNewSignup = false) => {
    const finalUsername = username || 'CFO Executive';
    setCurrentUser(finalUsername);
    sessionStorage.setItem('mycfo_session', 'true');
    setDbReady(false);
    DB.setCurrentUser(finalUsername);
    await DB.loadAll(finalUsername);
    let loadedOwners = DB.get('owners');
    if (!Array.isArray(loadedOwners) || loadedOwners.length === 0) {
      const defaultOwner = [{ id: 'owner_1', name: finalUsername, relationship: 'Self', is_primary: 1, age: 35 }];
      await DB.set('owners', defaultOwner);
      loadedOwners = defaultOwner;
    }
    setOwners(loadedOwners);
    switchUserSyncSession(finalUsername);
    if (targetSection) {
      setActive(targetSection);
    }
    setDbReady(true);
    setIsAuthenticated(true);
    checkAndTriggerOnboarding(finalUsername, isNewSignup);
  };

  const handleAccountDeleted = () => {
    DB.clearMemoryCache();
    switchUserSyncSession('');
    sessionStorage.removeItem('mycfo_session');
    sessionStorage.removeItem('mycfo_active_section');
    sessionStorage.removeItem('mycfo_active_tab');
    localStorage.removeItem('mycfo_current_user');
    setCurrentUser('');
    setOwners([]);
    setActive('dashboard');
    setTopTab('portfolio');
    setAuthPage('login');
    setIsAuthenticated(false);
    showToast('Your account and all associated data have been permanently deleted.', 'info');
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
          <RegisterScreen 
            onNavigateToLogin={() => setAuthPage('login')} 
            onAuthenticated={(user, section = 'dashboard', isNew = true) => handleAuthenticated(user, section, isNew)}
          />
        ) : (
          <AuthScreen
            onAuthenticated={(user, section = 'dashboard', isNew = false) => handleAuthenticated(user, section, isNew)}
            onNavigateToRegister={() => setAuthPage('register')}
          />
        )}
      </>
    );
  }

  // Main App - All sections wired up
  const commonProps = { owners, showToast, onNavigateToSection: setActive, onNavigateToTab: setTopTab, onAccountDeleted: handleAccountDeleted };

  const sections = {
    dashboard: <DashboardNew owners={owners} onNavigateToSection={setActive} onNavigateToTab={setTopTab} showToast={showToast} />,
    assets: <AssetWorkspace onNavigateToSection={setActive} />,
    profile: <ProfilePage owners={owners} setOwners={setOwners} onNavigateToSection={setActive} onNavigateToTab={setTopTab} showToast={showToast} />,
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
      setOwners={setOwners}
      showToast={showToast}
      onNavigateToSection={setActive}
    />,
    retirement: <RetirementSection {...commonProps} />,
    owners: <OwnersSection owners={owners} setOwners={setOwners} showToast={showToast} onNavigateToSection={setActive} onNavigateToTab={setTopTab} />,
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
        onNavigateToSection={setActive}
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

    if (typeof active === 'string' && active.startsWith('custom_asset_')) {
      const typeId = active.replace('custom_asset_', '');
      return (
        <CustomAssetPage 
          assetType={{ id: typeId }} 
          onNavigateToSection={setActive} 
          owners={owners} 
          showToast={showToast} 
        />
      );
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
      if (typeof active === 'string' && active.startsWith('custom_asset_')) {
        setActive('assets');
        return;
      }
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
          showToast={showToast}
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
          onNavigateToSection={(section) => {
            setActive(section);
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
            DB.clearMemoryCache();
            switchUserSyncSession('');
            sessionStorage.removeItem('mycfo_session');
            sessionStorage.removeItem('mycfo_active_section');
            sessionStorage.removeItem('mycfo_active_tab');
            localStorage.removeItem('mycfo_current_user');
            setCurrentUser('');
            setOwners([]);
            setActive('dashboard');
            setTopTab('portfolio');
            setAuthPage('login');
            setIsAuthenticated(false);
          }}
        />
        <div style={{ 
            flex: 1, 
            overflowY: 'scroll', 
            scrollbarGutter: 'stable',
            padding: '24px 32px 80px 32px',
            paddingTop: '88px'
          }}>
          {renderSection()}
        </div>
        <EdgeBackButton show={active !== 'dashboard' || topTab !== 'portfolio'} />
      </div>
      {toast && <Toast key={toast.key} msg={toast.msg} type={toast.type} onDone={hideToast} />}
      {isLocked && <LockScreen username={currentUser} onUnlock={() => setIsLocked(false)} />}
      <OnboardingWalkthrough
        isOpen={showOnboarding}
        onComplete={handleCompleteOnboarding}
        onNavigateToSection={setActive}
        onNavigateToTab={setTopTab}
        currentSection={active}
        currentTab={topTab}
      />
    </div>
    </SectionNavigationContext.Provider>
  );
}
