import React, { useState, useRef } from 'react';
import { 
  restoreFullDatabasePackage, 
  readBackupFile 
} from '../utils/backupEngine';
import { 
  listGoogleDriveBackups, 
  downloadBackupFromGoogleDrive,
  hasConfiguredGoogleClientId,
  getGoogleClientId,
  setGoogleClientId
} from '../utils/googleDriveService';
import { DB } from '../utils/db';

export default function MigrationRestoreModal({ isOpen, onClose, onRestored }) {
  const [activeTab, setActiveTab] = useState(() => hasConfiguredGoogleClientId() ? 'drive' : 'file');
  const [driveBackups, setDriveBackups] = useState([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [restoringFileId, setRestoringFileId] = useState(null);
  const [showConfigInput, setShowConfigInput] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(getGoogleClientId());
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleConnectDrive = async () => {
    setError('');
    if (!hasConfiguredGoogleClientId()) {
      setShowConfigInput(true);
      return;
    }

    setIsLoadingDrive(true);
    try {
      const files = await listGoogleDriveBackups();
      setDriveBackups(files);
    } catch (err) {
      if (err.message && (err.message.includes('401') || err.message.includes('invalid_client') || err.message.includes('OAuth'))) {
        setShowConfigInput(true);
      }
      setError(`Failed to connect to Google Drive: ${err.message}`);
    } finally {
      setIsLoadingDrive(false);
    }
  };

  const handleSaveClientId = () => {
    if (!clientIdInput || clientIdInput.trim().length === 0) {
      setError('Please enter a valid Google OAuth Client ID or use the Local File tab.');
      return;
    }
    setGoogleClientId(clientIdInput);
    setShowConfigInput(false);
    setError('');
    handleConnectDrive();
  };

  const handleRestoreDriveBackup = async (file) => {
    setError('');
    setRestoringFileId(file.id);
    try {
      const backupData = await downloadBackupFromGoogleDrive(file.id);
      const res = await restoreFullDatabasePackage(backupData);
      setSuccess(`✅ Successfully restored ${res.restoredRecordsCount} records from Google Drive!`);
      const user = backupData.exportedBy || 'CFO Executive';
      DB.setCurrentUser(user);
      setTimeout(() => {
        if (onRestored) onRestored(user);
        else window.location.reload();
      }, 1200);
    } catch (err) {
      setError(`Restoration failed: ${err.message}`);
    } finally {
      setRestoringFileId(null);
    }
  };

  const handleLocalFileUpload = async (e) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const backupData = await readBackupFile(file);
      const res = await restoreFullDatabasePackage(backupData);
      setSuccess(`✅ Restored ${res.restoredRecordsCount} records from backup file!`);
      const user = backupData.exportedBy || 'CFO Executive';
      DB.setCurrentUser(user);
      setTimeout(() => {
        if (onRestored) onRestored(user);
        else window.location.reload();
      }, 1200);
    } catch (err) {
      setError(`Invalid backup file: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" style={{ fontFamily: 'Inter, sans-serif' }}>
      <div className="bg-white rounded-2xl shadow-2xl border border-[#bec9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#bec9c2]/30 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#004532] text-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-[18px]">cloud_sync</span>
            </div>
            <div>
              <h3 className="text-sm font-black text-[#002d1f] m-0">
                Laptop Migration & Cloud Restore
              </h3>
              <p className="text-[11px] text-[#6f7973] m-0">
                Restore your complete MyCFO portfolio on this new laptop.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-[#6f7973] hover:text-[#181c1a] text-lg font-bold bg-transparent border-none cursor-pointer p-0"
          >
            ✕
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-[#bec9c2]/30 gap-1 pb-1 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors cursor-pointer border-none flex items-center gap-1.5 ${
              activeTab === 'drive'
                ? 'bg-[#004532] text-white'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            <span>☁️</span>
            <span>Google Drive Restore</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`px-3 py-1.5 text-xs font-bold rounded-t-lg transition-colors cursor-pointer border-none flex items-center gap-1.5 ${
              activeTab === 'file'
                ? 'bg-[#004532] text-white'
                : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
            }`}
          >
            <span>💾</span>
            <span>Local Backup File</span>
          </button>
        </div>

        {/* Alerts */}
        {error && <div className="p-3 mb-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-[#ba1a1a] font-bold">{error}</div>}
        {success && <div className="p-3 mb-3 rounded-lg bg-[#e8f5e9] border border-[#b3efd4] text-xs text-[#00674e] font-bold">{success}</div>}

        {/* TAB 1: GOOGLE DRIVE */}
        {activeTab === 'drive' && (
          <div className="space-y-3">
            <p className="text-xs text-[#404944] leading-relaxed m-0">
              Sign in with your Google account to fetch all backups stored in your <strong>"MyCFO Backups"</strong> folder.
            </p>

            {showConfigInput ? (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
                <p className="text-xs font-bold text-amber-950 m-0">Google OAuth Client ID Required</p>
                <p className="text-[11px] text-amber-900 leading-tight m-0">
                  Google Drive requires a registered OAuth Client ID for <code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}</code>:
                </p>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="your-client-id.apps.googleusercontent.com"
                  className="w-full px-2.5 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                />
                <div className="flex gap-2 justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('file')}
                    className="px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-transparent border-none cursor-pointer"
                  >
                    Use Local File Instead
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveClientId}
                    className="px-3 py-1 bg-[#004532] text-white text-xs font-bold rounded-lg border-none cursor-pointer"
                  >
                    Save & Connect
                  </button>
                </div>
              </div>
            ) : driveBackups.length === 0 ? (
              <div className="py-6 text-center bg-[#f8faf6] rounded-xl border border-dashed border-[#bec9c2]/50 flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-3xl text-[#004532]">cloud</span>
                <button
                  type="button"
                  onClick={handleConnectDrive}
                  disabled={isLoadingDrive}
                  className="px-4 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer border-none disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {isLoadingDrive ? 'hourglass_top' : 'lock_open'}
                  </span>
                  <span>{isLoadingDrive ? 'Connecting to Drive...' : 'Sign in with Google Drive'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {driveBackups.map(file => (
                  <div
                    key={file.id}
                    className="p-2.5 rounded-xl border border-[#bec9c2]/30 bg-[#f8faf6] hover:bg-white transition-colors flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px] text-[#004532]">description</span>
                        <span className="text-xs font-bold text-[#191c1a]">{file.name}</span>
                      </div>
                      <div className="text-[10px] text-[#6f7973] mt-0.5">
                        {new Date(file.createdTime).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRestoreDriveBackup(file)}
                      disabled={restoringFileId === file.id}
                      className="px-3 py-1.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border-none disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        {restoringFileId === file.id ? 'hourglass_top' : 'restore'}
                      </span>
                      <span>{restoringFileId === file.id ? 'Restoring...' : 'Restore'}</span>
                    </button>
                  </div>
                ))}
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

        {/* Modal Footer */}
        <div className="mt-4 pt-3 border-t border-[#bec9c2]/30 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-[#404944] hover:bg-[#ecefeb] rounded-lg border-none bg-transparent cursor-pointer"
          >
            Cancel
          </button>
        </div>

      </div>
    </div>
  );
}
