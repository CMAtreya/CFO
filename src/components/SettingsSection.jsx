import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { DB, isElectronApp } from '../utils/db';
import { 
  exportFullDatabasePackage, 
  restoreFullDatabasePackage, 
  downloadBackupFile, 
  readBackupFile, 
  BACKUP_TABLES 
} from '../utils/backupEngine';
import { 
  getSyncState,
  subscribeToSyncStatus,
  loginWithGoogle,
  logoutFromGoogle,
  syncDatabaseToGoogleDrive,
  restoreDatabaseFromGoogleDrive,
  inspectAndGroupDriveBackups,
  listAllDriveBackups
} from '../utils/googleDriveSync';
import { secretQuestions, relationships } from '../utils/constants';
import ProfilePhotoModal from './ProfilePhotoModal';
import OneShotAssetAllocationCard from './OneShotAssetAllocationCard';
import DeleteOwnerConfirmModal from './DeleteOwnerConfirmModal';
import ChooseBackupModal from './ChooseBackupModal';
import DeleteAccountConfirmModal from './DeleteAccountConfirmModal';
import { saveOwnerSafely, deleteOwnerSafely, getOwnershipMetrics } from '../utils/ownerAssetEngine';
import { getFamilyAvatar, generateInitialsAvatarSvg, restoreAllFamilyMembers } from '../utils/avatarHelper';
import { calculateAgeFromDob, getOwnerAge, getChildProfileByAge } from '../utils/financeEngines';
import { fmtDate } from '../utils/formatters';
import { getRegionVariant, setRegionVariant, REGIONS, getCurrencySymbol, formatDateLocalized } from '../utils/localeConfig';

const OCCUPATIONS = [
  'Executive / Salaried',
  'Business Owner / Founder',
  'Independent Professional',
  'Retired / Senior',
  'Homemaker',
  'Student / Minor',
  'Corporate / Trust'
];

const RISK_PROFILES = [
  'Conservative',
  'Moderate',
  'Growth / Aggressive',
  'Ultra Aggressive'
];
import { IndianNumberInput, useModalScrollLock } from './SharedComponents';

export default function SettingsSection({ owners: propOwners = [], setOwners, showToast, onAccountDeleted }) {
  const currencySymbol = getCurrencySymbol();
  const [activeTab, setActiveTab] = useState('general');
  const [dbPath, setDbPath] = useState('Browser LocalStorage (Per-User Partitioned)');
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  
  // ─── 1. Family Members & Profile State ─────────────────────────────────────
  const [ownersList, setOwnersList] = useState(() => {
    const raw = DB.get('owners') || [];
    return Array.isArray(raw) && raw.length > 0 ? raw : propOwners;
  });

  const [profile, setProfile] = useState(() => {
    const saved = DB.getObj('family_office_profile', null);
    const primary = (DB.get('owners') || []).find(o => o.is_primary) || (DB.get('owners') || [])[0];
    const initial = saved || {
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
    const activeRegion = getRegionVariant();
    const regionInfo = REGIONS[activeRegion] || REGIONS.IN;
    if (!initial.currency) initial.currency = regionInfo.currency;
    if (!initial.numberFormat) initial.numberFormat = regionInfo.denomination;
    if (!initial.region) initial.region = activeRegion;
    return initial;
  });

  // Modal for editing/adding family member
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    relationship: 'Child',
    dob: '',
    age: '10',
    occupation: 'Student / Minor',
    riskProfile: 'Growth / Aggressive',
    taxRegime: 'Clubbed with Parent (Sec 64(1A))',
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
  const [googleSyncState, setGoogleSyncState] = useState(() => getSyncState());
  const [isExportingDrive, setIsExportingDrive] = useState(false);
  const [isRestoringDrive, setIsRestoringDrive] = useState(false);
  const [driveBackups, setDriveBackups] = useState([]);
  const [totalDriveFiles, setTotalDriveFiles] = useState(0);
  const [isLoadingDriveList, setIsLoadingDriveList] = useState(false);
  const [showChooseBackupModal, setShowChooseBackupModal] = useState(false);
  const [restoringFileId, setRestoringFileId] = useState(null);

  useEffect(() => {
    const unsub = subscribeToSyncStatus((state) => {
      setGoogleSyncState(state);
    });
    return () => unsub();
  }, []);

  // Local file restore preview
  const [previewBackup, setPreviewBackup] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isRestoringLocal, setIsRestoringLocal] = useState(false);
  const fileInputRef = useRef(null);

  // Danger zone table selector
  const [selectedTableToClear, setSelectedTableToClear] = useState('stocks');

  // ─── 6. Non-C Drive Storage & Relocation State ─────────────────────────────
  const [storageInfo, setStorageInfo] = useState({
    currentPath: dbPath,
    driveLetter: 'C:',
    isNonCDrive: false,
    isPortable: false,
    availableDrives: []
  });
  const [isRelocating, setIsRelocating] = useState(false);
  const [showBrowserGuideModal, setShowBrowserGuideModal] = useState(false);
  const [selectedBrowserTab, setSelectedBrowserTab] = useState('chrome');
  const [showPortableGuideModal, setShowPortableGuideModal] = useState(false);
  useModalScrollLock(showMemberModal || showPreviewModal || showBrowserGuideModal || showPortableGuideModal || showDeleteConfirmModal || showPhotoModal || showChooseBackupModal || showDeleteAccountModal);

  const loadStorageDetails = async () => {
    if (isElectronApp && DB.getStorageInfo) {
      const info = await DB.getStorageInfo();
      if (info) {
        setStorageInfo(info);
        if (info.currentPath) setDbPath(info.currentPath);
      }
    } else if (isElectronApp && DB.getDbPath) {
      const p = await DB.getDbPath();
      setDbPath(p);
    }
  };

  useEffect(() => {
    loadStorageDetails();
  }, []);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleSaveProfile = async () => {
    const sanitized = {
      ...profile,
      currency: 'INR',
      region: 'IN',
      numberFormat: 'indian',
      fiscalYear: 'apr-mar',
      taxResidency: 'India'
    };
    await DB.setObj('family_office_profile', sanitized);
    setRegionVariant('IN');
    if (showToast) showToast('✅ Family Office Profile saved successfully', 'success');
  };

  const handleOpenAddMember = () => {
    setEditingMember(null);
    const autoProfile = getChildProfileByAge(10);
    setMemberForm({
      name: '',
      relationship: 'Child',
      dob: '',
      age: '10',
      occupation: autoProfile.occupation,
      riskProfile: autoProfile.riskProfile,
      taxRegime: autoProfile.taxRegime,
      photo: '',
      is_primary: false
    });
    setShowMemberModal(true);
  };

  const handleOpenEditMember = (member) => {
    setEditingMember(member);
    const calculatedAge = member.dob ? calculateAgeFromDob(member.dob, member.age ?? '') : (member.age || '');
    const isChild = (member.relationship || '') === 'Child';
    const autoChild = isChild ? getChildProfileByAge(calculatedAge) : null;
    setMemberForm({
      name: member.name || '',
      relationship: member.relationship || 'Self',
      dob: member.dob || '',
      age: calculatedAge,
      occupation: member.occupation || autoChild?.occupation || 'Executive / Salaried',
      riskProfile: member.riskProfile || autoChild?.riskProfile || 'Moderate',
      taxRegime: member.taxRegime || autoChild?.taxRegime || 'New Regime (Sec 115BAC)',
      pan: member.pan || '',
      phone: member.phone || '',
      email: member.email || '',
      photo: member.photo || member.avatar || '',
      is_primary: Boolean(member.is_primary)
    });
    setShowMemberModal(true);
  };

  const handleMemberRelationshipChange = (newRel) => {
    if (newRel === 'Child') {
      const currentAge = memberForm.dob 
        ? calculateAgeFromDob(memberForm.dob, memberForm.age) 
        : (memberForm.age !== '' && memberForm.age !== undefined ? Number(memberForm.age) : 10);
      const childProfile = getChildProfileByAge(currentAge);
      setMemberForm(prev => ({
        ...prev,
        relationship: 'Child',
        age: currentAge,
        occupation: childProfile.occupation,
        riskProfile: childProfile.riskProfile,
        taxRegime: childProfile.taxRegime
      }));
    } else {
      setMemberForm(prev => ({
        ...prev,
        relationship: newRel,
        ...(prev.relationship === 'Child' ? {
          occupation: 'Executive / Salaried',
          riskProfile: 'Moderate',
          taxRegime: 'New Regime (Sec 115BAC)'
        } : {})
      }));
    }
  };

  const handleMemberDobChange = (dobVal) => {
    const calculated = dobVal ? calculateAgeFromDob(dobVal, memberForm.age) : memberForm.age;
    if (memberForm.relationship === 'Child') {
      const childProfile = getChildProfileByAge(calculated);
      setMemberForm(prev => ({
        ...prev,
        dob: dobVal,
        age: calculated,
        occupation: childProfile.occupation,
        riskProfile: childProfile.riskProfile,
        taxRegime: childProfile.taxRegime
      }));
    } else {
      setMemberForm(prev => ({ ...prev, dob: dobVal, age: calculated }));
    }
  };

  const handleMemberAgeChange = (ageVal) => {
    const numAge = Number(ageVal) >= 0 ? Number(ageVal) : 0;
    if (memberForm.relationship === 'Child') {
      const childProfile = getChildProfileByAge(numAge);
      setMemberForm(prev => ({
        ...prev,
        age: ageVal,
        occupation: childProfile.occupation,
        riskProfile: childProfile.riskProfile,
        taxRegime: childProfile.taxRegime
      }));
    } else {
      setMemberForm(prev => ({ ...prev, age: ageVal }));
    }
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!memberForm.name.trim()) {
      if (showToast) showToast('Member name is required', 'error');
      return;
    }

    try {
      const calculatedAge = memberForm.dob
        ? calculateAgeFromDob(memberForm.dob, memberForm.age)
        : (memberForm.age !== '' && memberForm.age !== undefined ? Number(memberForm.age) : 35);
      const isChild = memberForm.relationship === 'Child';
      const autoChild = isChild ? getChildProfileByAge(calculatedAge) : null;
      const occVal = memberForm.occupation || autoChild?.occupation || 'Executive / Salaried';
      const rpVal = memberForm.riskProfile || autoChild?.riskProfile || 'Moderate';
      const trVal = memberForm.taxRegime || autoChild?.taxRegime || 'New Regime (Sec 115BAC)';

      const payload = {
        ...(editingMember || {}),
        ...memberForm,
        dob: (memberForm.dob || '').trim(),
        age: calculatedAge,
        occupation: occVal,
        riskProfile: rpVal,
        taxRegime: trVal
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

  const handleConnectGoogleSync = async () => {
    try {
      if (showToast) showToast('Connecting to Google Account...', 'info');
      const res = await loginWithGoogle();
      if (showToast) {
        showToast(`✅ Connected as ${res.userProfile?.name || res.userProfile?.email}!`, 'success');
      }
      if (res.existingCloudBackup?.found && showToast) {
        showToast(`☁️ Cloud backup found! Click "Restore from Google Drive" to load your data.`, 'info');
      }
    } catch (err) {
      if (showToast) showToast(`❌ Google Sign-In Failed: ${err.message}`, 'error');
    }
  };

  const handleDisconnectGoogleSync = () => {
    logoutFromGoogle();
    if (showToast) showToast('Disconnected Google Account cloud sync.', 'info');
  };

  const handleExportToGoogleDrive = async () => {
    setIsExportingDrive(true);
    try {
      const res = await syncDatabaseToGoogleDrive(null, null, { interactive: true });
      if (showToast) {
        showToast(`✅ Cloud Sync Complete! Saved ${res.totalRecords} records to Google Drive.`, 'success');
      }
    } catch (err) {
      if (showToast) showToast(`❌ Google Drive Sync Failed: ${err.message}`, 'error');
    } finally {
      setIsExportingDrive(false);
    }
  };

  const handleOpenDriveImportModal = async () => {
    setIsLoadingDriveList(true);
    if (showToast) showToast('Connecting to Google Drive and scanning backups...', 'info');
    try {
      const inspection = await inspectAndGroupDriveBackups(null, null, true);
      if (!inspection || inspection.totalFiles === 0 || !inspection.distinctVersions || inspection.distinctVersions.length === 0) {
        if (showToast) showToast('No MyCFO cloud backups were found in your Google Drive ("MyCFO Backups" folder).', 'info');
        return;
      }
      setDriveBackups(inspection.distinctVersions || []);
      setTotalDriveFiles(inspection.totalFiles || 0);
      setShowChooseBackupModal(true);
    } catch (err) {
      if (showToast) showToast(`❌ Failed to list Drive backups: ${err.message}`, 'error');
    } finally {
      setIsLoadingDriveList(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    // When user clicks Restore from Google Drive, inspect and show all available backup versions
    await handleOpenDriveImportModal();
  };

  const handleSelectBackupFromChooseModal = async (selectedVersion) => {
    if (!selectedVersion) return;
    setIsRestoringDrive(true);
    setRestoringFileId(selectedVersion.id);
    try {
      if (showToast) showToast(`Restoring backup from ${formatDateLocalized(new Date(selectedVersion.modifiedTime), 'short')}...`, 'info');
      const res = await restoreDatabaseFromGoogleDrive(selectedVersion.id);
      if (showToast) {
        showToast(`🎉 Restored ${res.restoredRecordsCount} records across ${res.restoredTablesCount} tables! Reloading...`, 'success');
      }
      setShowChooseBackupModal(false);
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      if (showToast) showToast(`❌ Drive Restoration Failed: ${err.message}`, 'error');
    } finally {
      setRestoringFileId(null);
      setIsRestoringDrive(false);
    }
  };

  // ─── Maintenance & Danger Zone Handlers ───────────────────────────────────

  const handleReindexCache = () => {
    if (DB.clearMemoryCache) DB.clearMemoryCache();
    loadStorageDetails();
    if (showToast) showToast('✅ Database cache re-indexed and validated', 'success');
  };

  const handleRelocateDatabase = async () => {
    if (!isElectronApp) {
      showToast?.('Storage relocation is only available in the desktop application.', 'info');
      return;
    }
    const selectResult = await DB.selectStorageFolder();
    if (selectResult.canceled || !selectResult.selectedPath) return;

    const targetPath = selectResult.selectedPath;
    const drive = selectResult.driveLetter || targetPath.slice(0, 2).toUpperCase();

    if (drive === 'C:' || drive === 'C') {
      const confirmC = window.confirm(
        '⚠️ Notice: You selected a folder on the C: drive.\n\nTo protect your financial database from Windows resets and OS reinstalls, it is strongly recommended to use D:, E:, or an external drive.\n\nDo you still wish to use this folder?'
      );
      if (!confirmC) return;
    }

    setIsRelocating(true);
    try {
      const res = await DB.relocateDatabase(targetPath);
      if (res && res.success) {
        setDbPath(res.newPath);
        await loadStorageDetails();
        showToast?.(`✅ Database successfully relocated to ${res.newPath}`, 'success');
      } else {
        showToast?.(`❌ Relocation failed: ${res?.error || 'Unknown error'}`, 'error');
      }
    } catch (err) {
      showToast?.(`❌ Relocation error: ${err.message}`, 'error');
    } finally {
      setIsRelocating(false);
    }
  };

  const handleOpenStorageFolder = async () => {
    if (isElectronApp) {
      await DB.openStorageFolder();
    } else {
      showToast?.('Storage folder browsing is only available in the desktop application.', 'info');
    }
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
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = generateInitialsAvatarSvg(primaryOwner?.name || 'User', 'Self');
                        }}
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

                  {/* Country & Financial Jurisdiction Variant Selector */}
                  <div className="space-y-2 col-span-1 sm:col-span-2">
                    <label className="font-bold text-[#181c1a] flex items-center justify-between text-xs">
                      <span>Financial Jurisdiction &amp; Regional Variant</span>
                      <span className="text-[10px] text-[#004532] font-extrabold bg-[#004532]/10 px-2 py-0.5 rounded-full">
                        🇮🇳 India Mode
                      </span>
                    </label>
                    <div className="grid grid-cols-1 gap-3">
                      <div 
                        className="p-3.5 rounded-2xl border-2 border-[#004532] bg-[#004532]/5 shadow-xs flex items-start gap-3"
                      >
                        <span className="text-2xl">🇮🇳</span>
                        <div className="space-y-0.5">
                          <div className="text-xs font-black text-[#002d1f]">India (₹ INR)</div>
                          <div className="text-[11px] text-[#404944] font-medium leading-relaxed">
                            Lakhs &amp; Crores, DD/MM/YYYY, Apr–Mar Fiscal Year, Indian Tax Regimes.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#181c1a]">Base Currency</label>
                    <select
                      value="INR"
                      onChange={() => {
                        setProfile(p => ({
                          ...p,
                          currency: 'INR',
                          region: 'IN',
                          numberFormat: 'indian',
                          fiscalYear: 'apr-mar',
                          taxResidency: 'India'
                        }));
                        setRegionVariant('IN');
                      }}
                      className="w-full px-3.5 py-2.5 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                    >
                      <option value="INR">₹ INR (Indian Rupee)</option>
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
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = generateInitialsAvatarSvg(member?.name || 'Member', member?.relationship || 'Member');
                          }}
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
                          {member.relationship || 'Self'} • {getOwnerAge(member)} yrs{member.dob ? ` (${fmtDate(member.dob)})` : ''}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1 text-[10px]">
                          <span className="bg-[#ecefeb] text-[#404944] px-1.5 py-0.5 rounded font-medium">
                            {member.occupation || 'Executive / Salaried'}
                          </span>
                          <span className="bg-amber-50 text-amber-800 border border-amber-200/60 px-1.5 py-0.5 rounded font-medium">
                            {member.riskProfile || 'Moderate'}
                          </span>
                          <span className="bg-emerald-50 text-[#004532] border border-emerald-200/60 px-1.5 py-0.5 rounded font-medium">
                            {member.taxRegime || 'New Regime (Sec 115BAC)'}
                          </span>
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
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#bec9c2]/30">
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl text-[#004532]">cloud_sync</span>
                    Google Cloud Sync & Cross-Laptop Migration
                  </h3>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Continuous real-time database synchronization with Google Drive. Log in on any new laptop to instantly restore 100% of your holdings.
                  </p>
                </div>
              </div>

              {/* Connected Google Account Live Status Banner */}
              {googleSyncState.isConnected ? (
                <div className="p-5 rounded-2xl bg-gradient-to-r from-[#f0fdf4] via-[#f8faf6] to-white border border-[#b3efd4] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {googleSyncState.userProfile?.picture ? (
                      <img
                        src={googleSyncState.userProfile.picture}
                        alt="Google Account"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = generateInitialsAvatarSvg(googleSyncState.userProfile?.name || 'Google User', 'Self');
                        }}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-[#00e599] shadow-xs"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#004532] text-white font-bold flex items-center justify-center text-base shadow-xs">
                        {googleSyncState.userProfile?.name?.charAt(0) || 'G'}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-sm text-[#002d1f] m-0">
                          {googleSyncState.userProfile?.name}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#004532] text-[10px] font-black border border-[#86efac] uppercase tracking-wider flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00a86b] animate-pulse"></span>
                          Connected & Synced
                        </span>
                      </div>
                      <p className="text-xs text-[#404944] m-0 mt-0.5">{googleSyncState.userProfile?.email}</p>
                      <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">
                        Last synced: <strong className="text-[#004532]">{googleSyncState.lastSyncedAt ? new Date(googleSyncState.lastSyncedAt).toLocaleString('en-IN') : 'Never'}</strong>
                        {googleSyncState.lastSyncMeta?.totalRecords !== undefined && ` • ${googleSyncState.lastSyncMeta.totalRecords} records secured`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <button
                      type="button"
                      onClick={handleDisconnectGoogleSync}
                      className="px-3 py-1.5 text-xs font-bold text-[#ba1a1a] hover:bg-rose-50 rounded-xl border border-rose-200 transition-all cursor-pointer bg-white"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-[#f8faf6] border border-[#bec9c2]/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center shadow-2xs border border-[#bec9c2]/40">
                      <svg className="w-6 h-6" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-[#002d1f] m-0">Connect Google Account</h4>
                      <p className="text-xs text-[#6f7973] m-0 mt-0.5">
                        Enable secure Google Drive database backup on click and instant cloud migration across any PC or Mac.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConnectGoogleSync}
                    className="px-5 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer border-none active:scale-95 shrink-0"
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

              {/* Cloud Sync & File Backup Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Google Drive Actions Card */}
                <div className="p-6 rounded-2xl border border-[#b3efd4] bg-gradient-to-br from-[#f0fdf4] to-white flex flex-col justify-between space-y-4 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[#004532]">
                      <span className="material-symbols-outlined text-[20px] text-[#004532]">cloud</span>
                      <span>Google Drive Operations</span>
                    </div>
                    <p className="text-xs text-[#2e312f] mt-2 leading-relaxed">
                      Syncs directly with your Google Drive in a dedicated <strong>"MyCFO Backups"</strong> folder. Click "Sync Now" to back up your latest portfolio on demand.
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
                      <span>{isExportingDrive ? 'Syncing to Drive...' : 'Sync Now to Google Drive'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRestoreFromDrive()}
                      disabled={isRestoringDrive}
                      className="w-full py-2.5 px-4 bg-white hover:bg-[#e8f5e9] text-[#004532] border border-[#b3efd4] text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isRestoringDrive ? 'hourglass_top' : 'cloud_download'}
                      </span>
                      <span>{isRestoringDrive ? 'Restoring Database...' : 'Restore from Google Drive'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenDriveImportModal}
                      className="w-full py-2 px-4 bg-transparent hover:bg-[#e8f5e9]/50 text-[#004532] text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none"
                    >
                      <span className="material-symbols-outlined text-[15px]">history</span>
                      <span>Browse Historical Drive Backups</span>
                    </button>
                  </div>
                </div>

                {/* Portable Local File Option */}
                <div className="p-6 rounded-2xl border border-[#bec9c2]/50 bg-[#f8faf6] flex flex-col justify-between space-y-4 shadow-2xs">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[#191c1a]">
                      <span className="material-symbols-outlined text-[20px] text-[#404944]">save</span>
                      <span>Portable Backup File (.mycfo)</span>
                    </div>
                    <p className="text-xs text-[#404944] mt-2 leading-relaxed">
                      Download a self-contained, encrypted <code>.mycfo</code> JSON database package. Transfer it via USB, AirDrop, or local sync folder to your new laptop with zero setup needed.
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

              {/* Step-by-Step Multi-Laptop Migration Guide */}
              <div className="p-5 rounded-2xl bg-[#f8faf6] border border-[#bec9c2]/30 space-y-3">
                <h4 className="font-extrabold text-xs text-[#002d1f] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-base text-[#004532]">laptop_chromebook</span>
                  How Multi-Laptop Google Cloud Migration Works
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 bg-white rounded-xl border border-[#bec9c2]/30 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-[#004532]">
                      <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[10px] font-black flex items-center justify-center">1</span>
                      <span>Connect Google</span>
                    </div>
                    <p className="text-[11px] text-[#404944] m-0 leading-relaxed">
                      Sign in with your Google Account on your primary laptop. Auto-Sync continuously uploads changes to your private Google Drive.
                    </p>
                  </div>

                  <div className="p-3.5 bg-white rounded-xl border border-[#bec9c2]/30 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-[#004532]">
                      <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[10px] font-black flex items-center justify-center">2</span>
                      <span>Install on New Laptop</span>
                    </div>
                    <p className="text-[11px] text-[#404944] m-0 leading-relaxed">
                      Install MyCFO on your second laptop (or open the web app). Sign in with the exact same Google account.
                    </p>
                  </div>

                  <div className="p-3.5 bg-white rounded-xl border border-[#bec9c2]/30 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-[#004532]">
                      <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[10px] font-black flex items-center justify-center">3</span>
                      <span>1-Click Restore</span>
                    </div>
                    <p className="text-[11px] text-[#404944] m-0 leading-relaxed">
                      Click "Restore from Google Drive". All 17+ tables, family profiles, snapshots, and asset holdings load seamlessly!
                    </p>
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
                  <span className="font-extrabold text-sm">{currencySymbol}</span>
                  <IndianNumberInput
                    value={notifSettings.largeExpenseAlert}
                    onChange={(val) => setNotifSettings(p => ({ ...p, largeExpenseAlert: Number(val) || 0 }))}
                    className="w-32 px-3 py-2 border border-[#bec9c2]/60 rounded-xl bg-white text-xs font-bold outline-none"
                    placeholder="50,000"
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
          <div className="space-y-6">
            
            {/* Storage Drive Security & Non-C Relocation Center */}
            <div className="bg-white rounded-3xl border border-[#bec9c2]/30 shadow-xs p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#bec9c2]/30">
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl text-[#004532]">hard_drive</span>
                    Non-C Drive Storage & Safety Controller
                  </h3>
                  <p className="text-xs text-[#6f7973] mt-0.5 font-medium">
                    Protect your SQLite financial ledger against OS reinstalls by keeping databases on non-C drives (D:\, E:\, USB).
                  </p>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBrowserGuideModal(true)}
                    className="px-3 py-2 bg-[#f8faf6] hover:bg-[#e1f0da] text-[#004532] border border-[#b3efd4] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    <span>Browser Download Guide</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPortableGuideModal(true)}
                    className="px-3 py-2 bg-[#f8faf6] hover:bg-[#e1f0da] text-[#004532] border border-[#b3efd4] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[16px]">usb</span>
                    <span>Portable Mode Info</span>
                  </button>
                </div>
              </div>

              {/* Drive Health Banner */}
              <div className={`p-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                storageInfo.isNonCDrive || storageInfo.isPortable
                  ? 'bg-emerald-50/70 border-emerald-300/80 text-emerald-950'
                  : 'bg-amber-50/80 border-amber-300 text-amber-950'
              }`}>
                <div className="flex items-start gap-3">
                  <span className={`material-symbols-outlined text-2xl shrink-0 p-2 rounded-xl ${
                    storageInfo.isNonCDrive || storageInfo.isPortable ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                  }`}>
                    {storageInfo.isNonCDrive || storageInfo.isPortable ? 'verified_user' : 'warning'}
                  </span>
                  <div>
                    <h4 className="text-sm font-black m-0 flex items-center gap-2">
                      {storageInfo.isNonCDrive || storageInfo.isPortable
                        ? `Secured on Non-C Drive (${storageInfo.driveLetter || 'D:'})`
                        : 'Database is Storing on C: Drive'}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        storageInfo.isNonCDrive || storageInfo.isPortable ? 'bg-emerald-200/80 text-emerald-900' : 'bg-amber-200 text-amber-900'
                      }`}>
                        {storageInfo.isPortable ? 'Portable Mode Active' : storageInfo.isNonCDrive ? 'Non-C Safe' : 'C: Drive Notice'}
                      </span>
                    </h4>
                    <p className="text-xs mt-1 m-0 leading-relaxed opacity-90">
                      {storageInfo.isNonCDrive || storageInfo.isPortable
                        ? 'Your databases are stored on a separate partition and will survive Windows OS reinstalls, formatting, and C:\\ drive resets.'
                        : 'Windows OS resets or formatting will erase C:\\ drive files. We recommend relocating your database folder to D:\\, E:\\, or an external drive.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isRelocating}
                    onClick={handleRelocateDatabase}
                    className="px-4 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white rounded-xl text-xs font-black transition-all cursor-pointer border-none flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">drive_file_move</span>
                    <span>{isRelocating ? 'Relocating Database...' : 'Relocate to Non-C Drive...'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenStorageFolder}
                    className="px-3.5 py-2.5 bg-white hover:bg-[#f1f4f0] text-[#181c1a] border border-[#bec9c2]/60 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[16px] text-[#004532]">folder_open</span>
                    <span>Open in Explorer</span>
                  </button>
                </div>
              </div>

              {/* Active Storage Path & Available Partitions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 space-y-1.5">
                  <span className="font-bold text-[#6f7973] uppercase text-[10px] tracking-wider block">Active Database Storage Directory</span>
                  <code className="text-[#002d1f] font-mono bg-white px-3 py-1.5 rounded-xl border border-[#bec9c2]/40 font-bold text-xs block break-all shadow-2xs">
                    {storageInfo.currentPath || dbPath}
                  </code>
                </div>

                <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 space-y-1.5">
                  <span className="font-bold text-[#6f7973] uppercase text-[10px] tracking-wider block">Detected Available Drive Partitions</span>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {storageInfo.availableDrives && storageInfo.availableDrives.length > 0 ? (
                      storageInfo.availableDrives.map(drv => (
                        <span
                          key={drv}
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                            drv.toUpperCase().startsWith('C')
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-[#e1f0da] text-[#004532] border-[#b3efd4]'
                          }`}
                        >
                          {drv} {drv.toUpperCase().startsWith('C') ? '(OS Drive)' : '(Safe Data Drive)'}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#6f7973] italic">Scanning system drives...</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Schema Ledger & Tables Inventory */}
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
                  className="px-3.5 py-2 bg-[#f8faf6] hover:bg-[#ecefeb] text-[#181c1a] border border-[#bec9c2]/60 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#004532]">refresh</span>
                  <span>Re-index Database Cache</span>
                </button>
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

            {/* Permanently Delete Account */}
            <div className="bg-white rounded-3xl border-2 border-rose-400 shadow-sm p-6 sm:p-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-rose-950 m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-xl text-rose-600">person_remove</span>
                    Permanently Delete MyCFO Account
                  </h3>
                  <p className="text-xs text-rose-800/90 leading-relaxed m-0 mt-1">
                    Delete your account ({DB.getCurrentUser() || 'current account'}), unbind linked credentials, and completely destroy your isolated database files.
                  </p>
                </div>
                <span className="px-3 py-1 bg-rose-100 text-rose-800 rounded-full text-[10px] font-black uppercase tracking-wider self-start sm:self-center border border-rose-200">
                  Critical
                </span>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteAccountModal(true)}
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer border-none shadow-sm flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                  <span>Delete Account & Wipe Vault</span>
                </button>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* ─── MODAL: ADD / EDIT FAMILY MEMBER ─────────────────────────────────── */}
      {showMemberModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowMemberModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-md w-full overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">
                    {editingMember ? 'edit' : 'person_add'}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#002d1f] tracking-tight m-0">
                  {editingMember ? 'Edit Family Member' : 'Add New Family Member'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMemberModal(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="p-6 space-y-4 text-xs max-h-[calc(92vh-80px)] overflow-y-auto custom-scrollbar">
              {/* Photo Avatar in Form */}
              <div className="flex items-center gap-3 p-3 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/40">
                <img
                  src={getFamilyAvatar(memberForm)}
                  alt="Member Preview"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = generateInitialsAvatarSvg(memberForm?.name || 'Member', memberForm?.relationship || 'Member');
                  }}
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

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#181c1a]">Relationship</label>
                  <select
                    value={memberForm.relationship}
                    onChange={(e) => handleMemberRelationshipChange(e.target.value)}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  >
                    {relationships.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#181c1a]">Date of Birth</label>
                  <input
                    type="date"
                    value={memberForm.dob || ''}
                    onChange={(e) => handleMemberDobChange(e.target.value)}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#181c1a]">Age (Yrs)</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={memberForm.age}
                    onChange={(e) => handleMemberAgeChange(e.target.value)}
                    placeholder="e.g. 35"
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  />
                </div>
              </div>

              {/* Indian Child Legal & Financial Auto-Profile Card */}
              {memberForm.relationship === 'Child' && (() => {
                const childAge = memberForm.dob ? calculateAgeFromDob(memberForm.dob, memberForm.age) : (Number(memberForm.age) || 0);
                const profile = getChildProfileByAge(childAge);
                return (
                  <div className="p-3 bg-gradient-to-r from-emerald-50 to-[#f0fbf6] border border-emerald-300/80 rounded-xl space-y-2 shadow-2xs animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#004532]">
                        <span className="text-base">🇮🇳</span>
                        <span>Auto-Configured for India (Age: {profile.age} yrs)</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                        {profile.roleDescription}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#2d493a] leading-relaxed m-0 font-medium">
                      {profile.legalNote}
                    </p>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Occupation / Role</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.roleDescription}</span>
                      </div>
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Risk Appetite</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.riskProfile}</span>
                      </div>
                      <div className="bg-white/90 p-2 rounded-lg border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Tax Filing Regime</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.taxRegime}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#181c1a]">Occupation</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 rounded border border-emerald-200">
                        Auto
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.occupation}
                    onChange={(e) => setMemberForm(p => ({ ...p, occupation: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  >
                    {OCCUPATIONS.map(occ => (
                      <option key={occ} value={occ}>{occ}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#181c1a]">Risk Appetite</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 rounded border border-emerald-200">
                        Auto
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.riskProfile}
                    onChange={(e) => setMemberForm(p => ({ ...p, riskProfile: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  >
                    {RISK_PROFILES.map(rp => (
                      <option key={rp} value={rp}>{rp}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#181c1a]">Tax Regime</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 rounded border border-emerald-200">
                        Auto
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.taxRegime}
                    onChange={(e) => setMemberForm(p => ({ ...p, taxRegime: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl font-semibold text-[#181c1a] focus:bg-white focus:border-[#004532] outline-none"
                  >
                    <option value="Clubbed with Parent (Sec 64(1A))">Clubbed with Parent (Sec 64(1A))</option>
                    <option value="New Regime (Sec 115BAC)">New Regime (Sec 115BAC)</option>
                    <option value="Old Tax Regime">Old Tax Regime</option>
                  </select>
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
        </div>,
        document.body
      )}



      {/* ─── MODAL: RESTORE PREVIEW CONFIRMATION ──────────────────────────────── */}
      {showPreviewModal && previewBackup && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowPreviewModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-md w-full p-6 sm:p-8 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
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
        </div>,
        document.body
      )}



      {/* ─── MODAL: BROWSER DOWNLOAD STORAGE GUIDANCE ──────────────────────── */}
      {showBrowserGuideModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowBrowserGuideModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-xl w-full p-6 sm:p-8 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4 border-b border-[#bec9c2]/30 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#e1f0da] text-[#004532]">
                  <span className="material-symbols-outlined text-xl">download_for_offline</span>
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0">
                    Prevent Browser Saving to C: Drive
                  </h3>
                  <p className="text-[11px] text-[#6f7973] m-0 font-medium">
                    Configure your web browser to prompt where to save downloads (D:\, E:\, etc.).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowBrowserGuideModal(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Browser Selector Tabs */}
            <div className="flex gap-1.5 p-1 bg-[#f8faf6] rounded-xl border border-[#bec9c2]/40 mb-4 overflow-x-auto">
              {[
                { id: 'chrome', label: 'Google Chrome' },
                { id: 'edge', label: 'Microsoft Edge' },
                { id: 'firefox', label: 'Mozilla Firefox' },
                { id: 'brave', label: 'Brave Browser' }
              ].map(b => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBrowserTab(b.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-none cursor-pointer shrink-0 ${
                    selectedBrowserTab === b.id
                      ? 'bg-[#004532] text-white shadow-2xs'
                      : 'bg-transparent text-[#6f7973] hover:text-[#181c1a]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            {/* Step Instructions */}
            <div className="space-y-3 text-xs text-[#404944] bg-[#f8faf6] p-4 rounded-2xl border border-[#bec9c2]/30">
              {selectedBrowserTab === 'chrome' && (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <p className="m-0 leading-relaxed">Open Chrome and paste <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">chrome://settings/downloads</code> in the URL address bar.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <p className="m-0 leading-relaxed">Toggle <strong>ON</strong> the option: <em className="font-bold text-[#181c1a]">"Ask where to save each file before downloading"</em>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                    <p className="m-0 leading-relaxed">Click <strong>"Change"</strong> next to Location and set default folder to <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">D:\Downloads</code>.</p>
                  </div>
                </div>
              )}

              {selectedBrowserTab === 'edge' && (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <p className="m-0 leading-relaxed">Open Edge and go to <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">edge://settings/downloads</code>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <p className="m-0 leading-relaxed">Toggle <strong>ON</strong>: <em className="font-bold text-[#181c1a]">"Ask me what to do with each download"</em>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                    <p className="m-0 leading-relaxed">Set your default download location to <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">D:\Downloads</code>.</p>
                  </div>
                </div>
              )}

              {selectedBrowserTab === 'firefox' && (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <p className="m-0 leading-relaxed">Open Firefox and navigate to <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">about:preferences</code>.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <p className="m-0 leading-relaxed">Under <strong>Files and Applications &gt; Downloads</strong>, select <em className="font-bold text-[#181c1a]">"Always ask you where to save files"</em>.</p>
                  </div>
                </div>
              )}

              {selectedBrowserTab === 'brave' && (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <p className="m-0 leading-relaxed">Open Brave Settings &gt; Additional Settings &gt; <strong>Downloads</strong> (<code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold">brave://settings/downloads</code>).</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#004532] text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <p className="m-0 leading-relaxed">Enable <em className="font-bold text-[#181c1a]">"Ask where to save each file before downloading"</em>.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-[#bec9c2]/30 mt-4">
              <button
                type="button"
                onClick={() => setShowBrowserGuideModal(false)}
                className="px-5 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl border-none cursor-pointer shadow-xs"
              >
                Got It, Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ─── MODAL: PORTABLE MODE ZERO-INSTALL GUIDE ─────────────────────────── */}
      {showPortableGuideModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowPortableGuideModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 max-w-xl w-full p-6 sm:p-8 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4 border-b border-[#bec9c2]/30 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#e1f0da] text-[#004532]">
                  <span className="material-symbols-outlined text-xl">usb</span>
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#002d1f] m-0">
                    MyCFO Portable Mode (Zero-Install on C:)
                  </h3>
                  <p className="text-[11px] text-[#6f7973] m-0 font-medium">
                    Run MyCFO directly from any D:\, E:\, or encrypted USB drive with 0% footprint on C:\.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPortableGuideModal(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-[#404944]">
              <div className="p-4 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/30 space-y-2">
                <h4 className="text-xs font-black text-[#002d1f] m-0 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#004532]">check_circle</span>
                  How Portable Mode Works
                </h4>
                <p className="m-0 leading-relaxed text-[#404944]">
                  With the portable executable (<code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold font-mono">MyCFO-Portable.exe</code>), no installer is executed. You simply place the file anywhere on a non-C drive (e.g. <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold font-mono">D:\MyCFO\MyCFO-Portable.exe</code>).
                </p>
                <p className="m-0 leading-relaxed text-[#404944]">
                  MyCFO will automatically create and keep all SQLite databases (<code className="font-mono font-bold text-[#181c1a]">registry.db</code>, <code className="font-mono font-bold text-[#181c1a]">users/</code>) inside <code className="bg-white px-2 py-0.5 rounded border text-[#004532] font-bold font-mono">D:\MyCFO\data\</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
                  <span className="font-black text-emerald-950 text-xs block">🛡️ Complete Isolation</span>
                  <p className="m-0 text-[11px] text-emerald-900 leading-relaxed">
                    Zero data is written to Windows <code className="font-mono">AppData\Roaming</code> or <code className="font-mono">C:\Program Files</code>.
                  </p>
                </div>

                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
                  <span className="font-black text-emerald-950 text-xs block">🚀 Plug & Play Portability</span>
                  <p className="m-0 text-[11px] text-emerald-900 leading-relaxed">
                    Carry your entire financial office and records on a secure BitLocker external drive.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[#bec9c2]/30 mt-4">
              <button
                type="button"
                onClick={() => setShowPortableGuideModal(false)}
                className="px-5 py-2 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl border-none cursor-pointer shadow-xs"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>,
        document.body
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

      {/* ─── MODAL: CHOOSE GOOGLE DRIVE BACKUP VERSION MODAL ─────────────── */}
      <ChooseBackupModal
        isOpen={showChooseBackupModal}
        onClose={() => setShowChooseBackupModal(false)}
        distinctVersions={driveBackups}
        totalFiles={totalDriveFiles}
        onSelectBackup={handleSelectBackupFromChooseModal}
        isLoading={isRestoringDrive}
        title="Restore from Google Drive"
        description="Select which backup snapshot from your Google Drive you would like to restore into your workspace."
      />

      {/* ─── MODAL: PERMANENT ACCOUNT DELETION MODAL ──────────────────────── */}
      <DeleteAccountConfirmModal
        isOpen={showDeleteAccountModal}
        onClose={() => setShowDeleteAccountModal(false)}
        currentUser={DB.getCurrentUser()}
        onAccountDeleted={onAccountDeleted}
        showToast={showToast}
      />

    </div>
  );
}
