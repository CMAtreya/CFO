import { useState, useMemo, useContext, useEffect } from 'react';
import { DB } from '../utils/db';
import { genId, today, fmtCurr, fmtDate } from '../utils/formatters';
import { ConfirmDialog, SectionNavigationContext } from './SharedComponents';
import { exportStyledReport } from '../utils/excelStyler';

const RELATIONSHIPS = [
  'Self',
  'Spouse',
  'Child',
  'Parent',
  'HUF',
  'Sibling',
  'Other'
];

const MEMBER_COLORS = [
  { bg: 'bg-[#004532]', text: 'text-[#004532]', border: 'border-[#004532]', hex: '#004532', lightBg: 'bg-emerald-50' },
  { bg: 'bg-[#1b6b51]', text: 'text-[#1b6b51]', border: 'border-[#1b6b51]', hex: '#1b6b51', lightBg: 'bg-teal-50' },
  { bg: 'bg-[#725c00]', text: 'text-[#725c00]', border: 'border-[#725c00]', hex: '#725c00', lightBg: 'bg-amber-50' },
  { bg: 'bg-[#43657b]', text: 'text-[#43657b]', border: 'border-[#43657b]', hex: '#43657b', lightBg: 'bg-sky-50' },
  { bg: 'bg-[#7c4d79]', text: 'text-[#7c4d79]', border: 'border-[#7c4d79]', hex: '#7c4d79', lightBg: 'bg-purple-50' },
  { bg: 'bg-[#a36100]', text: 'text-[#a36100]', border: 'border-[#a36100]', hex: '#a36100', lightBg: 'bg-orange-50' },
  { bg: 'bg-[#ba1a1a]', text: 'text-[#ba1a1a]', border: 'border-[#ba1a1a]', hex: '#ba1a1a', lightBg: 'bg-rose-50' },
  { bg: 'bg-[#535f70]', text: 'text-[#535f70]', border: 'border-[#535f70]', hex: '#535f70', lightBg: 'bg-slate-50' },
];

const getFamilyAvatar = (member) => {
  const name = (member?.name || '').toLowerCase();
  const rel = (member?.relationship || '').toLowerCase();
  if (rel.includes('spouse') || rel.includes('wife') || name.includes('sarah') || name.includes('anita') || name.includes('priya') || name.includes('mother') || name.includes('mom')) {
    return 'https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR';
  }
  if (rel.includes('child') || rel.includes('son') || rel.includes('daughter') || rel.includes('kid')) {
    return 'https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC';
  }
  return 'https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A';
};

export default function OwnersSection({ owners = [], setOwners, showToast, onNavigateToSection, onNavigateToTab }) {
  const [showModal, setShowModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [search, setSearch] = useState('');
  const [showMatrix, setShowMatrix] = useState(true);

  // Snapshots State for Family Profile Page
  const [snapshots, setSnapshots] = useState(() => {
    const raw = DB.get('snapshots') || [];
    return Array.isArray(raw) ? raw : [];
  });
  const [deleteSnapshotId, setDeleteSnapshotId] = useState(null);
  const [deleteAllSnapshotsConfirm, setDeleteAllSnapshotsConfirm] = useState(false);

  useEffect(() => {
    const loadSnaps = () => {
      const data = DB.get('snapshots') || [];
      if (Array.isArray(data)) setSnapshots(data);
    };
    loadSnaps();
    window.addEventListener('mycfo:snapshots-updated', loadSnaps);
    return () => window.removeEventListener('mycfo:snapshots-updated', loadSnaps);
  }, []);

  const handleDeleteSnapshot = async (id) => {
    const updated = snapshots.filter(s => s.id !== id);
    await DB.set('snapshots', updated);
    setSnapshots(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setDeleteSnapshotId(null);
    showToast?.('Snapshot deleted from history', 'info');
  };

  const handleDeleteAllSnapshots = async () => {
    await DB.set('snapshots', []);
    setSnapshots([]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setDeleteAllSnapshotsConfirm(false);
    showToast?.('All snapshot records cleared', 'info');
  };

  const [form, setForm] = useState({
    name: '',
    relationship: 'Self',
    age: '',
    pan: '',
    email: '',
    phone: '',
    is_primary: 0
  });

  const { goBack } = useContext(SectionNavigationContext) || {};

  const handleExportCSV = () => {
    try {
      const headers = ['Member Name', 'Relationship', 'Age', 'PAN Number', 'Phone', 'Email', 'Primary Member', 'Net Worth (₹)', 'Total Assets (₹)', 'Total Debt (₹)'];
      let totalNw = 0;
      let totalAssets = 0;
      let totalLiab = 0;

      const rows = (owners || []).map(o => {
        const s = memberStats[o.id] || { savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, property: 0, loans: 0, commodities: 0, pms: 0 };
        const assets = s.savings + s.fd + s.stocks + s.mf + s.retirals + s.bonds + s.commodities + s.pms + s.property;
        const nw = assets - s.loans;

        totalNw += nw;
        totalAssets += assets;
        totalLiab += s.loans;

        return [
          o.name || 'Member',
          o.relationship || 'Self',
          o.age || '—',
          o.pan || '—',
          o.phone || '—',
          o.email || '—',
          o.is_primary ? 'Yes' : 'No',
          nw,
          assets,
          s.loans
        ];
      });

      const summaryRow = [
        'FAMILY TOTAL',
        `${owners.length} Members`,
        '',
        '',
        '',
        '',
        '',
        totalNw,
        totalAssets,
        totalLiab
      ];

      exportStyledReport({
        filename: `MyCFO_Family_Profiles_${today()}.xlsx`,
        sheetName: 'Family Members',
        title: 'MyCFO — Family Members & Ownership Breakdown',
        subtitle: `Total Family Net Worth: ₹${totalNw.toLocaleString('en-IN', { maximumFractionDigits: 2 })} | Total Family Assets: ₹${totalAssets.toLocaleString('en-IN', { maximumFractionDigits: 2 })} | Generated on ${today()}`,
        headers,
        rows,
        summaryRow,
        columnMeta: {
          2: { align: 'center' },
          6: { align: 'center' },
          7: { align: 'right' },
          8: { align: 'right' },
          9: { align: 'right' }
        }
      });

      showToast?.('Family profiles exported to Excel successfully!', 'success');
    } catch (err) {
      console.error('Export error:', err);
      showToast?.('Failed to export Excel report', 'error');
    }
  };

  // Compute live portfolio statistics per family member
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

    (owners || []).forEach(owner => {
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
        assetCount: 0,
        accounts: {
          savings: 0,
          fd: 0,
          stocks: 0,
          mf: 0,
          property: 0,
          loans: 0,
          commodities: 0
        }
      };
    });

    const sumToOwner = (items, valKey, catKey, countKey) => {
      items.forEach(item => {
        const ownerId = item.owner_id;
        if (ownerId && statsMap[ownerId]) {
          const val = Number(item[valKey] || 0);
          statsMap[ownerId][catKey] += val;
          statsMap[ownerId].assetCount += 1;
          if (countKey && statsMap[ownerId].accounts[countKey] !== undefined) {
            statsMap[ownerId].accounts[countKey] += 1;
          }
        }
      });
    };

    sumToOwner(savings, 'balance', 'savings', 'savings');
    sumToOwner(fds, 'principal', 'fd', 'fd');
    stocks.forEach(s => {
      if (s.owner_id && statsMap[s.owner_id]) {
        const val = Number(s.valueAtMarket || (Number(s.qty || 0) * Number(s.cmp || 0)));
        statsMap[s.owner_id].stocks += val;
        statsMap[s.owner_id].assetCount += 1;
        statsMap[s.owner_id].accounts.stocks += 1;
      }
    });
    sumToOwner(mfs, 'marketValue', 'mf', 'mf');
    sumToOwner(retirals, 'currentAmount', 'retirals');
    sumToOwner(bonds, 'valueAtMarket', 'bonds');
    sumToOwner(commodities, 'amount', 'commodities', 'commodities');
    sumToOwner(pms, 'currentAmount', 'pms');
    sumToOwner(property, 'marketValue', 'property', 'property');
    sumToOwner(insurance, 'sumAssured', 'insurance');
    sumToOwner(loans, 'outstanding', 'loans', 'loans');

    return statsMap;
  }, [owners]);

  // Consolidated family metrics
  const familySummary = useMemo(() => {
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalAccounts = 0;
    let hufCount = 0;

    (owners || []).forEach(owner => {
      const s = memberStats[owner.id];
      if (s) {
        const assets = s.savings + s.fd + s.stocks + s.mf + s.retirals + s.bonds + s.commodities + s.pms + s.property;
        totalAssets += assets;
        totalLiabilities += s.loans;
        totalAccounts += s.assetCount;
      }
      if (owner.relationship === 'HUF') hufCount += 1;
    });

    const netWorth = totalAssets - totalLiabilities;
    return { totalAssets, totalLiabilities, netWorth, totalAccounts, hufCount };
  }, [owners, memberStats]);

  const openAddModal = () => {
    setEditingOwner(null);
    setForm({
      name: '',
      relationship: owners.length === 0 ? 'Self' : 'Spouse',
      age: '',
      pan: '',
      email: '',
      phone: '',
      is_primary: owners.length === 0 ? 1 : 0
    });
    setShowModal(true);
  };

  const openEditModal = (owner) => {
    setEditingOwner(owner);
    setForm({
      name: owner.name || '',
      relationship: owner.relationship || 'Self',
      age: owner.age || '',
      pan: owner.pan || '',
      email: owner.email || '',
      phone: owner.phone || '',
      is_primary: owner.is_primary ? 1 : 0
    });
    setShowModal(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast?.('Please enter member name', 'error');
      return;
    }

    let updatedOwners;
    if (editingOwner) {
      updatedOwners = owners.map(o => {
        if (o.id === editingOwner.id) {
          return {
            ...o,
            name: form.name.trim(),
            relationship: form.relationship,
            age: form.age ? Number(form.age) : '',
            pan: form.pan.trim().toUpperCase(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            is_primary: form.is_primary ? 1 : 0
          };
        }
        // If this member was set as primary, unmark others
        if (form.is_primary) {
          return { ...o, is_primary: 0 };
        }
        return o;
      });
    } else {
      const newMember = {
        id: genId(),
        name: form.name.trim(),
        relationship: form.relationship,
        age: form.age ? Number(form.age) : '',
        pan: form.pan.trim().toUpperCase(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        is_primary: form.is_primary ? 1 : 0,
        created_at: today()
      };

      if (form.is_primary) {
        updatedOwners = owners.map(o => ({ ...o, is_primary: 0 })).concat(newMember);
      } else {
        updatedOwners = [...owners, newMember];
      }
    }

    DB.set('owners', updatedOwners);
    setOwners?.(updatedOwners);
    setShowModal(false);
    showToast?.(`Family member ${editingOwner ? 'updated' : 'added'} successfully`, 'success');
  };

  const handleDelete = (id) => {
    const updatedOwners = owners.filter(o => o.id !== id);
    // If we deleted the primary member, make the first one primary
    if (updatedOwners.length > 0 && !updatedOwners.some(o => o.is_primary)) {
      updatedOwners[0].is_primary = 1;
    }
    DB.set('owners', updatedOwners);
    setOwners?.(updatedOwners);
    setDeleteConfirmId(null);
    showToast?.('Family member removed successfully', 'info');
  };

  const setAsPrimary = (id) => {
    const updatedOwners = owners.map(o => ({
      ...o,
      is_primary: o.id === id ? 1 : 0
    }));
    DB.set('owners', updatedOwners);
    setOwners?.(updatedOwners);
    showToast?.('Primary family member updated', 'success');
  };

  const filteredOwners = useMemo(() => {
    if (!search.trim()) return owners;
    const q = search.toLowerCase();
    return (owners || []).filter(o => 
      o.name?.toLowerCase().includes(q) || 
      o.relationship?.toLowerCase().includes(q) ||
      o.pan?.toLowerCase().includes(q)
    );
  }, [owners, search]);

  return (
    <div className="w-full pb-20 space-y-6 animate-fadeIn">
      {/* Top View Toggle Switcher */}
      <div className="flex items-center gap-2 bg-[#f1f4f0] p-1 rounded-xl w-fit border border-[#bec9c2]/50">
        <button
          type="button"
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-white text-[#002d1f] shadow-xs transition-all border-none"
        >
          <span className="material-symbols-outlined text-[16px]">groups</span>
          Manage Members & Matrix
        </button>
        <button
          type="button"
          onClick={() => onNavigateToSection?.('profile')}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-[#404944] hover:text-[#002d1f] transition-all cursor-pointer bg-transparent border-none"
        >
          <span className="material-symbols-outlined text-[16px]">account_circle</span>
          Family Profile & KYC
        </button>
      </div>

      {/* Header Section */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Manage Family Members</h1>
            <span className="px-2.5 py-0.5 bg-[#004532]/10 text-[#004532] rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">groups</span>
              {owners.length} {owners.length === 1 ? 'Member' : 'Members'}
            </span>
          </div>
          <p className="text-sm text-[#404944] mt-1">
            Configure family profiles, primary holders, HUF entities, and individual asset ownership.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
          <button 
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            title="Download Excel breakdown of all family members"
          >
            <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
            <span>Export Report (Excel)</span>
          </button>

          {onNavigateToSection && (
            <button 
              type="button"
              onClick={() => onNavigateToSection('profile')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#eef8f2] text-[#004532] border border-[#004532]/25 hover:bg-[#d8efe2] hover:border-[#004532]/40 rounded-xl font-semibold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="View KYC details, age analytics, and family avatars"
            >
              <span className="material-symbols-outlined text-[17px]">account_circle</span>
              <span>Family Profile</span>
            </button>
          )}

          {onNavigateToSection && (
            <button 
              type="button"
              onClick={() => onNavigateToSection('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">dashboard</span>
              <span>Dashboard</span>
            </button>
          )}

          <button 
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>Add Family Member</span>
          </button>
        </div>
      </header>

      {/* KPI Overview Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Total Members */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs hover:border-[#002d1f]/30 transition-all">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Registered Members</p>
          <div className="flex flex-col mt-1.5">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{owners.length}</h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              Primary: <strong className="text-[#002d1f]">{owners.find(o => o.is_primary)?.name || owners[0]?.name || 'None'}</strong>
            </p>
          </div>
        </div>

        {/* Consolidated Net Worth */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs hover:border-[#002d1f]/30 transition-all">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Family Net Worth</p>
          <div className="flex flex-col mt-1.5">
            <h3 className="text-2xl font-black text-[#004532] tracking-tight">
              {fmtCurr(familySummary.netWorth, true)}
            </h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              Across {familySummary.totalAccounts} linked accounts & assets
            </p>
          </div>
        </div>

        {/* Total Assets */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs hover:border-[#002d1f]/30 transition-all">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Family Asset Pool</p>
          <div className="flex flex-col mt-1.5">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
              {fmtCurr(familySummary.totalAssets, true)}
            </h3>
            <p className="text-[10px] text-loss-indicator mt-0.5">
              Liabilities: {fmtCurr(familySummary.totalLiabilities, true)}
            </p>
          </div>
        </div>

        {/* Tax Entities & HUF */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs hover:border-[#002d1f]/30 transition-all">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Tax Status & Entities</p>
          <div className="flex flex-col mt-1.5">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
              {familySummary.hufCount > 0 ? `${familySummary.hufCount} HUF Entity` : 'Individual'}
            </h3>
            <p className="text-[10px] text-growth-indicator mt-0.5">
              {owners.length > 1 ? 'Multi-PAN tax optimized' : 'Single PAN registered'}
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-xl border border-[#e1e3e0] shadow-xs">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#727974] text-lg">
            search
          </span>
          <input 
            type="text"
            placeholder="Search member by name, relationship, PAN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#f1f4f0] border-none rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowMatrix(prev => !prev)}
            className="text-xs font-bold text-[#004532] hover:text-[#002d1f] flex items-center gap-1 bg-transparent border-none cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              {showMatrix ? 'table_chart' : 'grid_view'}
            </span>
            {showMatrix ? 'Hide Full Matrix' : 'Show Full Matrix'}
          </button>
          <div className="text-xs text-[#727974] font-semibold border-l border-[#bec9c2]/50 pl-3">
            Showing {filteredOwners.length} of {owners.length} members
          </div>
        </div>
      </div>

      {/* Family Members Cards Grid */}
      {filteredOwners.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredOwners.map((member, idx) => {
            const palette = MEMBER_COLORS[idx % MEMBER_COLORS.length];
            const stats = memberStats[member.id] || {
              savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, property: 0, loans: 0, commodities: 0, pms: 0, assetCount: 0, accounts: {}
            };
            const memberAssets = stats.savings + stats.fd + stats.stocks + stats.mf + stats.retirals + stats.bonds + stats.commodities + stats.pms + stats.property;
            const memberNetWorth = memberAssets - stats.loans;
            const wealthShare = familySummary.netWorth > 0 
              ? Math.max(0, Math.round((memberNetWorth / familySummary.netWorth) * 1000) / 10) 
              : (owners.length ? Math.round(100 / owners.length) : 0);

            const avatarUrl = getFamilyAvatar(member);

            return (
              <div 
                key={member.id}
                className="bg-white rounded-xl border border-[#e1e3e0] hover:border-[#002d1f]/40 hover:shadow-md transition-all duration-300 p-5 flex flex-col justify-between"
              >
                <div>
                  {/* Member Card Header */}
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img 
                          src={avatarUrl} 
                          alt={member.name}
                          className={`w-12 h-12 rounded-full object-cover border-2 ${palette.border} shadow-2xs`}
                        />
                        {member.is_primary ? (
                          <span className="absolute -bottom-1 -right-1 bg-amber-500 text-white rounded-full p-0.5 text-[10px] shadow" title="Primary Account Holder">
                            <span className="material-symbols-outlined text-[12px] block">star</span>
                          </span>
                        ) : (
                          <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full ${palette.bg} border-2 border-white`} />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-extrabold text-base text-[#191c1a] tracking-tight">{member.name}</h3>
                          {member.is_primary && (
                            <span className="bg-[#004532]/10 text-[#004532] px-1.5 py-0.2 rounded text-[9px] font-black uppercase">
                              Primary (You)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-[#404944] font-semibold bg-[#ecefeb] px-2 py-0.5 rounded">
                            {member.relationship}
                          </span>
                          {member.age && (
                            <span className="text-[10px] text-[#727974] font-medium">
                              {member.age} yrs
                            </span>
                          )}
                          {member.pan && (
                            <span className="text-[9px] text-[#727974] font-mono bg-slate-100 px-1 rounded">
                              PAN: {member.pan}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full ${palette.lightBg} ${palette.text} text-xs font-black border ${palette.border}/30`}>
                      {wealthShare}% Share
                    </span>
                  </div>

                  {/* Net Worth Box */}
                  <div className="bg-[#f9faf9] p-3.5 rounded-xl border border-[#ecefeb] mb-4">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <span className="text-[10px] text-[#727974] font-bold uppercase tracking-wider">Net Worth</span>
                      <span className="text-[10px] text-[#727974]">
                        {stats.assetCount} Asset{stats.assetCount === 1 ? '' : 's'} linked
                      </span>
                    </div>
                    <div className="text-xl font-black text-[#004532] tracking-tight">
                      {fmtCurr(memberNetWorth, true)}
                    </div>
                    <div className="flex justify-between items-center mt-2 pt-2 border-t border-[#ecefeb] text-[10px]">
                      <span className="text-growth-indicator font-bold">
                        Assets: {fmtCurr(memberAssets, true)}
                      </span>
                      <span className={stats.loans > 0 ? 'text-loss-indicator font-bold' : 'text-[#727974]'}>
                        Liabilities: {stats.loans > 0 ? fmtCurr(stats.loans, true) : '₹0'}
                      </span>
                    </div>
                  </div>

                  {/* Asset Footprint Chips */}
                  <div className="space-y-1.5 mb-4 text-xs">
                    <div 
                      onClick={() => onNavigateToSection?.('stocks')}
                      className={`flex justify-between items-center text-[11px] py-1 border-b border-[#f1f4f0] ${onNavigateToSection ? 'cursor-pointer hover:bg-[#f1f4f0] px-1 rounded transition-colors' : ''}`}
                      title={onNavigateToSection ? 'Click to view Stocks & Mutual Funds' : undefined}
                    >
                      <span className="text-[#404944] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#004532]"></span>
                        Equities (Stocks & MF)
                      </span>
                      <span className="font-bold text-[#191c1a]">
                        {fmtCurr(stats.stocks + stats.mf + stats.pms, true)}
                      </span>
                    </div>

                    <div 
                      onClick={() => onNavigateToSection?.('savings')}
                      className={`flex justify-between items-center text-[11px] py-1 border-b border-[#f1f4f0] ${onNavigateToSection ? 'cursor-pointer hover:bg-[#f1f4f0] px-1 rounded transition-colors' : ''}`}
                      title={onNavigateToSection ? 'Click to view Savings & Fixed Deposits' : undefined}
                    >
                      <span className="text-[#404944] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#78b299]"></span>
                        Fixed Income (FD & Savings)
                      </span>
                      <span className="font-bold text-[#191c1a]">
                        {fmtCurr(stats.savings + stats.fd + stats.bonds, true)}
                      </span>
                    </div>

                    <div 
                      onClick={() => onNavigateToSection?.('property')}
                      className={`flex justify-between items-center text-[11px] py-1 border-b border-[#f1f4f0] ${onNavigateToSection ? 'cursor-pointer hover:bg-[#f1f4f0] px-1 rounded transition-colors' : ''}`}
                      title={onNavigateToSection ? 'Click to view Property & Commodities' : undefined}
                    >
                      <span className="text-[#404944] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e2c466]"></span>
                        Real Assets (Gold & Property)
                      </span>
                      <span className="font-bold text-[#191c1a]">
                        {fmtCurr(stats.commodities + stats.property, true)}
                      </span>
                    </div>

                    <div 
                      onClick={() => onNavigateToSection?.('retirals')}
                      className={`flex justify-between items-center text-[11px] py-1 ${onNavigateToSection ? 'cursor-pointer hover:bg-[#f1f4f0] px-1 rounded transition-colors' : ''}`}
                      title={onNavigateToSection ? 'Click to view Retirals & Insurance' : undefined}
                    >
                      <span className="text-[#404944] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1b6b51]"></span>
                        Retirals & Insurance
                      </span>
                      <span className="font-bold text-[#191c1a]">
                        {fmtCurr(stats.retirals, true)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="pt-3 border-t border-[#ecefeb] flex justify-between items-center">
                  {!member.is_primary ? (
                    <button 
                      type="button"
                      onClick={() => setAsPrimary(member.id)}
                      className="text-[11px] font-bold text-[#727974] hover:text-[#002d1f] flex items-center gap-1 transition-all bg-transparent border-none p-0 cursor-pointer"
                      title="Set this person as the primary account owner"
                    >
                      <span className="material-symbols-outlined text-[14px]">star_border</span>
                      Make Primary
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-[#004532] flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px] text-amber-500">star</span>
                      Primary Account
                    </span>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button 
                      type="button"
                      onClick={() => openEditModal(member)}
                      className="p-1.5 text-[#404944] hover:text-[#002d1f] hover:bg-[#f1f4f0] rounded-lg transition-all border-none bg-transparent cursor-pointer"
                      title="Edit Member Details"
                    >
                      <span className="material-symbols-outlined text-[17px]">edit</span>
                    </button>

                    {owners.length > 1 && (
                      <button 
                        type="button"
                        onClick={() => setDeleteConfirmId(member.id)}
                        className="p-1.5 text-[#ba1a1a]/70 hover:text-[#ba1a1a] hover:bg-rose-50 rounded-lg transition-all border-none bg-transparent cursor-pointer"
                        title="Remove Member"
                      >
                        <span className="material-symbols-outlined text-[17px]">delete</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#e1e3e0] p-12 text-center">
          <span className="material-symbols-outlined text-4xl text-[#727974] mb-2">person_search</span>
          <h3 className="text-base font-bold text-[#191c1a]">No family members match your search</h3>
          <p className="text-xs text-[#727974] mt-1">Try searching with a different name or relationship keyword.</p>
        </div>
      )}

      {/* Complete Family Wealth & Allocation Matrix */}
      {showMatrix && (
        <div className="bg-white rounded-2xl border border-outline-variant p-6 shadow-xs space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-outline-variant">
            <div>
              <h2 className="text-base font-extrabold text-[#002d1f]">Family Wealth & Asset Allocation Matrix</h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Consolidated pillar breakdown across all registered entities and family members.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#727974]">
              {owners.length} Account{owners.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#e1e3e0] bg-[#f9faf9] text-[10px] text-[#404944] uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">Member</th>
                  <th className="py-3 px-2">Relation</th>
                  <th className="py-3 px-2 text-right">Savings & FDs</th>
                  <th className="py-3 px-2 text-right">Equities & MFs</th>
                  <th className="py-3 px-2 text-right">Real Assets</th>
                  <th className="py-3 px-2 text-right">Retirals</th>
                  <th className="py-3 px-2 text-right">Total Assets</th>
                  <th className="py-3 px-2 text-right">Liabilities</th>
                  <th className="py-3 px-3 text-right">Net Worth</th>
                  <th className="py-3 px-2 text-right">% Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ecefeb]">
                {owners.map((member) => {
                  const stats = memberStats[member.id] || { savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, property: 0, loans: 0, commodities: 0, pms: 0 };
                  const fixedVal = stats.savings + stats.fd + stats.bonds;
                  const eqVal = stats.stocks + stats.mf + stats.pms;
                  const realVal = stats.commodities + stats.property;
                  const totalAss = fixedVal + eqVal + realVal + stats.retirals;
                  const nw = totalAss - stats.loans;
                  const pct = familySummary.netWorth > 0 ? ((nw / familySummary.netWorth) * 100).toFixed(1) : '0';

                  return (
                    <tr key={member.id} className="hover:bg-[#f1f4f0]/50 transition-colors">
                      <td className="py-2.5 px-3 font-extrabold text-[#191c1a] flex items-center gap-2">
                        <span>{member.name}</span>
                        {member.is_primary ? (
                          <span className="bg-[#004532]/10 text-[#004532] text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                            Primary
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-2 text-[#404944] font-medium">{member.relationship}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#191c1a]">{fmtCurr(fixedVal, true)}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#191c1a]">{fmtCurr(eqVal, true)}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#191c1a]">{fmtCurr(realVal, true)}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#191c1a]">{fmtCurr(stats.retirals, true)}</td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-growth-indicator">{fmtCurr(totalAss, true)}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-loss-indicator">{stats.loans > 0 ? fmtCurr(stats.loans, true) : '₹0'}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-[#004532]">{fmtCurr(nw, true)}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#404944]">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#002d1f] bg-[#f9faf9] font-black text-xs">
                  <td className="py-3 px-3 text-[#002d1f]">Total Family Portfolio</td>
                  <td className="py-3 px-2 text-[#727974]">{owners.length} Entities</td>
                  <td className="py-3 px-2 text-right font-mono">
                    {fmtCurr(Object.values(memberStats).reduce((acc, s) => acc + s.savings + s.fd + s.bonds, 0), true)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono">
                    {fmtCurr(Object.values(memberStats).reduce((acc, s) => acc + s.stocks + s.mf + s.pms, 0), true)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono">
                    {fmtCurr(Object.values(memberStats).reduce((acc, s) => acc + s.commodities + s.property, 0), true)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono">
                    {fmtCurr(Object.values(memberStats).reduce((acc, s) => acc + s.retirals, 0), true)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-growth-indicator">
                    {fmtCurr(familySummary.totalAssets, true)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono text-loss-indicator">
                    {fmtCurr(familySummary.totalLiabilities, true)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#004532]">
                    {fmtCurr(familySummary.netWorth, true)}
                  </td>
                  <td className="py-3 px-2 text-right">100%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Family Wealth Snapshots & Timeline History Management */}
      <div className="bg-white rounded-2xl border border-outline-variant p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pb-3 border-b border-outline-variant">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#002d1f]">photo_camera</span>
              <h2 className="text-base font-extrabold text-[#002d1f]">Family Wealth Snapshots & History</h2>
            </div>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Historical portfolio snapshots recorded for family wealth progression tracking. Manage or delete previous milestones.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-extrabold bg-[#004532]/10 text-[#004532] px-2.5 py-0.5 rounded-full">
              {snapshots.length} {snapshots.length === 1 ? 'Snapshot' : 'Snapshots'}
            </span>
            {snapshots.length > 0 && (
              <button
                type="button"
                onClick={() => setDeleteAllSnapshotsConfirm(true)}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition-all cursor-pointer bg-white"
                title="Clear all recorded snapshots"
              >
                Clear All Snapshots
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (onNavigateToTab) onNavigateToTab('snapshots');
                else if (onNavigateToSection) onNavigateToSection('snapshots');
              }}
              className="text-[11px] font-bold text-[#002d1f] hover:bg-[#f1f4f0] px-2.5 py-1 rounded-lg border border-[#bec9c2] transition-all cursor-pointer bg-white flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-xs">add_a_photo</span>
              Take Snapshot
            </button>
          </div>
        </div>

        {snapshots.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#e1e3e0] bg-[#f9faf9] text-[10px] text-[#404944] uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-2">Milestone / Note</th>
                  <th className="py-3 px-2 text-right">Assets</th>
                  <th className="py-3 px-2 text-right">Liabilities</th>
                  <th className="py-3 px-3 text-right">Net Worth</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ecefeb]">
                {[...snapshots]
                  .sort((a, b) => new Date(b.snapshotDate || b.created_at || 0) - new Date(a.snapshotDate || a.created_at || 0))
                  .map((snap, idx) => (
                    <tr key={snap.id || idx} className="hover:bg-[#f1f4f0]/50 transition-colors">
                      <td className="py-2.5 px-3 font-extrabold text-[#191c1a] whitespace-nowrap">
                        {fmtDate(snap.snapshotDate || snap.created_at)}
                      </td>
                      <td className="py-2.5 px-2 text-[#404944] font-medium max-w-xs truncate" title={snap.notes}>
                        {snap.notes || 'Periodic Wealth Allocation Snapshot'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-growth-indicator font-bold">
                        {fmtCurr(snap.totalAssets ?? snap.totals?.totalAssets ?? 0, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-loss-indicator font-bold">
                        {fmtCurr(snap.totalLiabilities ?? snap.totals?.totalLiabilities ?? snap.loans ?? 0, true)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-[#004532]">
                        {fmtCurr(snap.netWorth ?? snap.totals?.netWorth ?? 0, true)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setDeleteSnapshotId(snap.id)}
                          className="p-1 text-[#ba1a1a]/80 hover:text-[#ba1a1a] hover:bg-rose-50 rounded-md transition-all border-none bg-transparent cursor-pointer"
                          title="Delete snapshot from history"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-[#f9faf9] rounded-xl border border-dashed border-[#bec9c2] p-8 text-center">
            <span className="material-symbols-outlined text-3xl text-[#727974] mb-1">photo_camera</span>
            <h3 className="text-sm font-bold text-[#191c1a]">No snapshots saved yet</h3>
            <p className="text-xs text-[#727974] mt-0.5 max-w-md mx-auto">
              You can take snapshots of your total portfolio to record milestone valuations and track historical net worth progression.
            </p>
            <button
              type="button"
              onClick={() => {
                if (onNavigateToTab) onNavigateToTab('snapshots');
                else if (onNavigateToSection) onNavigateToSection('snapshots');
              }}
              className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] shadow-2xs cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-xs">add_a_photo</span>
              Go to Snapshots
            </button>
          </div>
        )}
      </div>

      {/* Add / Edit Family Member Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-outline-variant overflow-hidden">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#ecefeb] bg-[#f9faf9]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f]">
                  {editingOwner ? 'person' : 'person_add'}
                </span>
                <h3 className="text-lg font-extrabold text-[#002d1f]">
                  {editingOwner ? 'Edit Family Member' : 'Add New Family Member'}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowModal(false)}
                className="text-[#727974] hover:text-[#191c1a] border-none bg-transparent cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#191c1a] mb-1">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Vikram Sharma, Anita Sharma"
                  value={form.name}
                  onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#191c1a] mb-1">
                    Relationship <span className="text-rose-600">*</span>
                  </label>
                  <select 
                    value={form.relationship}
                    onChange={(e) => setForm(prev => ({ ...prev, relationship: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f] bg-white"
                  >
                    {RELATIONSHIPS.map(rel => (
                      <option key={rel} value={rel}>{rel}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#191c1a] mb-1">
                    Age (Years)
                  </label>
                  <input 
                    type="number"
                    min="0"
                    max="120"
                    placeholder="e.g. 35"
                    value={form.age}
                    onChange={(e) => setForm(prev => ({ ...prev, age: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#191c1a] mb-1">
                    PAN / Tax ID (Optional)
                  </label>
                  <input 
                    type="text"
                    maxLength="10"
                    placeholder="e.g. ABCDE1234F"
                    value={form.pan}
                    onChange={(e) => setForm(prev => ({ ...prev, pan: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f] uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#191c1a] mb-1">
                    Phone (Optional)
                  </label>
                  <input 
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={form.phone}
                    onChange={(e) => setForm(prev => ({ ...prev, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#191c1a] mb-1">
                  Email Address (Optional)
                </label>
                <input 
                  type="email"
                  placeholder="e.g. member@mycfo.family"
                  value={form.email}
                  onChange={(e) => setForm(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input 
                    type="checkbox"
                    checked={!!form.is_primary}
                    onChange={(e) => setForm(prev => ({ ...prev, is_primary: e.target.checked ? 1 : 0 }))}
                    className="w-4 h-4 text-[#002d1f] rounded focus:ring-[#002d1f]"
                  />
                  <span className="text-xs font-bold text-[#191c1a]">
                    Set as Primary Account Owner (You)
                  </span>
                </label>
                <p className="text-[11px] text-[#727974] ml-6 mt-0.5">
                  The primary account owner is displayed as the default on login and overview dashboards.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#ecefeb]">
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-[#bec9c2] rounded-lg text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] cursor-pointer bg-white"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-5 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] shadow-sm cursor-pointer border-none"
                >
                  {editingOwner ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Member Confirmation Modal */}
      {deleteConfirmId && (
        <ConfirmDialog 
          isOpen={true}
          title="Remove Family Member"
          msg="Are you sure you want to remove this family member? Any assets currently assigned to them will be moved to unassigned."
          onConfirm={() => handleDelete(deleteConfirmId)}
          onCancel={() => setDeleteConfirmId(null)}
        />
      )}

      {/* Delete Snapshot Confirmation Modal */}
      {deleteSnapshotId && (
        <ConfirmDialog 
          isOpen={true}
          title="Delete Wealth Snapshot"
          msg="Are you sure you want to delete this snapshot milestone? This action cannot be undone and will update your timeline graph."
          onConfirm={() => handleDeleteSnapshot(deleteSnapshotId)}
          onCancel={() => setDeleteSnapshotId(null)}
        />
      )}

      {/* Clear All Snapshots Confirmation Modal */}
      {deleteAllSnapshotsConfirm && (
        <ConfirmDialog 
          isOpen={true}
          title="Clear All Wealth Snapshots"
          msg="Are you sure you want to delete all recorded wealth snapshots? Your timeline graph will reset to the current live valuation baseline."
          onConfirm={handleDeleteAllSnapshots}
          onCancel={() => setDeleteAllSnapshotsConfirm(false)}
        />
      )}
    </div>
  );
}
