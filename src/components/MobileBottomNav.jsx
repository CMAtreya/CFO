import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { getFamilyAvatar, generateInitialsAvatarSvg } from '../utils/avatarHelper';
import { useModalScrollLock } from './SharedComponents';

export default function MobileBottomNav({
  activeSection = 'dashboard',
  activeTopTab = 'portfolio',
  onNavigateToSection,
  onTopTabChange,
  onLogout,
  onProfileClick,
  currencySymbol = '₹'
}) {
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);
  const [showAssetsPicker, setShowAssetsPicker] = useState(false);

  // Background page scroll lock when bottom sheet popups are open
  useModalScrollLock(showAssetsPicker || showMoreDrawer);

  // Active state matching
  const isDashboardActive = activeSection === 'dashboard' && (activeTopTab === 'portfolio' || !activeTopTab);
  const isAssetsActive = (activeSection === 'dashboard' && activeTopTab === 'assets') || 
    ['savings', 'fd', 'stocks', 'mf', 'bonds', 'commodities', 'pms', 'property', 'retirals'].includes(activeSection);
  const isLoansActive = (activeSection === 'dashboard' && activeTopTab === 'loan') || activeSection === 'loans';
  const isReportsActive = (activeSection === 'dashboard' && activeTopTab === 'report') || activeSection === 'reports';
  const isMoreActive = showMoreDrawer || 
    ['settings', 'owners', 'profile'].includes(activeSection) || 
    ['insurance', 'retirement', 'finscore', 'snapshots', 'interest'].includes(activeTopTab);

  const handleNav = (section, tab) => {
    setShowMoreDrawer(false);
    setShowAssetsPicker(false);
    if (tab) {
      if (onTopTabChange) onTopTabChange(tab);
      if (onNavigateToSection && section !== 'dashboard') onNavigateToSection('dashboard');
    } else if (section) {
      if (onNavigateToSection) onNavigateToSection(section);
    }
  };

  const assetCategories = [
    { id: 'stocks', label: 'Stocks & Equities', icon: 'trending_up', color: '#004532' },
    { id: 'mf', label: 'Mutual Funds', icon: 'pie_chart', color: '#1b6b51' },
    { id: 'fd', label: 'Fixed Deposits', icon: 'account_balance', color: '#725c00' },
    { id: 'savings', label: 'Savings & Bank', icon: 'savings', color: '#006a6a' },
    { id: 'bonds', label: 'Bonds & Debentures', icon: 'description', color: '#43657b' },
    { id: 'commodities', label: 'Commodities & Gold', icon: 'toll', color: '#a36100' },
    { id: 'property', label: 'Real Estate / Land', icon: 'apartment', color: '#535f70' },
    { id: 'pms', label: 'PMS & Alternates', icon: 'work', color: '#7c4d79' },
    { id: 'retirals', label: 'Retirals & Gratuity', icon: 'military_tech', color: '#ba1a1a' },
  ];

  const moreItems = [
    { id: 'insurance', type: 'tab', label: 'Insurance Protection', icon: 'shield', desc: 'Life, health and term coverage' },
    { id: 'retirement', type: 'tab', label: 'Retirement Planner', icon: 'hourglass_top', desc: 'Corpus projection & runout' },
    { id: 'finscore', type: 'tab', label: 'Financial Health Score', icon: 'speed', desc: 'Health rating & safety ratios' },
    { id: 'snapshots', type: 'tab', label: 'Wealth Snapshots', icon: 'photo_camera', desc: 'Historical periodic balance' },
    { id: 'interest', type: 'tab', label: 'Interest Calculator', icon: 'calculate', desc: 'Compound & loan interest' },
    { id: 'owners', type: 'section', label: 'Family Members', icon: 'groups', desc: 'Manage member portfolios' },
    { id: 'settings', type: 'section', label: 'App Settings & Security', icon: 'settings', desc: 'Security, backups & sync' },
    { id: 'profile', type: 'section', label: 'User Profile', icon: 'account_circle', desc: 'KYC & credentials' },
  ];

  return (
    <>
      {/* ── Fixed Mobile Bottom Nav Bar ────────────────────────────── */}
      <nav
        className="mobile-bottom-nav"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 'calc(62px + env(safe-area-inset-bottom, 0px))',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(0, 45, 31, 0.12)',
          boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.06)',
          display: 'none', // Overridden in mobile.css via media query
          gridTemplateColumns: 'repeat(5, 1fr)',
          alignItems: 'center',
          justifyContent: 'space-around',
          zIndex: 9990,
          userSelect: 'none',
        }}
        aria-label="Mobile Navigation"
      >
        {/* 1. Dashboard */}
        <button
          type="button"
          onClick={() => handleNav('dashboard', 'portfolio')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            cursor: 'pointer',
            color: isDashboardActive ? '#004532' : '#6f7973',
            transition: 'all 0.18s ease',
          }}
        >
          <div
            style={{
              padding: '3px 14px',
              borderRadius: '16px',
              background: isDashboardActive ? 'rgba(0, 69, 50, 0.12)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '22px',
                fontWeight: isDashboardActive ? 700 : 400,
                color: isDashboardActive ? '#004532' : '#6f7973',
              }}
            >
              dashboard
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: isDashboardActive ? 700 : 500,
              marginTop: '2px',
              letterSpacing: '-0.01em',
            }}
          >
            Dashboard
          </span>
        </button>

        {/* 2. Assets (Workspace or Quick Picker) */}
        <button
          type="button"
          onClick={() => {
            if (isAssetsActive) {
              setShowAssetsPicker(prev => !prev);
            } else {
              handleNav('dashboard', 'assets');
            }
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            cursor: 'pointer',
            color: isAssetsActive ? '#004532' : '#6f7973',
            transition: 'all 0.18s ease',
          }}
        >
          <div
            style={{
              padding: '3px 14px',
              borderRadius: '16px',
              background: isAssetsActive ? 'rgba(0, 69, 50, 0.12)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '22px',
                fontWeight: isAssetsActive ? 700 : 400,
                color: isAssetsActive ? '#004532' : '#6f7973',
              }}
            >
              account_balance_wallet
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: isAssetsActive ? 700 : 500,
              marginTop: '2px',
              letterSpacing: '-0.01em',
            }}
          >
            Assets
          </span>
        </button>

        {/* 3. Loans / Liabilities */}
        <button
          type="button"
          onClick={() => handleNav('dashboard', 'loan')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            cursor: 'pointer',
            color: isLoansActive ? '#ba1a1a' : '#6f7973',
            transition: 'all 0.18s ease',
          }}
        >
          <div
            style={{
              padding: '3px 14px',
              borderRadius: '16px',
              background: isLoansActive ? 'rgba(186, 26, 26, 0.12)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '22px',
                fontWeight: isLoansActive ? 700 : 400,
                color: isLoansActive ? '#ba1a1a' : '#6f7973',
              }}
            >
              credit_card
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: isLoansActive ? 700 : 500,
              marginTop: '2px',
              letterSpacing: '-0.01em',
            }}
          >
            Loans
          </span>
        </button>

        {/* 4. Reports */}
        <button
          type="button"
          onClick={() => handleNav('dashboard', 'report')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            cursor: 'pointer',
            color: isReportsActive ? '#004532' : '#6f7973',
            transition: 'all 0.18s ease',
          }}
        >
          <div
            style={{
              padding: '3px 14px',
              borderRadius: '16px',
              background: isReportsActive ? 'rgba(0, 69, 50, 0.12)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '22px',
                fontWeight: isReportsActive ? 700 : 400,
                color: isReportsActive ? '#004532' : '#6f7973',
              }}
            >
              description
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: isReportsActive ? 700 : 500,
              marginTop: '2px',
              letterSpacing: '-0.01em',
            }}
          >
            Reports
          </span>
        </button>

        {/* 5. More */}
        <button
          type="button"
          onClick={() => setShowMoreDrawer(prev => !prev)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            background: 'none',
            border: 'none',
            padding: '4px 0',
            cursor: 'pointer',
            color: isMoreActive ? '#004532' : '#6f7973',
            transition: 'all 0.18s ease',
          }}
        >
          <div
            style={{
              padding: '3px 14px',
              borderRadius: '16px',
              background: isMoreActive ? 'rgba(0, 69, 50, 0.12)' : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '22px',
                fontWeight: isMoreActive ? 700 : 400,
                color: isMoreActive ? '#004532' : '#6f7973',
              }}
            >
              grid_view
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: isMoreActive ? 700 : 500,
              marginTop: '2px',
              letterSpacing: '-0.01em',
            }}
          >
            More
          </span>
        </button>
      </nav>

      {/* ── Quick Assets Picker Bottom Sheet ───────────────────────── */}
      {showAssetsPicker && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 31, 21, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            boxSizing: 'border-box',
          }}
          onClick={() => setShowAssetsPicker(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '560px',
              background: '#ffffff',
              borderRadius: '24px 24px 0 0',
              padding: '20px 16px calc(76px + env(safe-area-inset-bottom, 16px)) 16px',
              boxShadow: '0 -10px 40px rgba(0, 31, 21, 0.3)',
              maxHeight: 'min(85vh, 85dvh)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              overscrollBehavior: 'contain',
              WebkitOverflowScrolling: 'touch',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
              <div style={{ width: '40px', height: '4px', background: '#d0d5dd', borderRadius: '999px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#002d1f' }}>Assets & Portfolios</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#6f7973' }}>Jump directly into asset ledgers</p>
              </div>
              <button
                type="button"
                onClick={() => handleNav('dashboard', 'assets')}
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#004532',
                  background: 'rgba(0, 69, 50, 0.08)',
                  padding: '6px 14px',
                  borderRadius: '100px',
                  border: 'none',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                All Assets
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', width: '100%', boxSizing: 'border-box' }}>
              {assetCategories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleNav(cat.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 12px',
                    borderRadius: '14px',
                    background: '#f8faf7',
                    border: '1px solid rgba(0, 45, 31, 0.08)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    minWidth: 0,
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '10px',
                      background: `${cat.color}15`,
                      color: cat.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                      {cat.icon}
                    </span>
                  </div>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#181c1a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {cat.label}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── More Options Bottom Sheet ──────────────────────────────── */}
      {showMoreDrawer && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 31, 21, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            boxSizing: 'border-box',
          }}
          onClick={() => setShowMoreDrawer(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '560px',
              background: '#ffffff',
              borderRadius: '24px 24px 0 0',
              padding: '20px 16px calc(80px + env(safe-area-inset-bottom, 16px)) 16px',
              boxShadow: '0 -10px 40px rgba(0, 31, 21, 0.3)',
              maxHeight: 'min(85vh, 85dvh)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              overscrollBehavior: 'contain',
              WebkitOverflowScrolling: 'touch',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab handle */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
              <div style={{ width: '40px', height: '4px', background: '#d0d5dd', borderRadius: '999px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#002d1f' }}>Private Office Tools</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#6f7973' }}>Protection, planning & settings</p>
              </div>
              <button
                type="button"
                onClick={() => setShowMoreDrawer(false)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: '#f1f4f0',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#404944',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
              </button>
            </div>

            {/* List of tools */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', boxSizing: 'border-box' }}>
              {moreItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.type === 'tab') {
                      handleNav('dashboard', item.id);
                    } else {
                      handleNav(item.id);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: '#f8faf7',
                    border: '1px solid rgba(0, 45, 31, 0.06)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box'
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: 'rgba(0, 69, 50, 0.08)',
                      color: '#004532',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '22px' }}>
                      {item.icon}
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#181c1a' }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: '11px', color: '#6f7973', marginTop: '2px' }}>
                      {item.desc}
                    </div>
                  </div>
                  <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#a0aaa3', flexShrink: 0 }}>
                    chevron_right
                  </span>
                </button>
              ))}

              {/* Logout item */}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreDrawer(false);
                    onLogout();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: 'rgba(186, 26, 26, 0.06)',
                    border: '1px solid rgba(186, 26, 26, 0.15)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    marginTop: '8px',
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: 'rgba(186, 26, 26, 0.12)',
                      color: '#ba1a1a',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '22px' }}>
                      logout
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#ba1a1a' }}>
                      Lock & Sign Out
                    </div>
                    <div style={{ fontSize: '11px', color: '#904a42', marginTop: '2px' }}>
                      Terminate secure local session
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
