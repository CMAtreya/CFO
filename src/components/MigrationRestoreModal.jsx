import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  restoreFullDatabasePackage, 
  readBackupFile 
} from '../utils/backupEngine';
import { 
  inspectAndGroupDriveBackups, 
  restoreDatabaseFromGoogleDrive,
  getGoogleUserProfile
} from '../utils/googleDriveSync';
import { DB } from '../utils/db';
import { getRegionLocale } from '../utils/localeConfig';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export default function MigrationRestoreModal({ isOpen, onClose, onRestored }) {
  useModalScrollLock(isOpen);
  const [activeTab, setActiveTab] = useState('drive');
  const [driveBackups, setDriveBackups] = useState([]);
  const [totalDriveFiles, setTotalDriveFiles] = useState(0);
  const [selectedBackupId, setSelectedBackupId] = useState(null);
  const [expandedDetailsId, setExpandedDetailsId] = useState(null);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (driveBackups && driveBackups.length > 0) {
      if (!selectedBackupId || !driveBackups.some(b => b.id === selectedBackupId)) {
        setSelectedBackupId(driveBackups[0].id);
      }
    }
  }, [driveBackups, selectedBackupId]);

  useEffect(() => {
    if (isOpen && activeTab === 'drive' && driveBackups.length === 0 && !isLoadingDrive) {
      const activeUser = DB.getCurrentUser ? DB.getCurrentUser() : '';
      const profile = getGoogleUserProfile(activeUser) || getGoogleUserProfile();
      const hasCachedToken = Boolean(
        (typeof sessionStorage !== 'undefined' && Object.keys(sessionStorage).some(k => k.startsWith('mycfo_google_token_'))) ||
        (profile?.email && profile.email !== 'Connected')
      );
      if (hasCachedToken) {
        handleConnectDrive();
      }
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isRestoring && !isLoadingDrive && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isRestoring, isLoadingDrive, onClose]);

  if (!isOpen) return null;

  const activeSelectedBackup = driveBackups.find(b => b.id === selectedBackupId) || driveBackups[0] || null;

  const handleConnectDrive = async () => {
    setError('');
    setSuccess('');
    setIsLoadingDrive(true);
    try {
      const inspection = await inspectAndGroupDriveBackups(null, null, true);
      setDriveBackups(inspection.distinctVersions || []);
      setTotalDriveFiles(inspection.totalFiles || 0);
      if (inspection.distinctVersions && inspection.distinctVersions.length > 0) {
        setSelectedBackupId(inspection.distinctVersions[0].id);
      } else {
        setError('No previous MyCFO backups were found in your Google Drive ("MyCFO Backups" folder).');
      }
    } catch (err) {
      setError(`Failed to connect to Google Drive: ${err.message}`);
    } finally {
      setIsLoadingDrive(false);
    }
  };

  const handleRestoreSelectedDriveBackup = async () => {
    if (!activeSelectedBackup) {
      setError('Please select a backup version to restore.');
      return;
    }

    setError('');
    setIsRestoring(true);
    try {
      const res = await restoreDatabaseFromGoogleDrive(activeSelectedBackup.id);
      setSuccess(`✅ Successfully restored ${res.restoredRecordsCount} records from Google Drive!`);
      const user = DB.getCurrentUser() || activeSelectedBackup.exportedBy || 'CFO Executive';
      setTimeout(() => {
        if (onRestored) onRestored(user);
        else window.location.reload();
      }, 1000);
    } catch (err) {
      setError(`Restoration failed: ${err.message}`);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleLocalFileUpload = async (e) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsRestoring(true);
      const backupData = await readBackupFile(file);
      const user = backupData.exportedBy || 'CFO Executive';
      if (DB.establishRestoreSession) {
        await DB.establishRestoreSession({ username: user });
      }
      DB.setCurrentUser(user);
      const res = await restoreFullDatabasePackage(backupData);
      await DB.loadAll(user);
      setSuccess(`✅ Restored ${res.restoredRecordsCount} records from backup file!`);
      setTimeout(() => {
        if (onRestored) onRestored(user);
        else window.location.reload();
      }, 1000);
    } catch (err) {
      setError(`Invalid backup file: ${err.message}`);
    } finally {
      setIsRestoring(false);
      e.target.value = '';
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
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRestoring && !isLoadingDrive) {
          onClose();
        }
      }}
    >

      <div 
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden z-10 my-auto animate-fadeIn"
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 pb-3 border-b border-[#bec9c2]/30 flex items-center justify-between shrink-0 bg-gradient-to-r from-[#f0fdf4] to-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#004532] text-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-[20px]">cloud_sync</span>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-[#002d1f] m-0 flex items-center gap-2">
                <span>Laptop Migration & Cloud Restore</span>
                {driveBackups.length > 0 && activeTab === 'drive' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#dcfce7] text-[#004532] border border-[#86efac]">
                    {driveBackups.length} Available {driveBackups.length === 1 ? 'Backup' : 'Backups'}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">
                Restore your complete MyCFO portfolio on this laptop.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isRestoring || isLoadingDrive}
            className="text-[#6f7973] hover:text-[#181c1a] text-lg font-bold bg-transparent border-none cursor-pointer p-0 disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-[#bec9c2]/30 gap-1 px-5 sm:px-6 pt-3 bg-white shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-xl transition-colors cursor-pointer border-none flex items-center gap-1.5 ${
              activeTab === 'drive'
                ? 'bg-[#004532] text-white shadow-xs'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            <span>☁️</span>
            <span>Google Drive Restore</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-xl transition-colors cursor-pointer border-none flex items-center gap-1.5 ${
              activeTab === 'file'
                ? 'bg-[#004532] text-white shadow-xs'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            <span>💾</span>
            <span>Local Backup File</span>
          </button>
        </div>

        {/* Alerts */}
        <div className="px-5 sm:px-6 pt-3">
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#ba1a1a] font-bold">{error}</div>}
          {success && <div className="p-3 rounded-xl bg-[#e8f5e9] border border-[#b3efd4] text-xs text-[#00674e] font-bold">{success}</div>}
        </div>

        {/* Content Scroll Area */}
        <div className="p-5 sm:px-6 overflow-y-auto flex-1">
          {/* TAB 1: GOOGLE DRIVE */}
          {activeTab === 'drive' && (
            <div className="space-y-3.5">
              {driveBackups.length === 0 ? (
                <div className="py-8 text-center bg-[#f8faf6] rounded-2xl border border-dashed border-[#bec9c2]/50 flex flex-col items-center gap-3 p-6">
                  <div className="w-12 h-12 rounded-full bg-[#e8f5e9] text-[#004532] flex items-center justify-center">
                    <span className="material-symbols-outlined text-3xl">cloud</span>
                  </div>
                  <div className="max-w-md">
                    <h4 className="text-xs font-bold text-[#181c1a] m-0">Retrieve Cloud Backups</h4>
                    <p className="text-xs text-[#6f7973] m-0 mt-1 leading-relaxed">
                      Connect your Google Drive to inspect all available snapshots saved in your <strong>"MyCFO Backups"</strong> folder and select which version to restore.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    disabled={isLoadingDrive}
                    className="mt-2 px-5 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer border-none disabled:opacity-50 active:scale-95"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isLoadingDrive ? 'progress_activity' : 'lock_open'}
                    </span>
                    <span>{isLoadingDrive ? 'Searching Google Drive...' : 'Sign in with Google Drive'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#404944] leading-relaxed m-0 font-medium">
                      Select which backup version you would like to restore into this system:
                    </p>
                    <button
                      type="button"
                      onClick={handleConnectDrive}
                      disabled={isLoadingDrive || isRestoring}
                      className="text-[11px] font-bold text-[#004532] hover:underline bg-transparent border-none cursor-pointer flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[14px]">refresh</span>
                      <span>Refresh Backups</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {driveBackups.map((version, index) => {
                      const isSelected = (selectedBackupId === version.id) || (!selectedBackupId && index === 0);
                      const isExpanded = expandedDetailsId === version.id;
                      const summaryKeys = Object.keys(version.tableSummary || {}).filter(k => version.tableSummary[k] > 0);

                      return (
                        <div
                          key={version.id}
                          onClick={() => !isRestoring && setSelectedBackupId(version.id)}
                          className={`p-4 rounded-2xl border transition-all cursor-pointer relative ${
                            isSelected
                              ? 'bg-gradient-to-r from-[#f0fdf4] to-white border-[#00e599] ring-2 ring-[#00e599]/30 shadow-md'
                              : 'bg-[#f8faf6] hover:bg-white border-[#bec9c2]/40 hover:border-[#004532]/30 shadow-2xs'
                          }`}
                        >
                          {/* Top Row: Radio + Timestamp + Latest Badge */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="pt-0.5">
                                <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                                  isSelected ? 'border-[#00a86b] bg-[#00a86b] text-white' : 'border-[#bec9c2] bg-white'
                                }`}>
                                  {isSelected && <span className="material-symbols-outlined text-[13px] font-black">check</span>}
                                </div>
                              </div>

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
                                      <span>★</span> Latest
                                    </span>
                                  )}
                                </div>

                                <div className="text-[11px] text-[#6f7973] flex items-center gap-2 mt-1 flex-wrap">
                                  <span className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-[#bec9c2]/40 text-[#404944]">
                                    {version.name}
                                  </span>
                                  <span>•</span>
                                  <span>Size: <strong>{version.sizeFormatted}</strong></span>
                                  {version.exportedBy && (
                                    <>
                                      <span>•</span>
                                      <span>User: <strong>{version.exportedBy}</strong></span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {version.duplicateCount > 0 && (
                              <span className="shrink-0 text-[10px] font-bold text-[#64748b] bg-white border border-[#cbd5e1] px-2 py-0.5 rounded-lg" title="Identical snapshots merged">
                                +{version.duplicateCount} duplicate
                              </span>
                            )}
                          </div>

                          {/* Record Stats */}
                          <div className="mt-3 pt-2.5 border-t border-[#bec9c2]/25 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                            <div className="bg-white/80 p-2 rounded-xl border border-[#bec9c2]/30">
                              <span className="text-[10px] text-[#6f7973] block">Total Records</span>
                              <strong className="text-xs sm:text-sm font-black text-[#004532]">
                                {version.totalRecords !== null ? `${version.totalRecords} items` : 'Available'}
                              </strong>
                            </div>

                            <div className="bg-white/80 p-2 rounded-xl border border-[#bec9c2]/30">
                              <span className="text-[10px] text-[#6f7973] block">Tables Covered</span>
                              <strong className="text-xs sm:text-sm font-black text-[#004532]">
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

                          {/* Table breakdown preview chips */}
                          {summaryKeys.length > 0 && (
                            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                              {summaryKeys.slice(0, 5).map(key => (
                                <span key={key} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#bec9c2]/40 text-[#404944]">
                                  {key.toUpperCase()}: <span className="text-[#004532]">{version.tableSummary[key]}</span>
                                </span>
                              ))}
                              {summaryKeys.length > 5 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedDetailsId(isExpanded ? null : version.id);
                                  }}
                                  className="text-[9px] font-bold text-[#004532] hover:underline bg-transparent border-none cursor-pointer p-0"
                                >
                                  {isExpanded ? 'Hide tables' : `+${summaryKeys.length - 5} more`}
                                </button>
                              )}
                            </div>
                          )}

                          {isExpanded && (
                            <div className="mt-2 p-2.5 rounded-xl bg-white border border-[#b3efd4] text-[10px] grid grid-cols-2 sm:grid-cols-3 gap-1 animate-fadeIn">
                              {summaryKeys.map(key => (
                                <div key={key} className="flex justify-between py-0.5 border-b border-[#f1f5f9] pr-1">
                                  <span className="text-[#6f7973] capitalize">{key.replace(/_/g, ' ')}:</span>
                                  <strong className="text-[#002d1f] font-mono">{version.tableSummary[key]}</strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LOCAL FILE */}
          {activeTab === 'file' && (
            <div className="space-y-3">
              <p className="text-xs text-[#404944] leading-relaxed m-0">
                Select the <code>.mycfo</code> or <code>.json</code> database backup file exported from your old laptop:
              </p>

              <label className="py-8 px-4 text-center bg-[#f8faf6] hover:bg-[#ecefeb] rounded-xl border-2 border-dashed border-[#bec9c2]/60 flex flex-col items-center gap-2 cursor-pointer transition-colors block">
                <span className="material-symbols-outlined text-3xl text-[#004532]">upload_file</span>
                <span className="text-xs font-bold text-[#191c1a]">Click to browse or drop backup file</span>
                <span className="text-[10px] text-[#6f7973]">Supported formats: .mycfo, .json</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.mycfo"
                  onChange={handleLocalFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-[#bec9c2]/30 bg-[#f8faf6] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#404944] text-center sm:text-left">
            {activeTab === 'drive' && driveBackups.length > 0 && activeSelectedBackup ? (
              <span>
                Selected: <strong className="text-[#002d1f]">{formatAbsoluteTime(activeSelectedBackup.modifiedTime)}</strong>
                <span className="text-[#6f7973] block text-[11px]">({activeSelectedBackup.totalRecords} records across all tables)</span>
              </span>
            ) : (
              <span>MyCFO Secure Cloud Restoration</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isRestoring || isLoadingDrive}
              className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-bold text-[#404944] hover:bg-[#ecefeb] rounded-xl border-none bg-transparent cursor-pointer transition-colors disabled:opacity-40"
            >
              Cancel
            </button>

            {activeTab === 'drive' && driveBackups.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreSelectedDriveBackup}
                disabled={isRestoring || !activeSelectedBackup}
                className="flex-1 sm:flex-none px-5 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50 active:scale-95"
              >
                {isRestoring ? (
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
            )}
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

