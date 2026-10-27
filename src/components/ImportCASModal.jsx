import React, { useState, useId } from 'react';
import { createPortal } from 'react-dom';
import { checkPdfEncrypted, parseCASPdf } from '../utils/casParserClient';
import { formatCurrencyLocalized, getCurrencySymbol } from '../utils/localeConfig';
import { resolveFundCategory } from '../utils/mfCategoryEngine';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export default function ImportCASModal({ isOpen, onClose, owners = [], onImportComplete, showToast }) {
  const currencySymbol = getCurrencySymbol();
  const [step, setStep] = useState('select'); // 'select' | 'password' | 'processing' | 'review'
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [processingStatus, setProcessingStatus] = useState('Reading document...');
  const [casResult, setCasResult] = useState(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState(owners[0]?.id || 'owner_1');
  const [mergeMode, setMergeMode] = useState('merge'); // 'merge' | 'append'
  const [schemesWithNav, setSchemesWithNav] = useState([]);
  const fileInputId = useId();

  if (!isOpen) return null;

  const resetState = () => {
    setStep('select');
    setFile(null);
    setPassword('');
    setError(null);
    setCasResult(null);
    setSchemesWithNav([]);
    onClose();
  };

  // 1. Handle File Selection (PDF, Excel, CSV)
  const handleFileChange = async (selectedFile) => {
    if (!selectedFile) return;
    const name = selectedFile.name.toLowerCase();
    const isPdf = name.endsWith('.pdf');
    const isExcelOrCsv = name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv');

    if (!isPdf && !isExcelOrCsv) {
      setError('Please select a valid CAS statement file (.pdf, .xlsx, .xls, .csv)');
      return;
    }

    setFile(selectedFile);
    setError(null);
    setStep('processing');
    setProcessingStatus('Checking document...');

    if (isExcelOrCsv) {
      await executeParse(selectedFile, '');
      return;
    }

    try {
      const isEncrypted = await checkPdfEncrypted(selectedFile);
      if (isEncrypted) {
        setStep('password');
      } else {
        await executeParse(selectedFile, '');
      }
    } catch (err) {
      console.error('File check error:', err);
      await executeParse(selectedFile, '');
    }
  };

  // 2. Execute CAS Parsing
  const executeParse = async (targetFile, targetPassword) => {
    setStep('processing');
    setProcessingStatus(targetPassword ? 'Decrypting and analyzing statement...' : 'Reading and extracting statement...');
    setError(null);

    try {
      const result = await parseCASPdf(targetFile, targetPassword);
      if (!result.success || !result.data) {
        setError(result.error || 'Failed to parse CAS statement.');
        const isPasswordIssue = result.needPassword || result.incorrectPassword || (result.error || '').toLowerCase().includes('password');
        setStep(isPasswordIssue ? 'password' : 'select');
        return;
      }

      const { investorName, statementPeriod, pan, schemes } = result.data;

      // Match investor name with existing family member if possible
      if (investorName && owners.length > 0) {
        const lowerName = investorName.toLowerCase();
        const matched = owners.find(o => lowerName.includes(o.name.toLowerCase()) || o.name.toLowerCase().includes(lowerName));
        if (matched) {
          setSelectedOwnerId(matched.id);
        }
      }

      setCasResult(result.data);
      // Initialize editable currentNav for each extracted scheme
      setSchemesWithNav(schemes.map(s => {
        const units = Number(s.unitBalance) || 0;
        const navNum = Number(s.nav) > 0 ? Number(s.nav) : (Number(s.avgPurchaseNav) > 0 ? Number(s.avgPurchaseNav) : 10);
        const costNum = Number(s.costValue) > 0 ? Number(s.costValue) : (units * (Number(s.avgPurchaseNav) || navNum));
        const marketNum = Number(s.marketValue) > 0 ? Number(s.marketValue) : Math.round(units * navNum * 100) / 100;
        const gain = marketNum - costNum;
        const gainPct = costNum > 0 ? (gain / costNum) * 100 : 0;

        return {
          ...s,
          currentNav: String(navNum),
          nav: navNum,
          costValue: Math.round(costNum * 100) / 100,
          marketValue: Math.round(marketNum * 100) / 100,
          gain: Math.round(gain * 100) / 100,
          gainPct: Math.round(gainPct * 100) / 100
        };
      }));

      setStep('review');
    } catch (err) {
      console.error('Parsing exception:', err);
      setError(err.message || 'An unexpected error occurred while parsing the statement.');
      setStep('password');
    }
  };

  const handlePasswordSubmit = (e) => {
    e?.preventDefault();
    if (!file) {
      setError('No file selected.');
      setStep('select');
      return;
    }
    executeParse(file, password);
  };

  const handleNavChange = (idx, value) => {
    setSchemesWithNav(prev => {
      const updated = [...prev];
      const navNum = parseFloat(value) || 0;
      const units = Number(updated[idx].unitBalance) || 0;
      const cost = Number(updated[idx].costValue) || 0;
      const market = Math.round(units * navNum * 100) / 100;
      const gain = market - cost;
      const gainPct = cost > 0 ? (gain / cost) * 100 : 0;

      updated[idx] = {
        ...updated[idx],
        currentNav: value,
        nav: navNum,
        marketValue: market,
        gain: Math.round(gain * 100) / 100,
        gainPct: Math.round(gainPct * 100) / 100
      };
      return updated;
    });
  };

  // Computed summary stats for review step
  const totalCost = schemesWithNav.reduce((s, it) => s + (Number(it.costValue) || 0), 0);
  const totalMarket = schemesWithNav.reduce((s, it) => s + (Number(it.marketValue) || 0), 0);
  const totalGain = totalMarket - totalCost;
  const totalGainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

  // 3. Finalize and Confirm Import
  const handleConfirmImport = () => {
    if (schemesWithNav.length === 0) {
      setError('No holdings to import.');
      return;
    }

    const selectedOwner = owners.find(o => o.id === selectedOwnerId) || owners[0] || { id: selectedOwnerId, name: 'Primary Member' };

    const formattedSchemes = schemesWithNav.map((s, idx) => {
      const units = Number(s.unitBalance) || 0;
      const navNum = parseFloat(s.currentNav) || (s.avgPurchaseNav > 0 ? s.avgPurchaseNav : 10);
      const cost = Number(s.costValue) || (units * (s.avgPurchaseNav || navNum));
      const market = Math.round(units * navNum * 100) / 100;
      const gain = market - cost;
      const gainPct = cost > 0 ? Math.round(((market - cost) / cost) * 10000) / 100 : 0;

      const schemeTitle = s.schemeName || s.fundName || '';
      const { category: resolvedCat } = resolveFundCategory(s.fundSubType || s.category, schemeTitle);
      const finalCategory = resolvedCat || s.fundSubType || 'Flexi Cap';
      const fundType = finalCategory === 'Debt' ? 'Debt' : (finalCategory === 'Hybrid' ? 'Hybrid' : (finalCategory === 'Gold/Commodity' ? 'Commodity' : 'Equity'));

      return {
        id: `mf_cas_${Date.now()}_${idx}`,
        owner_id: selectedOwner.id,
        folioNo: s.folioNo || 'N/A',
        isin: s.isin || '',
        fundHouse: s.fundHouse || 'Mutual Fund',
        schemeName: schemeTitle,
        costValue: Math.round(cost * 100) / 100,
        marketValue: market,
        unitBalance: units,
        nav: navNum,
        navDate: new Date().toISOString().split('T')[0],
        purchaseDate: s.firstPurchaseDate || '',
        fundType,
        fundSubType: finalCategory,
        category: finalCategory,
        investmentType: s.investmentType || (s.transactionCount > 1 ? 'SIP' : 'Lumpsum'),
        sipAmount: Number(s.sipAmount) || 0,
        gain: Math.round(gain * 100) / 100,
        gainPct
      };
    });

    onImportComplete({
      importedSchemes: formattedSchemes,
      ownerId: selectedOwner.id,
      ownerName: selectedOwner.name,
      mergeMode
    });

    resetState();
  };

  useModalScrollLock(isOpen);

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
        if (e.target === e.currentTarget) resetState();
      }}
    >

      <div 
        className="relative bg-white border border-[#bec9c2]/40 rounded-2xl sm:rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] z-10 my-auto animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 flex items-center justify-between bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#004532] text-[#b3efd4] flex items-center justify-center font-bold shadow-sm shrink-0">
              <span className="material-symbols-outlined text-2xl">picture_as_pdf</span>
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-[#002d1f] m-0 tracking-tight">
                Import CAS Statement (PDF / Excel)
              </h2>
              <p className="text-xs text-[#404944] mt-0.5">
                MFCentral, myCAMS, KFinKart (Karvy), CDSL &amp; NSDL Consolidated Account Statements
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetState}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">
          
          {/* STEP 1: Select File */}
          {step === 'select' && (
            <div className="space-y-6">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) {
                    handleFileChange(e.dataTransfer.files[0]);
                  }
                }}
                className="border-2 border-dashed border-[#bec9c2] hover:border-[#004532] rounded-2xl p-10 text-center bg-[#fbfdfa] hover:bg-[#f3f9f5] transition-all cursor-pointer group"
                onClick={() => document.getElementById(fileInputId)?.click()}
              >
                <input
                  id={fileInputId}
                  type="file"
                  accept=".pdf,application/pdf,.xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileChange(e.target.files[0]);
                  }}
                />
                <div className="w-16 h-16 rounded-2xl bg-[#004532]/10 text-[#004532] flex items-center justify-center mx-auto mb-4 group-hover:scale-105 transition-transform">
                  <span className="material-symbols-outlined text-3xl">upload_file</span>
                </div>
                <h3 className="text-base font-bold text-[#181c1a] mb-1">
                  Click to select or drag &amp; drop your CAS Statement
                </h3>
                <p className="text-xs text-[#6f7973] max-w-md mx-auto mb-3">
                  Upload your CAS statement downloaded from <strong>MFCentral, myCAMS, KFinKart, CDSL, or NSDL</strong> (.pdf, .xlsx, .xls, .csv).
                </p>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#e8f5e9] text-[#004532] text-xs font-semibold">
                  <span className="material-symbols-outlined text-sm">lock</span>
                  Password-protected statements supported
                </div>
              </div>

              {error && (
                <div className="p-3.5 bg-[#fbeae8] border border-[#f5c2bc] rounded-xl text-xs text-[#ba1a1a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-base shrink-0">error</span>
                  <span>{error}</span>
                </div>
              )}

              <div className="bg-[#f7faf8] p-4 rounded-xl border border-[#e1e3e0] text-xs text-[#404944] space-y-2">
                <div className="font-bold text-[#181c1a] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-[#004532]">verified</span>
                  Supported CAS Statement Providers:
                </div>
                <p className="m-0 leading-relaxed">
                  &bull; <strong className="text-[#004532]">MFCentral</strong>: Detailed CAS PDF or Summary Statement Excel/PDF.<br/>
                  &bull; <strong className="text-[#004532]">myCAMS (CAMS Online)</strong>: Consolidated Account Statement (Detailed or Summary).<br/>
                  &bull; <strong className="text-[#004532]">KFinKart / KFintech (Karvy)</strong>: Mutual Fund CAS Statement.<br/>
                  &bull; <strong className="text-[#004532]">CDSL &amp; NSDL Demat eCAS</strong>: Monthly or Consolidated Demat CAS.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: Password Prompt */}
          {step === 'password' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#fff8e1] text-[#725c00] flex items-center justify-center mx-auto mb-2 border border-[#725c00]/20">
                <span className="material-symbols-outlined text-2xl">lock</span>
              </div>

              <div className="text-center">
                <h3 className="text-lg font-bold text-[#181c1a] mb-1">
                  This CAS statement is Password-Protected
                </h3>
                <p className="text-xs text-[#6f7973] max-w-md mx-auto">
                  Selected file: <strong className="text-[#181c1a]">{file?.name}</strong>
                </p>
              </div>

              <div className="bg-[#f0f8f4] p-3.5 rounded-xl border border-[#004532]/15 text-xs text-[#004532] leading-relaxed">
                <span className="font-bold">Password Hint:</span> Most CAS files use your <strong>PAN in UPPERCASE</strong> (e.g. <code>ABCDE1234F</code>) or your <strong>Date of Birth</strong> (<code>DDMMYYYY</code>) or the custom password you specified during statement download.
              </div>

              {error && (
                <div className="p-3.5 bg-[#fbeae8] border border-[#f5c2bc] rounded-xl text-xs text-[#ba1a1a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-base shrink-0">error</span>
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#404944] mb-2">
                  PDF Unlock Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter PAN (e.g. ABCDE1234F) or CAS password"
                    autoFocus
                    required
                    className="w-full px-4 py-3 rounded-xl border border-[#bec9c2] focus:border-[#004532] focus:ring-1 focus:ring-[#004532] text-sm text-[#181c1a] outline-hidden bg-[#fbfdfa]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6f7973] hover:text-[#181c1a] bg-transparent border-none cursor-pointer p-1"
                  >
                    <span className="material-symbols-outlined text-lg">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('select')}
                  className="px-4 py-2.5 rounded-xl border border-[#bec9c2] text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] transition-colors cursor-pointer bg-white"
                >
                  Choose Different File
                </button>
                <button
                  type="submit"
                  disabled={!password.trim()}
                  className="px-6 py-2.5 rounded-xl bg-[#004532] text-white text-xs font-bold hover:bg-[#003828] transition-colors shadow-sm cursor-pointer disabled:opacity-50 border-none flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-sm">lock_open</span>
                  Unlock &amp; Parse CAS
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Processing Loading State */}
          {step === 'processing' && (
            <div className="py-14 text-center space-y-4">
              <div className="w-14 h-14 border-4 border-[#004532]/20 border-t-[#004532] rounded-full animate-spin mx-auto"></div>
              <div>
                <h3 className="text-base font-bold text-[#181c1a] mb-1">{processingStatus}</h3>
                <p className="text-xs text-[#6f7973]">
                  Recognizing schemes, units, purchase costs, valuations, categories, and folio distributions.
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: Review & Finalize Import */}
          {step === 'review' && casResult && (
            <div className="space-y-6">
              
              {/* Statement Overview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-[#f7faf8] border border-[#e1e3e0] rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6f7973] block">
                    Statement Holder
                  </span>
                  <p className="text-sm font-black text-[#181c1a] m-0 truncate">
                    {casResult.investorName}
                  </p>
                  {casResult.pan && (
                    <p className="text-[11px] font-semibold text-[#004532] m-0 mt-0.5">PAN: {casResult.pan}</p>
                  )}
                </div>

                <div className="bg-[#f7faf8] border border-[#e1e3e0] rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6f7973] block">
                    Total Schemes
                  </span>
                  <p className="text-base font-black text-[#181c1a] m-0">
                    {schemesWithNav.length} Holdings
                  </p>
                  <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">
                    {casResult.statementPeriod || 'All folios active'}
                  </p>
                </div>

                <div className="bg-[#f7faf8] border border-[#e1e3e0] rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6f7973] block">
                    Total Invested Cost
                  </span>
                  <p className="text-base font-black text-[#181c1a] m-0">
                    {formatCurrencyLocalized(totalCost, false, false)}
                  </p>
                  <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">Aggregate cost value</p>
                </div>

                <div className="bg-[#f0f8f4] border border-[#004532]/20 rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#004532] block">
                    Current Market Value
                  </span>
                  <p className="text-base font-black text-[#004532] m-0">
                    {formatCurrencyLocalized(totalMarket, false, false)}
                  </p>
                  <p className={`text-[11px] font-bold m-0 mt-0.5 ${totalGain >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {totalGain >= 0 ? '+' : ''}{formatCurrencyLocalized(totalGain, false, false)} ({totalGainPct.toFixed(1)}%)
                  </p>
                </div>
              </div>

              {/* Assignment Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white p-4 rounded-2xl border border-[#e1e3e0]">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#404944] mb-1.5">
                    Assign Holdings To Family Member:
                  </label>
                  <select
                    value={selectedOwnerId}
                    onChange={(e) => setSelectedOwnerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#bec9c2] text-sm text-[#181c1a] font-medium outline-hidden bg-[#fbfdfa]"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.relationship || 'Member'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#404944] mb-1.5">
                    Import / Merge Strategy:
                  </label>
                  <div className="flex items-center gap-4 mt-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#181c1a] cursor-pointer">
                      <input
                        type="radio"
                        name="mergeStrategy"
                        value="merge"
                        checked={mergeMode === 'merge'}
                        onChange={() => setMergeMode('merge')}
                        className="accent-[#004532]"
                      />
                      <span>Merge &amp; Update Existing</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#181c1a] cursor-pointer">
                      <input
                        type="radio"
                        name="mergeStrategy"
                        value="append"
                        checked={mergeMode === 'append'}
                        onChange={() => setMergeMode('append')}
                        className="accent-[#004532]"
                      />
                      <span>Append as New</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Extracted Holdings Table */}
              <div className="border border-[#e1e3e0] rounded-2xl overflow-hidden shadow-2xs">
                <div className="px-4 py-3 bg-[#f7faf8] border-b border-[#e1e3e0] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#181c1a] uppercase tracking-wider">
                    Recognized Holdings ({schemesWithNav.length})
                  </span>
                  <span className="text-[11px] text-[#6f7973]">
                    Review units, NAV, &amp; cost value before importing
                  </span>
                </div>

                <div className="max-h-[340px] overflow-y-auto divide-y divide-[#eef1ee] no-scrollbar">
                  {schemesWithNav.map((scheme, idx) => (
                    <div key={scheme.id || idx} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-[#fbfdfa] transition-colors">
                      <div className="flex-1 min-w-[240px]">
                        <div className="flex items-center flex-wrap gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#004532]/10 text-[#004532]">
                            {scheme.fundSubType || 'Mutual Fund'}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-700">
                            {scheme.fundHouse}
                          </span>
                          <span className="text-[11px] text-[#6f7973]">Folio: <strong>{scheme.folioNo}</strong></span>
                          {scheme.isin && (
                            <span className="text-[10px] text-[#8e9892] font-mono">({scheme.isin})</span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-[#181c1a] m-0 leading-snug">
                          {scheme.schemeName}
                        </h4>
                        <div className="flex items-center flex-wrap gap-3 text-[11px] text-[#404944] mt-1">
                          <span><strong>{scheme.unitBalance}</strong> units</span>
                          <span>&bull;</span>
                          <span>Invested: <strong>{formatCurrencyLocalized(scheme.costValue || 0, false, false)}</strong></span>
                          <span>&bull;</span>
                          <span>Valuation: <strong>{formatCurrencyLocalized(scheme.marketValue || 0, false, false)}</strong></span>
                          {scheme.gain !== undefined && (
                            <span className={`font-semibold ${scheme.gain >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                              ({scheme.gain >= 0 ? '+' : ''}{formatCurrencyLocalized(Number(scheme.gain) || 0, false, false)})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#6f7973] mb-0.5 text-right">
                            Current NAV ({currencySymbol})
                          </label>
                          <input
                            type="number"
                            step="0.0001"
                            value={scheme.currentNav}
                            onChange={(e) => handleNavChange(idx, e.target.value)}
                            placeholder="Current NAV"
                            className="w-28 px-2.5 py-1.5 rounded-lg border border-[#bec9c2] text-right text-xs font-bold text-[#004532] outline-hidden focus:border-[#004532]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('select')}
                  className="px-4 py-2.5 rounded-xl border border-[#bec9c2] text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] transition-colors cursor-pointer bg-white"
                >
                  Upload Another File
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-6 py-2.5 rounded-xl bg-[#004532] text-white text-xs font-bold hover:bg-[#003828] transition-colors shadow-sm cursor-pointer border-none flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-sm">check_circle</span>
                  Import {schemesWithNav.length} Mutual Funds into Portfolio
                </button>
              </div>

            </div>
          )}

        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
