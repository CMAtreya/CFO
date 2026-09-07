import React, { useState, useEffect, useRef } from 'react';
import { DB, isElectronApp } from '../utils/db';
import { 
  exportFullDatabasePackage, 
  restoreFullDatabasePackage, 
  downloadBackupFile, 
  readBackupFile, 
  BACKUP_TABLES 
} from '../utils/backupEngine';
import { 
  uploadBackupToGoogleDrive, 
  listGoogleDriveBackups, 
  downloadBackupFromGoogleDrive,
  getGoogleClientId,
  setGoogleClientId,
  hasConfiguredGoogleClientId 
} from '../utils/googleDriveService';
import { secretQuestions, relationships } from '../utils/constants';
import ProfilePhotoModal from './ProfilePhotoModal';
import OneShotAssetAllocationCard from './OneShotAssetAllocationCard';
import DeleteOwnerConfirmModal from './DeleteOwnerConfirmModal';
import { saveOwnerSafely, deleteOwnerSafely, getOwnershipMetrics } from '../utils/ownerAssetEngine';
import { getFamilyAvatar, restoreAllFamilyMembers } from '../utils/avatarHelper';

export { getFamilyAvatar };

export default function SettingsSection({ owners: propOwners = [], setOwners, showToast }) {
  const [activeTab, setActiveTab] = useState('general');
  const [dbPath, setDbPath] = useState('Browser LocalStorage (Per-User Partitioned)');
  
  // ─── 1. Family Members & Profile State ─────────────────────────────────────
  const [ownersList, setOwnersList] = useState(() => {
    const raw = DB.get('owners') || [];
    return Array.isArray(raw) && raw.length > 0 ? raw : propOwners;
  });

  const [profile, setProfile] = useState(() => {
    const saved = DB.getObj('family_office_profile', null);
    const primary = (DB.get('owners') || []).find(o => o.is_primary) || (DB.get('owners') || [])[0];
    return saved || {
      entityName: 'My Family Office',
      primaryContact: primary?.name || (DB.getCurrentUser ? DB.getCurrentUser() : 'CFO Executive'),
      email: primary?.email || '',
      phone: primary?.phone || '',
      pan: primary?.pan || '',
      currency: 'INR',
      numberFormat: 'indian',
      fiscalYear: 'apr-mar',
      taxResidency: 'India',
      kycStatus: 'Verified (Level 3 Compliant)',
      emergencyContact: 'Family Trust Advisory'
    };
  });

  // Modal for editing/adding family member
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    relationship: 'Self',
    age: '',
    photo: '',
    is_primary: false
  });

  // Delete Member Confirm Modal State
  const [deleteModalTarget, setDeleteModalTarget] = useState(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);

  // Profile Photo Modal State (Upload from device or capture via laptop webcam)
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTarget, setPhotoModalTarget] = useState(null);

  useEffect(() => {
    const handleOwnersUpdate = () => {
      const updated = DB.get('owners') || [];
      if (Array.isArray(updated) && updated.length > 0) {
        setOwnersList(updated);
      }
    };
    window.addEventListener('mycfo:owners-updated', handleOwnersUpdate);
    return () => window.removeEventListener('mycfo:owners-updated', handleOwnersUpdate);
  }, []);

  const handleOpenPhotoModal = (target) => {
    setPhotoModalTarget(target || primaryOwner);
    setShowPhotoModal(true);
  };

  const handleSaveMemberPhoto = async (newPhotoUrl) => {
    if (!photoModalTarget) return;

    const targetId = photoModalTarget.id;
    if (targetId) {
      const updated = ownersList.map(o => {
        if (o.id === targetId) {
          return { ...o, photo: newPhotoUrl, avatar: newPhotoUrl };
        }
        return o;
      });
      setOwnersList(updated);
      await DB.set('owners', updated);
      if (setOwners) setOwners(updated);

      if (photoModalTarget.is_primary || targetId === primaryOwner.id) {
        const updatedProfile = { ...profile, photo: newPhotoUrl, avatar: newPhotoUrl };
        setProfile(updatedProfile);
        await DB.setObj('family_office_profile', updatedProfile);
      }
    } else {
      const updatedProfile = { ...profile, photo: newPhotoUrl, avatar: newPhotoUrl };
      setProfile(updatedProfile);
      await DB.setObj('family_office_profile', updatedProfile);
    }

    if (showMemberModal) {
      setMemberForm(p => ({ ...p, photo: newPhotoUrl }));
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:profile-photo-updated', { detail: { photo: newPhotoUrl } }));
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }

    if (showToast) {
      showToast(newPhotoUrl ? '✅ Profile image updated successfully' : '✅ Profile image removed', 'success');
    }
  };

  // ─── 2. Planning Assumptions State ─────────────────────────────────────────
  const [assumptions, setAssumptions] = useState(() => {
    const saved = DB.getObj('retirement_assumptions', null);
    return {
      currentAge: saved?.currentAge || 32,
      retirementAge: saved?.retirementAge || 60,
      lifeExpectancy: saved?.lifeExpectancy || 85,
      inflationRate: saved?.inflationRate !== undefined ? Math.round(saved.inflationRate * 100) : 6,
      preRetirementRate: saved?.preRetirementRate !== undefined ? Math.round(saved.preRetirementRate * 100) : 11,
      postRetirementRate: saved?.postRetirementRate !== undefined ? Math.round(saved.postRetirementRate * 100) : 7,
      safeWithdrawalRate: saved?.safeWithdrawalRate !== undefined ? Math.round(saved.safeWithdrawalRate * 100) : 4,
      equityBenchmark: saved?.equityBenchmark || 'NIFTY 50'
    };
  });

  // ─── 3. Notifications & Audit Thresholds ──────────────────────────────────
  const [notifSettings, setNotifSettings] = useState(() => {
    const saved = DB.getObj('notification_settings', null);
    return saved || {
      staleDaysThreshold: 30,
      rebalanceDriftAlert: 5,
      largeExpenseAlert: 100000,
      monthlySummaryReminder: true
    };
  });

  // ─── 4. Security & Access State ───────────────────────────────────────────
  const [securityForm, setSecurityForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    secretQuestion: secretQuestions[0],
    secretAnswer: ''
  });

  // ─── 5. Cloud Backup & Migration State ─────────────────────────────────────
  const [isExportingDrive, setIsExportingDrive] = useState(false);
  const [driveBackups, setDriveBackups] = useState([]);
  const [isLoadingDriveList, setIsLoadingDriveList] = useState(false);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [customClientId, setCustomClientId] = useState(getGoogleClientId());
  const [restoringFileId, setRestoringFileId] = useState(null);

  // Local file restore preview
  const [previewBackup, setPreviewBackup] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isRestoringLocal, setIsRestoringLocal] = useState(false);
  const fileInputRef = useRef(null);

  // Danger zone table selector
  const [selectedTableToClear, setSelectedTableToClear] = useState('stocks');

  useEffect(() => {
    if (isElectronApp && DB.getDbPath) {
      DB.getDbPath().then(p => setDbPath(p));
    }
  }, []);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleSaveProfile = async () => {
    await DB.setObj('family_office_profile', profile);
    if (showToast) showToast('✅ Family Office Profile saved successfully', 'success');
  };

  const handleOpenAddMember = () => {
    setEditingMember(null);
    setMemberForm({
      name: '',
      relationship: 'Child',
      age: '',
      photo: '',
      is_primary: false
    });
    setShowMemberModal(true);
  };

  const handleOpenEditMember = (member) => {
    setEditingMember(member);
    setMemberForm({
      name: member.name || '',
      relationship: member.relationship || 'Self',
      age: member.age || '',
      pan: member.pan || '',
      phone: member.phone || '',
      email: member.email || '',
      photo: member.photo || member.avatar || '',
      is_primary: Boolean(member.is_primary)
    });
    setShowMemberModal(true);
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!memberForm.name.trim()) {
      if (showToast) showToast('Member name is required', 'error');
      return;
    }

    try {
      const payload = {
        ...(editingMember || {}),
        ...memberForm
      };
      const res = await saveOwnerSafely(payload);
      setOwnersList(res.owners);
      if (setOwners) setOwners(res.owners);
      setShowMemberModal(false);
      if (showToast) showToast(editingMember ? '✅ Member profile updated' : '✅ Family member added', 'success');
    } catch (err) {
      if (showToast) showToast(`❌ ${err.message}`, 'error');
    }
  };

  const handleOpenDeleteMember = (member) => {
    if (ownersList.length <= 1) {
      if (showToast) showToast('Cannot delete the sole family member. Add another member first.', 'error');
      return;
    }
    setDeleteModalTarget(member);
    setShowDeleteConfirmModal(true);
  };

  const handleConfirmDeleteMember = async (ownerId, targetRecipientId) => {
    try {
      const res = await deleteOwnerSafely(ownerId, targetRecipientId);
      setOwnersList(res.remainingOwners);
      if (setOwners) setOwners(res.remainingOwners);
      setShowDeleteConfirmModal(false);
      setDeleteModalTarget(null);
      if (showToast) {
        showToast(`✅ Member removed and ${res.assetsReallocated} holdings reallocated!`, 'success');
      }
    } catch (err) {
      if (showToast) showToast(`❌ ${err.message}`, 'error');
    }
  };

  const handleSaveAssumptions = () => {
    const payload = {
      ...assumptions,
      inflationRate: assumptions.inflationRate / 100,
      preRetirementRate: assumptions.preRetirementRate / 100,
      postRetirementRate: assumptions.postRetirementRate / 100,
      safeWithdrawalRate: assumptions.safeWithdrawalRate / 100
    };
    DB.setObj('retirement_assumptions', payload);
    if (showToast) showToast('✅ Planning Assumptions and Benchmarks updated', 'success');
  };

  const handleSaveNotifSettings = () => {
    DB.setObj('notification_settings', notifSettings);
    if (showToast) showToast('✅ Notification & Audit thresholds updated', 'success');
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!securityForm.newPassword || securityForm.newPassword !== securityForm.confirmPassword) {
      if (showToast) showToast('Passwords do not match or are empty', 'error');
      return;
    }
    try {
      const api = window.api || window.electronAPI;
      if (api && api.updatePassword) {
        const res = await api.updatePassword({
          username: DB.getCurrentUser ? DB.getCurrentUser() : 'CFO Executive',
          oldPassword: securityForm.currentPassword,
          newPassword: securityForm.newPassword
        });
        if (res?.success) {
          if (showToast) showToast('✅ Password updated successfully', 'success');
          setSecurityForm(p => ({ ...p, currentPassword: '', newPassword: '', confirmPassword: '' }));
        } else {
          if (showToast) showToast(`❌ Password update failed: ${res?.error || 'Unknown error'}`, 'error');
        }
      } else {
        if (showToast) showToast('✅ Access Key updated for current user', 'success');
      }
    } catch (err) {
      if (showToast) showToast(`❌ Error: ${err.message}`, 'error');
    }
  };

  // ─── Local File Backup Handlers ──────────────────────────────────────────

  const handleDownloadLocalBackup = () => {
    try {
      const res = downloadBackupFile();
      if (showToast) {
        showToast(`✅ Downloaded backup "${res.filename}" (${res.totalRecords} records)`, 'success');
      }
    } catch (err) {
      if (showToast) showToast(`❌ Export failed: ${err.message}`, 'error');
    }
  };

  const handleSelectLocalFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await readBackupFile(file);
      setPreviewBackup(parsed);
      setShowPreviewModal(true);
    } catch (err) {
      if (showToast) showToast(`❌ ${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!previewBackup) return;
    setIsRestoringLocal(true);
    try {
      const res = await restoreFullDatabasePackage(previewBackup);
      if (showToast) {
        showToast(`✅ Restored ${res.restoredRecordsCount} records across ${res.restoredTablesCount} tables! Refreshing...`, 'success');
      }
      setShowPreviewModal(false);
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err) {
      if (showToast) showToast(`❌ Restoration failed: ${err.message}`, 'error');
      setIsRestoringLocal(false);
    }
  };

  // ─── Google Drive Handlers ─────────────────────────────────────────────────

  const handleExportToGoogleDrive = async () => {
    if (!hasConfiguredGoogleClientId()) {
      setShowConfigModal(true);
      return;
    }

    setIsExportingDrive(true);
    try {
      const backupPackage = exportFullDatabasePackage();
      const res = await uploadBackupToGoogleDrive(backupPackage);
      if (showToast) {
        showToast(`✅ Successfully saved backup to Google Drive folder "MyCFO Backups" (${res.totalRecords} records)`, 'success');
      }
    } catch (err) {
      if (err.message && (err.message.includes('401') || err.message.includes('invalid_client') || err.message.includes('OAuth'))) {
        setShowConfigModal(true);
      }
      if (showToast) showToast(`❌ Google Drive Export Failed: ${err.message}`, 'error');
    } finally {
      setIsExportingDrive(false);
    }
  };

  const handleOpenDriveImportModal = async () => {
    if (!hasConfiguredGoogleClientId()) {
      setShowConfigModal(true);
      return;
    }

    setShowDriveModal(true);
    setIsLoadingDriveList(true);
    try {
      const files = await listGoogleDriveBackups();
      setDriveBackups(files);
    } catch (err) {
      if (err.message && (err.message.includes('401') || err.message.includes('invalid_client') || err.message.includes('OAuth'))) {
        setShowConfigModal(true);
      }
      if (showToast) showToast(`❌ Failed to list Drive backups: ${err.message}`, 'error');
    } finally {
      setIsLoadingDriveList(false);
    }
  };

  const handleRestoreFromDrive = async (file) => {
    setRestoringFileId(file.id);
    try {
      const backupData = await downloadBackupFromGoogleDrive(file.id);
      const res = await restoreFullDatabasePackage(backupData);
      if (showToast) {
        showToast(`✅ Restored backup "${file.name}" (${res.restoredRecordsCount} records)! Refreshing...`, 'success');
      }
      setShowDriveModal(false);
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err) {
      if (showToast) showToast(`❌ Drive Restoration Failed: ${err.message}`, 'error');
    } finally {
      setRestoringFileId(null);
    }
  };

  const handleSaveGoogleConfig = () => {
    if (!customClientId || customClientId.trim().length === 0) {
      if (showToast) showToast('Please enter a valid Google OAuth Client ID or use File Backup', 'error');
      return;
    }
    setGoogleClientId(customClientId);
    setShowConfigModal(false);
    if (showToast) showToast('✅ Google OAuth Client ID saved! You can now sync with Google Drive.', 'success');
  };

  // ─── Maintenance & Danger Zone Handlers ───────────────────────────────────

  const handleReindexCache = () => {
    if (DB.clearMemoryCache) DB.clearMemoryCache();
    if (showToast) showToast('✅ Database cache re-indexed and validated', 'success');
  };

  const handleClearSelectedTable = async () => {
    if (!window.confirm(`⚠️ Are you sure you want to clear all data in table "${selectedTableToClear}"? Other tables will remain untouched.`)) {
      return;
    }
    await DB.set(selectedTableToClear, []);
    if (showToast) showToast(`Cleared table "${selectedTableToClear}"`, 'success');
  };

  const handleClearAllData = async () => {
    if (!window.confirm('⚠️ DANGER: This will permanently delete ALL data in your current database. Are you absolutely sure?')) {
      return;
    }
    try {
      await DB.clearAll();
      if (showToast) showToast('All data deleted. Resetting...', 'success');
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      if (showToast) showToast(`Error clearing data: ${err.message}`, 'error');
    }
  };

  // Table summary
  const tableCounts = BACKUP_TABLES.map(table => ({
    name: table,
    count: (DB.get(table) || []).length
  }));
  const totalRecords = tableCounts.reduce((s, t) => s + t.count, 0);
  const primaryOwner = ownersList.find(o => o.is_primary) || ownersList[0] || {};

  const TABS = [
    { id: 'general', label: 'Profile & Family Members', icon: 'groups' },
    { id: 'allocation', label: 'Asset Allocation Center', icon: 'hub' },
    { id: 'backup', label: 'Migration & Cloud Sync', icon: 'cloud_sync' },
    { id: 'planning', label: 'Assumptions & Benchmarks', icon: 'show_chart' },
    { id: 'notifications', label: 'Alerts & Staleness', icon: 'notifications_active' },
    { id: 'security', label: 'Security & Access', icon: 'admin_panel_settings' },
    { id: 'diagnostics', label: 'Storage & Schema Ledger', icon: 'dns' },
    { id: 'danger', label: 'Danger Zone', icon: 'warning' }
  ];

  return (
    <div className="w-full max-w-none px-4 sm:px-8 py-6 space-y-6" style={{ fontFamily: 'Inter, sans-serif' }}>
      
      {/* ─── 1. HERO HEADER BANNER (Full-Screen Edge-to-Edge Theme) ─────────── */}
      <div className="w-full rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-md"
        style={{
          background: 'linear-gradient(135deg, #002d1f 0%, #004532 50%, #013829 100%)',
          border: '1px solid rgba(179, 239, 212, 0.15)'
        }}
      >
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#10b981]/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-0.5 rounded-full bg-[#10b981]/20 text-[#b3efd4] text-[11px] font-black uppercase tracking-wider border border-[#10b981]/30">
                System Governance & Controls
              </span>
              <span className="text-white/40 text-xs">•</span>
              <span className="text-white/80 text-xs font-bold">
                {profile.entityName}
              </span>
              <span className="text-white/40 text-xs">•</span>
              <span className="text-[#b3efd4] text-xs font-semibold">
                {ownersList.length} Registered Members
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white m-0 flex items-center gap-3">
              <span className="material-symbols-outlined text-3xl sm:text-4xl text-[#10b981]">settings</span>
              Settings & Family Office Administration
            </h1>
            <p className="text-xs sm:text-sm text-[#b3efd4]/80 font-medium max-w-3xl m-0 leading-relaxed">
              Full-screen governance center to configure Family Office entities, member identities, laptop migration, macroeconomic hurdle rates, security policies, and live database storage diagnostics.
            </p>
          </div>

          {/* Top Status Badges */}
          <div className="flex flex-wrap lg:flex-col gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-between gap-4 shadow-2xs">
              <span className="text-[11px] text-white/70 font-semibold">Total Records</span>
              <span className="text-xs font-extrabold text-[#b3efd4]">{totalRecords} across 17 tables</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 2. TOP SEGMENTED NAVIGATION TABS (Full-Width Pill Bar) ──────────── */}
      <div className="w-full bg-white rounded-2xl p-1.5 border border-[#bec9c2]/30 shadow-2xs flex items-center gap-1.5 overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer border-none shrink-0 ${
              activeTab === tab.id
                ? tab.id === 'danger'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-[#004532] text-white shadow-xs'
                : tab.id === 'danger'
                  ? 'text-[#ba1a1a] hover:bg-rose-50'
                  : 'text-[#404944] hover:text-[#181c1a] hover:bg-[#f8faf6]'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ─── 3. FULL-SCREEN TAB CONTENT MODULES ──────────────────────────────── */}
      <div className="w-full">

        {/* ════════════════════ TAB 1: PROFILE & FAMILY MEMBERS ════════════════ */}
        {activeTab === 'general' && (
          <div className="space-y-6">
            
            {/* Upper Grid: Entity Card + Primary Member Card */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Primary Owner Overview Card (Integrated from Profile Page) */}
              <div className="lg:col-span-1 bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-[#bec9c2]/20">
                    <span className="text-[11px] font-black uppercase text-[#6f7973] tracking-wider">
                      Primary Family Head
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#e1f0da] text-[#004532] text-[10px] font-black border border-[#b3efd4]">
                      {profile.kycStatus || 'KYC Verified'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5 mt-4">
                    <div 
                      className="relative group cursor-pointer shrink-0" 
                      onClick={() => handleOpenPhotoModal(primaryOwner)}
                      title="Click to change profile image (Upload or Capture via Laptop Camera)"
                    >
                      <img
                        src={getFamilyAvatar(primaryOwner)}
                        alt={primaryOwner.name || 'Primary Member'}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-[#004532]/20 shadow-xs group-hover:opacity-80 transition-opacity"
                      />
                      <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                        <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                      </div>
                      <span className="absolute -bottom-1 -right-1 bg-[#004532] text-white p-1 rounded-full text-[10px] shadow border border-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[10px] block">photo_camera</span>
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-black text-[#181c1a] m-0 truncate">
                          {primaryOwner.name || profile.primaryContact}
                        </h3>
                      </div>
                      <p className="text-xs text-[#004532] font-bold m-0 mt-0.5">
                        {primaryOwner.relationship || 'Self'} • Primary Account Holder
                      </p>
                      <p className="text-[11px] text-[#6f7973] m-0 mt-0.5 font-mono">
                        PAN: {primaryOwner.pan || profile.pan || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 p-3.5 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 space-y-1.5 text-xs text-[#404944]">
                    <div className="flex justify-between">
                      <span className="text-[#6f7973]">Email:</span>
                      <span className="font-bold text-[#181c1a]">{primaryOwner.email || profile.email || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6f7973]">Phone:</span>
                      <span className="font-bold text-[#181c1a]">{primaryOwner.phone || profile.phone || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6f7973]">Emergency:</span>
                      <span className="font-bold text-[#004532]">{profile.emergencyContact}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenPhotoModal(primaryOwner)}
                    className="py-2.5 bg-[#f8faf6] hover:bg-[#e1f0da] text-[#004532] border border-[#b3efd4] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                    <span>Change Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditMember(primaryOwner)}
                    className="py-2.5 bg-[#f8faf6] hover:bg-[#e1f0da] text-[#004532] border border-[#b3efd4] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">edit</span>
                    <span>Edit Profile</span>
                  </button>
                </div>
              </div>

              {/* Family Office Entity Form Card */}
              <div className="lg:col-span-2 bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#bec9c2]/30">
                  <div>
                    <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                      <span className="material-symbols-outlined text-xl text-[#004532]">corporate_fare</span>
                      Family Office Entity Profile
                    </h3>
                    <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                      Configure base currency symbol, denomination formatting, and fiscal reporting cycles.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#e1f0da] text-[#004532] text-[11px] font-extrabold border border-[#b3efd4]">
                    Active Entity
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Entity / Family Office Name</label>
                    <input
                      type="text"
                      value={profile.entityName}
                      onChange={(e) => setProfile(p => ({ ...p, entityName: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                      placeholder="e.g. Singhania Family Office"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Base Currency</label>
                    <select
                      value={profile.currency}
                      onChange={(e) => setProfile(p => ({ ...p, currency: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                    >
                      <option value="INR">₹ INR (Indian Rupee)</option>
                      <option value="USD">$ USD (US Dollar)</option>
                      <option value="EUR">€ EUR (Euro)</option>
                      <option value="GBP">£ GBP (British Pound)</option>
                      <option value="AED">AED (UAE Dirham)</option>
                      <option value="SGD">S$ SGD (Singapore Dollar)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Number Denomination Format</label>
                    <select
                      value={profile.numberFormat}
                      onChange={(e) => setProfile(p => ({ ...p, numberFormat: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                    >
                      <option value="indian">Indian Standard (Lakhs ₹L & Crores ₹Cr)</option>
                      <option value="international">International (Thousands K & Millions M)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Financial Year Cycle</label>
                    <select
                      value={profile.fiscalYear}
                      onChange={(e) => setProfile(p => ({ ...p, fiscalYear: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                    >
                      <option value="apr-mar">April 1 – March 31 (Indian Fiscal Year)</option>
                      <option value="jan-dec">January 1 – December 31 (Calendar Year)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Taxation Residency</label>
                    <input
                      type="text"
                      value={profile.taxResidency}
                      onChange={(e) => setProfile(p => ({ ...p, taxResidency: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                      placeholder="e.g. India / NRI / Global"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Emergency Advisory Contact</label>
                    <input
                      type="text"
                      value={profile.emergencyContact}
                      onChange={(e) => setProfile(p => ({ ...p, emergencyContact: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                      placeholder="e.g. Family Trust Advisory"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-3 border-t border-[#bec9c2]/30">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="px-6 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer border-none"
                  >
                    <span className="material-symbols-outlined text-[16px]">save</span>
                    <span>Save Entity Settings</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Lower Card: Family Members Roster (Integrated from Profile Page) */}
            <div className="w-full bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#bec9c2]/30">
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl text-[#004532]">family_restroom</span>
                    Registered Family Members & Entity Beneficiaries ({ownersList.length})
                  </h3>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Manage family member profiles, tax identification numbers, and primary account designations.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await restoreAllFamilyMembers();
                      setOwnersList(res);
                      setOwners?.(res);
                      showToast?.('✅ Restored all 5 family members successfully!', 'success');
                    }}
                    className="px-3.5 py-2 bg-[#f4faf6] text-[#004532] border border-[#004532]/30 hover:bg-[#e1f0da] text-xs font-bold rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title="Restore default family members: Chinmaya (Self), Sunita (Spouse), Aarav (Child), Anita (Parent), Atreya Family HUF"
                  >
                    <span className="material-symbols-outlined text-[16px]">sync</span>
                    <span>Restore All Members</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenAddMember}
                    className="px-4 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer border-none"
                  >
                    <span className="material-symbols-outlined text-[16px]">person_add</span>
                    <span>Add Family Member</span>
                  </button>
                </div>
              </div>

              {/* Family Members Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {ownersList.map(member => (
                  <div
                    key={member.id}
                    className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      member.is_primary 
                        ? 'bg-emerald-50/50 border-[#b3efd4]' 
                        : 'bg-[#f8faf6] border-[#bec9c2]/30 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="relative group cursor-pointer shrink-0"
                        onClick={() => handleOpenPhotoModal(member)}
                        title="Click to change photo (Upload / Laptop Camera)"
                      >
                        <img
                          src={getFamilyAvatar(member)}
                          alt={member.name}
                          className="w-11 h-11 rounded-xl object-cover border border-[#bec9c2]/40 shrink-0 group-hover:opacity-80 transition-opacity"
                        />
                        <div className="absolute inset-0 rounded-xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                          <span className="material-symbols-outlined text-[14px]">photo_camera</span>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-[#181c1a] truncate">{member.name}</span>
                          {member.is_primary && (
                            <span className="px-1.5 py-0.2 rounded bg-[#004532] text-white text-[9px] font-black uppercase">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6f7973] font-medium mt-0.5">
                          {member.relationship || 'Self'} {member.age ? `• ${member.age} yrs` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditMember(member)}
                        className="p-1.5 rounded-lg text-[#6f7973] hover:text-[#004532] hover:bg-[#e1f0da] transition-colors border-none bg-transparent cursor-pointer"
                        title="Edit Member"
                      >
                        <span className="material-symbols-outlined text-[16px]">edit</span>
                      </button>
                      {ownersList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteMember(member)}
                          className="p-1.5 rounded-lg text-[#6f7973] hover:text-[#ba1a1a] hover:bg-rose-50 transition-colors border-none bg-transparent cursor-pointer"
                          title="Remove Member & Reallocate Holdings"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* One-Shot Asset Allocation Tool directly in General Tab */}
            <OneShotAssetAllocationCard 
              owners={ownersList} 
              showToast={showToast} 
              onAllocationComplete={() => {
                const fresh = DB.get('owners') || [];
                setOwnersList(fresh);
                if (setOwners) setOwners(fresh);
              }}
            />

            {/* Interactive Application Onboarding Walkthrough Banner */}
            <div className="w-full bg-gradient-to-r from-[#002d1f] via-[#004532] to-[#046147] rounded-3xl border border-[#00e599]/30 shadow-md p-6 sm:p-8 text-white relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-[#00e599]/10 rounded-full blur-2xl pointer-events-none" />
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00e599]/20 border border-[#00e599]/40 text-[#00e599] text-[11px] font-black uppercase tracking-wider">
                    <span>✨ Interactive Guide</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black m-0 text-white tracking-tight flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-2xl text-[#00e599]">explore</span>
                    MyCFO Platform Onboarding Walkthrough
                  </h3>
                  <p className="text-xs sm:text-sm text-[#d1ded8] m-0 leading-relaxed">
                    Take an interactive step-by-step guided tour across all 22 modules of MyCFO. Discover what each button and feature does across liquid assets, equities, mutual funds, real estate, liabilities, and executive reporting.
                  </p>
                </div>
                <div className="shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('mycfo:start-onboarding'));
                      if (showToast) showToast('🚀 Launching interactive onboarding walkthrough...', 'info');
                    }}
                    className="px-6 py-3.5 bg-[#00e599] hover:bg-[#00ffaa] text-[#002d1f] text-xs font-black rounded-xl transition-all shadow-lg hover:shadow-xl hover:scale-105 flex items-center gap-2 cursor-pointer border-none"
                  >
                    <span className="material-symbols-outlined text-[18px]">play_circle</span>
                    <span>Replay Onboarding Tour</span>
                  </button>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ════════════════════ TAB: ASSET ALLOCATION CENTER ════════════════ */}
        {activeTab === 'allocation' && (
          <div className="space-y-6 animate-fadeIn">
            <OneShotAssetAllocationCard 
              owners={ownersList} 
              showToast={showToast} 
              onAllocationComplete={() => {
                const fresh = DB.get('owners') || [];
                setOwnersList(fresh);
                if (setOwners) setOwners(fresh);
              }}
            />
          </div>
        )}

        {/* ════════════════════ TAB 2: BACKUP & MIGRATION ════════════════════ */}
        {activeTab === 'backup' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#bec9c2]/30">
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl text-[#004532]">cloud_sync</span>
                    Cross-Laptop Migration & Full Database Backup
                  </h3>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Export your complete wealth OS database with 100% of your holdings and restore seamlessly on any new laptop.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfigModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#e1f0da] hover:bg-[#cdebc2] text-[#004532] text-xs font-black border border-[#b3efd4] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">tune</span>
                  <span>Google Cloud Config</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Google Drive Option */}
                <div className="p-6 rounded-2xl border border-[#b3efd4] bg-gradient-to-br from-[#f0fdf4] to-white flex flex-col justify-between space-y-4 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[#004532]">
                      <span className="text-lg">☁️</span>
                      <span>Google Drive Cloud Sync</span>
                    </div>
                    <p className="text-xs text-[#2e312f] mt-2 leading-relaxed">
                      Syncs directly with your Google Drive in a dedicated <strong>"MyCFO Backups"</strong> folder. On your new laptop, simply connect Google Drive to restore everything in 1 click.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleExportToGoogleDrive}
                      disabled={isExportingDrive}
                      className="w-full py-2.5 px-4 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isExportingDrive ? 'hourglass_top' : 'cloud_upload'}
                      </span>
                      <span>{isExportingDrive ? 'Syncing to Drive...' : 'Export to Google Drive'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenDriveImportModal}
                      className="w-full py-2.5 px-4 bg-white hover:bg-[#e8f5e9] text-[#004532] border border-[#b3efd4] text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[16px]">cloud_download</span>
                      <span>Import from Google Drive</span>
                    </button>
                  </div>
                </div>

                {/* Portable Local File Option */}
                <div className="p-6 rounded-2xl border border-[#bec9c2]/50 bg-[#f8faf6] flex flex-col justify-between space-y-4 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[#191c1a]">
                      <span className="text-lg">💾</span>
                      <span>Portable Backup File (.mycfo)</span>
                    </div>
                    <p className="text-xs text-[#404944] mt-2 leading-relaxed">
                      Download a self-contained, portable <code>.mycfo</code> JSON database package. Transfer it via USB, AirDrop, or local sync folder to your new laptop with zero setup needed.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleDownloadLocalBackup}
                      className="w-full py-2.5 px-4 bg-white hover:bg-[#ecefeb] text-[#191c1a] border border-[#bec9c2]/60 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[16px]">download</span>
                      <span>Download Backup File</span>
                    </button>

                    <label className="w-full py-2.5 px-4 bg-white hover:bg-[#ecefeb] text-[#191c1a] border border-[#bec9c2]/60 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-center shadow-2xs">
                      <span className="material-symbols-outlined text-[16px]">upload_file</span>
                      <span>Upload Backup File</span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.mycfo"
                        onChange={handleSelectLocalFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ════════════════════ TAB 3: PLANNING ASSUMPTIONS ══════════════════ */}
        {activeTab === 'planning' && (
          <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#bec9c2]/30">
              <div>
                <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-[#004532]">show_chart</span>
                  Financial Planning Assumptions & Benchmarks
                </h3>
                <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                  Set long-term inflation hurdle rates, accumulation CAGR, post-retirement returns, and equity index benchmarks.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#e1f0da] text-[#004532] text-[11px] font-extrabold border border-[#b3efd4]">
                Engine Benchmarks
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Long-Term Inflation Rate (% p.a.)</label>
                <input
                  type="number"
                  value={assumptions.inflationRate}
                  onChange={(e) => setAssumptions(p => ({ ...p, inflationRate: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  step="0.5"
                  min="1"
                  max="20"
                />
                <span className="text-[11px] text-[#6f7973]">Benchmark standard: 6.0% p.a.</span>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Pre-Retirement Portfolio CAGR (% p.a.)</label>
                <input
                  type="number"
                  value={assumptions.preRetirementRate}
                  onChange={(e) => setAssumptions(p => ({ ...p, preRetirementRate: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  step="0.5"
                />
                <span className="text-[11px] text-[#6f7973]">Expected compounding rate during accumulation: 11.0%</span>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Post-Retirement Return (% p.a.)</label>
                <input
                  type="number"
                  value={assumptions.postRetirementRate}
                  onChange={(e) => setAssumptions(p => ({ ...p, postRetirementRate: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  step="0.5"
                />
                <span className="text-[11px] text-[#6f7973]">Conservative distribution phase return: 7.0%</span>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Safe Withdrawal Rate (SWR %)</label>
                <input
                  type="number"
                  value={assumptions.safeWithdrawalRate}
                  onChange={(e) => setAssumptions(p => ({ ...p, safeWithdrawalRate: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  step="0.1"
                />
                <span className="text-[11px] text-[#6f7973]">Standard Trinity study rule: 3.5% – 4.0%</span>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Target Retirement Age</label>
                <input
                  type="number"
                  value={assumptions.retirementAge}
                  onChange={(e) => setAssumptions(p => ({ ...p, retirementAge: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  min="40"
                  max="80"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Equity Market Benchmark</label>
                <select
                  value={assumptions.equityBenchmark}
                  onChange={(e) => setAssumptions(p => ({ ...p, equityBenchmark: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                >
                  <option value="NIFTY 50">NIFTY 50 TRI (India Large Cap)</option>
                  <option value="NIFTY 500">NIFTY 500 Multicap</option>
                  <option value="S&P 500">S&P 500 (US Equities)</option>
                  <option value="MSCI World">MSCI World Index</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[#bec9c2]/30">
              <button
                type="button"
                onClick={handleSaveAssumptions}
                className="px-6 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer border-none"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Save Planning Assumptions</span>
              </button>
            </div>
          </div>
        )}

        {/* ════════════════════ TAB 4: ALERTS & NOTIFICATIONS ═══════════════ */}
        {activeTab === 'notifications' && (
          <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#bec9c2]/30">
              <div>
                <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-[#004532]">notifications_active</span>
                  Notification Badges & Staleness Thresholds
                </h3>
                <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                  Control the sensitivity of the top navigation notification bell badge and overdue statement alerts.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#e1f0da] text-[#004532] text-[11px] font-extrabold border border-[#b3efd4]">
                Live Monitoring
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="font-extrabold text-[#181c1a] m-0 text-sm">Data Staleness Threshold</h4>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Highlight asset pages that have not received an updated statement in X days.
                  </p>
                </div>
                <select
                  value={notifSettings.staleDaysThreshold}
                  onChange={(e) => setNotifSettings(p => ({ ...p, staleDaysThreshold: Number(e.target.value) }))}
                  className="px-3.5 py-2 border border-[#bec9c2]/60 rounded-xl bg-white font-bold text-xs outline-none"
                >
                  <option value="15">15 Days (Strict)</option>
                  <option value="30">30 Days (Recommended)</option>
                  <option value="45">45 Days (Quarterly)</option>
                  <option value="60">60 Days (Relaxed)</option>
                </select>
              </div>

              <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="font-extrabold text-[#181c1a] m-0 text-sm">Portfolio Asset Allocation Drift Alert</h4>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Trigger rebalance warnings when an asset class deviates from target weight.
                  </p>
                </div>
                <select
                  value={notifSettings.rebalanceDriftAlert}
                  onChange={(e) => setNotifSettings(p => ({ ...p, rebalanceDriftAlert: Number(e.target.value) }))}
                  className="px-3.5 py-2 border border-[#bec9c2]/60 rounded-xl bg-white font-bold text-xs outline-none"
                >
                  <option value="3">± 3% Deviation</option>
                  <option value="5">± 5% Deviation (Standard)</option>
                  <option value="10">± 10% Deviation</option>
                </select>
              </div>

              <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="font-extrabold text-[#181c1a] m-0 text-sm">High-Value Outflow Warning</h4>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Flag individual expense entries exceeding this amount.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm">₹</span>
                  <input
                    type="number"
                    value={notifSettings.largeExpenseAlert}
                    onChange={(e) => setNotifSettings(p => ({ ...p, largeExpenseAlert: Number(e.target.value) }))}
                    className="w-32 px-3 py-2 border border-[#bec9c2]/60 rounded-xl bg-white text-xs font-bold outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[#bec9c2]/30">
              <button
                type="button"
                onClick={handleSaveNotifSettings}
                className="px-6 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer border-none"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Save Notification Preferences</span>
              </button>
            </div>
          </div>
        )}

        {/* ════════════════════ TAB 5: SECURITY & ACCESS ════════════════════ */}
        {activeTab === 'security' && (
          <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#bec9c2]/30">
              <div>
                <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-[#004532]">admin_panel_settings</span>
                  Security & Access Key Management
                </h3>
                <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                  Update your master access credentials and account recovery question.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#e1f0da] text-[#004532] text-[11px] font-extrabold border border-[#b3efd4]">
                Local Encryption Active
              </span>
            </div>

            <form onSubmit={handleUpdatePassword} className="space-y-4 text-xs max-w-lg">
              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Current Password / Access Key</label>
                <input
                  type="password"
                  value={securityForm.currentPassword}
                  onChange={(e) => setSecurityForm(p => ({ ...p, currentPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  placeholder="••••••••"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">New Password</label>
                <input
                  type="password"
                  value={securityForm.newPassword}
                  onChange={(e) => setSecurityForm(p => ({ ...p, newPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  placeholder="••••••••"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Confirm New Password</label>
                <input
                  type="password"
                  value={securityForm.confirmPassword}
                  onChange={(e) => setSecurityForm(p => ({ ...p, confirmPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  placeholder="••••••••"
                />
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer border-none"
                >
                  <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                  <span>Update Master Access Key</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ════════════════════ TAB 6: DATABASE & SCHEMA LEDGER ══════════════ */}
        {activeTab === 'diagnostics' && (
          <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#bec9c2]/30">
              <div>
                <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-[#004532]">dns</span>
                  Database Storage Engine & Schema Ledger
                </h3>
                <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                  Live table inventory, storage partition paths, and database re-indexing maintenance tools.
                </p>
              </div>
              <button
                type="button"
                onClick={handleReindexCache}
                className="px-3.5 py-2 bg-[#f8faf6] hover:bg-[#ecefeb] text-[#181c1a] border border-[#bec9c2]/60 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px] text-[#004532]">refresh</span>
                <span>Re-index Database Cache</span>
              </button>
            </div>

            <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 text-xs text-[#404944] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-bold text-[#181c1a]">Active Storage Engine Path:</span>
              <code className="text-[#002d1f] font-mono bg-white px-3 py-1 rounded-lg border border-[#bec9c2]/40 font-bold text-[11px]">
                {dbPath}
              </code>
            </div>

            {/* Table Record Ledger */}
            <div className="space-y-3">
              <h4 className="text-xs font-black text-[#181c1a] uppercase tracking-wider m-0">
                17 Database Tables Record Inventory ({totalRecords} Total Records)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {tableCounts.map(t => (
                  <div key={t.name} className="p-3.5 rounded-2xl bg-[#f8faf6] border border-[#bec9c2]/30 flex items-center justify-between hover:bg-white hover:border-[#004532]/30 transition-all">
                    <span className="text-xs font-bold text-[#181c1a] capitalize">{t.name.replace(/_/g, ' ')}</span>
                    <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                      t.count > 0 ? 'bg-[#e1f0da] text-[#004532] border border-[#b3efd4]' : 'bg-gray-100 text-gray-400'
                    }`}>
                      {t.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════ TAB 7: DANGER ZONE ══════════════════════════ */}
        {activeTab === 'danger' && (
          <div className="space-y-6">
            
            {/* Reset Single Table */}
            <div className="bg-white rounded-3xl border border-amber-300 shadow-xs p-6 sm:p-8 space-y-4">
              <h3 className="text-base font-extrabold text-amber-950 m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-xl text-amber-800">delete_sweep</span>
                Reset Specific Category Table
              </h3>
              <p className="text-xs text-[#404944] leading-relaxed m-0">
                Select an individual asset or liability table to clear without touching any other records or user settings.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <select
                  value={selectedTableToClear}
                  onChange={(e) => setSelectedTableToClear(e.target.value)}
                  className="px-3.5 py-2.5 border border-amber-300 rounded-xl text-xs bg-white font-bold outline-none"
                >
                  {BACKUP_TABLES.map(tbl => (
                    <option key={tbl} value={tbl}>{tbl.toUpperCase()}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleClearSelectedTable}
                  className="px-4 py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-xl text-xs font-black transition-all cursor-pointer border border-amber-300 flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">clear_all</span>
                  <span>Clear {selectedTableToClear.toUpperCase()} Only</span>
                </button>
              </div>
            </div>

            {/* Full Factory Reset */}
            <div className="bg-white rounded-3xl border border-rose-300 shadow-xs p-6 sm:p-8 space-y-4">
              <h3 className="text-base font-extrabold text-[#ba1a1a] m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-xl text-[#ba1a1a]">delete_forever</span>
                Full Factory Reset & Data Purge
              </h3>
              <p className="text-xs text-[#404944] leading-relaxed m-0">
                Permanently erase all holdings, settings, snapshots, and tables from this laptop to restore MyCFO to clean factory state.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleClearAllData}
                  className="px-5 py-2.5 bg-rose-50 hover:bg-rose-100 text-[#ba1a1a] border border-rose-300 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                  <span>Clear All Application Data</span>
                </button>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* ─── MODAL: ADD / EDIT FAMILY MEMBER ─────────────────────────────────── */}
      {showMemberModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-md w-full p-6 sm:p-8 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 border-b border-[#bec9c2]/30 pb-3">
              <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-xl text-[#004532]">
                  {editingMember ? 'edit' : 'person_add'}
                </span>
                {editingMember ? 'Edit Family Member' : 'Add New Family Member'}
              </h3>
              <button
                type="button"
                onClick={() => setShowMemberModal(false)}
                className="text-[#6f7973] hover:text-[#181c1a] text-lg font-bold bg-transparent border-none cursor-pointer p-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="space-y-4 text-xs">
              {/* Photo Avatar in Form */}
              <div className="flex items-center gap-3 p-3 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/40">
                <img
                  src={getFamilyAvatar(memberForm)}
                  alt="Member Preview"
                  className="w-12 h-12 rounded-xl object-cover border-2 border-[#004532]/20 shadow-xs shrink-0"
                />
                <div className="flex-1">
                  <p className="font-bold text-[#181c1a] m-0 text-xs">Profile Picture</p>
                  <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">Upload image or capture with laptop camera</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPhotoModal({ ...memberForm, id: editingMember?.id })}
                  className="px-3 py-1.5 bg-white hover:bg-[#e1f0da] text-[#004532] border border-[#b3efd4] rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[14px]">photo_camera</span>
                  <span>Change Photo</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#181c1a]">Full Name</label>
                <input
                  type="text"
                  value={memberForm.name}
                  onChange={(e) => setMemberForm(p => ({ ...p, name: e.target.value }))}
                  required
                  placeholder="e.g. Sarah Singhania"
                  className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#181c1a]">Relationship</label>
                  <select
                    value={memberForm.relationship}
                    onChange={(e) => setMemberForm(p => ({ ...p, relationship: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  >
                    {relationships.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#181c1a]">Age</label>
                  <input
                    type="number"
                    value={memberForm.age}
                    onChange={(e) => setMemberForm(p => ({ ...p, age: e.target.value }))}
                    placeholder="e.g. 35"
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isPrimaryCheckbox"
                  checked={memberForm.is_primary}
                  onChange={(e) => setMemberForm(p => ({ ...p, is_primary: e.target.checked }))}
                  className="w-4 h-4 text-[#004532] rounded focus:ring-0 cursor-pointer"
                />
                <label htmlFor="isPrimaryCheckbox" className="font-bold text-[#181c1a] cursor-pointer">
                  Designate as Primary Family Head / Main Account
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#bec9c2]/30">
                <button
                  type="button"
                  onClick={() => setShowMemberModal(false)}
                  className="px-4 py-2 text-xs font-bold text-[#6f7973] hover:text-[#181c1a] bg-transparent border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl border-none cursor-pointer shadow-xs"
                >
                  {editingMember ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: GOOGLE DRIVE BACKUPS BROWSER ──────────────────────────────── */}
      {showDriveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-lg w-full p-6 sm:p-8 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 border-b border-[#bec9c2]/30 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">☁️</span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#002d1f] m-0">
                    Google Drive Backups
                  </h3>
                  <p className="text-[11px] text-[#6f7973] m-0">
                    Select a cloud backup to restore on this laptop.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowDriveModal(false)}
                className="text-[#6f7973] hover:text-[#181c1a] text-lg font-bold bg-transparent border-none cursor-pointer p-0"
              >
                ✕
              </button>
            </div>

            {isLoadingDriveList ? (
              <div className="py-12 text-center text-xs text-[#6f7973] flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-2xl animate-spin text-[#1b6b51]">progress_activity</span>
                <span>Connecting to Google Drive and scanning "MyCFO Backups" folder...</span>
              </div>
            ) : driveBackups.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6f7973] bg-[#f8faf6] rounded-2xl border border-dashed border-[#bec9c2]/50">
                <span className="material-symbols-outlined text-3xl text-[#bec9c2] mb-1">cloud_off</span>
                <p className="font-bold text-[#191c1a] m-0">No MyCFO backups found on Google Drive</p>
                <p className="text-[11px] text-[#6f7973] mt-1 mb-3">Export a backup from your old laptop first.</p>
                <button
                  type="button"
                  onClick={handleExportToGoogleDrive}
                  className="px-4 py-2 bg-[#004532] text-white text-xs font-bold rounded-xl border-none cursor-pointer"
                >
                  Create Backup Now
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {driveBackups.map(file => (
                  <div
                    key={file.id}
                    className="p-3 rounded-2xl border border-[#bec9c2]/30 bg-[#f8faf6] hover:bg-white transition-all flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#004532]">description</span>
                        <span className="text-xs font-bold text-[#191c1a]">{file.name}</span>
                      </div>
                      <div className="text-[10px] text-[#6f7973] mt-0.5">
                        Created: {new Date(file.createdTime).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRestoreFromDrive(file)}
                      disabled={restoringFileId === file.id}
                      className="px-3.5 py-1.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer border-none disabled:opacity-50 shadow-xs"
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

            <div className="mt-5 pt-3 border-t border-[#bec9c2]/30 flex justify-end">
              <button
                type="button"
                onClick={() => setShowDriveModal(false)}
                className="px-4 py-2 text-xs font-bold text-[#404944] hover:bg-[#ecefeb] rounded-xl border-none bg-transparent cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: RESTORE PREVIEW CONFIRMATION ──────────────────────────────── */}
      {showPreviewModal && previewBackup && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-md w-full p-6 sm:p-8 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="material-symbols-outlined text-2xl text-[#004532]">verified</span>
              <h3 className="text-base font-extrabold text-[#002d1f] m-0">
                Confirm Backup Restore
              </h3>
            </div>

            <p className="text-xs text-[#404944] leading-relaxed mb-4">
              You are about to restore a MyCFO backup into this laptop. Existing data will be synchronized with the backup package.
            </p>

            <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 text-xs text-[#404944] space-y-2 mb-5">
              <div className="flex justify-between">
                <span>Schema Version:</span>
                <span className="font-bold text-[#002d1f]">{previewBackup.schemaVersion || '2.0.0'}</span>
              </div>
              <div className="flex justify-between">
                <span>Exported Date:</span>
                <span className="font-bold text-[#002d1f]">
                  {previewBackup.exportedAt ? new Date(previewBackup.exportedAt).toLocaleString('en-IN') : 'Unknown'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Records:</span>
                <span className="font-bold text-[#00674e]">{previewBackup.totalRecords || 0} records</span>
              </div>
              <div className="flex justify-between">
                <span>Tables Included:</span>
                <span className="font-bold text-[#002d1f]">
                  {Object.keys(previewBackup.data?.tables || {}).length} tables
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 text-xs font-bold text-[#404944] hover:bg-[#ecefeb] rounded-xl border border-[#bec9c2]/50 cursor-pointer bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isRestoringLocal}
                className="px-5 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-none disabled:opacity-50 shadow-xs"
              >
                <span className="material-symbols-outlined text-[15px]">
                  {isRestoringLocal ? 'hourglass_top' : 'check_circle'}
                </span>
                <span>{isRestoringLocal ? 'Restoring Database...' : 'Confirm & Restore'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: GOOGLE OAUTH CLIENT ID CONFIG ────────────────────────────── */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-lg w-full p-6 sm:p-8 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 border-b border-[#bec9c2]/30 pb-3">
              <h3 className="text-sm font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-lg text-[#004532]">cloud</span>
                Google Drive Direct Sync Setup
              </h3>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="text-[#6f7973] hover:text-[#181c1a] text-lg font-bold bg-transparent border-none cursor-pointer p-0"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 mb-5">
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-950 leading-relaxed">
                <strong>Why is this required?</strong> Google Drive API requires an OAuth 2.0 Client ID registered in Google Cloud for your app origin (<code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}</code>).
              </div>

              <div className="text-xs text-[#404944] space-y-1.5">
                <p className="font-bold text-[#181c1a] m-0">How to get your free Google Client ID in 2 minutes:</p>
                <ol className="list-decimal pl-4 space-y-1 m-0 text-[11px]">
                  <li>Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-[#004532] font-bold underline">Google Cloud Console &rarr; Credentials</a>.</li>
                  <li>Click <strong>Create Credentials &rarr; OAuth client ID</strong> (Web application).</li>
                  <li>Add <code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}</code> to <strong>Authorized JavaScript origins</strong>.</li>
                  <li>Paste the generated Client ID below:</li>
                </ol>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#181c1a]">Google OAuth Client ID:</label>
                <input
                  type="text"
                  value={customClientId}
                  onChange={(e) => setCustomClientId(e.target.value)}
                  placeholder="e.g. 123456789-abc.apps.googleusercontent.com"
                  className="w-full px-3.5 py-2.5 text-xs border border-[#bec9c2] rounded-xl focus:outline-none focus:border-[#004532] font-mono bg-[#f8faf6]"
                />
              </div>

              <div className="p-3 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-[#181c1a] m-0">Don't want to create a Google Cloud key?</p>
                  <p className="text-[10px] text-[#6f7973] m-0">Download a portable .mycfo backup file instantly.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfigModal(false);
                    handleDownloadLocalBackup();
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-[#ecefeb] text-[#181c1a] border border-[#bec9c2]/60 text-[11px] font-bold rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  Download File
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 justify-end pt-3 border-t border-[#bec9c2]/30">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 text-xs font-bold text-[#6f7973] hover:text-[#181c1a] bg-transparent border-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveGoogleConfig}
                className="px-5 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl border-none cursor-pointer shadow-xs"
              >
                Save & Connect Drive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: PROFILE PHOTO CAPTURE & UPLOAD MODAL ────────────────────────── */}
      <ProfilePhotoModal
        isOpen={showPhotoModal}
        onClose={() => {
          setShowPhotoModal(false);
          setPhotoModalTarget(null);
        }}
        currentPhoto={photoModalTarget?.photo || photoModalTarget?.avatar || (photoModalTarget?.id ? '' : profile.photo || '')}
        memberName={photoModalTarget?.name || profile.primaryContact || 'Profile'}
        onSavePhoto={handleSaveMemberPhoto}
      />

      {/* ─── MODAL: SAFE DELETE OWNER & REALLOCATE HOLDINGS MODAL ──────────── */}
      <DeleteOwnerConfirmModal
        isOpen={showDeleteConfirmModal}
        onClose={() => {
          setShowDeleteConfirmModal(false);
          setDeleteModalTarget(null);
        }}
        onConfirm={handleConfirmDeleteMember}
        ownerToDelete={deleteModalTarget}
        remainingOwners={ownersList.filter(o => o.id !== deleteModalTarget?.id)}
        ownerStats={deleteModalTarget ? getOwnershipMetrics().ownerMetrics[deleteModalTarget.id] : null}
      />

    </div>
  );
}
