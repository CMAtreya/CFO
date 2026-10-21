import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getRegionLocale } from '../utils/localeConfig';

export default function ChooseBackupModal({
  isOpen,
  onClose,
  distinctVersions = [],
  totalFiles = 0,
  onSelectBackup,
  isLoading = false,
  title = 'Choose Cloud Backup Version',
  description = 'Select which backup version from your Google Drive you would like to restore into your workspace.'
}) {
  const [selectedId, setSelectedId] = useState(() => distinctVersions[0]?.id || null);
  const [expandedDetailsId, setExpandedDetailsId] = useState(null);

  useEffect(() => {
    if (distinctVersions && distinctVersions.length > 0) {
      if (!selectedId || !distinctVersions.some(v => v.id === selectedId)) {
        setSelectedId(distinctVersions[0].id);
      }
    }
  }, [distinctVersions, selectedId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const activeSelected = distinctVersions.find(v => v.id === selectedId) || distinctVersions[0] || null;
  const duplicateMergedCount = Math.max(0, totalFiles - distinctVersions.length);

  const handleConfirmRestore = async () => {
    if (!activeSelected) return;
    if (onSelectBackup) {
      await onSelectBackup(activeSelected);
    }
  };

  const formatRelativeTime = (isoString) => {
    if (!isoString) return 'Recent';
    try {
      const date = new Date(isoString);
      const diffMs = Date.now() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins} min ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours} hr ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 30) return `${diffDays} days ago`;
      return date.toLocaleDateString(getRegionLocale(), { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return 'Recent';
    }
  };

  const formatAbsoluteTime = (isoString) => {
    if (!isoString) return '';
    try {
      return new Date(isoString).toLocaleString(getRegionLocale(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  };

  const modalContent = (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onClose();
        }
      }}
      className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-fadeIn" 
      style={{ 
        fontFamily: 'Inter, sans-serif',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99999,
        overflowY: 'auto'
      }}
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95"
        style={{
          margin: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)'
        }}
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 pb-4 border-b border-[#bec9c2]/30 flex items-center justify-between bg-gradient-to-r from-[#f0fdf4] to-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#004532] text-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-2xl">cloud_sync</span>
            </div>
            <div>
              <h3 className="text-base font-black text-[#002d1f] m-0 flex items-center gap-2">
                <span>{title}</span>
                {distinctVersions.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#dcfce7] text-[#004532] border border-[#86efac]">
                    {distinctVersions.length} Unique {distinctVersions.length === 1 ? 'Version' : 'Versions'}
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#6f7973] m-0 mt-0.5">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="w-8 h-8 rounded-full text-[#6f7973] hover:text-[#181c1a] hover:bg-[#f1f5f9] transition-colors flex items-center justify-center border-none bg-transparent cursor-pointer disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Deduplication & Info Alert Banner */}
        {duplicateMergedCount > 0 && (
          <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-2xl bg-[#f0fdf4] border border-[#b3efd4] text-[11px] text-[#004532] flex items-center gap-2 shrink-0 shadow-2xs">
            <span className="material-symbols-outlined text-[18px] text-[#00a86b] shrink-0">auto_awesome</span>
            <div className="leading-snug">
              <strong>Smart Deduplication Active:</strong> {duplicateMergedCount} backup {duplicateMergedCount === 1 ? 'file with identical contents and tables was' : 'files with identical contents and tables were'} automatically grouped so you only choose between truly distinct versions.
            </div>
          </div>
        )}

        {/* Versions List Scroll Area */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-3.5 flex-1">
          {distinctVersions.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#f1f5f9] text-[#64748b] flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl">cloud_off</span>
              </div>
              <div>
                <h4 className="text-xs font-bold text-[#191c1a] m-0">No Backups Found</h4>
                <p className="text-xs text-[#6f7973] m-0 mt-1">No database backups were detected in your Google Drive ("MyCFO Backups" folder).</p>
              </div>
            </div>
          ) : (
            distinctVersions.map((version, index) => {
              const isSelected = (selectedId === version.id) || (!selectedId && index === 0);
              const isExpanded = expandedDetailsId === version.id;
              const summaryKeys = Object.keys(version.tableSummary || {}).filter(k => version.tableSummary[k] > 0);

              return (
                <div
                  key={version.id}
                  onClick={() => !isLoading && setSelectedId(version.id)}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer relative ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#f0fdf4] to-white border-[#00e599] ring-2 ring-[#00e599]/30 shadow-md'
                      : 'bg-[#f8faf6] hover:bg-white border-[#bec9c2]/40 hover:border-[#004532]/30 shadow-2xs'
                  }`}
                >
                  {/* Top Row: Radio + Date + Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Custom Radio Icon */}
                      <div className="pt-0.5">
                        <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                          isSelected ? 'border-[#00a86b] bg-[#00a86b] text-white' : 'border-[#bec9c2] bg-white'
                        }`}>
                          {isSelected && <span className="material-symbols-outlined text-[13px] font-black">check</span>}
                        </div>
                      </div>

                      {/* Version Metadata */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-black text-[#002d1f]">
                            {formatAbsoluteTime(version.modifiedTime)}
                          </span>
                          <span className="text-[11px] font-bold text-[#00a86b] bg-[#dcfce7] px-2 py-0.5 rounded-md">
                            {formatRelativeTime(version.modifiedTime)}
                          </span>
                          {version.isLatest && (
                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <span>★</span> Latest Version (Recommended)
                            </span>
                          )}
                        </div>

                        {/* File Name & User info */}
                        <div className="text-[11px] text-[#6f7973] flex items-center gap-2 mt-1 flex-wrap">
                          <span className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-[#bec9c2]/40 text-[#404944]">
                            {version.name}
                          </span>
                          <span>•</span>
                          <span>Size: <strong>{version.sizeFormatted}</strong></span>
                          {version.exportedBy && (
                            <>
                              <span>•</span>
                              <span>Exported by: <strong>{version.exportedBy}</strong></span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Duplicate Snapshot Indicator Badge */}
                    {version.duplicateCount > 0 && (
                      <span className="shrink-0 text-[10px] font-bold text-[#64748b] bg-white border border-[#cbd5e1] px-2 py-1 rounded-lg" title="Multiple identical snapshots were saved with the exact same data">
                        +{version.duplicateCount} duplicate copy
                      </span>
                    )}
                  </div>

                  {/* Middle: Record Stats and Category Chips */}
                  <div className="mt-3.5 pt-3 border-t border-[#bec9c2]/25 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div className="bg-white/80 p-2 rounded-xl border border-[#bec9c2]/30">
                      <span className="text-[10px] text-[#6f7973] block">Total Database Records</span>
                      <strong className="text-sm font-black text-[#004532]">
                        {version.totalRecords !== null ? `${version.totalRecords} items` : 'Secured'}
                      </strong>
                    </div>

                    <div className="bg-white/80 p-2 rounded-xl border border-[#bec9c2]/30">
                      <span className="text-[10px] text-[#6f7973] block">Tables Covered</span>
                      <strong className="text-sm font-black text-[#004532]">
                        {version.tableCount || summaryKeys.length || 17} Tables
                      </strong>
                    </div>

                    <div className="bg-white/80 p-2 rounded-xl border border-[#bec9c2]/30 col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-[#6f7973] block">Family Members</span>
                      <strong className="text-xs font-bold text-[#004532] truncate block">
                        {version.members?.length > 0 ? version.members.join(', ') : 'Registered Owners'}
                      </strong>
                    </div>
                  </div>

                  {/* Table Breakdown Chips preview */}
                  {summaryKeys.length > 0 && (
                    <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                      {summaryKeys.slice(0, 6).map(key => (
                        <span key={key} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#bec9c2]/40 text-[#404944]">
                          {key.toUpperCase()}: <span className="text-[#004532]">{version.tableSummary[key]}</span>
                        </span>
                      ))}
                      {summaryKeys.length > 6 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedDetailsId(isExpanded ? null : version.id);
                          }}
                          className="text-[10px] font-bold text-[#004532] hover:underline bg-transparent border-none cursor-pointer p-0"
                        >
                          {isExpanded ? 'Hide tables' : `+${summaryKeys.length - 6} more`}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Expanded Detailed Breakdown */}
                  {isExpanded && (
                    <div className="mt-3 p-3 rounded-xl bg-white border border-[#b3efd4] text-[11px] grid grid-cols-2 sm:grid-cols-3 gap-1.5 animate-fadeIn">
                      {summaryKeys.map(key => (
                        <div key={key} className="flex justify-between py-0.5 border-b border-[#f1f5f9] pr-2">
                          <span className="text-[#6f7973] capitalize">{key.replace(/_/g, ' ')}:</span>
                          <strong className="text-[#002d1f] font-mono">{version.tableSummary[key]}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 sm:p-6 pt-4 border-t border-[#bec9c2]/30 bg-[#f8faf6] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#404944] text-center sm:text-left">
            Selected: <strong className="text-[#002d1f]">{activeSelected ? formatAbsoluteTime(activeSelected.modifiedTime) : 'None'}</strong>
            {activeSelected && <span className="text-[#6f7973] block text-[11px]">Will restore {activeSelected.totalRecords} records across all tables.</span>}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-bold text-[#404944] hover:bg-[#ecefeb] rounded-xl border-none bg-transparent cursor-pointer transition-colors disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={isLoading || !activeSelected}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50 active:scale-95"
            >
              {isLoading ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  <span>Restoring Database...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">cloud_download</span>
                  <span>Restore Selected Backup</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
