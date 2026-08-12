import React, { useState, useEffect, useRef } from 'react';

const ASSET_PAGES = [
  { id: 'stocks', label: 'Stocks', icon: '📈' },
  { id: 'mf', label: 'Mutual Funds', icon: '📊' },
  { id: 'fd', label: 'Fixed Deposits', icon: '💰' },
  { id: 'bonds', label: 'Bonds', icon: '📃' },
  { id: 'commodities', label: 'Commodities', icon: '🪙' },
  { id: 'pms', label: 'PMS & Alternatives', icon: '💼' },
  { id: 'property', label: 'Real Estate', icon: '🏠' },
  { id: 'loans', label: 'Loans & EMI', icon: '🏦' },
  { id: 'insurance', label: 'Insurance', icon: '🛡️' },
  { id: 'retirals', label: 'Retirement Benefits', icon: '🧓' },
  { id: 'savings', label: 'Savings Accounts', icon: '🏦' },
];

export const NotificationPopover = ({
  isOpen,
  onClose,
  onNavigateToSection,
  onNavigateToTab
}) => {
  const popoverRef = useRef(null);
  const [lastRefreshed, setLastRefreshed] = useState(() => {
    return localStorage.getItem('mycfo_last_data_refresh') || null;
  });
  const [justUpdated, setJustUpdated] = useState(false);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleMarkAsUpdated = () => {
    const nowISO = new Date().toISOString();
    localStorage.setItem('mycfo_last_data_refresh', nowISO);
    setLastRefreshed(nowISO);
    setJustUpdated(true);
    setTimeout(() => setJustUpdated(false), 4000);
  };

  const handleNavigate = (sectionId) => {
    if (onNavigateToSection) {
      onNavigateToSection(sectionId);
    }
    if (onNavigateToTab) {
      onNavigateToTab('portfolio');
    }
    onClose();
  };

  const handleOpenWorkspace = () => {
    if (onNavigateToSection) {
      onNavigateToSection('dashboard');
    }
    if (onNavigateToTab) {
      onNavigateToTab('assets');
    }
    onClose();
  };

  // Calculate refresh status
  const getRefreshStatus = () => {
    if (!lastRefreshed) {
      return { text: 'Update Recommended', isOverdue: true, daysText: 'First import required' };
    }
    const days = Math.floor((Date.now() - new Date(lastRefreshed).getTime()) / (1000 * 60 * 60 * 24));
    if (days === 0) {
      return { text: 'Up to Date', isOverdue: false, daysText: 'Updated today' };
    } else if (days < 30) {
      return { text: 'Current', isOverdue: false, daysText: `Updated ${days}d ago (Next in ${30 - days}d)` };
    } else {
      return { text: 'Refresh Due', isOverdue: true, daysText: `Updated ${days}d ago (> 30 days)` };
    }
  };

  const status = getRefreshStatus();

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full mt-2 w-[440px] max-w-[calc(100vw-32px)] bg-white rounded-2xl shadow-2xl border border-[#bec9c2]/40 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
      style={{
        boxShadow: '0 20px 50px -10px rgba(0, 45, 31, 0.22), 0 0 0 1px rgba(0, 45, 31, 0.08)',
        fontFamily: 'Inter, sans-serif'
      }}
    >
      {/* Popover Header */}
      <div className="px-5 py-4 bg-[#f8faf6] border-b border-[#bec9c2]/30 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#002d1f] flex items-center justify-center text-white shadow-sm">
            <span className="material-symbols-outlined text-[18px]">notifications</span>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#181c1a] leading-tight">
              Notifications & Alerts
            </h3>
            <p className="text-[11px] text-[#6f7973] font-medium">
              Portfolio Governance & Maintenance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
            status.isOverdue 
              ? 'bg-[#ffebee] text-[#ba1a1a] border-[#ffcdd2]' 
              : 'bg-[#e8f5e9] text-[#00674e] border-[#c8e6c9]'
          }`}>
            {status.text}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6f7973] hover:text-[#181c1a] hover:bg-[#ecefeb] transition-colors"
            title="Close"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>

      {/* Popover Content */}
      <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
        {/* Main 1-Month Update Notification Card */}
        <div className="relative overflow-hidden rounded-xl border border-[#b3efd4] bg-gradient-to-br from-[#f0fdf4] via-[#ffffff] to-[#f8faf6] p-4 shadow-sm">
          {/* Subtle decorative background glow */}
          <div className="absolute -right-8 -top-8 w-24 h-24 bg-[#b3efd4]/30 rounded-full blur-xl pointer-events-none" />

          <div className="flex items-start gap-3 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-[#004532] text-white flex items-center justify-center shrink-0 shadow-md">
              <span className="material-symbols-outlined text-[22px]">published_with_changes</span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h4 className="text-sm font-bold text-[#002d1f]">
                  Monthly Data Refresh Reminder
                </h4>
              </div>

              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#e8f5e9] text-[#004532] text-[11px] font-bold mb-2 border border-[#b3efd4]/50">
                <span className="material-symbols-outlined text-[14px]">event_repeat</span>
                <span>Frequency: Every 1 Month</span>
              </div>

              <p className="text-xs text-[#2e312f] leading-relaxed mb-3">
                Please <strong className="text-[#004532]">update all portfolio data every 1 month</strong> by using the <strong className="text-[#004532]">"Import Data"</strong> option across all asset pages to keep your Net Worth, CAGR returns, asset allocation, and financial health intelligence 100% accurate.
              </p>

              {/* Status info bar */}
              <div className="bg-white/80 backdrop-blur-sm rounded-lg p-2.5 border border-[#bec9c2]/30 mb-3 flex items-center justify-between text-[11px]">
                <span className="text-[#6f7973] font-medium flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-[#00674e]">history</span>
                  Last Refresh:
                </span>
                <span className="font-bold text-[#181c1a]">
                  {status.daysText}
                </span>
              </div>

              {/* Quick 1-Click Page Links */}
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6f7973] mb-2 flex items-center gap-1">
                  <span>Import Data on These Pages:</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ASSET_PAGES.map((page) => (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => handleNavigate(page.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white hover:bg-[#e8f5e9] text-[#2e312f] hover:text-[#004532] border border-[#bec9c2]/40 hover:border-[#b3efd4] text-[11px] font-semibold transition-all hover:scale-105 active:scale-95 shadow-xs"
                      title={`Go to ${page.label} page to import data`}
                    >
                      <span className="text-xs">{page.icon}</span>
                      <span>{page.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={handleOpenWorkspace}
            className="w-full py-2.5 px-4 rounded-xl bg-[#004532] hover:bg-[#002d1f] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-98"
          >
            <span className="material-symbols-outlined text-[16px]">file_upload</span>
            <span>Go to Asset Workspace to Import</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAsUpdated}
            className={`w-full py-2 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all ${
              justUpdated
                ? 'bg-[#e8f5e9] text-[#00674e] border-[#b3efd4]'
                : 'bg-white hover:bg-[#f8faf6] text-[#404944] hover:text-[#181c1a] border-[#bec9c2]/50'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] text-[#00674e]">
              {justUpdated ? 'task_alt' : 'check_circle'}
            </span>
            <span>{justUpdated ? 'Marked as Updated Today!' : 'Mark as Updated Today'}</span>
          </button>
        </div>

        {/* Informative Tip */}
        <div className="bg-[#f2f4f1] rounded-xl p-3 border border-[#bec9c2]/30 flex items-start gap-2.5 text-[11px] text-[#404944]">
          <span className="material-symbols-outlined text-[16px] text-[#004532] shrink-0 mt-0.5">
            lightbulb
          </span>
          <p className="leading-snug">
            <strong>Pro Tip:</strong> Upload your monthly CAS statement, broker Excel exports, or bank spreadsheets using the pre-configured templates for 100% automated parsing.
          </p>
        </div>
      </div>
    </div>
  );
};

export default NotificationPopover;
