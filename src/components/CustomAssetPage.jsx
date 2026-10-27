import { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { customAssetsApi } from '../utils/customAssetsApi';
import { ownerName, SectionNavigationContext, ConfirmDialog, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { formatCurrencyLocalized, getCurrencySymbol } from '../utils/localeConfig';

const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const formatted = formatCurrencyLocalized(value, false, decimals > 0);
  if (!showSymbol) {
    const sym = getCurrencySymbol();
    return formatted.replace(sym, '').trim();
  }
  return formatted;
};

export default function CustomAssetPage({ assetType, onNavigateToSection, owners = [], showToast }) {
  const currencySymbol = getCurrencySymbol();
  const [currentType, setCurrentType] = useState(assetType);
  const [holdings, setHoldings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingHolding, setEditingHolding] = useState(null);
  const [confirmDeleteHoldingId, setConfirmDeleteHoldingId] = useState(null);
  const [confirmDeleteType, setConfirmDeleteType] = useState(false);

  useModalScrollLock(showAddModal || confirmDeleteType || !!confirmDeleteHoldingId);

  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('ALL');

  const { goBack } = useContext(SectionNavigationContext) || {};

  const typeId = currentType?.id || assetType?.id;
  const assetClassName = currentType?.type_name || currentType?.typeName || currentType?.name || assetType?.type_name || assetType?.typeName || assetType?.name || 'Custom Asset';

  const loadData = async () => {
    if (!typeId) return;
    setLoading(true);
    try {
      // Reload type if needed
      const typeRes = await customAssetsApi.getType(typeId);
      if (typeRes.success && typeRes.data) {
        setCurrentType(typeRes.data);
      }
      // Load holdings
      const holdingsRes = await customAssetsApi.getHoldings(typeId);
      if (holdingsRes.success) {
        setHoldings(holdingsRes.data || []);
      }
    } catch (err) {
      console.error('Error loading custom asset data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener('mycfo:assets-updated', handleUpdate);
    return () => window.removeEventListener('mycfo:assets-updated', handleUpdate);
  }, [typeId]);

  const fieldSchema = useMemo(() => {
    const raw = currentType?.fieldSchema || currentType?.field_schema || [];
    return Array.isArray(raw) ? raw : (typeof raw === 'string' ? JSON.parse(raw || '[]') : []);
  }, [currentType]);

  const filteredHoldings = useMemo(() => {
    return holdings.filter(h => {
      const vals = h.fieldValues || {};
      const ownerVal = String(h.owner || vals.owner || '').toLowerCase();
      if (ownerFilter !== 'ALL' && ownerVal !== String(ownerFilter).toLowerCase()) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const strValues = Object.values(vals).map(v => String(v || '').toLowerCase()).join(' ');
        if (!strValues.includes(q) && !ownerVal.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [holdings, ownerFilter, search]);

  // Financial KPI Metrics
  const totalCurrentValue = useMemo(() => {
    return holdings.reduce((sum, h) => {
      const vals = h.fieldValues || {};
      return sum + (Number(vals.currentValue || vals.current_value || vals.amount || 0) || 0);
    }, 0);
  }, [holdings]);

  const totalInvested = useMemo(() => {
    return holdings.reduce((sum, h) => {
      const vals = h.fieldValues || {};
      return sum + (Number(vals.investedAmount || vals.investedValue || vals.acquisitionCost || 0) || 0);
    }, 0);
  }, [holdings]);

  const gain = totalCurrentValue - totalInvested;
  const gainPercent = totalInvested > 0 ? (gain / totalInvested) * 100 : 0;
  const hasInvestedField = fieldSchema.some(f => f.key === 'investedAmount' || f.key === 'investedValue');

  // Form State for Add / Edit Modal
  const [formValues, setFormValues] = useState({});
  const [formOwner, setFormOwner] = useState('');

  const handleOpenAddModal = () => {
    setEditingHolding(null);
    const initial = {};
    fieldSchema.forEach(f => {
      if (f.key === 'assetName') initial[f.key] = assetClassName;
      else initial[f.key] = '';
    });
    setFormValues(initial);
    setFormOwner(owners[0]?.id || 'all');
    setShowAddModal(true);
  };

  const handleOpenEditModal = (holding) => {
    setEditingHolding(holding);
    const vals = holding.fieldValues || {};
    const populated = {};
    fieldSchema.forEach(f => {
      populated[f.key] = vals[f.key] !== undefined ? vals[f.key] : '';
    });
    setFormValues(populated);
    setFormOwner(holding.owner || vals.owner || (owners[0]?.id || 'all'));
    setShowAddModal(true);
  };

  const handleSaveHolding = async (e) => {
    if (e) e.preventDefault();

    const submissionValues = { ...formValues };
    // Format numeric values
    fieldSchema.forEach(f => {
      if (f.type === 'currency' || f.type === 'number' || f.type === 'percentage') {
        if (submissionValues[f.key] !== '' && submissionValues[f.key] !== undefined && submissionValues[f.key] !== null) {
          const raw = String(submissionValues[f.key]).replace(/[₹$,]/g, '').trim();
          submissionValues[f.key] = raw !== '' && !isNaN(Number(raw)) ? Number(raw) : 0;
        }
      }
    });

    if (editingHolding) {
      await customAssetsApi.updateHolding({
        holdingId: editingHolding.id,
        owner: formOwner,
        fieldValues: submissionValues
      });
      if (showToast) showToast('Holding updated successfully', 'success');
    } else {
      await customAssetsApi.addHolding({
        assetTypeId: typeId,
        owner: formOwner,
        fieldValues: submissionValues
      });
      if (showToast) showToast('Holding added successfully', 'success');
    }

    setShowAddModal(false);
    setEditingHolding(null);
    await loadData();
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  };

  const handleDeleteHolding = async (id) => {
    await customAssetsApi.deleteHolding(id);
    setConfirmDeleteHoldingId(null);
    if (showToast) showToast('Holding removed', 'info');
    await loadData();
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  };

  const handleDeleteAssetType = async () => {
    const nameToDelete = assetClassName;
    await customAssetsApi.deleteType(typeId);
    
    // Clean legacy custom_assets if needed
    const legacy = DB.get('custom_assets') || [];
    const updatedLegacy = legacy.filter(item => String(item.id) !== String(typeId));
    await DB.set('custom_assets', updatedLegacy);

    setConfirmDeleteType(false);
    if (showToast) showToast(`Asset class "${nameToDelete}" deleted`, 'info');
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (onNavigateToSection) {
      onNavigateToSection('assets');
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (!holdings.length) {
      if (showToast) showToast('No holdings data to export', 'info');
      return;
    }
    const headers = ['ID', 'Owner', ...fieldSchema.map(f => f.label)];
    const rows = holdings.map(h => {
      const vals = h.fieldValues || {};
      return [
        h.id,
        ownerName(owners, h.owner || vals.owner),
        ...fieldSchema.map(f => `"${String(vals[f.key] !== undefined ? vals[f.key] : '').replace(/"/g, '""')}"`)
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${(currentType?.type_name || 'custom_asset').replace(/\s+/g, '_')}_Holdings.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (showToast) showToast('Holdings exported as CSV', 'success');
  };

  // Import CSV Trigger
  const handleImportCSV = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const text = evt.target.result;
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length < 2) throw new Error('CSV file contains no rows');
        
        const firstLine = lines[0].split(',').map(h => h.replace(/^["']|["']$/g, '').trim().toLowerCase());
        const imported = [];

        for (let i = 1; i < lines.length; i++) {
          const rawCols = lines[i].split(',').map(c => c.replace(/^["']|["']$/g, '').trim());
          const vals = {};
          let rowOwner = owners[0]?.id || 'all';

          firstLine.forEach((header, idx) => {
            const val = rawCols[idx];
            if (header === 'owner') {
              const matched = owners.find(o => o.name.toLowerCase() === val.toLowerCase());
              rowOwner = matched ? matched.id : val;
            } else {
              const matchField = fieldSchema.find(f => f.label.toLowerCase() === header || f.key.toLowerCase() === header);
              if (matchField) {
                if (matchField.type === 'currency' || matchField.type === 'number' || matchField.type === 'percentage') {
                  const sanitized = String(val || '').replace(/[₹$,]/g, '').trim();
                  vals[matchField.key] = sanitized !== '' && !isNaN(Number(sanitized)) ? Number(sanitized) : 0;
                } else {
                  vals[matchField.key] = val;
                }
              }
            }
          });

          if (Object.keys(vals).length > 0) {
            await customAssetsApi.addHolding({
              assetTypeId: typeId,
              owner: rowOwner,
              fieldValues: vals
            });
            imported.push(vals);
          }
        }

        if (showToast) showToast(`Successfully imported ${imported.length} holding items!`, 'success');
        await loadData();
        window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
      } catch (err) {
        console.error('Import error:', err);
        if (showToast) showToast('Failed to parse CSV file: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderCellValue = (field, val, holding) => {
    if (val === undefined || val === null || val === '') return '—';
    switch (field.type) {
      case 'currency':
        return <span className="font-bold font-numeric-data tabular-nums text-[#002d1f]">{formatIndianCurrency(val)}</span>;
      case 'percentage':
        return <span className="font-bold font-numeric-data tabular-nums text-[#1b6b51]">{val}%</span>;
      case 'number':
        return <span className="font-bold font-numeric-data tabular-nums text-[#191c1a]">{Number(val).toLocaleString('en-IN')}</span>;
      case 'date':
        return <span className="font-numeric-data tabular-nums text-[#404944]">{String(val)}</span>;
      case 'owner':
        return <span className="font-semibold">{ownerName(owners, val || holding?.owner)}</span>;
      default:
        return <span>{String(val)}</span>;
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 animate-fadeIn pb-16">
      
      {/* 1. Breadcrumb navigation */}
      <div className="flex items-center justify-between text-xs text-[#404944]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateToSection ? onNavigateToSection('assets') : (goBack && goBack())}
            className="text-[#004532] hover:text-[#002d1f] font-bold hover:underline transition-colors bg-transparent border-none cursor-pointer p-0"
          >
            Assets
          </button>
          <span className="text-[#bec9c2] font-semibold">›</span>
          <span className="font-bold text-[#191c1a]">{assetClassName}</span>
        </div>

        <button
          type="button"
          onClick={() => setConfirmDeleteType(true)}
          className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 text-xs font-semibold bg-transparent border-none cursor-pointer"
          title="Delete this entire asset class"
        >
          <span className="material-symbols-outlined text-[16px]">delete</span>
          <span>Delete Asset Class</span>
        </button>
      </div>

      {/* 2. Header Block with Actions */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-[#e1e3e0] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3.5">
          <span className="material-symbols-outlined text-3xl text-[#004532] bg-[#b3efd4]/30 p-3 rounded-2xl flex items-center justify-center">
            {currentType?.icon || 'category'}
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black text-[#002d1f] tracking-tight m-0">
                {assetClassName}
              </h1>
              <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                (currentType?.liquidity_class || currentType?.liquidityClass) === 'Liquid'
                  ? 'bg-[#b3efd4]/30 text-[#004532] border border-[#004532]/20'
                  : 'bg-[#f1f4f0] text-[#404944] border border-[#bec9c2]/40'
              }`}>
                {(currentType?.liquidity_class || currentType?.liquidityClass) === 'Liquid' ? '💧 Liquid Asset' : '🏢 Non-Liquid Asset'}
              </span>
            </div>
            <p className="text-xs text-[#404944] mt-1 m-0">
              {currentType?.sub_category || currentType?.subCategory || 'Custom Category'} • Dynamically configured wealth asset module
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Export Button */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-bold text-xs hover:bg-[#f1f4f0] transition-all cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[17px] text-[#004532]">file_download</span>
            <span>Export CSV</span>
          </button>

          {/* Import Button */}
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-bold text-xs hover:bg-[#f1f4f0] transition-all cursor-pointer shadow-2xs">
            <span className="material-symbols-outlined text-[17px] text-[#004532]">file_upload</span>
            <span>Import CSV</span>
            <input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
          </label>

          {/* Add Holding Button */}
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#002d1f] hover:bg-[#004532] text-white rounded-xl font-bold text-xs transition-all cursor-pointer border-none shadow-md active:scale-95"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Add {assetClassName || 'Holding'}</span>
          </button>
        </div>
      </header>

      {/* 3. KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Current Value */}
        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs overflow-hidden min-w-0 flex flex-col justify-between min-h-[128px]">
          <div>
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Current Value</p>
            <h3 className="text-xl sm:text-2xl font-black text-[#002d1f] font-numeric-data tabular-nums tracking-tight m-0 truncate" title={formatIndianCurrency(totalCurrentValue)}>
              {formatIndianCurrency(totalCurrentValue)}
            </h3>
          </div>
          <span className="text-[11px] text-[#1b6b51] font-bold mt-2 inline-block">Real-time Valuation</span>
        </div>

        {/* Total Invested */}
        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs overflow-hidden min-w-0 flex flex-col justify-between min-h-[128px]">
          <div>
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Invested / Cost</p>
            <h3 className="text-xl sm:text-2xl font-black text-[#191c1a] font-numeric-data tabular-nums tracking-tight m-0 truncate" title={formatIndianCurrency(totalInvested)}>
              {formatIndianCurrency(totalInvested)}
            </h3>
          </div>
          <span className="text-[11px] text-[#404944] font-medium mt-2 inline-block">Acquisition Basis</span>
        </div>

        {/* Gain / Loss */}
        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs overflow-hidden min-w-0 flex flex-col justify-between min-h-[128px]">
          <div>
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Unrealized Gain / ROI</p>
            <h3 className={`text-xl sm:text-2xl font-black font-numeric-data tabular-nums tracking-tight m-0 flex items-center gap-1.5 truncate ${
              gain >= 0 ? 'text-[#1b6b51]' : 'text-rose-600'
            }`} title={`${gain >= 0 ? '+' : ''}${formatIndianCurrency(gain)}`}>
              <span className="truncate">{gain >= 0 ? '+' : ''}{formatIndianCurrency(gain)}</span>
            </h3>
          </div>
          <span className={`text-[11px] font-bold mt-2 inline-block font-numeric-data tabular-nums ${gain >= 0 ? 'text-[#1b6b51]' : 'text-rose-600'}`}>
            {gain >= 0 ? '+' : ''}{gainPercent.toFixed(2)}% Return
          </span>
        </div>

        {/* Holdings Count */}
        <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 shadow-xs overflow-hidden min-w-0 flex flex-col justify-between min-h-[128px]">
          <div>
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Holdings</p>
            <h3 className="text-xl sm:text-2xl font-black text-[#191c1a] font-numeric-data tabular-nums tracking-tight m-0 truncate">
              {holdings.length}
            </h3>
          </div>
          <span className="text-[11px] text-[#404944] font-medium mt-2 inline-block">Line Item Records</span>
        </div>
      </div>

      {/* 4. Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-[#e1e3e0] rounded-xl p-3 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-lg">
            search
          </span>
          <input
            type="text"
            placeholder="Search holdings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <span className="text-xs font-bold text-[#404944]">Owner:</span>
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="px-3 py-1.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] outline-none cursor-pointer"
          >
            <option value="ALL">All Family Members</option>
            {owners.map(o => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 5. Dynamic Holdings Table */}
      <div className="bg-white border border-[#e1e3e0] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-extrabold uppercase tracking-wider">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Primary Owner</th>
                {fieldSchema.map(f => {
                  const isNumeric = f.type === 'currency' || f.type === 'number' || f.type === 'percentage';
                  return (
                    <th key={f.key} className={`py-3 px-4 ${isNumeric ? 'text-right' : 'text-left'}`}>
                      {f.label}
                    </th>
                  );
                })}
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1e3e0]/70">
              {filteredHoldings.map((h, idx) => {
                const vals = h.fieldValues || {};
                return (
                  <tr key={h.id || idx} className="hover:bg-[#f8faf6]/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-gray-400 font-numeric-data tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#004532]"></span>
                        <span className="font-bold text-[#191c1a]">
                          {ownerName(owners, h.owner || vals.owner)}
                        </span>
                      </div>
                    </td>
                    {fieldSchema.map(f => {
                      const isNumeric = f.type === 'currency' || f.type === 'number' || f.type === 'percentage';
                      return (
                        <td key={f.key} className={`py-3 px-4 ${isNumeric ? 'text-right' : 'text-left'}`}>
                          {renderCellValue(f, vals[f.key], h)}
                        </td>
                      );
                    })}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(h)}
                          className="p-1.5 text-[#004532] hover:bg-[#eef8f2] rounded-lg transition-colors border-none bg-transparent cursor-pointer"
                          title="Edit holding"
                        >
                          <span className="material-symbols-outlined text-[17px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteHoldingId(h.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
                          title="Delete holding"
                        >
                          <span className="material-symbols-outlined text-[17px]">delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredHoldings.length === 0 && (
                <tr>
                  <td colSpan={fieldSchema.length + 3} className="py-12 text-center text-gray-400">
                    <span className="material-symbols-outlined text-4xl text-gray-300 block mb-2">
                      inventory_2
                    </span>
                    <p className="text-xs font-semibold m-0">No holdings found for {currentType?.type_name}.</p>
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#002d1f] text-white rounded-lg font-bold text-xs cursor-pointer border-none shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      <span>Add First Holding</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Dynamic Add / Edit Drawer */}
      {(() => {
        const modalContent = (
          <div 
            className={`fixed inset-0 z-[9999] overscroll-contain ${showAddModal ? "visible pointer-events-auto" : "invisible pointer-events-none"}`}
          >
            <div 
              className={`fixed inset-0 transition-opacity duration-300 ${showAddModal ? "opacity-100" : "opacity-0"}`}
              style={{
                backgroundColor: 'rgba(0, 31, 21, 0.72)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)'
              }}
              onClick={() => setShowAddModal(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div 
              className={`asset-drawer-panel fixed inset-y-0 right-0 h-full max-h-screen w-full max-w-lg bg-white shadow-2xl border-l border-[#bec9c2] transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden overscroll-contain ${showAddModal ? "translate-x-0" : "translate-x-full"}`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-6 border-b border-[#bec9c2]/30 flex justify-between items-center bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editingHolding ? `Edit ${assetClassName} Holding` : `Add ${assetClassName} Holding`}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Enter the details for this {assetClassName} entry.
                  </p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setShowAddModal(false)} 
                  className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveHolding} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-6 space-y-4 text-xs">
                  {/* Primary Owner Dropdown */}
                  <div className="space-y-1">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">
                      Primary Owner <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={formOwner}
                      onChange={(e) => setFormOwner(e.target.value)}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                    >
                      <option value="all">All Family Members (Shared)</option>
                      {owners.map(o => (
                        <option key={o.id} value={o.id}>{o.name} ({o.relationship || 'Member'})</option>
                      ))}
                    </select>
                  </div>

                  {/* Dynamic Field Inputs from Field Schema */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {fieldSchema.map(f => {
                      if (f.key === 'owner') return null; // handled explicitly above
                      const isTextArea = f.key === 'notes' || f.type === 'textarea';
                      const isCurrency = f.type === 'currency';
                      const isPercentage = f.type === 'percentage';
                      const isDate = f.type === 'date';
                      const isNumber = f.type === 'number';

                      return (
                        <div key={f.key} className={isTextArea ? 'sm:col-span-2' : ''}>
                          <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">
                            {f.label} {f.required && <span className="text-rose-600">*</span>}
                          </label>

                          {isTextArea ? (
                            <textarea
                              rows="2"
                              required={f.required}
                              value={formValues[f.key] !== undefined ? formValues[f.key] : ''}
                              onChange={(e) => setFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                              placeholder={`Enter ${f.label.toLowerCase()}...`}
                              className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none resize-none"
                            />
                          ) : isDate ? (
                            <input
                              type="date"
                              required={f.required}
                              value={formValues[f.key] !== undefined ? formValues[f.key] : ''}
                              onChange={(e) => setFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                              className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                            />
                          ) : isCurrency ? (
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-[#004532] text-xs">{currencySymbol}</span>
                              <IndianNumberInput
                                required={f.required}
                                value={formValues[f.key] !== undefined ? formValues[f.key] : ''}
                                onChange={(val) => setFormValues(prev => ({ ...prev, [f.key]: val }))}
                                placeholder={`e.g. ${f.label}`}
                                className="w-full pl-8 pr-3 p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                              />
                            </div>
                          ) : (
                            <div className="relative">
                              <input
                                type={isNumber || isPercentage ? 'number' : 'text'}
                                step={isPercentage ? '0.01' : undefined}
                                min={isNumber || isPercentage ? '0' : undefined}
                                required={f.required}
                                value={formValues[f.key] !== undefined ? formValues[f.key] : ''}
                                onChange={(e) => setFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                                placeholder={`e.g. ${f.label}`}
                                className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                              />
                              {isPercentage && (
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-[#1b6b51] text-xs">%</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Form Actions - Docked in Footer */}
                <div 
                  className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex gap-3 overscroll-none"
                  onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
                >
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-3 px-4 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] active:scale-95 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 px-4 bg-[#002d1f] text-white rounded-lg font-bold text-xs hover:bg-[#002116] active:scale-95 transition-all border-none cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-base">check_circle</span>
                    <span>{editingHolding ? 'Update Holding' : 'Save Holding'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Delete Holding Confirmation Dialog */}
      {confirmDeleteHoldingId && (
        <ConfirmDialog
          title="Delete Holding"
          message="Are you sure you want to remove this holding item? This will update the total valuation and net worth."
          confirmLabel="Delete"
          isDestructive={true}
          onConfirm={() => handleDeleteHolding(confirmDeleteHoldingId)}
          onCancel={() => setConfirmDeleteHoldingId(null)}
        />
      )}

      {/* Delete Entire Asset Class Confirmation Dialog */}
      {confirmDeleteType && (
        <ConfirmDialog
          title={`Delete ${assetClassName}?`}
          message={`Are you sure you want to delete the entire '${assetClassName}' asset class and all its associated holding records? This cannot be undone.`}
          confirmLabel="Delete Asset Class"
          isDestructive={true}
          onConfirm={handleDeleteAssetType}
          onCancel={() => setConfirmDeleteType(false)}
        />
      )}
    </div>
  );
}
