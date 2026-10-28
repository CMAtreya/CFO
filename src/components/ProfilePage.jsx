import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { fmtCurr, fmtSnapshotDateTime, today, genId } from '../utils/formatters';
import { ConfirmDialog, useModalScrollLock } from './SharedComponents';
import ProfilePhotoModal from './ProfilePhotoModal';
import DeleteOwnerConfirmModal from './DeleteOwnerConfirmModal';
import SettingsSection from './SettingsSection';
import { getFamilyAvatar, generateInitialsAvatarSvg, restoreAllFamilyMembers } from '../utils/avatarHelper';
import { saveOwnerSafely, deleteOwnerSafely, getOwnershipMetrics } from '../utils/ownerAssetEngine';
import { calculateAgeFromDob, getOwnerAge, getChildProfileByAge } from '../utils/financeEngines';
import { fmtDate } from '../utils/formatters';
import { getRegionVariant } from '../utils/localeConfig';

const RELATIONSHIPS = [
  'Self',
  'Spouse',
  'Child',
  'Parent',
  'HUF',
  'Sibling',
  'Trust / Entity',
  'Other'
];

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
  { label: 'Conservative', color: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: '#059669', badgeBg: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' },
  { label: 'Moderate', color: 'text-sky-700 bg-sky-50 border-sky-200', dot: '#0284c7', badgeBg: 'bg-sky-500/10 text-sky-700 border-sky-500/20' },
  { label: 'Growth / Aggressive', color: 'text-amber-700 bg-amber-50 border-amber-200', dot: '#d97706', badgeBg: 'bg-amber-500/10 text-amber-700 border-amber-500/20' },
  { label: 'Ultra Aggressive', color: 'text-rose-700 bg-rose-50 border-rose-200', dot: '#e11d48', badgeBg: 'bg-rose-500/10 text-rose-700 border-rose-500/20' }
];

const avatarPalette = [
  { bg: 'from-[#002d1f] to-[#004532]', text: '#ffffff' },
  { bg: 'from-[#1b6b51] to-[#14533e]', text: '#ffffff' },
  { bg: 'from-[#725c00] to-[#544300]', text: '#ffffff' },
  { bg: 'from-[#1e3a5f] to-[#0f172a]', text: '#ffffff' },
  { bg: 'from-[#581c87] to-[#3b0764]', text: '#ffffff' },
  { bg: 'from-[#9a3412] to-[#7c2d12]', text: '#ffffff' },
  { bg: 'from-[#0f766e] to-[#115e59]', text: '#ffffff' },
  { bg: 'from-[#334155] to-[#1e293b]', text: '#ffffff' }
];

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'FM';

const hashToPaletteIndex = (value = '') => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  return hash % avatarPalette.length;
};

const getLifeStage = (age) => {
  const numAge = Number(age) || 35;
  if (numAge < 18) return { label: 'Minor / Student', color: 'bg-purple-50 text-purple-700 border-purple-200' };
  if (numAge < 30) return { label: 'Early Career', color: 'bg-blue-50 text-blue-700 border-blue-200' };
  if (numAge < 50) return { label: 'Prime Wealth Accumulation', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (numAge < 60) return { label: 'Pre-Retirement & Preservation', color: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { label: 'Golden Years & Succession', color: 'bg-teal-50 text-teal-700 border-teal-200' };
};

const MemberAvatar = ({ member, size = 56, className = '' }) => {
  const initials = getInitials(member?.name);
  const palette = avatarPalette[hashToPaletteIndex(member?.name || member?.id || '')];
  const photoSrc = member?.photo || member?.avatar || member?.profileImage || getFamilyAvatar(member);

  if (photoSrc) {
    return (
      <img
        src={photoSrc}
        alt={member?.name || 'Member'}
        referrerPolicy="no-referrer"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = generateInitialsAvatarSvg(member?.name || 'Member', member?.relationship || 'Self');
        }}
        style={{ width: size, height: size }}
        className={`rounded-2xl object-cover border-2 border-white shadow-md flex-shrink-0 transition-transform duration-300 hover:scale-105 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        fontSize: Math.max(12, Math.round(size / 2.6)),
      }}
      className={`rounded-2xl flex items-center justify-center text-white font-black shadow-md flex-shrink-0 border-2 border-white/80 bg-gradient-to-br ${palette.bg} transition-transform duration-300 hover:scale-105 ${className}`}
    >
      {initials}
    </div>
  );
};

export default function ProfilePage({ owners = [], setOwners, onNavigateToSection, onNavigateToTab, showToast, initialTab = 'overview' }) {
  const fileInputRefs = useRef({});
  const [activeTab, setActiveTab] = useState(initialTab || 'overview'); // 'overview' | 'members' | 'allocation' | 'estate' | 'snapshots' | 'settings'
  const [editingOwner, setEditingOwner] = useState(null);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [deleteOwnerTarget, setDeleteOwnerTarget] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [relationshipFilter, setRelationshipFilter] = useState('ALL');
  const [copiedKey, setCopiedKey] = useState(null);
  const [showMaskedPan, setShowMaskedPan] = useState({});

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Profile Photo Modal State (Upload from device or capture via laptop webcam)
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTarget, setPhotoModalTarget] = useState(null);

  const handleOpenPhotoModal = (member) => {
    setPhotoModalTarget(member || primaryMember);
    setShowPhotoModal(true);
  };

  const handleSaveMemberPhoto = async (newPhotoUrl) => {
    if (!photoModalTarget) return;
    const targetId = photoModalTarget.id;
    if (targetId) {
      await updateOwner(targetId, { photo: newPhotoUrl, avatar: newPhotoUrl });
      if (photoModalTarget.is_primary || targetId === primaryMember?.id) {
        const savedOffice = DB.getObj('family_office_profile', null) || familyOffice || {};
        const baseOffice = Array.isArray(savedOffice) ? savedOffice[0] : savedOffice;
        const updatedOffice = { ...baseOffice, photo: newPhotoUrl, avatar: newPhotoUrl };
        await DB.setObj('family_office_profile', updatedOffice);
        setFamilyOffice(updatedOffice);
      }
    }
    if (showMemberModal) {
      setMemberForm(p => ({ ...p, photo: newPhotoUrl }));
    }
    setShowPhotoModal(false);
    setPhotoModalTarget(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:profile-photo-updated', { detail: { photo: newPhotoUrl } }));
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated'));
    }
    showToast?.(newPhotoUrl ? '✅ Profile photo updated successfully' : '✅ Profile photo removed', 'success');
  };

  // Family Office Profile Settings
  const [familyOffice, setFamilyOffice] = useState(() => {
    const saved = DB.get('family_office_profile') || [];
    if (Array.isArray(saved) && saved.length > 0 && typeof saved[0] === 'object') {
      return saved[0];
    }
    const currentU = (typeof DB !== 'undefined' && DB.getCurrentUser) ? (DB.getCurrentUser() || 'Executive') : 'Executive';
    return {
      officeName: `${currentU} Family Office`,
      entityType: 'Joint Family Office',
      baseCurrency: 'INR (₹)',
      taxJurisdiction: 'India (Resident)',
      tier: 'Private Wealth Tier'
    };
  });

  const [isEditingOffice, setIsEditingOffice] = useState(false);
  const [officeForm, setOfficeForm] = useState(familyOffice);

  // Snapshots State
  const [snapshots, setSnapshots] = useState(() => {
    const raw = DB.get('snapshots') || [];
    return Array.isArray(raw) ? raw : [];
  });
  const [deleteSnapshotId, setDeleteSnapshotId] = useState(null);

  useModalScrollLock(showMemberModal || isEditingOffice || !!previewImage || showDeleteModal || !!deleteSnapshotId || showPhotoModal);

  // Cross-component update listeners
  useEffect(() => {
    const handleSnapshotsUpdate = () => {
      const data = DB.get('snapshots') || [];
      if (Array.isArray(data)) setSnapshots(data);
    };
    window.addEventListener('mycfo:snapshots-updated', handleSnapshotsUpdate);
    window.addEventListener('mycfo:assets-updated', handleSnapshotsUpdate);
    return () => {
      window.removeEventListener('mycfo:snapshots-updated', handleSnapshotsUpdate);
      window.removeEventListener('mycfo:assets-updated', handleSnapshotsUpdate);
    };
  }, []);

  // Form State for Add / Edit
  const [memberForm, setMemberForm] = useState({
    name: '',
    relationship: 'Self',
    dob: '',
    age: 35,
    aadhaar: '',
    ckyc: '',
    occupation: 'Executive / Salaried',
    riskProfile: 'Moderate',
    taxRegime: 'New Regime (Sec 115BAC)',
    emergencyContact: '',
    nomineeName: '',
    notes: '',
    is_primary: 0
  });

  // Calculate live portfolio statistics per family member
  const memberStats = useMemo(() => {
    const savings = DB.get('savings') || [];
    const fds = DB.get('fd') || [];
    const stocks = DB.get('stocks') || [];
    const mfs = DB.get('mf') || [];
    const retirals = DB.get('retirals') || [];
    const bonds = DB.get('bonds') || [];
    const property = DB.get('property') || [];
    const loans = DB.get('loans') || [];
    const commodities = DB.get('commodities') || [];
    const pms = DB.get('pms') || [];
    const insurance = DB.get('insurance') || [];

    const statsMap = {};

    (owners || []).forEach((owner) => {
      statsMap[owner.id] = {
        savings: 0,
        fd: 0,
        stocks: 0,
        mf: 0,
        retirals: 0,
        bonds: 0,
        property: 0,
        loans: 0,
        commodities: 0,
        pms: 0,
        insurance: 0,
        totalAssets: 0,
        totalLiabilities: 0,
        netWorth: 0,
        assetCount: 0,
        insuranceCount: 0
      };
    });

    const sumToOwner = (items, valKey, catKey) => {
      if (!Array.isArray(items)) return;
      items.forEach((item) => {
        const ownerId = item.owner_id;
        if (ownerId && statsMap[ownerId]) {
          const val = Number(item[valKey] || 0);
          statsMap[ownerId][catKey] += val;
          statsMap[ownerId].assetCount += 1;
        }
      });
    };

    sumToOwner(savings, 'balance', 'savings');
    sumToOwner(fds, 'principal', 'fd');
    if (Array.isArray(stocks)) {
      stocks.forEach((s) => {
        if (s.owner_id && statsMap[s.owner_id]) {
          const val = Number(s.valueAtMarket ?? (Number(s.qty || 0) * Number(s.cmp || 0)));
          statsMap[s.owner_id].stocks += val;
          statsMap[s.owner_id].assetCount += 1;
        }
      });
    }
    sumToOwner(mfs, 'marketValue', 'mf');
    sumToOwner(retirals, 'currentAmount', 'retirals');
    sumToOwner(bonds, 'valueAtMarket', 'bonds');
    sumToOwner(commodities, 'amount', 'commodities');
    sumToOwner(pms, 'currentAmount', 'pms');
    sumToOwner(property, 'marketValue', 'property');
    if (Array.isArray(insurance)) {
      insurance.forEach((ins) => {
        if (ins.owner_id && statsMap[ins.owner_id]) {
          const val = Number(ins.sumAssured || 0);
          statsMap[ins.owner_id].insurance += val;
          statsMap[ins.owner_id].insuranceCount += 1;
        }
      });
    }
    sumToOwner(loans, 'outstanding', 'loans');

    // Aggregate totals
    Object.keys(statsMap).forEach((id) => {
      const s = statsMap[id];
      s.totalAssets = s.savings + s.fd + s.stocks + s.mf + s.retirals + s.bonds + s.commodities + s.pms + s.property;
      s.totalLiabilities = s.loans;
      s.netWorth = s.totalAssets - s.totalLiabilities;
    });

    return statsMap;
  }, [owners, snapshots]);

  // Consolidated Family Summary
  const familySummary = useMemo(() => {
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalInsurance = 0;
    let totalHoldings = 0;
    let totalLiquid = 0;
    let totalEquities = 0;
    let totalFixed = 0;
    let totalRealEstate = 0;

    (owners || []).forEach((owner) => {
      const s = memberStats[owner.id] || {};
      totalAssets += Number(s.totalAssets || 0);
      totalLiabilities += Number(s.totalLiabilities || 0);
      totalInsurance += Number(s.insurance || 0);
      totalHoldings += Number(s.assetCount || 0);

      totalLiquid += (s.savings || 0) + (s.fd || 0);
      totalEquities += (s.stocks || 0) + (s.mf || 0) + (s.pms || 0);
      totalFixed += (s.retirals || 0) + (s.bonds || 0);
      totalRealEstate += (s.property || 0) + (s.commodities || 0);
    });

    const netWorth = totalAssets - totalLiabilities;
    const hufCount = (owners || []).filter((o) => o.relationship === 'HUF').length;
    const avgAge = owners.length ? Math.round(owners.reduce((sum, o) => sum + (Number(o.age) || 35), 0) / owners.length) : 0;
    const debtToAsset = totalAssets > 0 ? ((totalLiabilities / totalAssets) * 100).toFixed(1) : '0.0';

    return {
      totalAssets,
      totalLiabilities,
      netWorth,
      totalInsurance,
      totalHoldings,
      totalLiquid,
      totalEquities,
      totalFixed,
      totalRealEstate,
      hufCount,
      avgAge,
      debtToAsset,
      memberCount: owners.length
    };
  }, [owners, memberStats]);

  const primaryMember = useMemo(() => owners.find((owner) => owner.is_primary) || owners[0] || null, [owners]);

  const filteredMembers = useMemo(() => {
    return owners.filter((o) => {
      const matchesSearch =
        !searchQuery.trim() ||
        (o.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.relationship || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.occupation || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.riskProfile || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesRel =
        relationshipFilter === 'ALL' ||
        (o.relationship || 'Self').toLowerCase() === relationshipFilter.toLowerCase();

      return matchesSearch && matchesRel;
    });
  }, [owners, searchQuery, relationshipFilter]);

  // Update Member Handler
  const updateOwner = async (ownerId, patch) => {
    const updated = owners.map((owner) => {
      if (owner.id === ownerId) {
        return { ...owner, ...patch };
      }
      if (patch.is_primary) {
        return { ...owner, is_primary: 0 };
      }
      return owner;
    });
    await DB.set('owners', updated);
    setOwners?.(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated', { detail: updated }));
      window.dispatchEvent(new CustomEvent('mycfo:profile-photo-updated', { detail: patch }));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    if (patch.is_primary !== undefined) {
      showToast?.(patch.is_primary ? 'Primary family member set' : 'Primary status updated', 'success');
    }
  };

  // Photo Upload Handler
  const handlePhotoUpload = (ownerId, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateOwner(ownerId, { photo: String(reader.result || '') });
      showToast?.('Profile photo updated successfully', 'success');
    };
    reader.readAsDataURL(file);
  };

  // Open Modal for Add/Edit
  const openAddModal = () => {
    setEditingOwner(null);
    setMemberForm({
      name: '',
      relationship: owners.length === 0 ? 'Self' : 'Spouse',
      dob: '',
      age: 35,
      occupation: 'Executive / Salaried',
      riskProfile: 'Moderate',
      taxRegime: 'New Regime (Sec 115BAC)',
      nomineeName: '',
      notes: '',
      photo: '',
      is_primary: owners.length === 0 ? 1 : 0
    });
    setShowMemberModal(true);
  };

  const openEditModal = (owner) => {
    setEditingOwner(owner);
    const initialAge = owner.dob ? calculateAgeFromDob(owner.dob, owner.age ?? 35) : (owner.age !== undefined && owner.age !== null ? owner.age : 35);
    const isChild = (owner.relationship || '') === 'Child';
    const autoChild = isChild ? getChildProfileByAge(initialAge) : null;

    setMemberForm({
      name: owner.name || '',
      relationship: owner.relationship || 'Self',
      dob: owner.dob || '',
      age: initialAge,
      occupation: owner.occupation || autoChild?.occupation || 'Executive / Salaried',
      riskProfile: owner.riskProfile || autoChild?.riskProfile || 'Moderate',
      taxRegime: owner.taxRegime || autoChild?.taxRegime || 'New Regime (Sec 115BAC)',
      nomineeName: owner.nomineeName || '',
      notes: owner.notes || '',
      photo: owner.photo || owner.avatar || '',
      is_primary: owner.is_primary ? 1 : 0
    });
    setShowMemberModal(true);
  };

  // Indian Child Auto-Profile Event Handlers
  const handleRelationshipChange = (newRel) => {
    if (newRel === 'Child') {
      const currentAge = memberForm.dob 
        ? calculateAgeFromDob(memberForm.dob, memberForm.age) 
        : (memberForm.age === 35 || !memberForm.age ? 10 : Number(memberForm.age));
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

  const handleDobChange = (dobVal) => {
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

  const handleAgeChange = (ageVal) => {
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
      showToast?.('Please enter member name', 'error');
      return;
    }

    try {
      const photoVal = memberForm.photo || (editingOwner ? (editingOwner.photo || editingOwner.avatar) : '');
      const calculatedAge = memberForm.dob 
        ? calculateAgeFromDob(memberForm.dob, memberForm.age) 
        : (Number(memberForm.age) || 35);

      const memberToSave = {
        id: editingOwner ? editingOwner.id : undefined,
        name: memberForm.name.trim(),
        relationship: memberForm.relationship,
        dob: (memberForm.dob || '').trim(),
        age: calculatedAge,
        occupation: memberForm.occupation,
        riskProfile: memberForm.riskProfile,
        taxRegime: memberForm.taxRegime,
        nomineeName: (memberForm.nomineeName || '').trim(),
        notes: (memberForm.notes || '').trim(),
        photo: photoVal,
        avatar: photoVal,
        is_primary: memberForm.is_primary ? 1 : 0
      };

      await saveOwnerSafely(memberToSave);
      const updatedOwners = DB.get('owners') || [];
      setOwners?.(updatedOwners);
      setShowMemberModal(false);
      showToast?.(`Family member ${editingOwner ? 'updated' : 'added'} successfully`, 'success');
    } catch (err) {
      console.error('Error saving member:', err);
      showToast?.(err.message || 'Failed to save member', 'error');
    }
  };

  const handleOpenDeleteMember = (owner) => {
    if (owners.length <= 1) {
      showToast?.('Cannot delete the sole family member. Add another member first.', 'error');
      return;
    }
    setDeleteOwnerTarget(owner);
    setShowDeleteModal(true);
  };

  const handleConfirmDeleteOwner = async (ownerId, targetRecipientId) => {
    try {
      const result = await deleteOwnerSafely(ownerId, targetRecipientId);
      const refreshedOwners = DB.get('owners') || [];
      setOwners?.(refreshedOwners);
      setShowDeleteModal(false);
      setDeleteOwnerTarget(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mycfo:owners-updated', { detail: refreshedOwners }));
        window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
      }
      showToast?.(
        result.assetsReallocated > 0
          ? `✅ Member removed and ${result.assetsReallocated} holdings reallocated!`
          : '✅ Member removed successfully',
        'success'
      );
    } catch (err) {
      console.error('Delete error:', err);
      showToast?.(err.message || 'Failed to remove member', 'error');
    }
  };

  const handleSaveOfficeProfile = (e) => {
    e.preventDefault();
    const currentU = (typeof DB !== 'undefined' && DB.getCurrentUser) ? (DB.getCurrentUser() || 'Executive') : 'Executive';
    const updated = {
      officeName: officeForm.officeName.trim() || `${currentU} Family Office`,
      entityType: officeForm.entityType || 'Joint Family Office',
      baseCurrency: 'INR (₹)',
      taxJurisdiction: 'India (Resident)',
      tier: officeForm.tier || 'Private Wealth Tier'
    };
    DB.set('family_office_profile', [updated]);
    setFamilyOffice(updated);
    setIsEditingOffice(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:profile-updated'));
    }
    showToast?.('Family Office profile details saved', 'success');
  };

  const handleDeleteSnapshot = async (id) => {
    const updated = snapshots.filter((s) => s.id !== id);
    await DB.set('snapshots', updated);
    setSnapshots(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
    }
    setDeleteSnapshotId(null);
    showToast?.('Snapshot certificate removed', 'info');
  };

  const copyToClipboard = (text, key) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    showToast?.(`Copied to clipboard`, 'success');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleMaskPan = (id) => {
    setShowMaskedPan((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportCSV = () => {
    try {
      const headers = ['Name', 'Relationship', 'Age', 'Occupation', 'Risk Profile', 'Tax Regime', 'Primary Holder', 'Net Worth', 'Total Assets', 'Liabilities', 'Insurance Cover', 'Nominee'];
      const rows = (owners || []).map((o) => {
        const s = memberStats[o.id] || { netWorth: 0, totalAssets: 0, totalLiabilities: 0, insurance: 0 };
        return [
          `"${o.name || ''}"`,
          `"${o.relationship || 'Self'}"`,
          o.age || '',
          `"${o.occupation || ''}"`,
          `"${o.riskProfile || ''}"`,
          `"${o.taxRegime || ''}"`,
          o.is_primary ? 'Yes' : 'No',
          s.netWorth,
          s.totalAssets,
          s.totalLiabilities,
          s.insurance,
          `"${o.nomineeName || ''}"`
        ].join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `MyCFO_Family_Office_Profiles_${today()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast?.('Family Office profiles exported as CSV', 'success');
    } catch (err) {
      console.error('Export error:', err);
      showToast?.('Failed to export CSV', 'error');
    }
  };

  const handleDownloadDossierJSON = () => {
    try {
      const dossier = {
        familyOffice,
        exportedAt: new Date().toISOString(),
        familySummary,
        members: owners.map((o) => ({
          ...o,
          financialMetrics: memberStats[o.id] || {}
        }))
      };
      const blob = new Blob([JSON.stringify(dossier, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `MyCFO_Family_Office_Dossier_${today()}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast?.('Executive Dossier JSON downloaded', 'success');
    } catch (err) {
      showToast?.('Failed to download dossier', 'error');
    }
  };

  return (
    <div className="w-full py-2 animate-fadeIn space-y-6 pb-28 text-[#191c1a]">
      
      {/* Top Header & Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* ShadCN Segmented View Switcher */}
        <div className="inline-flex items-center gap-1 bg-[#f1f4f0] p-1.5 rounded-2xl border border-[#bec9c2]/60 shadow-xs">
          <button
            type="button"
            onClick={() => onNavigateToSection?.('owners')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#404944] hover:text-[#002d1f] hover:bg-white/60 transition-all cursor-pointer bg-transparent border-none"
          >
            <span className="material-symbols-outlined text-[17px]">groups</span>
            Members Matrix
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold bg-white text-[#002d1f] shadow-sm transition-all border border-[#e1e3e0]"
          >
            <span className="material-symbols-outlined text-[17px]">corporate_fare</span>
            Executive Family Profile
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateToSection?.('dashboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#e1f0da] hover:bg-[#1b6b51] text-[#1b6b51] hover:text-white border border-[#1b6b51]/30 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
            title="Return to Main Dashboard"
          >
            <span className="material-symbols-outlined text-[17px]">dashboard</span>
            Go to Dashboard
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#bec9c2] text-[#002d1f] rounded-xl text-xs font-bold hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-[17px]">download</span>
            Export CSV
          </button>

          <button
            type="button"
            onClick={handleDownloadDossierJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#bec9c2] text-[#002d1f] rounded-xl text-xs font-bold hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-[17px]">inventory_2</span>
            Executive Dossier (JSON)
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#002d1f] to-[#004532] text-white rounded-xl text-xs font-black hover:from-[#002116] hover:to-[#003627] transition-all cursor-pointer shadow-md hover:shadow-lg border-none"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Add Member / Entity
          </button>
        </div>
      </div>

      {/* Hero Header & Executive Family Office Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#002d1f] via-[#004532] to-[#1b6b51] text-white p-7 sm:p-9 shadow-2xl border border-white/15">
        <div className="absolute top-0 right-0 -mt-16 -mr-16 w-80 h-80 bg-[#e9c349]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 -mb-16 w-80 h-80 bg-[#b3efd4]/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-8">
          
          {/* Left Title & Office Badges */}
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#e9c349] text-[#231b00] shadow-sm">
                <span className="material-symbols-outlined text-[13px]">shield</span>
                {familyOffice.tier}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-[#b3efd4] backdrop-blur-md border border-white/10">
                <span className="material-symbols-outlined text-[13px]">domain</span>
                {familyOffice.entityType}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-white/90 backdrop-blur-md border border-white/10">
                <span className="material-symbols-outlined text-[13px]">public</span>
                {familyOffice.taxJurisdiction}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white m-0">
                {familyOffice.officeName}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setOfficeForm(familyOffice);
                  setIsEditingOffice(true);
                }}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-all border border-white/15 cursor-pointer backdrop-blur-sm shadow-xs"
                title="Edit Family Office Details"
              >
                <span className="material-symbols-outlined text-[17px]">edit</span>
              </button>
            </div>

            <p className="text-xs sm:text-sm text-white/80 leading-relaxed font-medium">
              Consolidated family office profile, multi-generational entity structure, asset ownership shares, and estate governance.
            </p>
          </div>

          {/* Right Executive Financial Metrics Card */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-black/20 backdrop-blur-xl rounded-2xl p-5 border border-white/15 shadow-inner">
            <div>
              <span className="text-[10px] uppercase font-bold text-white/70 tracking-wider block">Consolidated Net Worth</span>
              <span className="text-xl sm:text-2xl font-black text-[#e9c349] tracking-tight block mt-1">
                {fmtCurr(familySummary.netWorth)}
              </span>
              <span className="text-[10px] text-white/60 block mt-0.5">
                Assets: {fmtCurr(familySummary.totalAssets)}
              </span>
            </div>

            <div className="border-l border-white/15 pl-4">
              <span className="text-[10px] uppercase font-bold text-white/70 tracking-wider block">Protection Shield</span>
              <span className="text-xl sm:text-2xl font-black text-[#b3efd4] tracking-tight block mt-1">
                {fmtCurr(familySummary.totalInsurance)}
              </span>
              <span className="text-[10px] text-white/60 block mt-0.5">
                Sum Assured Cover
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 sm:border-l border-white/15 pt-3 sm:pt-0 sm:pl-4">
              <span className="text-[10px] uppercase font-bold text-white/70 tracking-wider block">Debt-to-Asset</span>
              <span className="text-xl sm:text-2xl font-black text-white tracking-tight block mt-1">
                {familySummary.debtToAsset}%
              </span>
              <span className="text-[10px] text-white/60 block mt-0.5">
                Debt: {fmtCurr(familySummary.totalLiabilities)}
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* KPI Stats Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs hover:border-[#002d1f]/40 hover:shadow-md transition-all flex flex-col justify-between group">
          <div className="flex items-center justify-between text-[#404944] mb-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Family Members</span>
            <div className="p-2 rounded-xl bg-[#e1f0da] text-[#002d1f] group-hover:scale-110 transition-transform">
              <span className="material-symbols-outlined text-[18px]">family_restroom</span>
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight m-0">{familySummary.memberCount}</h3>
            <span className="text-[10px] font-bold text-[#1b6b51] bg-[#e1f0da] px-2.5 py-0.5 rounded-full border border-[#1b6b51]/20">
              {familySummary.hufCount} HUF Entity
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs hover:border-[#002d1f]/40 hover:shadow-md transition-all flex flex-col justify-between group">
          <div className="flex items-center justify-between text-[#404944] mb-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Demographic Profile</span>
            <div className="p-2 rounded-xl bg-[#f1f4f0] text-[#1b6b51] group-hover:scale-110 transition-transform">
              <span className="material-symbols-outlined text-[18px]">cake</span>
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight m-0">
              {familySummary.avgAge} <span className="text-sm font-semibold text-[#404944]">Yrs Avg</span>
            </h3>
            <span className="text-[10px] font-bold text-[#404944] bg-[#f1f4f0] px-2.5 py-0.5 rounded-full border border-[#bec9c2]/50">
              Multi-Generation
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs hover:border-[#002d1f]/40 hover:shadow-md transition-all flex flex-col justify-between group">
          <div className="flex items-center justify-between text-[#404944] mb-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Liquid Capital (Bank & FD)</span>
            <div className="p-2 rounded-xl bg-sky-50 text-sky-800 group-hover:scale-110 transition-transform">
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight m-0">{fmtCurr(familySummary.totalLiquid)}</h3>
            <span className="text-[10px] font-bold text-sky-800 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
              {familySummary.totalAssets > 0 ? ((familySummary.totalLiquid / familySummary.totalAssets) * 100).toFixed(0) : 0}% Liquid
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs hover:border-[#002d1f]/40 hover:shadow-md transition-all flex flex-col justify-between group">
          <div className="flex items-center justify-between text-[#404944] mb-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">Milestone Snapshots</span>
            <div className="p-2 rounded-xl bg-amber-50 text-[#725c00] group-hover:scale-110 transition-transform">
              <span className="material-symbols-outlined text-[18px]">photo_camera</span>
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight m-0">{snapshots.length}</h3>
            <button
              type="button"
              onClick={() => setActiveTab('snapshots')}
              className="text-[10px] font-black text-[#002d1f] hover:underline bg-transparent border-none cursor-pointer p-0 flex items-center gap-0.5"
            >
              Open Vault →
            </button>
          </div>
        </div>
      </div>

      {/* Onboarding / Profile Setup Guidance Banner */}
      {owners.length <= 1 && (
        <div className="bg-gradient-to-r from-[#e1f0da]/90 via-[#f8faf6] to-white border border-[#1b6b51]/30 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-[#1b6b51] text-white shadow-xs shrink-0">
              <span className="material-symbols-outlined text-[22px]">manage_accounts</span>
            </div>
            <div>
              <h4 className="text-sm font-black text-[#002d1f] m-0">Complete Your Family Office Setup</h4>
              <p className="text-xs text-[#404944] mt-0.5 max-w-xl leading-relaxed">
                Add your family member details, age, occupation, and co-holders (Spouse, Children, Parents, HUF) to start organizing your multi-asset portfolio.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {primaryMember && (
              <button
                type="button"
                onClick={() => openEditModal(primaryMember)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#bec9c2] text-[#002d1f] rounded-xl text-xs font-bold hover:bg-[#f1f4f0] transition-all cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
                Edit Primary Details
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#002d1f] text-white rounded-xl text-xs font-black hover:bg-[#002116] transition-all cursor-pointer shadow-sm border-none"
            >
              <span className="material-symbols-outlined text-[16px]">person_add</span>
              + Add Family Member
            </button>
            <button
              type="button"
              onClick={() => onNavigateToSection?.('dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1b6b51] hover:bg-[#14533e] text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs border-none"
            >
              <span className="material-symbols-outlined text-[16px]">dashboard</span>
              Go to Dashboard →
            </button>
          </div>
        </div>
      )}

      {/* ShadCN Style Navigation Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-[#e1e3e0] pb-2 overflow-x-auto">
        {[
          { id: 'overview', label: 'Executive Overview', icon: 'dashboard' },
          { id: 'members', label: 'Members & Entities', icon: 'groups', count: owners.length },
          { id: 'allocation', label: 'Granular Wealth Matrix', icon: 'table_chart' },
          { id: 'estate', label: 'Estate & Succession', icon: 'account_tree' },
          { id: 'snapshots', label: 'Milestone Snapshots', icon: 'photo_camera', count: snapshots.length }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border-none whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#002d1f] text-white shadow-sm'
                : 'bg-white text-[#404944] hover:bg-[#f1f4f0] hover:text-[#002d1f]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-[#e1e3e0] text-[#404944]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: EXECUTIVE OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fadeIn">
          <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6">
            
            {/* Primary Family Member Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs relative overflow-hidden flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                <div className="flex items-start sm:items-center gap-4 flex-1">
                  <div 
                    className="relative p-1 rounded-3xl bg-gradient-to-tr from-[#1b6b51] to-[#e9c349] shadow-md shrink-0 group cursor-pointer"
                    onClick={() => handleOpenPhotoModal(primaryMember)}
                    title="Click to change profile image (Upload or Capture via Laptop Camera)"
                  >
                    <div className="p-0.5 rounded-3xl bg-white relative overflow-hidden">
                      <MemberAvatar member={primaryMember || { name: 'Primary Profile' }} size={88} />
                      <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                        <span className="material-symbols-outlined text-2xl">photo_camera</span>
                      </div>
                    </div>
                    <span className="absolute -bottom-1 -right-1 bg-[#002d1f] text-white p-1 rounded-full text-[10px] shadow border border-white flex items-center justify-center">
                      <span className="material-symbols-outlined text-[12px] block">photo_camera</span>
                    </span>
                  </div>

                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 bg-[#002d1f] text-white rounded-md text-[10px] font-black uppercase tracking-wider shadow-xs">
                        Primary Holder
                      </span>
                      <span className="px-2.5 py-0.5 bg-[#f1f4f0] text-[#002d1f] rounded-md text-[10px] font-extrabold border border-[#bec9c2]/50">
                        {primaryMember?.relationship || 'Self'}
                      </span>
                      <span className="px-2.5 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded-md text-[10px] font-bold flex items-center gap-1 border border-[#1b6b51]/20">
                        <span className="material-symbols-outlined text-[13px]">cake</span>
                        {primaryMember?.age || 35} Yrs
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-black text-[#191c1a] m-0 tracking-tight">
                      {primaryMember?.name || 'No Primary Member Registered'}
                    </h2>
                  </div>
                </div>

                {primaryMember && (
                  <button
                    type="button"
                    onClick={() => openEditModal(primaryMember)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f8faf6] hover:bg-[#e1f0da] text-[#002d1f] hover:text-[#1b6b51] border border-[#bec9c2]/60 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs shrink-0 self-start sm:self-auto"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Edit Profile
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#404944] pt-3">
                {primaryMember?.occupation && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#002d1f] bg-[#f8faf6] px-2.5 py-1 rounded-lg border border-[#e1e3e0]">
                    <span className="material-symbols-outlined text-[15px] text-[#004532]">work</span>
                    {primaryMember.occupation}
                  </span>
                )}
                {primaryMember?.taxRegime && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#404944] bg-[#f8faf6] px-2.5 py-1 rounded-lg border border-[#e1e3e0]">
                    <span className="material-symbols-outlined text-[15px] text-[#004532]">account_balance</span>
                    {primaryMember.taxRegime}
                  </span>
                )}
                {primaryMember?.nomineeName && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#404944] bg-[#f8faf6] px-2.5 py-1 rounded-lg border border-[#e1e3e0]">
                    <span className="material-symbols-outlined text-[15px] text-[#004532]">how_to_reg</span>
                    Nominee: {primaryMember.nomineeName}
                  </span>
                )}
              </div>

              {primaryMember && (
                <div className="grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-[#e1e3e0] bg-[#f8faf6] p-4 rounded-2xl border border-[#e1e3e0]">
                  <div>
                    <span className="text-[10px] uppercase font-extrabold text-[#404944] block">Individual Net Worth</span>
                    <span className="text-base sm:text-xl font-black text-[#002d1f] block mt-0.5">
                      {fmtCurr(memberStats[primaryMember.id]?.netWorth || 0)}
                    </span>
                  </div>
                  <div className="border-l border-[#e1e3e0] pl-3">
                    <span className="text-[10px] uppercase font-extrabold text-[#404944] block">Wealth Share</span>
                    <span className="text-base sm:text-xl font-black text-[#1b6b51] block mt-0.5">
                      {familySummary.netWorth > 0
                        ? `${Math.max(0, Math.round(((memberStats[primaryMember.id]?.netWorth || 0) / familySummary.netWorth) * 100))}%`
                        : '100%'}
                    </span>
                  </div>
                  <div className="border-l border-[#e1e3e0] pl-3">
                    <span className="text-[10px] uppercase font-extrabold text-[#404944] block">Risk Appetite</span>
                    <span className="text-xs sm:text-sm font-bold text-[#002d1f] flex items-center gap-1.5 mt-1">
                      <span className="w-2 h-2 rounded-full bg-[#0284c7]" />
                      {primaryMember.riskProfile || 'Moderate'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* CFO Governance & Asset Allocation Mix */}
            <div className="bg-gradient-to-br from-[#002d1f] to-[#14533e] text-white rounded-3xl p-6 sm:p-7 shadow-xl relative overflow-hidden flex flex-col justify-between border border-white/10">
              <div>
                <div className="flex items-center gap-2 mb-4 text-[#b3efd4]">
                  <span className="material-symbols-outlined text-[20px]">pie_chart</span>
                  <span className="text-[11px] uppercase font-black tracking-widest">Asset Composition</span>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-white/80">Liquid (Bank & FD)</span>
                      <span className="text-[#b3efd4]">{fmtCurr(familySummary.totalLiquid)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#3ce36a]"
                        style={{ width: `${familySummary.totalAssets > 0 ? (familySummary.totalLiquid / familySummary.totalAssets) * 100 : 0}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-white/80">Equities & PMS</span>
                      <span className="text-[#e9c349]">{fmtCurr(familySummary.totalEquities)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#e9c349]"
                        style={{ width: `${familySummary.totalAssets > 0 ? (familySummary.totalEquities / familySummary.totalAssets) * 100 : 0}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-white/80">Fixed Income & Retirals</span>
                      <span className="text-[#7db7ff]">{fmtCurr(familySummary.totalFixed)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#7db7ff]"
                        style={{ width: `${familySummary.totalAssets > 0 ? (familySummary.totalFixed / familySummary.totalAssets) * 100 : 0}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-white/80">Real Estate & Commodities</span>
                      <span className="text-[#ff8a80]">{fmtCurr(familySummary.totalRealEstate)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#ff8a80]"
                        style={{ width: `${familySummary.totalAssets > 0 ? (familySummary.totalRealEstate / familySummary.totalAssets) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-5 border-t border-white/15 flex items-center justify-between">
                <span className="text-[11px] text-white/70 font-semibold">Total Family Asset Base</span>
                <span className="text-sm font-black text-[#e9c349]">{fmtCurr(familySummary.totalAssets)}</span>
              </div>
            </div>

          </div>

          {/* Quick Cards Grid for All Members */}
          <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-lg font-black text-[#002d1f] tracking-tight flex items-center gap-2 m-0">
                  <span className="material-symbols-outlined text-[#1b6b51]">diversity_3</span>
                  Family Members & Portfolio Allocations
                </h3>
                <p className="text-xs text-[#404944] mt-1">
                  Individual wealth contribution, life stage brackets, and debt distribution across registered members.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="text-xs font-black text-[#002d1f] hover:underline bg-transparent border-none cursor-pointer flex items-center gap-1"
              >
                View Full Directory ({owners.length}) →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {owners.map((owner) => {
                const stats = memberStats[owner.id] || { netWorth: 0, totalAssets: 0, totalLiabilities: 0, insurance: 0 };
                const sharePct = familySummary.netWorth > 0 ? Math.max(0, Math.round((stats.netWorth / familySummary.netWorth) * 100)) : 0;
                const lifeStage = getLifeStage(owner.age);

                return (
                  <div
                    key={owner.id}
                    className="border border-[#e1e3e0] rounded-2xl p-5 bg-[#f8faf6] hover:bg-white hover:border-[#002d1f]/50 hover:shadow-lg transition-all duration-300 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3.5">
                        <div className="flex items-center gap-3">
                          <MemberAvatar member={owner} size={48} />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-black text-sm text-[#191c1a] m-0">{owner.name}</h4>
                              {!!owner.is_primary && (
                                <span className="px-1.5 py-0.2 bg-[#e9c349] text-[#231b00] rounded text-[8px] font-black uppercase tracking-wider">
                                  Primary
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-bold text-[#404944]">{owner.relationship || 'Self'}</span>
                              <span className="text-[10px] font-semibold text-[#1b6b51]">
                                Age: {getOwnerAge(owner)}{owner.dob ? ` (${fmtDate(owner.dob)})` : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${lifeStage.color}`}>
                          {lifeStage.label}
                        </span>
                      </div>

                      {/* Net Worth & Assets mini bar */}
                      <div className="bg-white p-3.5 rounded-xl border border-[#e1e3e0] space-y-2 mt-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-[10px] uppercase font-extrabold text-[#404944]">Net Worth</span>
                          <span className="font-black text-[#002d1f]">{fmtCurr(stats.netWorth)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#ecefeb] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#1b6b51] to-[#002d1f]"
                            style={{ width: `${Math.min(100, Math.max(8, sharePct))}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-[#404944] pt-1">
                          <span className="font-semibold">Share: {sharePct}%</span>
                          <span className="font-semibold">Debt: {fmtCurr(stats.totalLiabilities)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#e1e3e0]/60 text-xs">
                      <button
                        type="button"
                        onClick={() => openEditModal(owner)}
                        className="text-[#002d1f] hover:text-[#1b6b51] font-bold text-[11px] bg-transparent border-none cursor-pointer flex items-center gap-1 p-0"
                      >
                        <span className="material-symbols-outlined text-[15px]">edit</span>
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => updateOwner(owner.id, { is_primary: owner.is_primary ? 0 : 1 })}
                        className="text-[#404944] hover:text-[#002d1f] font-bold text-[11px] bg-transparent border-none cursor-pointer p-0"
                      >
                        {owner.is_primary ? 'Unset Primary' : 'Make Primary'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMBERS & ENTITIES (DIRECTORY & DETAILED CARDS) */}
      {activeTab === 'members' && (
        <div className="space-y-6 animate-fadeIn">
          <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-black text-[#002d1f] tracking-tight m-0">
                  Family Members & Entity Directory
                </h3>
                <p className="text-xs text-[#404944] mt-1">
                  Manage individual identity, tax credentials, contact coordinates, avatar photos, and designated nominees.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Relationship Filter Pill Buttons */}
                <div className="inline-flex items-center bg-[#f1f4f0] p-1 rounded-xl border border-[#bec9c2]/50 text-xs">
                  {['ALL', 'Self', 'Spouse', 'Child', 'Parent', 'HUF'].map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setRelationshipFilter(rel)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
                        relationshipFilter === rel
                          ? 'bg-[#002d1f] text-white shadow-xs'
                          : 'bg-transparent text-[#404944] hover:text-[#002d1f]'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[16px] text-[#404944]">
                    search
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, relationship, occupation..."
                    className="pl-9 pr-3 py-1.5 text-xs bg-[#f8faf6] border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] w-60 font-medium"
                  />
                </div>

                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#002d1f] text-white rounded-xl text-xs font-bold hover:bg-[#002116] transition-all cursor-pointer border-none shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  Add Member
                </button>
              </div>
            </div>

            {/* Detailed Member Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredMembers.map((owner) => {
                const stats = memberStats[owner.id] || { netWorth: 0, totalAssets: 0, totalLiabilities: 0, insurance: 0 };
                const lifeStage = getLifeStage(owner.age);

                return (
                  <div
                    key={owner.id}
                    className="border border-[#e1e3e0] rounded-3xl p-6 bg-white hover:border-[#002d1f]/50 hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Header Row */}
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div className="flex items-center gap-3.5">
                          <div 
                            className="relative group cursor-pointer"
                            onClick={() => handleOpenPhotoModal(owner)}
                            title="Click to change profile image (Upload or Capture via Laptop Camera)"
                          >
                            <MemberAvatar member={owner} size={64} />
                            <div className="absolute inset-0 rounded-2xl bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                            </div>
                            <span className="absolute -bottom-1 -right-1 bg-[#002d1f] text-white p-1 rounded-full text-[9px] shadow border border-white flex items-center justify-center">
                              <span className="material-symbols-outlined text-[10px] block">photo_camera</span>
                            </span>
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-black text-[#191c1a] m-0">{owner.name}</h4>
                              {!!owner.is_primary && (
                                <span className="px-2 py-0.5 bg-[#e9c349] text-[#231b00] rounded-md text-[9px] font-black uppercase tracking-wider">
                                  Primary
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className="px-2 py-0.5 bg-[#f1f4f0] text-[#002d1f] rounded text-[10px] font-bold">
                                {owner.relationship || 'Self'}
                              </span>
                              <span className="px-2 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded text-[10px] font-bold flex items-center gap-1">
                                <span className="material-symbols-outlined text-[12px]">cake</span>
                                {getOwnerAge(owner)} Yrs{owner.dob ? ` • DOB: ${fmtDate(owner.dob)}` : ''}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${lifeStage.color}`}>
                                {lifeStage.label}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(owner)}
                            className="p-2 rounded-xl text-[#404944] hover:text-[#002d1f] hover:bg-[#f1f4f0] transition-all border-none bg-transparent cursor-pointer"
                            title="Edit Member"
                          >
                            <span className="material-symbols-outlined text-[18px]">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDeleteMember(owner)}
                            className="p-2 rounded-xl text-[#404944] hover:text-[#ba1a1a] hover:bg-rose-50 transition-all border-none bg-transparent cursor-pointer"
                            title="Delete Member"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </div>
                      </div>

                      {/* Profile Details Grid */}
                      <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-[#f8faf6] border border-[#e1e3e0] text-xs">
                        <div>
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Occupation</span>
                          <span className="text-[11px] font-bold text-[#191c1a] truncate block mt-0.5">
                            {owner.occupation || 'Executive / Salaried'}
                          </span>
                        </div>

                        <div>
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Risk Profile</span>
                          <span className="text-[11px] font-bold text-[#002d1f] truncate block mt-0.5">
                            {owner.riskProfile || 'Moderate'}
                          </span>
                        </div>

                        <div>
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Tax Filing Regime</span>
                          <span className="text-[11px] font-semibold text-[#191c1a] truncate block mt-0.5">
                            {owner.taxRegime || 'New Regime (115BAC)'}
                          </span>
                        </div>

                        <div>
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Primary Nominee</span>
                          <span className="text-[11px] font-semibold text-[#002d1f] truncate block mt-0.5">
                            {owner.nomineeName || 'Not Designated'}
                          </span>
                        </div>
                      </div>

                      {/* Financial Footprint Row */}
                      <div className="grid grid-cols-3 gap-2.5 mt-3.5 pt-3.5 border-t border-[#e1e3e0]/60 text-xs">
                        <div className="bg-[#f1f4f0] p-2.5 rounded-xl border border-[#bec9c2]/40">
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Net Worth</span>
                          <span className="font-black text-[#002d1f] text-xs sm:text-sm">{fmtCurr(stats.netWorth)}</span>
                        </div>
                        <div className="bg-[#f1f4f0] p-2.5 rounded-xl border border-[#bec9c2]/40">
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Total Debt</span>
                          <span className="font-black text-[#ba1a1a] text-xs sm:text-sm">{fmtCurr(stats.totalLiabilities)}</span>
                        </div>
                        <div className="bg-[#f1f4f0] p-2.5 rounded-xl border border-[#bec9c2]/40">
                          <span className="text-[9px] uppercase font-extrabold text-[#404944] block">Protection Cover</span>
                          <span className="font-black text-[#1b6b51] text-xs sm:text-sm">{fmtCurr(stats.insurance)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-between pt-3.5 mt-4 border-t border-[#e1e3e0]/80 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-[#404944]">Risk Appetite:</span>
                        <span className="text-[10px] font-extrabold text-[#002d1f] bg-[#e1f0da] px-2 py-0.5 rounded-full border border-[#1b6b51]/20">
                          {owner.riskProfile || 'Moderate'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateOwner(owner.id, { is_primary: owner.is_primary ? 0 : 1 })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                          owner.is_primary
                            ? 'bg-[#ffe080] border-[#ffe080] text-[#231b00] shadow-xs'
                            : 'bg-white border-[#bec9c2] text-[#002d1f] hover:bg-[#f1f4f0]'
                        }`}
                      >
                        {owner.is_primary ? 'Primary Holder' : 'Make Primary'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GRANULAR WEALTH MATRIX */}
      {activeTab === 'allocation' && (
        <div className="space-y-6 animate-fadeIn">
          <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-black text-[#002d1f] tracking-tight m-0">
                  Granular Wealth Allocation Matrix
                </h3>
                <p className="text-xs text-[#404944] mt-1">
                  Multi-asset distribution by family member and legal entity across liquid, equity, real estate, fixed income, and liabilities.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f1f4f0] hover:bg-[#e1e3e0] text-[#002d1f] rounded-xl text-xs font-bold transition-all cursor-pointer border-none"
                >
                  <span className="material-symbols-outlined text-[17px]">file_download</span>
                  Export Table
                </button>
              </div>
            </div>

            <div className="overflow-x-auto w-full custom-scrollbar">
            <table className="w-full text-left text-xs border-collapse min-w-[850px]">
              <thead>
                <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] text-[10px] font-black uppercase tracking-wider">
                  <th className="py-3.5 px-4 rounded-l-xl">Member / Entity</th>
                  <th className="py-3.5 px-3">Role</th>
                  <th className="py-3.5 px-3 text-right">Liquid (Bank+FD)</th>
                  <th className="py-3.5 px-3 text-right">Equities (Stock+MF)</th>
                  <th className="py-3.5 px-3 text-right">Fixed & Retirals</th>
                  <th className="py-3.5 px-3 text-right">Real Estate</th>
                  <th className="py-3.5 px-3 text-right text-[#ba1a1a]">Liabilities</th>
                  <th className="py-3.5 px-4 text-right text-[#002d1f]">Net Worth</th>
                  <th className="py-3.5 px-4 text-right rounded-r-xl">Share %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e3e0]/60">
                {owners.map((owner) => {
                  const s = memberStats[owner.id] || {
                    savings: 0,
                    fd: 0,
                    stocks: 0,
                    mf: 0,
                    retirals: 0,
                    bonds: 0,
                    property: 0,
                    commodities: 0,
                    pms: 0,
                    loans: 0,
                    totalAssets: 0,
                    totalLiabilities: 0,
                    netWorth: 0
                  };
                  const liquid = s.savings + s.fd;
                  const equities = s.stocks + s.mf + s.pms;
                  const fixedRetirals = s.retirals + s.bonds;
                  const realEstateCommodities = s.property + s.commodities;
                  const sharePct = familySummary.netWorth > 0 ? Math.max(0, ((s.netWorth / familySummary.netWorth) * 100)).toFixed(1) : 0;

                  return (
                    <tr key={owner.id} className="hover:bg-[#f8faf6] transition-colors font-medium">
                      <td className="py-3.5 px-4 flex items-center gap-3">
                        <MemberAvatar member={owner} size={36} />
                        <div>
                          <span className="font-extrabold text-[#191c1a] block">{owner.name}</span>
                          <span className="text-[10px] text-[#404944]">{owner.pan || 'No PAN'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="px-2 py-0.5 bg-[#f1f4f0] text-[#002d1f] rounded text-[10px] font-bold">
                          {owner.relationship || 'Self'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#191c1a]">{fmtCurr(liquid)}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#191c1a]">{fmtCurr(equities)}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#191c1a]">{fmtCurr(fixedRetirals)}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#191c1a]">{fmtCurr(realEstateCommodities)}</td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-[#ba1a1a]">{fmtCurr(s.totalLiabilities)}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-black text-[#002d1f] text-sm">{fmtCurr(s.netWorth)}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#1b6b51]">{sharePct}%</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#f1f4f0] border-t-2 border-[#002d1f] font-black text-xs">
                  <td className="py-4 px-4 text-[#002d1f] uppercase tracking-wider rounded-l-xl" colSpan={2}>
                    Total Family Office Portfolio
                  </td>
                  <td className="py-4 px-3 text-right font-mono">
                    {fmtCurr(familySummary.totalLiquid)}
                  </td>
                  <td className="py-4 px-3 text-right font-mono">
                    {fmtCurr(familySummary.totalEquities)}
                  </td>
                  <td className="py-4 px-3 text-right font-mono">
                    {fmtCurr(familySummary.totalFixed)}
                  </td>
                  <td className="py-4 px-3 text-right font-mono">
                    {fmtCurr(familySummary.totalRealEstate)}
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-[#ba1a1a]">
                    {fmtCurr(familySummary.totalLiabilities)}
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-sm text-[#002d1f]">
                    {fmtCurr(familySummary.netWorth)}
                  </td>
                  <td className="py-4 px-4 text-right text-[#002d1f] rounded-r-xl">100%</td>
                </tr>
              </tfoot>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ESTATE & SUCCESSION PLANNING */}
      {activeTab === 'estate' && (
        <div className="space-y-6 animate-fadeIn">
          <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6">
            
            {/* Nominees & Successors Table */}
            <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xl font-black text-[#002d1f] tracking-tight m-0">
                    Nominee Designations & Succession Registry
                  </h3>
                  <p className="text-xs text-[#404944] mt-1">
                    Designated primary beneficiaries, emergency next-of-kin, and legal succession status.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto w-full custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse min-w-[550px] mt-4">
                <thead>
                  <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] text-[10px] font-black uppercase tracking-wider">
                    <th className="py-3 px-3 rounded-l-lg">Member Name</th>
                    <th className="py-3 px-3">Primary Nominee</th>
                    <th className="py-3 px-3">Emergency Contact</th>
                    <th className="py-3 px-3">Tax Filing Regime</th>
                    <th className="py-3 px-3 text-right rounded-r-lg">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e3e0]/60">
                  {owners.map((owner) => (
                    <tr key={owner.id} className="hover:bg-[#f8faf6] transition-colors">
                      <td className="py-3 px-3 font-bold text-[#191c1a]">
                        {owner.name}
                        <span className="block text-[10px] text-[#404944] font-normal">{owner.relationship || 'Self'}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {owner.nomineeName || 'Designate Nominee'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-[#404944]">
                        {owner.emergencyContact || owner.phone || '—'}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#002d1f]">
                        {owner.taxRegime || 'New Regime (115BAC)'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(owner)}
                          className="px-3 py-1 bg-[#f1f4f0] hover:bg-[#e1e3e0] text-[#002d1f] font-bold text-[10px] rounded-lg transition-all cursor-pointer border-none"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            {/* Estate Governance Checklist */}
            <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col justify-between">
              <div>
                <h3 className="text-base font-black text-[#002d1f] tracking-tight flex items-center gap-2 mb-4 m-0">
                  <span className="material-symbols-outlined text-[#1b6b51]">shield_person</span>
                  Estate Governance Checklist
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-[#f8faf6] border border-[#e1e3e0] flex items-center justify-between">
                    <div>
                      <h5 className="font-bold text-[#191c1a] m-0">Family Will & Estate Registry</h5>
                      <p className="text-[10px] text-[#404944] m-0 mt-0.5">Primary estate distribution recorded</p>
                    </div>
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full border border-emerald-200">Active</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#f8faf6] border border-[#e1e3e0] flex items-center justify-between">
                    <div>
                      <h5 className="font-bold text-[#191c1a] m-0">Emergency Contact Directory</h5>
                      <p className="text-[10px] text-[#404944] m-0 mt-0.5">Next-of-kin coordinates registered</p>
                    </div>
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full border border-emerald-200">Documented</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#f8faf6] border border-[#e1e3e0] flex items-center justify-between">
                    <div>
                      <h5 className="font-bold text-[#191c1a] m-0">HUF Charter & Deed</h5>
                      <p className="text-[10px] text-[#404944] m-0 mt-0.5">Karta & coparcener distribution</p>
                    </div>
                    <span className="px-2.5 py-0.5 bg-[#e1f0da] text-[#1b6b51] text-[10px] font-bold rounded-full border border-[#1b6b51]/20">Structured</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-5 border-t border-[#e1e3e0]">
                <button
                  type="button"
                  onClick={handleDownloadDossierJSON}
                  className="w-full py-3 bg-[#002d1f] hover:bg-[#002116] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer border-none shadow-sm"
                >
                  <span className="material-symbols-outlined text-[16px]">file_download</span>
                  Export Estate & Governance Dossier
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* TAB 5: MILESTONE SNAPSHOTS & CERTIFICATES */}
      {activeTab === 'snapshots' && (
        <div className="space-y-6 animate-fadeIn">
          <div className="bg-white border border-[#e1e3e0] rounded-3xl p-6 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-[#e1e3e0] pb-4">
              <div>
                <h3 className="text-xl font-black text-[#002d1f] tracking-tight flex items-center gap-2 m-0">
                  <span className="material-symbols-outlined text-[#002d1f]">photo_camera</span>
                  Wealth Allocation Snapshots & Milestones History
                </h3>
                <p className="text-xs text-[#404944] mt-1">
                  Permanently archived point-in-time wealth allocation certificates with date and time stamps.
                </p>
              </div>
              <span className="px-3.5 py-1.5 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-extrabold flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">history</span>
                {snapshots.length} Snapshot{snapshots.length === 1 ? '' : 's'} Captured
              </span>
            </div>

            {snapshots.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="bg-[#f8faf6] border border-[#e1e3e0] rounded-3xl overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
                  >
                    {/* Snapshot Thumbnail Preview */}
                    <div
                      className="relative h-48 bg-[#002d1f] flex items-center justify-center overflow-hidden cursor-pointer"
                      onClick={() => setPreviewImage(snap)}
                    >
                      {snap.imageData ? (
                        <img
                          src={snap.imageData}
                          alt="Allocation Snapshot Certificate"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="text-white/60 text-xs flex flex-col items-center gap-1">
                          <span className="material-symbols-outlined text-3xl">image</span>
                          <span>Snapshot Certificate</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <span className="bg-white text-[#002d1f] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md">
                          <span className="material-symbols-outlined text-[16px]">visibility</span> Preview Certificate
                        </span>
                      </div>
                    </div>

                    {/* Metadata Details Footer */}
                    <div className="p-5 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-black text-[#191c1a] text-sm m-0">
                            {snap.owner_name || 'Consolidated Family Office'}
                          </h4>
                          <p className="text-[10px] text-[#404944] font-semibold m-0 mt-0.5">
                            {fmtSnapshotDateTime(snap)}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-[#e1f0da] text-[#1b6b51] rounded-lg text-xs font-black">
                          {fmtCurr(snap.netWorth || snap.totalAssets || 0)}
                        </span>
                      </div>

                      {/* Liabilities & Retirals Breakdown */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="bg-white p-2.5 rounded-xl border border-[#e1e3e0] text-[10px]">
                          <span className="text-[#ba1a1a] font-bold block">Debt / Loans:</span>
                          <span className="font-black text-[#191c1a] text-xs">{fmtCurr(snap.totalLoans || snap.loans || 0)}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-[#e1e3e0] text-[10px]">
                          <span className="text-[#725c00] font-bold block">Retirals Corpus:</span>
                          <span className="font-black text-[#191c1a] text-xs">{fmtCurr(snap.totalRetirals || snap.retirals || 0)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#404944] pt-2.5 border-t border-[#e1e3e0]/60 font-semibold">
                        <button
                          type="button"
                          onClick={() => setDeleteSnapshotId(snap.id)}
                          className="text-[#ba1a1a] hover:underline bg-transparent border-none cursor-pointer p-0 font-bold flex items-center gap-0.5"
                        >
                          <span className="material-symbols-outlined text-[13px]">delete</span> Delete
                        </button>

                        <a
                          href={snap.imageData}
                          download={`Snapshot_${(snap.owner_name || 'Family').replace(/\s+/g, '_')}_${snap.id}.png`}
                          className="text-[#002d1f] font-black hover:underline flex items-center gap-0.5 text-xs text-decoration-none"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span> Download PNG
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-[#f8faf6] rounded-3xl border border-dashed border-[#bec9c2]">
                <span className="material-symbols-outlined text-4xl text-gray-400 mb-2">photo_camera</span>
                <h4 className="font-bold text-[#002d1f] text-sm m-0">No Wealth Snapshots Captured Yet</h4>
                <p className="text-xs text-[#404944] mt-1 max-w-md mx-auto">
                  Go to the <strong>Asset Command Center</strong> and click <strong>"Take Allocation Snapshot"</strong> to preserve high-resolution certificates of your family net worth over time.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToSection?.('dashboard')}
                  className="mt-4 px-4 py-2 bg-[#002d1f] text-white rounded-xl text-xs font-bold hover:bg-[#002116] transition-all cursor-pointer border-none shadow-xs"
                >
                  Go to Asset Command Center
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT FAMILY MEMBER */}
      {showMemberModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowMemberModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-lg shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">
                    {editingOwner ? 'edit_note' : 'person_add'}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#002d1f] tracking-tight m-0">
                  {editingOwner ? 'Edit Family Member Profile' : 'Add Family Member / Entity'}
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

            <form onSubmit={handleSaveMember} className="p-6 space-y-4 max-h-[calc(92vh-80px)] overflow-y-auto custom-scrollbar">
              {/* Photo Upload / Capture preview row */}
              <div className="flex items-center gap-3.5 p-3 bg-[#f8faf6] rounded-2xl border border-[#bec9c2]/50">
                <MemberAvatar member={memberForm} size={56} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-[#191c1a] m-0">Profile Avatar / Photo</p>
                  <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">Upload image file or capture with laptop camera</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPhotoModal({ ...memberForm, id: editingOwner?.id })}
                  className="px-3 py-2 bg-white hover:bg-[#e1f0da] text-[#002d1f] border border-[#bec9c2]/60 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                  <span>Change Photo</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#404944] mb-1">Full Legal Name *</label>
                <input
                  type="text"
                  required
                  value={memberForm.name}
                  onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                  placeholder="e.g. Chinmaya M or Atreya Family HUF"
                  className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Relationship / Entity *</label>
                  <select
                    value={memberForm.relationship}
                    onChange={(e) => handleRelationshipChange(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  >
                    {RELATIONSHIPS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Date of Birth (DOB)</label>
                  <input
                    type="date"
                    value={memberForm.dob || ''}
                    onChange={(e) => handleDobChange(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Age (Years) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    max="120"
                    value={memberForm.age}
                    onChange={(e) => handleAgeChange(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f]"
                  />
                </div>
              </div>

              {/* Indian Child Legal & Financial Auto-Profile Card */}
              {memberForm.relationship === 'Child' && (() => {
                const childAge = memberForm.dob ? calculateAgeFromDob(memberForm.dob, memberForm.age) : (Number(memberForm.age) || 0);
                const profile = getChildProfileByAge(childAge);
                return (
                  <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-[#f0fbf6] border border-emerald-300/80 rounded-2xl space-y-2 shadow-2xs animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#004532]">
                        <span className="text-base">🇮🇳</span>
                        <span>Auto-Configured for India (Age: {profile.age} yrs)</span>
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                        {profile.roleDescription}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#2d493a] leading-relaxed m-0 font-medium">
                      {profile.legalNote}
                    </p>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="bg-white/90 p-2 rounded-xl border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Occupation / Role</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.roleDescription}</span>
                      </div>
                      <div className="bg-white/90 p-2 rounded-xl border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Risk Appetite</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.riskProfile}</span>
                      </div>
                      <div className="bg-white/90 p-2 rounded-xl border border-emerald-200/60 shadow-3xs">
                        <span className="text-[9px] uppercase font-bold text-gray-500 tracking-wider block">Tax Filing Regime</span>
                        <span className="font-extrabold text-[#002d1f] text-xs truncate block mt-0.5">{profile.taxRegime}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#404944]">Occupation / Role</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        Auto (Child)
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.occupation}
                    onChange={(e) => setMemberForm({ ...memberForm, occupation: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  >
                    {OCCUPATIONS.map((occ) => (
                      <option key={occ} value={occ}>{occ}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#404944]">Risk Appetite</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        Auto (Child)
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.riskProfile}
                    onChange={(e) => setMemberForm({ ...memberForm, riskProfile: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  >
                    {RISK_PROFILES.map((rp) => (
                      <option key={rp.label} value={rp.label}>{rp.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Designated Primary Nominee</label>
                  <input
                    type="text"
                    value={memberForm.nomineeName}
                    onChange={(e) => setMemberForm({ ...memberForm, nomineeName: e.target.value })}
                    placeholder="e.g. Spouse / Child Name"
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#404944]">Tax Filing Regime</label>
                    {memberForm.relationship === 'Child' && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        Auto (Child)
                      </span>
                    )}
                  </div>
                  <select
                    value={memberForm.taxRegime}
                    onChange={(e) => setMemberForm({ ...memberForm, taxRegime: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  >
                    <option value="Clubbed with Parent (Sec 64(1A))">Clubbed with Parent (Sec 64(1A))</option>
                    <option value="New Regime (Sec 115BAC)">New Regime (Sec 115BAC)</option>
                    <option value="Old Tax Regime">Old Tax Regime</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="primaryMemberCheckbox"
                  checked={!!memberForm.is_primary}
                  onChange={(e) => setMemberForm({ ...memberForm, is_primary: e.target.checked ? 1 : 0 })}
                  className="w-4 h-4 text-[#002d1f] cursor-pointer"
                />
                <label htmlFor="primaryMemberCheckbox" className="text-xs font-bold text-[#002d1f] cursor-pointer">
                  Set as Primary Family Member (Holds executive signature status)
                </label>
              </div>

              <div className="flex gap-3 pt-4 border-t border-[#e1e3e0]">
                <button
                  type="button"
                  onClick={() => setShowMemberModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#002d1f] hover:bg-[#002116] text-white rounded-xl text-xs font-bold border-none cursor-pointer shadow-xs"
                >
                  {editingOwner ? 'Update Member' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: EDIT FAMILY OFFICE SETTINGS */}
      {isEditingOffice && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setIsEditingOffice(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-md shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">corporate_fare</span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#002d1f] tracking-tight m-0">Edit Family Office Settings</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingOffice(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOfficeProfile} className="p-6 space-y-4 max-h-[calc(92vh-80px)] overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-xs font-bold text-[#404944] mb-1">Family Office Name</label>
                <input
                  type="text"
                  required
                  value={officeForm.officeName}
                  onChange={(e) => setOfficeForm({ ...officeForm, officeName: e.target.value })}
                  placeholder="e.g. Atreya Family Office"
                  className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#404944] mb-1">Entity Structure</label>
                <select
                  value={officeForm.entityType}
                  onChange={(e) => setOfficeForm({ ...officeForm, entityType: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                >
                  <option value="Joint Family Office">Joint Family Office</option>
                  <option value="Individual Single Office">Individual Single Office</option>
                  <option value="HUF & Family Trust">HUF & Family Trust</option>
                  <option value="Multi-Entity Holdings">Multi-Entity Holdings</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Base Currency</label>
                  <input
                    type="text"
                    value={officeForm.baseCurrency}
                    onChange={(e) => setOfficeForm({ ...officeForm, baseCurrency: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Wealth Tier</label>
                  <select
                    value={officeForm.tier}
                    onChange={(e) => setOfficeForm({ ...officeForm, tier: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs font-semibold border border-[#bec9c2] rounded-xl outline-none focus:border-[#002d1f] bg-white"
                  >
                    <option value="Private Wealth Tier">Private Wealth Tier</option>
                    <option value="Ultra High Net Worth">Ultra High Net Worth</option>
                    <option value="Institutional Family Office">Institutional Family Office</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-[#e1e3e0]">
                <button
                  type="button"
                  onClick={() => setIsEditingOffice(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#002d1f] hover:bg-[#002116] text-white rounded-xl text-xs font-bold border-none cursor-pointer shadow-xs"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* HIGH-RES SNAPSHOT PREVIEW MODAL */}
      {previewImage && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setPreviewImage(null); }}
        >
          <div className="bg-[#002d1f] rounded-2xl sm:rounded-3xl p-6 sm:p-8 w-full max-w-4xl shadow-2xl border border-[#b3efd4]/40 flex flex-col gap-4 max-h-[92vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-[#b3efd4]/20 pb-3 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white m-0">Wealth Allocation Snapshot Certificate</h3>
                <p className="text-xs text-[#b3efd4] m-0 mt-0.5">
                  Holder: {previewImage.owner_name || 'Family Office'} • Captured: {fmtSnapshotDateTime(previewImage)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={previewImage.imageData}
                  download={`Allocation_Snapshot_${(previewImage.owner_name || 'Family').replace(/\s+/g, '_')}.png`}
                  className="px-4 py-2 bg-[#b3efd4] text-[#002d1f] rounded-xl text-xs font-black flex items-center gap-1.5 hover:bg-white transition-all text-decoration-none shadow-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span> Download Certificate
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center bg-black/40 p-4 rounded-2xl border border-white/10 overflow-y-auto custom-scrollbar flex-1 min-h-0">
              <img
                src={previewImage.imageData}
                alt="High Resolution Allocation Certificate"
                className="max-w-full h-auto rounded-xl shadow-2xl border border-white/20 object-contain"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* SAFE DELETE MEMBER MODAL */}
      <DeleteOwnerConfirmModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setDeleteOwnerTarget(null);
        }}
        onConfirm={handleConfirmDeleteOwner}
        ownerToDelete={deleteOwnerTarget}
        remainingOwners={owners.filter(o => o.id !== deleteOwnerTarget?.id)}
        ownerStats={deleteOwnerTarget ? memberStats[deleteOwnerTarget.id] : null}
      />

      {/* CONFIRM DELETE SNAPSHOT DIALOG */}
      {deleteSnapshotId && (
        <ConfirmDialog
          title="Delete Allocation Snapshot"
          message="Are you sure you want to remove this wealth allocation milestone snapshot? This cannot be undone."
          onConfirm={() => handleDeleteSnapshot(deleteSnapshotId)}
          onCancel={() => setDeleteSnapshotId(null)}
          confirmText="Delete Certificate"
          cancelText="Cancel"
          danger
        />
      )}

      {/* PROFILE PHOTO CAPTURE & UPLOAD MODAL */}
      <ProfilePhotoModal
        isOpen={showPhotoModal}
        onClose={() => {
          setShowPhotoModal(false);
          setPhotoModalTarget(null);
        }}
        currentPhoto={photoModalTarget?.photo || photoModalTarget?.avatar || ''}
        memberName={photoModalTarget?.name || 'Profile'}
        onSavePhoto={handleSaveMemberPhoto}
      />

    </div>
  );
}