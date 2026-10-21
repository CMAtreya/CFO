import React, { useState, useEffect, useRef } from 'react';
import { DB } from '../utils/db';
import { formatDateLocalized } from '../utils/localeConfig';

function formatAuditDate(isoString) {
  if (!isoString) return 'Never updated';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Never updated';
    
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    if (isToday) return `Today, ${timeStr}`;
    if (isYesterday) return `Yesterday, ${timeStr}`;
    
    return `${formatDateLocalized(d, 'short')}, ${timeStr}`;
  } catch (e) {
    return 'Never updated';
  }
}

export const NotificationPopover = ({
  isOpen,
  onClose,
  onNavigateToSection,
  onNavigateToTab
}) => {
  const popoverRef = useRef(null);
  const [auditData, setAuditData] = useState(() => DB.getPageAudit());
  const [activeTab, setActiveTab] = useState('needing_update');
  const [justUpdated, setJustUpdated] = useState(false);

  const refreshAudit = () => {
    const audit = DB.getPageAudit();
    setAuditData(audit);
    if (audit.needingUpdate.length === 0 && activeTab === 'needing_update') {
      setActiveTab('all');
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshAudit();
    }
  }, [isOpen]);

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

  const handleMarkAllUpdated = () => {
    DB.markAllPagesUpdatedToday();
    refreshAudit();
    setJustUpdated(true);
    setTimeout(() => setJustUpdated(false), 3500);
  };

  const handleMarkSinglePageUpdated = (e, table) => {
    e.stopPropagation();
    DB.markPageUpdatedToday(table);
    refreshAudit();
  };

  const handleNavigate = (page) => {
    if (onNavigateToSection) {
      onNavigateToSection(page.section || page.id);
    }
    if (onNavigateToTab) {
      onNavigateToTab(page.tab || 'portfolio');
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

  if (!isOpen) return null;

  const { needingUpdate, upToDate, allPages, totalOverdue } = auditData;
  const displayedPages = activeTab === 'needing_update' 
    ? needingUpdate 
    : activeTab === 'up_to_date' 
      ? upToDate 
      : allPages;

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full mt-2 w-[470px] max-w-[calc(100vw-24px)] bg-white rounded-2xl shadow-2xl border border-[#bec9c2]/40 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
      style={{
        boxShadow: '0 20px 50px -10px rgba(0, 45, 31, 0.22), 0 0 0 1px rgba(0, 45, 31, 0.08)',
        fontFamily: 'Inter, sans-serif'
      }}
    >
      {/* Popover Header */}
      <div className="px-5 py-4 bg-[#f8faf6] border-b border-[#bec9c2]/30 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#002d1f] flex items-center justify-center text-white shadow-xs">
            <span className="material-symbols-outlined text-[18px]">notifications</span>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#181c1a] leading-tight">
              Import & Data Freshness Alerts
            </h3>
            <p className="text-[11px] text-[#6f7973] font-medium">
              Live Database Timestamp Monitoring
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
            totalOverdue > 0 
              ? 'bg-[#ffebee] text-[#ba1a1a] border-[#ffcdd2]' 
              : 'bg-[#e8f5e9] text-[#00674e] border-[#c8e6c9]'
          }`}>
            {totalOverdue > 0 ? `${totalOverdue} Pages Need Update` : 'All Pages Up to Date'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6f7973] hover:text-[#181c1a] hover:bg-[#ecefeb] transition-colors cursor-pointer border-none bg-transparent"
            title="Close"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>

      {/* Popover Content */}
      <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
        
        {/* Highlight Section: Specific Pages Needing Update */}
        {totalOverdue > 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">warning</span>
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-extrabold text-amber-950 uppercase tracking-wide m-0 mb-1">
                  Pages That Must Be Updated ({totalOverdue})
                </h4>
                <p className="text-[11px] text-amber-900 leading-relaxed m-0 font-medium">
                  Referring to your database import dates, only these <strong>{totalOverdue} pages</strong> are overdue or have not been imported in the last 30 days:
                </p>
              </div>
            </div>

            {/* Compact Quick Jump Badges for Overdue Pages */}
            <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t border-amber-200/60">
              {needingUpdate.map(page => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => handleNavigate(page)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-amber-100 text-[#573500] border border-amber-300 text-[11px] font-bold transition-all shadow-2xs hover:scale-102 cursor-pointer"
                  title={`Click to open ${page.label} page to import data`}
                >
                  <span className="material-symbols-outlined text-[13px] text-amber-800">{page.icon}</span>
                  <span>{page.label}</span>
                  <span className="text-[9px] text-[#ba1a1a] bg-rose-50 px-1 rounded font-black ml-0.5">
                    {page.daysAgo !== null ? `${page.daysAgo}d ago` : 'Empty'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[#b3efd4] bg-[#f0fdf4] p-4 flex items-start gap-3 shadow-xs">
            <div className="w-8 h-8 rounded-lg bg-[#004532] text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-[#002d1f] uppercase tracking-wide m-0 mb-0.5">
                All Pages 100% Up to Date
              </h4>
              <p className="text-[11px] text-[#2e312f] leading-relaxed m-0">
                All asset and liability pages have been refreshed in your database within the last 30 days. Projections and Net Worth metrics are fully synchronized.
              </p>
            </div>
          </div>
        )}

        {/* Tab Navigation Filter */}
        <div className="flex border-b border-[#bec9c2]/30 gap-1 pb-1">
          <button
            type="button"
            onClick={() => setActiveTab('needing_update')}
            className={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors cursor-pointer border-none ${
              activeTab === 'needing_update'
                ? 'bg-[#004532] text-white'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            Needs Update ({needingUpdate.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('up_to_date')}
            className={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors cursor-pointer border-none ${
              activeTab === 'up_to_date'
                ? 'bg-[#004532] text-white'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            Up to Date ({upToDate.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors cursor-pointer border-none ${
              activeTab === 'all'
                ? 'bg-[#004532] text-white'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            All Pages ({allPages.length})
          </button>
        </div>

        {/* Page List with exact database timestamps and actions */}
        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
          {displayedPages.length === 0 ? (
            <div className="text-center py-6 text-xs text-[#6f7973] font-medium bg-[#f8faf6] rounded-xl border border-dashed border-[#bec9c2]/40">
              No pages in this view.
            </div>
          ) : (
            displayedPages.map((page) => (
              <div
                key={page.id}
                onClick={() => handleNavigate(page)}
                className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  page.isOverdue 
                    ? 'bg-rose-50/40 border-rose-200/80 hover:bg-rose-50' 
                    : 'bg-white border-[#bec9c2]/30 hover:bg-[#f8faf6]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    page.isOverdue ? 'bg-rose-100 text-rose-800' : 'bg-[#e1f0da] text-[#1b6b51]'
                  }`}>
                    <span className="material-symbols-outlined text-[17px]">{page.icon}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#181c1a] truncate block">
                        {page.label}
                      </span>
                      <span className="text-[10px] text-[#6f7973]">
                        ({page.recordCount} records)
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="material-symbols-outlined text-[11px] text-[#6f7973]">schedule</span>
                      <span className={`text-[10px] font-semibold ${
                        page.isOverdue ? 'text-[#ba1a1a]' : 'text-[#00674e]'
                      }`}>
                        {formatAuditDate(page.lastUpdated)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleMarkSinglePageUpdated(e, page.table)}
                    className="p-1 rounded-md text-[#6f7973] hover:text-[#00674e] hover:bg-[#e8f5e9] text-[11px] transition-colors border-none bg-transparent cursor-pointer"
                    title="Mark this page updated today"
                  >
                    <span className="material-symbols-outlined text-[16px]">check</span>
                  </button>
                  <span className="px-2 py-1 rounded bg-[#004532] text-white text-[10px] font-bold hover:bg-[#002d1f] transition-colors flex items-center gap-0.5">
                    <span>Update</span>
                    <span className="material-symbols-outlined text-[11px]">arrow_forward</span>
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-col gap-2 pt-2 border-t border-[#bec9c2]/30">
          <button
            type="button"
            onClick={handleOpenWorkspace}
            className="w-full py-2.5 px-4 rounded-xl bg-[#004532] hover:bg-[#002d1f] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[16px]">file_upload</span>
            <span>Go to Asset Workspace to Import</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAllUpdated}
            className={`w-full py-2 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
              justUpdated
                ? 'bg-[#e8f5e9] text-[#00674e] border-[#b3efd4]'
                : 'bg-white hover:bg-[#f8faf6] text-[#404944] hover:text-[#181c1a] border-[#bec9c2]/50'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] text-[#00674e]">
              {justUpdated ? 'task_alt' : 'done_all'}
            </span>
            <span>{justUpdated ? 'All 12 Pages Marked Updated Today!' : 'Mark All Pages Updated Today'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};

export default NotificationPopover;
