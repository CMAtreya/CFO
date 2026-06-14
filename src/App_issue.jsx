// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Main Application Entry Point
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect } from 'react';
import { AuthScreen } from './components/Auth';
import { GlobalStyles, Sidebar, Header } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { Toast } from './components/SharedComponents';
import { useToast } from './hooks/useToast';
import { DB, isElectronApp } from './utils/db';
import { theme } from './utils/constants';
import {
  SavingsSection, FDSection, StocksSection, MFSection,
  RetiralsSection, BondsSection, CommoditiesSection, PMSSection,
  PropertySection, LoansSection, InsuranceSection,
  SnapshotsSection, ReportsSection, RetirementSection,
  OwnersSection, SettingsSection
} from './MyCFO';



// Then populate the sections object:
const commonProps = { owners, showToast };

const sections = {
  dashboard: <Dashboard owners={owners} />,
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
  reports: <ReportsSection />,
  retirement: <RetirementSection />,
  owners: <OwnersSection owners={owners} setOwners={setOwners} />,
  settings: <SettingsSection {...commonProps} />,
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [dbReady, setDbReady] = useState(!isElectronApp);
  const [active, setActive] = useState('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [owners, setOwners] = useState([]);
  const { toast, showToast, hideToast } = useToast();

  // Check auth & load DB on mount
  useEffect(() => {
    const init = async () => {
      // Load SQLite if Electron
      if (isElectronApp) {
        await DB.loadAll();
        setDbReady(true);
      }

      // Check if auth exists
      const auth = await DB.getAuth();
      if (!auth) {
        // No auth set up yet - show auth screen
        setIsAuthenticated(false);
      } else {
        // Auth exists - still need to login
        setIsAuthenticated(false);
      }

      // Load owners
      setOwners(DB.get('owners'));
      setCheckingAuth(false);
    };

    init();
  }, []);

  const handleAuthenticated = () => {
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
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  // Main App
  // NOTE: For v2, you'll import all your section components here
  // This is a minimal version showing the structure

  const sections = {
    dashboard: <Dashboard owners={owners} />,
    // Add all your other sections here:
    // savings: <SavingsSection owners={owners} showToast={showToast} />,
    // fd: <FDSection owners={owners} showToast={showToast} />,
    // etc...
    // For now, showing placeholder for other sections
  };

  const renderSection = () => {
    if (sections[active]) {
      return sections[active];
    }
    return (
      <div className="empty-state">
        <div className="empty-icon">🚧</div>
        <div className="empty-text">Section: {active}</div>
        <div className="empty-sub">
          Import your section components to complete the app.
          <br/>See COMPLETE_IMPLEMENTATION_GUIDE.md for details.
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: theme.bg }}>
      <GlobalStyles />
      <Sidebar active={active} setActive={setActive} collapsed={collapsed} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Header collapsed={collapsed} setCollapsed={setCollapsed} isElectron={isElectronApp} />
        <div style={{ flex: 1, overflowY: 'auto', padding: 28 }}>
          {renderSection()}
        </div>
      </div>
      {toast && <Toast key={toast.key} msg={toast.msg} type={toast.type} onDone={hideToast} />}
    </div>
  );
}
