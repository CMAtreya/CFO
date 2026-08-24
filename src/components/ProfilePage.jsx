import { useEffect, useMemo, useRef, useState } from 'react';
import { DB } from '../utils/db';
import { fmtCurr } from '../utils/formatters';
import { theme } from '../utils/constants';

const avatarPalette = ['#e9c349', '#3ce36a', '#c9c6c5', '#7db7ff', '#ff8a80', '#b388ff'];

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

const MemberAvatar = ({ member, size = 88 }) => {
  const initials = getInitials(member.name);
  const fallbackColor = avatarPalette[hashToPaletteIndex(member.name || member.id || '')];

  return member.photo ? (
    <img
      src={member.photo}
      alt={member.name}
      style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.1)' }}
    />
  ) : (
    <div style={{
      width: size,
      height: size,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: `linear-gradient(135deg, ${fallbackColor}33, ${fallbackColor}88)`,
      color: '#fff',
      fontWeight: 800,
      fontSize: Math.max(16, Math.round(size / 3.6)),
      border: '1px solid rgba(255,255,255,0.08)',
      boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
    }}>
      {initials}
    </div>
  );
};

export default function ProfilePage({ owners = [], setOwners, onNavigateToSection, onNavigateToTab, showToast }) {
  const fileInputRefs = useRef({});
  const [editingId, setEditingId] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMemberForm, setNewMemberForm] = useState({
    name: '',
    age: 35,
    relationship: 'Self',
    is_primary: 0
  });

  const snapshots = useMemo(() => {
    return DB.get("snapshots") || [];
  }, [owners, showAddModal, editingId]);

  const primaryMember = useMemo(() => owners.find((owner) => owner.is_primary) || owners[0] || null, [owners]);
  const relationshipCounts = useMemo(() => {
    const counts = new Map();
    owners.forEach((owner) => counts.set(owner.relationship || 'Other', (counts.get(owner.relationship || 'Other') || 0) + 1));
    return [...counts.entries()].map(([label, value]) => ({ label, value }));
  }, [owners]);

  const photoCoverage = owners.length
    ? Math.round((owners.filter((owner) => owner.photo).length / owners.length) * 100)
    : 0;

  const avgAge = owners.length
    ? Math.round(owners.reduce((sum, o) => sum + (Number(o.age) || 35), 0) / owners.length)
    : 0;

  const updateOwner = (ownerId, patch) => {
    const updated = owners.map((owner) => {
      if (owner.id === ownerId) {
        return { ...owner, ...patch };
      }
      if (patch.is_primary) {
        return { ...owner, is_primary: 0 };
      }
      return owner;
    });
    DB.set('owners', updated);
    setOwners?.(updated);
    if (patch.is_primary !== undefined) {
      showToast?.(patch.is_primary ? 'Primary family member set' : 'Primary status updated', 'success');
    }
  };

  const handlePhotoUpload = (ownerId, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateOwner(ownerId, { photo: String(reader.result || '') });
      setEditingId(null);
      showToast?.('Profile photo uploaded successfully', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleAddMemberSubmit = (e) => {
    e.preventDefault();
    if (!newMemberForm.name.trim()) return;

    const newMember = {
      id: `owner_${Date.now()}`,
      name: newMemberForm.name.trim(),
      age: Number(newMemberForm.age) || 35,
      relationship: newMemberForm.relationship,
      is_primary: newMemberForm.is_primary ? 1 : 0,
      created_at: new Date().toISOString()
    };

    let updated = [...owners];
    if (newMember.is_primary) {
      updated = updated.map(o => ({ ...o, is_primary: 0 }));
    }
    updated.push(newMember);

    DB.set('owners', updated);
    setOwners?.(updated);
    setShowAddModal(false);
    setNewMemberForm({ name: '', age: 35, relationship: 'Self', is_primary: 0 });
    showToast?.(`Added ${newMember.name} to family members`, 'success');
  };

  useEffect(() => {
    if (!editingId) return;
    fileInputRefs.current[editingId]?.click();
  }, [editingId]);

  return (
    <div className="w-full py-2 animate-fadeIn space-y-6 pb-20">
      
      {/* Top View Toggle Switcher */}
      <div className="flex items-center gap-2 bg-[#f1f4f0] p-1 rounded-xl w-fit border border-[#bec9c2]/50">
        <button
          type="button"
          onClick={() => onNavigateToSection?.('owners')}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-[#404944] hover:text-[#002d1f] transition-all cursor-pointer bg-transparent border-none"
        >
          <span className="material-symbols-outlined text-[16px]">groups</span>
          Manage Members & Matrix
        </button>
        <button
          type="button"
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-white text-[#002d1f] shadow-xs transition-all border-none"
        >
          <span className="material-symbols-outlined text-[16px]">account_circle</span>
          Family Profile & KYC
        </button>
      </div>

      {/* Hero Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Family Profile & KYC</h1>
            <span className="px-2.5 py-0.5 bg-[#004532]/10 text-[#004532] rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">badge</span>
              {owners.length} Profile{owners.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-sm text-[#404944] mt-1">
            Algorithmic aggregation of family members, primary holders, ages, avatars, and wealth ownership.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Add Member
          </button>
          <button 
            type="button"
            onClick={() => onNavigateToSection?.('owners')}
            className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#004532] hover:bg-[#f1f4f0] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">table_chart</span>
            Manage Members & Matrix
          </button>
          <button 
            type="button"
            onClick={() => onNavigateToSection?.('dashboard')}
            className="flex items-center gap-2 px-3.5 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">dashboard</span>
            Dashboard
          </button>
        </div>
      </header>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Family members', value: owners.length || 0 },
          { label: 'Primary holders', value: owners.filter((owner) => owner.is_primary).length || 0 },
          { label: 'Avg Family Age', value: `${avgAge} Yrs` },
          { label: 'Photo coverage', value: `${photoCoverage}%` },
        ].map((item) => (
          <div key={item.label} className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[100px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">{item.label}</p>
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight mt-2">{item.value}</h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-8">
        
        {/* Primary Member Info */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative p-1 rounded-full bg-gradient-to-tr from-[#1b6b51] to-[#725c00]">
              <div className="p-1 rounded-full bg-white">
                <MemberAvatar member={primaryMember || { name: 'Family Profile' }} size={96} />
              </div>
            </div>
            
            <div className="flex-1 text-center sm:text-left">
              <span className="text-[#404944] text-[10px] font-bold uppercase tracking-wider">Primary Family Member</span>
              <h2 className="text-2xl font-black text-[#191c1a] mt-1">{primaryMember?.name || 'No members registered'}</h2>
              <div className="flex flex-wrap gap-2 justify-center sm:justify-start mt-2">
                {primaryMember && <span className="px-2 py-0.5 bg-[#002d1f]/10 text-[#002d1f] rounded text-[10px] font-bold">Primary</span>}
                {primaryMember && <span className="px-2 py-0.5 bg-[#ecefeb] text-[#404944] rounded text-[10px] font-bold">{primaryMember.relationship || 'Other'}</span>}
                {primaryMember && (
                  <span className="px-2.5 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded text-[10px] font-bold flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px]">cake</span>
                    {primaryMember.age !== undefined && primaryMember.age !== null ? primaryMember.age : 35} Yrs Old
                  </span>
                )}
              </div>
              <p className="text-[#404944] text-xs mt-3 leading-relaxed">
                This page is driven by your family members list. Names, relationships, ages, and primary ownership are pulled automatically.
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic profile notes */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 text-[#b3efd4]">
              <span className="material-symbols-outlined text-[20px]">info</span>
              <span className="font-label-sm text-[10px] uppercase font-black tracking-widest">Profile Guidelines</span>
            </div>
            <ul className="text-white/70 text-xs space-y-2 list-disc pl-4">
              <li>Profile content comes from the family members table automatically.</li>
              <li>Member ages are used for portfolio projections and financial health calculations.</li>
              <li>Photo uploads are optional and can be added per member when available.</li>
              <li>Primary member status is shown prominently and can be toggled inline.</li>
            </ul>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6">
        
        {/* Left Column: Member Cards */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
          <h2 className="text-xl font-bold text-[#002d1f] tracking-tight mb-2">Family Members</h2>
          <p className="text-xs text-[#404944] mb-6">Photos, ages, relationship labels, and primary status are kept in sync with the members table.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {owners.map((owner) => (
              <div 
                key={owner.id} 
                className="bg-white border border-[#e1e3e0] rounded-xl p-4 hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between"
              >
                <div className="flex justify-between items-start mb-4">
                  <MemberAvatar member={owner} size={64} />
                  {!!owner.is_primary && (
                    <span className="px-2 py-0.5 bg-[#ffe080] text-[#231b00] rounded text-[9px] font-bold uppercase tracking-wider">Primary</span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-[#191c1a]">{owner.name || 'Unnamed member'}</h3>
                <div className="flex gap-2 mt-1 mb-2">
                  <span className="px-2 py-0.5 bg-[#ecefeb] text-[#404944] rounded text-[9px] font-bold uppercase">{owner.relationship || 'Other'}</span>
                </div>

                {/* Member Age Field Input */}
                <div className="flex items-center justify-between gap-2 my-2 bg-[#f1f4f0] p-2 rounded-lg border border-[#bec9c2]/50">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#1b6b51]">cake</span>
                    <span className="text-xs font-bold text-[#002d1f]">User Age:</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <input 
                      type="number"
                      min="1"
                      max="120"
                      value={owner.age !== undefined && owner.age !== null ? owner.age : 35}
                      onChange={(e) => updateOwner(owner.id, { age: Number(e.target.value) || 0 })}
                      className="w-16 px-2 py-0.5 text-xs font-extrabold text-[#002d1f] bg-white border border-[#bec9c2] rounded outline-none text-center focus:ring-2 focus:ring-[#002d1f]"
                    />
                    <span className="text-xs text-[#404944] font-semibold">yrs</span>
                  </div>
                </div>

                <div className="flex gap-2 mt-auto pt-2 border-t border-[#e1e3e0]/30">
                  <button 
                    type="button" 
                    className="px-3 py-1 bg-white border border-[#bec9c2] hover:bg-[#f1f4f0] text-[#002d1f] font-bold text-[10px] rounded transition-all cursor-pointer"
                    onClick={() => setEditingId(owner.id)}
                  >
                    Upload Photo
                  </button>
                  <button 
                    type="button" 
                    className="px-3 py-1 bg-transparent hover:bg-[#f1f4f0] text-[#404944] font-bold text-[10px] rounded transition-all cursor-pointer border-none"
                    onClick={() => updateOwner(owner.id, { is_primary: owner.is_primary ? 0 : 1 })}
                  >
                    {owner.is_primary ? 'Unset Primary' : 'Set Primary'}
                  </button>
                </div>
                <input
                  ref={(node) => {
                    if (node) fileInputRefs.current[owner.id] = node;
                  }}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(event) => handlePhotoUpload(owner.id, event.target.files?.[0])}
                />
              </div>
            ))}
            {!owners.length && (
              <div className="col-span-2 text-center py-12 bg-[#f8faf6] rounded-xl border border-dashed border-[#bec9c2] text-xs text-[#404944] italic">
                Family members will show up here automatically. Add members in the Profile section.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Relationship Mix */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
          <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider mb-6">Relationship Mix</h3>
          <div className="space-y-4">
            {relationshipCounts.length ? relationshipCounts.map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-xs font-semibold mb-1 text-[#191c1a]">
                  <span>{item.label}</span>
                  <span className="text-[#404944]">{item.value}</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#ecefeb] overflow-hidden">
                  <div 
                    className="h-full bg-[#002d1f]" 
                    style={{ width: `${Math.max(12, (item.value / owners.length) * 100)}%` }} 
                  />
                </div>
              </div>
            )) : (
              <div className="text-xs text-[#404944] italic">No relationship data yet.</div>
            )}
          </div>
        </div>

      </div>

      {/* Allocation Snapshots History Section */}
      <div className="mt-8 bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
        <div className="flex justify-between items-center mb-6 border-b border-[#e1e3e0] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#002d1f] tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-[#002d1f]">photo_camera</span>
              Wealth Allocation Snapshots History
            </h2>
            <p className="text-xs text-[#404944] mt-0.5">
              Certificates captured from Asset Command Center stored with date and time stamps.
            </p>
          </div>
          <span className="px-3 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold">
            {snapshots.length} Snapshots Saved
          </span>
        </div>

        {snapshots.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {snapshots.map((snap) => (
              <div 
                key={snap.id}
                className="bg-surface-container-low border border-[#e1e3e0] rounded-xl overflow-hidden hover:shadow-lg transition-all duration-300 flex flex-col justify-between"
              >
                {/* Snapshot Image Preview */}
                <div className="relative h-44 bg-[#002d1f] flex items-center justify-center overflow-hidden group cursor-pointer" onClick={() => setPreviewImage(snap)}>
                  {snap.imageData ? (
                    <img 
                      src={snap.imageData} 
                      alt="Allocation Snapshot Certificate" 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="text-white/60 text-xs flex flex-col items-center gap-1">
                      <span className="material-symbols-outlined text-3xl">image</span>
                      <span>Snapshot Preview</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <span className="bg-white text-[#002d1f] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shadow-md">
                      <span className="material-symbols-outlined text-[16px]">visibility</span> Preview
                    </span>
                  </div>
                </div>

                {/* Details Footer */}
                <div className="p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-extrabold text-[#191c1a] text-sm">{snap.owner_name || 'All Family Members'}</h4>
                      <p className="text-[10px] text-[#404944] font-semibold">{snap.date_formatted || snap.snapshotDate || snap.timestamp}</p>
                    </div>
                    <span className="px-2 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded text-[10px] font-extrabold">
                      {fmtCurr(snap.netWorth || snap.totalAssets || 0)}
                    </span>
                  </div>

                  {/* Loan & Retirement Analytics Pills */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <div className="bg-[#f8faf6] p-1.5 rounded border border-[#e1e3e0] text-[9px]">
                      <span className="text-[#ff8a80] font-bold block">Debt / Loans:</span>
                      <span className="font-extrabold text-[#191c1a]">{fmtCurr(snap.totalLoans || 0)}</span>
                    </div>
                    <div className="bg-[#f8faf6] p-1.5 rounded border border-[#e1e3e0] text-[9px]">
                      <span className="text-[#e9c349] font-bold block">Retirals Corpus:</span>
                      <span className="font-extrabold text-[#191c1a]">{fmtCurr(snap.totalRetirals || 0)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#404944] pt-2 border-t border-[#e1e3e0]/50 font-semibold">
                    <span>Risk: {snap.lowRiskPct || 40}% Low / {snap.highRiskPct || 30}% High</span>
                    <a
                      href={snap.imageData}
                      download={`Snapshot_${(snap.owner_name || 'Family').replace(/\s+/g, '_')}_${snap.id}.png`}
                      className="text-[#002d1f] font-extrabold hover:underline flex items-center gap-0.5 text-xs"
                    >
                      <span className="material-symbols-outlined text-[14px]">download</span> Download
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-[#f8faf6] rounded-xl border border-dashed border-[#bec9c2]">
            <span className="material-symbols-outlined text-4xl text-gray-400 mb-2">photo_camera</span>
            <h4 className="font-bold text-[#002d1f] text-sm">No Snapshots Captured Yet</h4>
            <p className="text-xs text-[#404944] mt-1 max-w-sm mx-auto">
              Go to the <strong>Asset Command Center</strong> and click <strong>"Take Allocation Snapshot"</strong> to generate downloadable allocation certificates saved here with timestamp.
            </p>
          </div>
        )}
      </div>

      {/* Snapshot High-Res Image Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#002d1f] rounded-2xl p-6 w-full max-w-4xl shadow-2xl border border-[#b3efd4]/40 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-[#b3efd4]/20 pb-3">
              <div>
                <h3 className="text-lg font-black text-white m-0">Wealth Allocation Snapshot Certificate</h3>
                <p className="text-xs text-[#b3efd4] m-0 mt-0.5">Holder: {previewImage.owner_name}  •  Captured: {previewImage.date_formatted}</p>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={previewImage.imageData}
                  download={`Allocation_Snapshot_${(previewImage.owner_name || 'Family').replace(/\s+/g, '_')}.png`}
                  className="px-4 py-2 bg-[#b3efd4] text-[#002d1f] rounded-lg text-xs font-black flex items-center gap-1.5 hover:bg-white transition-all text-decoration-none shadow-md"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span> Download Image
                </a>
                <button 
                  type="button" 
                  onClick={() => setPreviewImage(null)} 
                  className="text-white/70 hover:text-white border-none bg-transparent cursor-pointer font-extrabold text-lg"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center bg-black/40 p-4 rounded-xl border border-white/10">
              <img 
                src={previewImage.imageData} 
                alt="High Resolution Allocation Certificate" 
                className="max-w-full h-auto rounded-lg shadow-2xl border border-white/20"
              />
            </div>
          </div>
        </div>
      )}

      {/* Add Member Modal with Age Field */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl border border-[#bec9c2]">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-[#e1e3e0]">
              <h3 className="text-lg font-extrabold text-[#002d1f]">Add Family Member</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-gray-500 hover:text-black border-none bg-transparent cursor-pointer font-bold">✕</button>
            </div>
            <form onSubmit={handleAddMemberSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#404944] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newMemberForm.name}
                  onChange={(e) => setNewMemberForm({ ...newMemberForm, name: e.target.value })}
                  placeholder="e.g. Chinmaya M"
                  className="w-full px-3 py-2 text-xs font-semibold border border-[#bec9c2] rounded-lg outline-none focus:border-[#002d1f]"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">User Age (Years)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="120"
                    value={newMemberForm.age}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, age: Number(e.target.value) || 35 })}
                    className="w-full px-3 py-2 text-xs font-semibold border border-[#bec9c2] rounded-lg outline-none focus:border-[#002d1f]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">Relationship</label>
                  <select
                    value={newMemberForm.relationship}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, relationship: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-semibold border border-[#bec9c2] rounded-lg outline-none focus:border-[#002d1f] bg-white"
                  >
                    {["Self", "Spouse", "Child", "Parent", "HUF", "Other"].map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isPrimaryCheck"
                  checked={!!newMemberForm.is_primary}
                  onChange={(e) => setNewMemberForm({ ...newMemberForm, is_primary: e.target.checked ? 1 : 0 })}
                  className="w-4 h-4 rounded text-[#002d1f] cursor-pointer"
                />
                <label htmlFor="isPrimaryCheck" className="text-xs font-bold text-[#002d1f] cursor-pointer">Set as Primary Family Member</label>
              </div>
              <div className="flex gap-3 pt-4 border-t border-[#e1e3e0]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-[#002d1f] hover:bg-[#002116] text-white rounded-lg text-xs font-bold border-none cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}