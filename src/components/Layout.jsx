import React, { useState, useEffect } from 'react';
import { Icon } from './SharedComponents';
import { theme } from '../utils/constants';
import { NotificationPopover } from './NotificationPopover';
import { DB } from '../utils/db';
import { getFamilyAvatar, generateInitialsAvatarSvg } from '../utils/avatarHelper';
import GoogleSyncButton from './GoogleSyncButton';
import { useRegionVariant } from '../utils/localeConfig';

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'divider1', divider: true, label: 'LIQUID ASSETS' },
  { id: 'savings', label: 'Savings Accounts', icon: 'bank' },
  { id: 'fd', label: 'Fixed Deposits', icon: 'fd' },
  { id: 'stocks', label: 'Stocks', icon: 'stock' },
  { id: 'mf', label: 'Mutual Funds', icon: 'mf' },
  { id: 'retirals', label: 'Retirals', icon: 'retire' },
  { id: 'bonds', label: 'Bonds', icon: 'bond' },
  { id: 'commodities', label: 'Commodities', icon: 'commodity' },
  { id: 'pms', label: 'PMS / Others', icon: 'pms' },
  { id: 'divider2', divider: true, label: 'NON-LIQUID' },
  { id: 'property', label: 'Property', icon: 'property' },
  { id: 'divider3', divider: true, label: 'LIABILITIES' },
  { id: 'loans', label: 'Loans & EMI', icon: 'loan' },
  { id: 'divider4', divider: true, label: 'PROTECTION' },
  { id: 'insurance', label: 'Insurance', icon: 'insurance' },
  { id: 'divider5', divider: true, label: 'INSIGHTS' },
  { id: 'snapshots', label: 'Snapshots', icon: 'snapshot' },
  { id: 'reports', label: 'Reports', icon: 'report' },
  { id: 'retirement', label: 'Retirement Plan', icon: 'retire' },
  { id: 'finscore', label: 'FinScore (Health)', icon: 'profit' },
  { id: 'divider6', divider: true, label: 'SYSTEM' },
  { id: 'owners', label: 'Family Members', icon: 'family' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export const Sidebar = ({ active, setActive, collapsed = false, setCollapsed }) => (
  <aside style={{
    height: '100vh',
    width: collapsed ? '4rem' : '16rem',
    position: 'fixed',
    left: 0,
    top: 0,
    display: 'flex',
    flexDirection: 'column',
    paddingTop: '32px',
    borderRight: '1px solid rgba(68, 71, 72, 0.15)',
    backdropFilter: 'blur(48px)',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
    zIndex: 50,
    background: '#F5F7FB',
    overflowY: 'auto',
    overflowX: 'hidden',
  }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', paddingLeft: collapsed ? '8px' : '24px', paddingRight: collapsed ? '8px' : '24px', marginBottom: '40px' }}>
      {!collapsed ? (
        <div>
          <h1 style={{ fontSize: '24px', lineHeight: '1.3', fontWeight: 500, color: '#1B2430', letterSpacing: '0' }}>MyCFO</h1>
          <p style={{ fontSize: '12px', lineHeight: '1.4', fontWeight: 600, color: '#5F6B7A', opacity: 0.72, marginTop: '4px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Private Office</p>
        </div>
      ) : (
        <div style={{ fontSize: 20, color: '#1B2430', fontWeight: 700 }}>MC</div>
      )}

      <button onClick={() => setCollapsed && setCollapsed(!collapsed)} style={{ background: 'transparent', border: 'none', color: '#5F6B7A', cursor: 'pointer', fontSize: '18px', padding: collapsed ? '6px' : '8px' }} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
        {collapsed ? '»' : '«'}
      </button>
    </div>

    <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '16px' }}>
      {SECTIONS.map((section) => {
        if (section.divider) {
          return collapsed ? null : (
            <div key={section.id} style={{ padding: '14px 24px 6px', fontSize: '11px', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#5F6B7A', fontWeight: 700 }}>
              {section.label}
            </div>
          );
        }

        const activeItem = active === section.id;
        const iconMap = {
          dashboard: '⊞',
          savings: '🏦',
          fd: '💰',
          stocks: '📈',
          mf: '📊',
          retirals: '🧓',
          bonds: '📃',
          commodities: '⚙️',
          pms: '💼',
          property: '🏠',
          loans: '🏦',
          insurance: '🛡️',
          snapshots: '📄',
          reports: '📊',
          retirement: '⏳',
          finscore: '⚡',
          owners: '👨‍👩‍👧‍👦',
          settings: '⚙️',
        };

        return (
          <button
            key={section.id}
            onClick={() => setActive(section.id)}
            title={collapsed ? section.label : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              paddingLeft: collapsed ? '12px' : '24px',
              paddingRight: collapsed ? '12px' : '24px',
              paddingTop: '12px',
              paddingBottom: '12px',
              color: activeItem ? '#0078D4' : '#5F6B7A',
              fontWeight: activeItem ? 700 : 500,
              borderRight: activeItem ? '2px solid #0078D4' : 'none',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 300ms ease-in-out',
              fontSize: '15px',
              lineHeight: '1.6',
              justifyContent: collapsed ? 'center' : 'flex-start',
              textAlign: 'left',
            }}
            onMouseEnter={(e) => {
              if (!activeItem) e.currentTarget.style.background = 'rgba(0, 120, 212, 0.06)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <span style={{ marginRight: collapsed ? 0 : '16px', fontSize: '22px', width: collapsed ? 'auto' : '24px' }}>{iconMap[section.id] || '•'}</span>
            {!collapsed && <span>{section.label}</span>}
          </button>
        );
      })}
    </nav>

    <div style={{ paddingLeft: '24px', paddingRight: '24px', marginTop: 'auto' }}>
      <button style={{
        width: '100%',
        paddingTop: '12px',
        paddingBottom: '12px',
        background: '#0078D4',
        color: '#FFFFFF',
        borderRadius: '8px',
        fontWeight: 700,
        border: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        cursor: 'pointer',
        transition: 'opacity 0.2s',
        fontSize: '14px',
      }} onMouseEnter={(e) => (e.target.style.opacity = '0.9')} onMouseLeave={(e) => (e.target.style.opacity = '1')}>
        <span>+</span>
        <span>Add Asset</span>
      </button>
      <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <button onClick={() => setActive('settings')} style={{ display: 'flex', alignItems: 'center', paddingTop: '8px', paddingBottom: '8px', color: '#5F6B7A', background: 'none', border: 'none', cursor: 'pointer', transition: 'color 0.2s', fontSize: '16px' }} onMouseEnter={(e) => (e.target.style.color = '#1B2430')} onMouseLeave={(e) => (e.target.style.color = '#5F6B7A')}>
          <span style={{ marginRight: '12px', fontSize: '20px' }}>⚙️</span>
          <span style={{ fontSize: '16px', lineHeight: '1.6' }}>Settings</span>
        </button>
        <button style={{ display: 'flex', alignItems: 'center', paddingTop: '8px', paddingBottom: '8px', color: '#5F6B7A', background: 'none', border: 'none', cursor: 'pointer', transition: 'color 0.2s', fontSize: '16px' }} onMouseEnter={(e) => (e.target.style.color = '#1B2430')} onMouseLeave={(e) => (e.target.style.color = '#5F6B7A')}>
          <span style={{ marginRight: '12px', fontSize: '20px' }}>💬</span>
          <span style={{ fontSize: '16px', lineHeight: '1.6' }}>Support</span>
        </button>
      </div>
    </div>
  </aside>
);

export const Header = ({ 
  sidebarWidth = 0, 
  onProfileClick, 
  onLogoClick, 
  activeTopTab = 'portfolio', 
  activeSection = 'dashboard',
  onTopTabChange, 
  onNavigateToSection,
  onLogout,
  showToast,
  canGoBack = false,
  onGoBack
}) => {
  const { region, isIndia, isUS, toggleRegion } = useRegionVariant();
  const [showNotifications, setShowNotifications] = useState(false);
  const [primaryOwner, setPrimaryOwner] = useState(() => {
    const owners = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
    return owners.find(o => o.is_primary) || owners[0] || null;
  });

  useEffect(() => {
    const handleUpdate = () => {
      const owners = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
      setPrimaryOwner(owners.find(o => o.is_primary) || owners[0] || null);
    };

    window.addEventListener('mycfo:owners-updated', handleUpdate);
    window.addEventListener('mycfo:profile-photo-updated', handleUpdate);
    window.addEventListener('mycfo:assets-updated', handleUpdate);

    return () => {
      window.removeEventListener('mycfo:owners-updated', handleUpdate);
      window.removeEventListener('mycfo:profile-photo-updated', handleUpdate);
      window.removeEventListener('mycfo:assets-updated', handleUpdate);
    };
  }, []);

  const overdueCount = DB.getPageAudit ? (DB.getPageAudit()?.totalOverdue || 0) : 0;

  const topTabs = [
    { key: 'portfolio', label: 'Portfolio' },
    { key: 'assets', label: 'Assets' },
    { key: 'loan', label: 'Loan' },
    { key: 'insurance', label: 'Insurance' },
    { key: 'retirement', label: 'Retirement' },
    { key: 'finscore', label: 'FinScore' },
    { key: 'report', label: 'Report' },
  ];

  const isSettingsActive = activeSection === 'settings';

  const tabStyle = (tabKey) => ({
    fontSize: '13px',
    fontWeight: 700,
    color: (!isSettingsActive && activeTopTab === tabKey) ? theme.accent : '#6f7973',
    cursor: 'pointer',
    padding: '6px 0',
    borderRadius: 0,
    background: 'transparent',
    boxShadow: 'none',
    borderBottom: (!isSettingsActive && activeTopTab === tabKey) ? `1.5px solid ${theme.accent}` : '1.5px solid transparent',
    transition: 'color 0.2s, border-color 0.2s',
    borderLeft: 'none',
    borderRight: 'none',
    borderTop: 'none',
    outline: 'none',
  });

  return (
    <header className="app-header" style={{
      position: 'fixed',
      top: 0,
      right: 0,
      width: sidebarWidth ? `calc(100% - ${sidebarWidth})` : '100%',
      height: '64px',
      background: 'rgba(247, 250, 246, 0.7)',
      backdropFilter: 'blur(18px)',
      borderBottom: '1px solid rgba(190, 201, 194, 0.22)',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingLeft: '32px',
      paddingRight: '32px',
      zIndex: 40,
      boxShadow: '0 1px 0 rgba(255, 255, 255, 0.85), 0 8px 24px rgba(24, 28, 26, 0.02)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>

        <button
          type="button"
          onClick={onLogoClick}
          style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          aria-label="Go to homepage"
          title="MyCFO Homepage"
        >
          <img
            src="/mycfo-logo.png"
            alt="MyCFO"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              objectFit: 'cover',
              background: '#001f15',
              boxShadow: '0 3px 10px rgba(0, 45, 31, 0.25)',
              border: '1px solid rgba(16, 185, 129, 0.3)'
            }}
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
          <div style={{ display: 'grid', gap: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="app-header-logo-text" style={{ fontSize: '19px', fontWeight: 800, color: theme.accent, lineHeight: 1.05, letterSpacing: '-0.02em' }}>MyCFO</span>
              <span style={{
                fontSize: '10px',
                fontWeight: 800,
                color: '#004532',
                backgroundColor: 'rgba(0, 69, 50, 0.1)',
                padding: '1px 6px',
                borderRadius: '999px',
                border: '1px solid rgba(0, 69, 50, 0.2)'
              }}>V10.2</span>
            </div>
            <div className="app-header-tag" style={{ fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#6f7973' }}>Private Office</div>
          </div>
        </button>

        <nav className="app-header-nav" style={{ display: 'flex', gap: '20px', alignItems: 'center', whiteSpace: 'nowrap', overflowX: 'auto', maxWidth: '100%' }}>
          {topTabs.map((tab) => (
            <button key={tab.key} type="button" onClick={() => onTopTabChange?.(tab.key)} style={tabStyle(tab.key)}>
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="app-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        {/* Notification Bell with Popover */}
        <div style={{ position: 'relative' }}>
          <button 
            type="button" 
            onClick={() => setShowNotifications(prev => !prev)}
            style={{ 
              position: 'relative',
              background: showNotifications ? 'rgba(0, 69, 50, 0.08)' : 'transparent', 
              border: 'none', 
              color: showNotifications ? theme.accent : '#6f7973', 
              cursor: 'pointer', 
              transition: 'all 0.2s ease',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }} 
            onMouseEnter={(e) => {
              if (!showNotifications) e.currentTarget.style.background = 'rgba(0, 69, 50, 0.06)';
              e.currentTarget.style.color = '#181c1a';
            }} 
            onMouseLeave={(e) => {
              if (!showNotifications) e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = showNotifications ? theme.accent : '#6f7973';
            }}
            title={overdueCount > 0 ? `${overdueCount} Pages Require Data Import Update` : "All Pages Up to Date"}
            aria-label="Notifications"
            aria-expanded={showNotifications}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '22px', lineHeight: 1 }}>
              notifications
            </span>

            {/* Overdue Count Badge or Green Dot */}
            {overdueCount > 0 ? (
              <span style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: '16px',
                height: '16px',
                padding: '0 3px',
                borderRadius: '8px',
                backgroundColor: '#ba1a1a',
                color: '#ffffff',
                fontSize: '9px',
                fontWeight: 800,
                boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
              }}>
                {overdueCount}
              </span>
            ) : (
              <span style={{
                position: 'absolute',
                top: '5px',
                right: '5px',
                display: 'flex',
                height: '8px',
                width: '8px'
              }}>
                <span style={{
                  position: 'relative',
                  display: 'inline-flex',
                  borderRadius: '50%',
                  height: '8px',
                  width: '8px',
                  backgroundColor: '#00674e'
                }} />
              </span>
            )}
          </button>

          <NotificationPopover
            isOpen={showNotifications}
            onClose={() => setShowNotifications(false)}
            onNavigateToSection={onNavigateToSection}
            onNavigateToTab={onTopTabChange}
          />
        </div>

        {/* Google Drive Cloud Sync Button */}
        <GoogleSyncButton showToast={showToast} />

        {/* Settings Icon Button */}
        <button 
          id="header-settings-gear-btn"
          type="button" 
          onClick={() => {
            setShowNotifications(false);
            if (activeSection === 'settings') {
              if (onGoBack && canGoBack) {
                onGoBack();
              } else if (onTopTabChange) {
                onTopTabChange(activeTopTab || 'portfolio');
              } else if (onNavigateToSection) {
                onNavigateToSection('dashboard');
              }
            } else {
              if (onNavigateToSection) onNavigateToSection('settings');
            }
          }}
          style={{ 
            position: 'relative',
            background: isSettingsActive ? 'rgba(0, 69, 50, 0.12)' : 'transparent', 
            border: isSettingsActive ? '1px solid rgba(0, 69, 50, 0.35)' : '1px solid transparent', 
            color: isSettingsActive ? theme.accent : '#6f7973', 
            cursor: 'pointer', 
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: isSettingsActive ? '0 0 0 2px rgba(0, 69, 50, 0.15)' : 'none'
          }} 
          onMouseEnter={(e) => {
            if (!isSettingsActive) {
              e.currentTarget.style.background = 'rgba(0, 69, 50, 0.06)';
              e.currentTarget.style.color = '#181c1a';
            }
          }} 
          onMouseLeave={(e) => {
            if (!isSettingsActive) {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#6f7973';
            }
          }}
          title={isSettingsActive ? "Return to Dashboard" : "System Settings, Data Backup & Migration"}
          aria-label="Settings"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px', lineHeight: 1, transform: isSettingsActive ? 'rotate(45deg)' : 'none', transition: 'transform 0.3s ease' }}>
            settings
          </span>
        </button>

        {onLogout && (
          <button
            className="header-logout-btn"
            type="button"
            onClick={onLogout}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '20px',
              border: '1px solid rgba(186, 26, 26, 0.22)',
              background: 'transparent',
              color: '#ba1a1a',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600,
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(186, 26, 26, 0.06)';
              e.currentTarget.style.borderColor = '#ba1a1a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.borderColor = 'rgba(186, 26, 26, 0.22)';
            }}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '16px', lineHeight: 1 }}>logout</span>
            <span>Logout</span>
          </button>
        )}

        <button 
          type="button" 
          onClick={onProfileClick} 
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '8px', 
            padding: '3px 10px 3px 4px', 
            background: 'rgba(255, 255, 255, 0.9)', 
            border: '1px solid rgba(190, 201, 194, 0.45)', 
            borderRadius: '24px',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
            transition: 'all 0.2s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#ffffff';
            e.currentTarget.style.borderColor = '#004532';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.9)';
            e.currentTarget.style.borderColor = 'rgba(190, 201, 194, 0.45)';
          }}
          title={`Family Office Profile: ${primaryOwner?.name || 'Primary User'}`}
          aria-label="Family Office Profile"
        >
          <img 
            src={getFamilyAvatar(primaryOwner)} 
            alt={primaryOwner?.name || 'Profile'}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = generateInitialsAvatarSvg(primaryOwner?.name || 'User', 'Self');
            }}
            style={{ 
              width: 28, 
              height: 28, 
              borderRadius: '50%', 
              objectFit: 'cover',
              border: '1.5px solid #004532'
            }} 
          />
          <span className="header-profile-name" style={{ fontSize: '12px', fontWeight: 700, color: '#191c1a', maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {primaryOwner?.name ? primaryOwner.name.split(' ')[0] : 'Profile'}
          </span>
        </button>
      </div>
    </header>
  );
};

export const GlobalStyles = () => (
  <style>{`
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    html, body, #root {
      overflow-x: hidden;
      max-width: 100vw;
      width: 100%;
      background: ${theme.bg};
      color: ${theme.text};
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-synthesis: none;
      text-rendering: optimizeLegibility;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      min-height: 100vh;
    }

    h1, h2, h3, h4, h5, h6, .section-title, .syne {
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      letter-spacing: -0.02em;
      font-weight: 700;
    }

    p, span, div, button, input, select, textarea, label, td, th, a {
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }

    ::-webkit-scrollbar { width: 5px; height: 5px; }
    ::-webkit-scrollbar-track { background: ${theme.bg}; }
    ::-webkit-scrollbar-thumb { background: ${theme.border}; border-radius: 3px; }

    input, select, textarea {
      background: ${theme.surfaceAlt};
      border: 1px solid ${theme.border};
      color: ${theme.text};
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      outline: none;
      width: 100%;
      transition: border-color 0.2s;
    }

    input:focus, select:focus, textarea:focus {
      border-color: ${theme.accent};
      box-shadow: 0 0 0 2px ${theme.accent}22;
    }

    select option { background: ${theme.surface}; }

    .page-title {
      font-size: 22px;
      line-height: 1.15;
      font-weight: 700;
      letter-spacing: -0.025em;
      color: ${theme.text};
    }

    .page-subtitle {
      font-size: 13px;
      line-height: 1.7;
      color: ${theme.textMuted};
    }

    .glass-card {
      border-radius: 16px;
    }

    .dashboard-page {
      display: grid;
      gap: 32px;
      padding-bottom: 32px;
    }

    .dashboard-section {
      display: grid;
      gap: 16px;
    }

    .section-header {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.16em;
      color: ${theme.textMuted};
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }

    .section-header::after {
      content: '';
      width: 22px;
      height: 1px;
      background: rgba(111, 121, 115, 0.35);
    }

    /* ─── Modal Overlay & Box (Matches Compare Bank FD Modal) ─── */
    .modal-overlay, .mycfo-modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 31, 21, 0.72);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 9999;
      padding: 16px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .modal, .mycfo-modal-dialog {
      background: #ffffff;
      border: 1px solid rgba(190, 201, 194, 0.45);
      border-radius: 24px;
      box-shadow: 0 25px 50px -12px rgba(0, 31, 21, 0.35), 0 0 1px rgba(0, 0, 0, 0.1);
      width: 100%;
      max-height: min(92vh, calc(100dvh - 32px));
      box-sizing: border-box;
      margin: auto;
      overflow: hidden;
      padding: 0;
      position: relative;
      display: flex;
      flex-direction: column;
      animation: modalScaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }

    /* ─── Shared Button System ─── */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-weight: 600;
      font-size: 13px;
      border-radius: 8px;
      padding: 10px 18px;
      cursor: pointer;
      transition: all 0.2s ease;
      border: 1px solid transparent;
      line-height: 1.2;
      text-decoration: none;
    }

    .btn:active {
      transform: scale(0.97);
    }

    .btn-primary {
      background: ${theme.accent};
      color: #FFFFFF;
    }

    .btn-primary:hover {
      background: ${theme.accent}ee;
      opacity: 0.95;
    }

    .btn-secondary {
      background: ${theme.surfaceAlt};
      border-color: ${theme.border};
      color: ${theme.text};
    }

    .btn-secondary:hover {
      background: ${theme.border}44;
    }

    .btn-danger {
      background: ${theme.accentRed};
      color: #FFFFFF;
    }

    .btn-danger:hover {
      background: #a31818;
    }

    .btn-ghost {
      background: transparent;
      color: ${theme.accent};
      border: none;
    }

    .btn-ghost:hover {
      background: ${theme.border}33;
    }

    .btn-icon {
      padding: 8px;
      width: 32px;
      height: 32px;
      border-radius: 50%;
    }

    .btn-sm {
      padding: 6px 12px;
      font-size: 11px;
    }

    /* ─── Typography & Form Labels ─── */
    .page-card-title {
      font-size: 18px;
      font-weight: 700;
      color: ${theme.text};
      margin: 0;
    }

    .page-section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${theme.textMuted};
    }

    .form-label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: ${theme.textMuted};
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideUp {
      from { transform: translateY(24px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }

    .disclosure-content {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.3s ease-out;
    }
    .disclosure-content.open {
      max-height: 1000px;
    }

    /* ─── Drawer System ─── */
    .drawer {
      transition: visibility 0s 0.3s, opacity 0.3s ease-out;
      visibility: hidden;
      opacity: 0;
    }
    .drawer.open {
      transition: visibility 0s, opacity 0.3s ease-out;
      visibility: visible;
      opacity: 1;
    }
    .drawer-backdrop {
      transition: opacity 0.3s ease-out;
    }
    .drawer-panel {
      transform: translateX(100%);
      transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .drawer.open .drawer-panel {
      transform: translateX(0);
    }

    /* ─── Toast System ─── */
    .toast {
      position: fixed;
      bottom: 32px;
      right: 32px;
      z-index: 9999;
      background: ${theme.surface};
      color: ${theme.text};
      border: 1px solid ${theme.border};
      padding: 12px 24px;
      border-radius: 12px;
      box-shadow: 0 16px 32px -8px rgba(24, 28, 26, 0.12), 0 0 1px rgba(24, 28, 26, 0.08);
      font-size: 13px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 10px;
      animation: slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    .toast-success {
      border-left: 4px solid #004532;
    }

    .toast-error {
      border-left: 4px solid #ba1a1a;
      background: #ffdad6;
      color: #410002;
    }

    .toast-info {
      border-left: 4px solid #002d1f;
    }
  `}</style>
);
