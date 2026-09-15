import React, { useState, useEffect, useRef } from 'react';
import {
  getSyncState,
  subscribeToSyncStatus,
  loginWithGoogle,
  logoutFromGoogle,
  syncDatabaseToGoogleDrive,
  restoreDatabaseFromGoogleDrive,
  inspectAndGroupDriveBackups,
  setAutoSyncEnabled,
  isAutoSyncEnabled
} from '../utils/googleDriveSync';
import { generateInitialsAvatarSvg } from '../utils/avatarHelper';
import ChooseBackupModal from './ChooseBackupModal';

export default function GoogleSyncButton({ showToast }) {
  const [syncState, setSyncState] = useState(getSyncState());
  const [isOpen, setIsOpen] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [showChooseBackupModal, setShowChooseBackupModal] = useState(false);
  const [inspectionData, setInspectionData] = useState({ distinctVersions: [], totalFiles: 0 });
  const dropdownRef = useRef(null);

  useEffect(() => {
    const unsubscribe = subscribeToSyncStatus((state) => {
      setSyncState(state);
    });
    return () => unsubscribe();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleConnectGoogle = async () => {
    try {
      if (showToast) showToast('Connecting to Google Account...', 'info');
      const res = await loginWithGoogle();
      if (showToast) {
        showToast(`✅ Connected as ${res.userProfile?.name || res.userProfile?.email}!`, 'success');
      }
      if (res.existingCloudBackup?.found) {
        const check = res.existingCloudBackup;
        if (check.distinctVersionsCount > 1 && !check.allIdentical) {
          if (showToast) {
            showToast(`☁️ Found ${check.distinctVersionsCount} distinct cloud backup versions. Click 'Restore from Google Drive' to select.`, 'info');
          }
        } else if (showToast) {
          const modTime = check.latestVersion?.modifiedTime || check.latestFile?.modifiedTime;
          showToast(`☁️ Cloud backup available from ${new Date(modTime).toLocaleDateString('en-IN')}. Click 'Restore from Google Drive' to load data.`, 'info');
        }
      }
    } catch (err) {
      console.warn('Google Sign-In caught:', err);
      if (showToast) {
        showToast(`❌ Google Sign-In Failed: ${err.message}`, 'error');
      }
    }
  };

  const handleDisconnectGoogle = () => {
    logoutFromGoogle();
    setIsOpen(false);
    if (showToast) {
      showToast('Disconnected Google Account cloud sync.', 'info');
    }
  };

  const handleManualSync = async () => {
    setIsSyncingNow(true);
    try {
      const res = await syncDatabaseToGoogleDrive();
      if (showToast) {
        showToast(`✅ Cloud Sync Complete! Saved ${res.totalRecords} records to Google Drive.`, 'success');
      }
    } catch (err) {
      if (showToast) {
        showToast(`❌ Sync Failed: ${err.message}`, 'error');
      }
    } finally {
      setIsSyncingNow(false);
    }
  };

  const handleRestoreCloudData = async () => {
    setIsRestoring(true);
    try {
      if (showToast) showToast('Inspecting Google Drive backups...', 'info');
      const inspection = await inspectAndGroupDriveBackups(null, null, true);

      if (!inspection || inspection.totalFiles === 0 || !inspection.distinctVersions || inspection.distinctVersions.length === 0) {
        if (showToast) showToast('No MyCFO cloud backups were found in your Google Drive.', 'info');
        setIsRestoring(false);
        return;
      }

      // Always open the choose backup modal to show all backups and let the user pick which one to restore
      setInspectionData({
        distinctVersions: inspection.distinctVersions,
        totalFiles: inspection.totalFiles
      });
      setShowChooseBackupModal(true);
      setIsOpen(false);
    } catch (err) {
      if (showToast) {
        showToast(`❌ Restore Failed: ${err.message}`, 'error');
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleSelectBackupFromModal = async (selectedVersion) => {
    setIsRestoring(true);
    try {
      if (showToast) showToast(`Restoring backup from ${new Date(selectedVersion.modifiedTime).toLocaleDateString('en-IN')}...`, 'info');
      const res = await restoreDatabaseFromGoogleDrive(selectedVersion.id);
      if (showToast) {
        showToast(`🎉 Restored ${res.restoredRecordsCount} records across ${res.restoredTablesCount} tables! Reloading...`, 'success');
      }
      setShowChooseBackupModal(false);
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      if (showToast) {
        showToast(`❌ Restore Failed: ${err.message}`, 'error');
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleToggleAutoSync = () => {
    const nextVal = !syncState.autoSyncEnabled;
    setAutoSyncEnabled(nextVal);
    if (showToast) {
      showToast(nextVal ? '🟢 Real-time Auto-Sync enabled' : '⏸️ Auto-Sync paused', 'info');
    }
  };

  const formatLastSyncTime = (isoString) => {
    if (!isoString) return 'Never';
    try {
      const date = new Date(isoString);
      const diffMs = Date.now() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return 'Recently';
    }
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* ─── Trigger Button in Header Bar ─── */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer border ${
          syncState.isConnected
            ? 'bg-white hover:bg-[#f0fdf4] text-[#004532] border-[#b3efd4] hover:border-[#00e599]'
            : 'bg-white hover:bg-[#f8faf6] text-[#404944] border-[#bec9c2]/70 hover:border-[#004532]/40'
        }`}
        title={syncState.isConnected ? `Google Sync: Connected as ${syncState.userProfile?.email}` : 'Click to connect Google Drive cloud sync'}
      >
        {/* Google G Icon or User Avatar */}
        {syncState.isConnected && syncState.userProfile?.picture ? (
          <img
            src={syncState.userProfile.picture}
            alt={syncState.userProfile.name || 'Google'}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = generateInitialsAvatarSvg(syncState.userProfile?.name || 'Google User', 'Self');
            }}
            className="w-4 h-4 rounded-full object-cover shrink-0 ring-1 ring-[#00e599]"
          />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
        )}

        {/* Text and Status Dot */}
        <span className="hidden sm:inline-block truncate max-w-[130px]">
          {syncState.isConnected ? (syncState.userProfile?.givenName || 'Google Sync') : 'Google Sync'}
        </span>

        {/* Pulse Dot */}
        {syncState.isConnected ? (
          <span className="relative flex h-2 w-2">
            {syncState.status === 'SYNCING' ? (
              <span className="animate-spin text-[11px] leading-none">⏳</span>
            ) : (
              <>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00e599] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00a86b]"></span>
              </>
            )}
          </span>
        ) : (
          <span className="material-symbols-outlined text-[14px] text-[#404944]">cloud_upload</span>
        )}
      </button>

      {/* ─── Interactive Cloud Sync Popover Panel ─── */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white shadow-2xl border border-[#bec9c2]/40 p-5 z-50 animate-fadeIn text-[#191c1a] space-y-4">
          
          {/* Header & Status */}
          <div className="flex items-center justify-between pb-3 border-b border-[#bec9c2]/30">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#e8f5e9] to-[#c8e6c9] flex items-center justify-center text-[#004532] shadow-2xs">
                <span className="material-symbols-outlined text-[20px]">cloud_sync</span>
              </div>
              <div>
                <h4 className="font-extrabold text-sm m-0 text-[#002d1f]">Google Cloud Sync</h4>
                <p className="text-[11px] text-[#6f7973] m-0">Continuous wealth database backup</p>
              </div>
            </div>

            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
              syncState.isConnected
                ? 'bg-[#dcfce7] text-[#004532] border border-[#86efac]'
                : 'bg-[#f1f5f9] text-[#64748b] border border-[#cbd5e1]'
            }`}>
              {syncState.isConnected ? 'Connected' : 'Offline'}
            </span>
          </div>

          {/* Connected User Profile Card */}
          {syncState.isConnected ? (
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#f0fdf4] to-white border border-[#b3efd4] space-y-3 shadow-2xs">
              <div className="flex items-center gap-3">
                {syncState.userProfile?.picture ? (
                  <img
                    src={syncState.userProfile.picture}
                    alt="User"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = generateInitialsAvatarSvg(syncState.userProfile?.name || 'Google User', 'Self');
                    }}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-[#00e599]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#004532] text-white font-bold flex items-center justify-center text-sm">
                    {syncState.userProfile?.name?.charAt(0) || 'G'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs text-[#002d1f] truncate">{syncState.userProfile?.name}</div>
                  <div className="text-[11px] text-[#404944] truncate">{syncState.userProfile?.email}</div>
                </div>
              </div>

              {/* Sync Health Metadata */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] border-t border-[#b3efd4]/60">
                <div>
                  <span className="text-[#6f7973] block text-[10px]">Last Synced</span>
                  <strong className="text-[#004532]">{formatLastSyncTime(syncState.lastSyncedAt)}</strong>
                </div>
                <div>
                  <span className="text-[#6f7973] block text-[10px]">Cloud Records</span>
                  <strong className="text-[#004532]">
                    {syncState.lastSyncMeta?.totalRecords !== undefined ? `${syncState.lastSyncMeta.totalRecords} items` : 'Secured'}
                  </strong>
                </div>
              </div>

              {/* Auto-Sync Switch */}
              <div className="flex items-center justify-between pt-2 border-t border-[#b3efd4]/60">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#004532]">sync</span>
                  <span className="text-xs font-semibold text-[#002d1f]">Real-time Auto-Sync</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleAutoSync}
                  className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer border-none ${
                    syncState.autoSyncEnabled ? 'bg-[#00a86b]' : 'bg-[#bec9c2]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      syncState.autoSyncEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#f8faf6] border border-[#bec9c2]/40 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#e8f5e9] flex items-center justify-center text-[#004532]">
                <span className="material-symbols-outlined text-xl">cloud</span>
              </div>
              <p className="text-xs text-[#404944] leading-relaxed">
                Connect your Google Account to automatically back up all financial holdings to Google Drive and enable instant multi-laptop restore.
              </p>
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="w-full py-2.5 px-4 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer border-none active:scale-95"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
                <span>Sign in with Google</span>
              </button>
            </div>
          )}

          {/* Action Buttons for Connected Mode */}
          {syncState.isConnected && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncingNow}
                className="w-full py-2.5 px-3 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50 active:scale-[0.99]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {isSyncingNow ? 'hourglass_top' : 'cloud_upload'}
                </span>
                <span>{isSyncingNow ? 'Syncing to Drive...' : 'Sync Now to Google Drive'}</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreCloudData}
                disabled={isRestoring}
                className="w-full py-2.5 px-3 bg-white hover:bg-[#e8f5e9] text-[#004532] border border-[#b3efd4] text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs disabled:opacity-50 active:scale-[0.99]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {isRestoring ? 'hourglass_top' : 'cloud_download'}
                </span>
                <span>{isRestoring ? 'Restoring Database...' : 'Restore from Google Drive'}</span>
              </button>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="button"
                  onClick={handleDisconnectGoogle}
                  className="text-[11px] text-[#ba1a1a] hover:text-[#900000] font-semibold bg-transparent border-none cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">logout</span>
                  <span>Disconnect Account</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Choose Cloud Backup Version Modal ─── */}
      <ChooseBackupModal
        isOpen={showChooseBackupModal}
        onClose={() => setShowChooseBackupModal(false)}
        distinctVersions={inspectionData.distinctVersions}
        totalFiles={inspectionData.totalFiles}
        onSelectBackup={handleSelectBackupFromModal}
        isLoading={isRestoring}
      />
    </div>
  );
}
