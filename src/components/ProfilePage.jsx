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

export default function ProfilePage({ owners = [], setOwners, onNavigateToSection }) {
  const fileInputRefs = useRef({});
  const [editingId, setEditingId] = useState(null);

  const primaryMember = useMemo(() => owners.find((owner) => owner.is_primary) || owners[0] || null, [owners]);
  const relationshipCounts = useMemo(() => {
    const counts = new Map();
    owners.forEach((owner) => counts.set(owner.relationship || 'Other', (counts.get(owner.relationship || 'Other') || 0) + 1));
    return [...counts.entries()].map(([label, value]) => ({ label, value }));
  }, [owners]);

  const photoCoverage = owners.length
    ? Math.round((owners.filter((owner) => owner.photo).length / owners.length) * 100)
    : 0;

  const updateOwner = (ownerId, patch) => {
    const updated = owners.map((owner) => (owner.id === ownerId ? { ...owner, ...patch } : owner));
    DB.set('owners', updated);
    setOwners(updated);
  };

  const handlePhotoUpload = (ownerId, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateOwner(ownerId, { photo: String(reader.result || '') });
      setEditingId(null);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!editingId) return;
    fileInputRefs.current[editingId]?.click();
  }, [editingId]);

  const ringGradient = `linear-gradient(135deg, ${theme.accent} 0%, ${theme.accentGreen} 100%)`;

  return (
    <div className="w-full px-4 md:px-8 py-6">
      
      {/* Hero Header */}
      <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Family Profile</h1>
          <p className="text-sm text-[#404944] mt-1">
            Algorithmic aggregation of family members, primary holders, and net worth ownership.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={() => onNavigateToSection?.('dashboard')}
            className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">dashboard</span>
            Back to Dashboard
          </button>
          <button 
            type="button"
            onClick={() => onNavigateToSection?.('owners')}
            className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[18px]">group</span>
            Open Members Editor
          </button>
        </div>
      </header>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Family members', value: owners.length || 0 },
          { label: 'Primary holders', value: owners.filter((owner) => owner.is_primary).length || 0 },
          { label: 'Photos added', value: owners.filter((owner) => owner.photo).length || 0 },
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
              </div>
              <p className="text-[#404944] text-xs mt-3 leading-relaxed">
                This page is driven by your family members list. Names, relationships, and primary ownership are pulled automatically.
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
              <li>Photo uploads are optional and can be added per member when available.</li>
              <li>Primary member status is shown prominently and can be toggled inline.</li>
              <li>Designed to reduce repeated manual entry while keeping the data editable.</li>
            </ul>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6">
        
        {/* Left Column: Member Cards */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
          <h2 className="text-xl font-bold text-[#002d1f] tracking-tight mb-2">Family Members</h2>
          <p className="text-xs text-[#404944] mb-6">Photos, relationship labels, and primary status are kept in sync with the members table.</p>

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
                <div className="flex gap-2 mt-1 mb-3">
                  <span className="px-2 py-0.5 bg-[#ecefeb] text-[#404944] rounded text-[9px] font-bold uppercase">{owner.relationship || 'Other'}</span>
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
                Family members will show up here automatically. Add members in the Members section.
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
    </div>
  );
}