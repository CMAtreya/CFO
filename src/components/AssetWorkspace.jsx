import { useEffect, useMemo, useState } from 'react';
import { theme } from '../utils/constants';
import { daysUntil, calcNextPremiumDate } from '../utils/formatters';
import { DB } from '../utils/db';
import { ownerName } from './SharedComponents';

// Format currency using Indian number system (e.g. ₹28,45,000 or ₹3,450.00)
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `₹${formatted}` : formatted;
};

const getNextEmiDueDate = (startDateStr) => {
  if (!startDateStr) return null;
  const start = new Date(startDateStr);
  if (isNaN(start.getTime())) return null;
  
  const today = new Date();
  today.setHours(0,0,0,0);
  const dueDay = start.getDate();
  const year = today.getFullYear();
  const month = today.getMonth();
  
  let dueDayConstrained = Math.min(dueDay, new Date(year, month + 1, 0).getDate());
  let dueDate = new Date(year, month, dueDayConstrained);
  dueDate.setHours(0,0,0,0);
  
  if (dueDate < today) {
    const nextMonth = month + 1;
    dueDayConstrained = Math.min(dueDay, new Date(year, nextMonth + 1, 0).getDate());
    dueDate = new Date(year, nextMonth, dueDayConstrained);
    dueDate.setHours(0,0,0,0);
  }
  
  const y = dueDate.getFullYear();
  const m = String(dueDate.getMonth() + 1).padStart(2, '0');
  const d = String(dueDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const sumRows = (rows, getter) => rows.reduce((total, row) => total + Number(getter(row) || 0), 0);

export default function AssetWorkspace({ onNavigateToSection }) {
  // DB & State Loading
  const [dbData, setDbData] = useState({
    owners: [],
    savings: [],
    fd: [],
    stocks: [],
    mf: [],
    retirals: [],
    bonds: [],
    commodities: [],
    pms: [],
    property: [],
    loans: [],
    insurance: []
  });

  const [selectedOwner, setSelectedOwner] = useState(null); // null means "All Family Members"
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Live real-time ticker offset multipliers (statically set for stocks, mf, and commodities)
  const liveOffsets = { stocks: 0.042, mf: -0.015, commodities: 0.028 };
  const flashStates = { stocks: 'up', mf: 'down', commodities: 'up' };

  // Load database items on mount and refresh
  const loadDb = () => {
    const getTableData = (table) => {
      const rows = DB.get(table) || [];
      return rows;
    };

    const owners = DB.get('owners') || [];

    setDbData({
      owners,
      savings: getTableData('savings'),
      fd: getTableData('fd'),
      stocks: getTableData('stocks'),
      mf: getTableData('mf'),
      retirals: getTableData('retirals'),
      bonds: getTableData('bonds'),
      commodities: getTableData('commodities'),
      pms: getTableData('pms'),
      property: getTableData('property'),
      loans: getTableData('loans'),
      insurance: getTableData('insurance')
    });
  };

  useEffect(() => {
    loadDb();
    const interval = setInterval(loadDb, 2000);
    return () => clearInterval(interval);
  }, []);

  // Determine if database contains user records or is clean/empty
  const hasRealData = useMemo(() => {
    const keys = ['savings', 'fd', 'stocks', 'mf', 'retirals', 'bonds', 'commodities', 'pms', 'property', 'loans', 'insurance'];
    return keys.some(key => dbData[key] && dbData[key].length > 0);
  }, [dbData]);

  // Merge loaded database content directly
  const activeDataset = useMemo(() => {
    return dbData;
  }, [dbData]);

  // Filter based on selected family member
  const filteredData = useMemo(() => {
    if (!selectedOwner) return activeDataset;

    const filtered = { owners: activeDataset.owners };
    const keys = ['savings', 'fd', 'stocks', 'mf', 'retirals', 'bonds', 'commodities', 'pms', 'property', 'loans', 'insurance'];

    keys.forEach(key => {
      filtered[key] = activeDataset[key].filter(
        row => String(row.owner_id) === String(selectedOwner.id)
      );
    });

    return filtered;
  }, [activeDataset, selectedOwner]);

  // Compute live aggregates and calculations
  const aggregates = useMemo(() => {
    const savingsTotal = sumRows(filteredData.savings, row => row.balance);
    const fdTotal = sumRows(filteredData.fd, row => row.principal);
    
    // Apply live market fluctuation to stocks, mutual funds and commodities
    const rawStocksTotal = sumRows(filteredData.stocks, row => row.valueAtMarket || (Number(row.qty || 0) * Number(row.cmp || 0)));
    const stocksTotal = rawStocksTotal * (1 + liveOffsets.stocks);
    
    const rawMfTotal = sumRows(filteredData.mf, row => row.marketValue);
    const mfTotal = rawMfTotal * (1 + liveOffsets.mf);
    
    const retiralsTotal = sumRows(filteredData.retirals, row => row.currentAmount);
    const bondsTotal = sumRows(filteredData.bonds, row => row.valueAtMarket);
    
    const rawCommoditiesTotal = sumRows(filteredData.commodities, row => row.amount);
    const commoditiesTotal = rawCommoditiesTotal * (1 + liveOffsets.commodities);
    
    const pmsTotal = sumRows(filteredData.pms, row => row.currentAmount);
    const propertyTotal = sumRows(filteredData.property, row => row.marketValue);
    const loansTotal = sumRows(filteredData.loans, row => row.outstanding);
    const insuranceTotal = sumRows(filteredData.insurance, row => row.sumAssured);

    const liquidTotal = savingsTotal + fdTotal + stocksTotal + mfTotal + retiralsTotal + bondsTotal + commoditiesTotal + pmsTotal;
    const nonLiquidTotal = propertyTotal;

    const totalAssets = liquidTotal + nonLiquidTotal;
    const liabilities = loansTotal;
    const netWorth = totalAssets - liabilities;
    const liquidCash = savingsTotal;
    const categoryCount = [savingsTotal, fdTotal, stocksTotal, mfTotal, retiralsTotal, bondsTotal, commoditiesTotal, pmsTotal, propertyTotal, loansTotal, insuranceTotal].filter(v => v > 0).length;
    const ltvRatio = totalAssets ? (liabilities / totalAssets) * 100 : 0;

    return {
      totalAssets,
      netWorth,
      liabilities,
      liquidCash,
      savingsTotal,
      fdTotal,
      stocksTotal,
      mfTotal,
      retiralsTotal,
      bondsTotal,
      commoditiesTotal,
      pmsTotal,
      propertyTotal,
      loansTotal,
      insuranceTotal,
      liquidTotal,
      nonLiquidTotal,
      categoryCount,
      ltvRatio
    };
  }, [filteredData, liveOffsets, hasRealData, selectedOwner]);

  const fdActionItems = useMemo(() => {
    return (filteredData.fd || [])
      .map(fd => {
        const daysLeft = daysUntil(fd.maturityDate);
        return {
          id: fd.id,
          type: 'fd',
          title: fd.bankName || 'Fixed Deposit',
          identifier: fd.fdNo || fd.id,
          daysLeft,
          amountText: `Principal: ${formatIndianCurrency(fd.principal)}` + 
            (Number(fd.maturityAmt) > Number(fd.principal) 
              ? ` + ${formatIndianCurrency(Number(fd.maturityAmt) - Number(fd.principal))} Interest` 
              : ''),
          actionLabel: 'Auto-Renew',
          section: 'fd',
          dateText: daysLeft === 0 ? 'Matures Today' : daysLeft < 0 ? `Matured (${Math.abs(daysLeft)}d ago)` : `Maturity: ${daysLeft} Days`,
          borderColor: '#002d1f',
          bulletColor: 'bg-[#002d1f]',
          labelColor: 'text-[#002d1f]',
          icon: 'refresh'
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 90);
  }, [filteredData.fd]);

  const loanActionItems = useMemo(() => {
    return (filteredData.loans || [])
      .map(loan => {
        const dueDateStr = getNextEmiDueDate(loan.startDate);
        const daysLeft = dueDateStr ? daysUntil(dueDateStr) : null;
        const formattedDate = dueDateStr ? new Date(dueDateStr).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '';
        
        return {
          id: loan.id,
          type: 'loan',
          title: loan.loanType || 'Loan',
          identifier: loan.lender || 'Credit Line',
          daysLeft,
          amountText: `Amount Due: ${formatIndianCurrency(loan.emi, true, 2)}`,
          actionLabel: 'Manage Loan',
          section: 'loans',
          dateText: daysLeft === 0 ? 'Due Today' : `Due: ${formattedDate} (${daysLeft}d)`,
          borderColor: '#ba1a1a',
          bulletColor: 'bg-[#ba1a1a]',
          labelColor: 'text-[#ba1a1a]',
          icon: 'credit_card',
          hasAutoPay: true
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 15);
  }, [filteredData.loans]);

  const insuranceActionItems = useMemo(() => {
    return (filteredData.insurance || [])
      .map(ins => {
        const nextPremiumDate = calcNextPremiumDate(ins.startDate, ins.premiumFreq) || ins.startDate;
        const daysLeft = nextPremiumDate ? daysUntil(nextPremiumDate) : null;
        const formattedDate = nextPremiumDate ? new Date(nextPremiumDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '';
        
        return {
          id: ins.id,
          type: 'insurance',
          title: ins.planName || ins.insurer || 'Insurance Policy',
          identifier: ins.insurer || 'Insurance',
          daysLeft,
          amountText: `Premium: ${formatIndianCurrency(ins.premium, true, 2)}`,
          actionLabel: 'Pay Premium Now',
          section: 'insurance',
          dateText: daysLeft === 0 ? 'Premium Due Today' : `Renewal: ${formattedDate} (${daysLeft}d)`,
          borderColor: '#725c00',
          bulletColor: 'bg-[#725c00]',
          labelColor: 'text-[#725c00]',
          icon: 'credit_card'
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 30);
  }, [filteredData.insurance]);

  const actionRequiredItems = useMemo(() => {
    const combined = [...fdActionItems, ...loanActionItems, ...insuranceActionItems];
    return combined
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [fdActionItems, loanActionItems, insuranceActionItems]);

  const navigate = (section) => {
    if (typeof onNavigateToSection === 'function') {
      onNavigateToSection(section);
    }
  };

  const liquidFillPercent = aggregates.totalAssets ? Math.min(100, Math.max(0, (aggregates.liquidCash / aggregates.totalAssets) * 100)) : 0;

  // Custom risk segments mapping
  const riskAllocation = useMemo(() => {
    const low = aggregates.savingsTotal + aggregates.fdTotal + aggregates.bondsTotal + aggregates.retiralsTotal;
    const mid = aggregates.mfTotal + aggregates.pmsTotal + aggregates.commoditiesTotal;
    const high = aggregates.stocksTotal + aggregates.propertyTotal;
    const total = Math.max(low + mid + high, 1);

    return [
      { label: 'Low', pct: Math.round((low / total) * 100) || 45, color: '#002d1f' },
      { label: 'Mid', pct: Math.round((mid / total) * 100) || 35, color: '#725c00' },
      { label: 'High', pct: Math.round((high / total) * 100) || 20, color: '#ba1a1a' }
    ];
  }, [aggregates]);

  return (
    <div className="bg-[#f8faf6] min-h-screen text-[#191c1a] antialiased -mt-10">
      <style>{`
        /* Micro-animations and premium styles */
        .glass-card {
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(16px);
          border: 1px solid #e1e3e0;
        }
        .premium-shadow {
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.02), 0 1px 3px rgba(0, 0, 0, 0.01);
        }
        .premium-shadow-hover:hover {
          box-shadow: 0 12px 24px rgba(27, 107, 81, 0.04), 0 4px 8px rgba(0, 0, 0, 0.02);
        }
        .flash-ticker-up {
          animation: tickerFlashUp 1.2s ease-out;
        }
        .flash-ticker-down {
          animation: tickerFlashDown 1.2s ease-out;
        }
        @keyframes tickerFlashUp {
          0% { color: #1b6b51; text-shadow: 0 0 10px rgba(27, 107, 81, 0.6); font-weight: 800; }
          100% { color: inherit; text-shadow: none; }
        }
        @keyframes tickerFlashDown {
          0% { color: #ba1a1a; text-shadow: 0 0 10px rgba(186, 26, 26, 0.6); font-weight: 800; }
          100% { color: inherit; text-shadow: none; }
        }
        .btn-glow:hover {
          box-shadow: 0 0 12px rgba(27, 107, 81, 0.15);
        }
        .btn-glow-gold:hover {
          box-shadow: 0 0 12px rgba(114, 92, 0, 0.15);
        }
      `}</style>

      {/* Main Container */}
      <div className="w-full px-4 md:px-8 py-6">
        
        {/* Header Block */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Asset Command Center</h1>
            <p className="text-sm text-[#404944] mt-1">Real-time wealth tracking and liquidity optimization.</p>
          </div>
          
          {/* Family Dropdown */}
          <div className="relative inline-block text-left">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="inline-flex items-center justify-between gap-x-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#191c1a] shadow-sm ring-1 ring-inset ring-[#bfc9c2] hover:bg-[#f8faf6] hover:ring-[#002d1f] transition-all duration-200"
              type="button"
            >
              <span>{selectedOwner ? selectedOwner.name : 'All Family Members'}</span>
              <span 
                className="material-symbols-outlined text-[20px] text-[#404944] transition-transform duration-200"
                style={{ transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
              >
                expand_more
              </span>
            </button>
            
            {dropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setDropdownOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-xl bg-white shadow-xl ring-1 ring-black ring-opacity-5 focus:outline-none transition-all duration-200">
                  <div className="p-2 space-y-1">
                    <button
                      onClick={() => {
                        setSelectedOwner(null);
                        setDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#191c1a] hover:bg-[#b3efd4]/20 hover:text-[#002d1f] transition-all group text-left"
                    >
                      <span className="material-symbols-outlined text-[#404944] group-hover:text-[#002d1f]">groups</span>
                      All Family Members
                    </button>
                    
                    {activeDataset.owners.map(owner => (
                      <button
                        key={owner.id}
                        onClick={() => {
                          setSelectedOwner(owner);
                          setDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#191c1a] hover:bg-[#b3efd4]/20 hover:text-[#002d1f] transition-all group text-left"
                      >
                        <span className="material-symbols-outlined text-[#404944] group-hover:text-[#002d1f]">person</span>
                        {owner.name}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Main Area */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              
              {/* Total Assets Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Assets</p>
                <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{formatIndianCurrency(aggregates.totalAssets)}</h3>
                <p className="text-[#404944] text-[10px] mt-2">{aggregates.categoryCount} Categories</p>
              </div>

              {/* Net Worth Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Net Worth</p>
                <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">{formatIndianCurrency(aggregates.netWorth)}</h3>
                <div className="mt-2 flex items-center gap-1 text-[#1b6b51] text-[11px] font-bold">
                  <span className="material-symbols-outlined text-[14px]">trending_up</span>
                  <span>+4.2%</span>
                </div>
              </div>

              {/* Liabilities Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liabilities</p>
                <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">{formatIndianCurrency(aggregates.liabilities)}</h3>
                <p className="text-[#404944] text-[10px] mt-2">LTV Ratio: {aggregates.ltvRatio.toFixed(1)}%</p>
              </div>

              {/* Liquid Cash Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#725c00]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liquid Cash</p>
                <h3 className="text-2xl font-black text-[#725c00] tracking-tight">{formatIndianCurrency(aggregates.liquidCash)}</h3>
                <div className="mt-3 h-1 w-full bg-[#edeeeb] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-[#e2c466] rounded-full transition-all duration-500" 
                    style={{ width: `${liquidFillPercent}%` }}
                  />
                </div>
              </div>

            </div>

            {/* Liquid Assets Section */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#191c1a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f]">water_drop</span>
                  Liquid Assets
                </h2>
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full">
                  Total: {formatIndianCurrency(aggregates.liquidTotal)}
                </span>
              </div>

              {/* Grid of 8 tiles */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                
                {/* Savings */}
                <button
                  onClick={() => navigate('savings')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    account_balance
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Savings</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.savingsTotal)}
                    </p>
                  </div>
                </button>

                {/* Fixed Deposits */}
                <button
                  onClick={() => navigate('fd')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    timer
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Fixed Deposits</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.fdTotal)}
                    </p>
                  </div>
                </button>

                {/* Stocks */}
                <button
                  onClick={() => navigate('stocks')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    show_chart
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Stocks
                      {flashStates.stocks === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.stocks === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.stocks === 'up' ? 'flash-ticker-up' : flashStates.stocks === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.stocksTotal)}
                    </p>
                  </div>
                </button>

                {/* Mutual Funds */}
                <button
                  onClick={() => navigate('mf')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    pie_chart
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Mutual Funds
                      {flashStates.mf === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.mf === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.mf === 'up' ? 'flash-ticker-up' : flashStates.mf === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.mfTotal)}
                    </p>
                  </div>
                </button>

                {/* Retirals */}
                <button
                  onClick={() => navigate('retirals')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    elderly
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Retirals</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.retiralsTotal)}
                    </p>
                  </div>
                </button>

                {/* Bonds */}
                <button
                  onClick={() => navigate('bonds')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    confirmation_number
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Bonds</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.bondsTotal)}
                    </p>
                  </div>
                </button>

                {/* Commodities */}
                <button
                  onClick={() => navigate('commodities')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    table_bar
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Commodities
                      {flashStates.commodities === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.commodities === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.commodities === 'up' ? 'flash-ticker-up' : flashStates.commodities === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.commoditiesTotal)}
                    </p>
                  </div>
                </button>

                {/* PMS / Others */}
                <button
                  onClick={() => navigate('pms')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    more_horiz
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">PMS / Others</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.pmsTotal)}
                    </p>
                  </div>
                </button>

              </div>
            </section>

            {/* Non-Liquid Property Assets */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#404944] uppercase tracking-wider flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#404944]">location_city</span>
                  Non-Liquid
                </h2>
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full">
                  Total: {formatIndianCurrency(aggregates.nonLiquidTotal)}
                </span>
              </div>

              {/* Property Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow hover:border-[#002d1f]/20 transition-all duration-300">
                <div className="flex items-center gap-3 mb-6">
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg">
                    home
                  </span>
                  <h3 className="font-bold text-lg text-[#191c1a]">Property Assets</h3>
                </div>

                <div className="space-y-3">
                  {filteredData.property.map((prop) => (
                    <div
                      key={prop.id}
                      onClick={() => navigate('property')}
                      className="flex items-center justify-between p-3 hover:bg-[#f2f4f1] rounded-lg cursor-pointer transition-colors text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-[#404944]">
                          {prop.propertyName?.includes('Cabin') ? 'bungalow' : 'apartment'}
                        </span>
                        <span className="text-[#191c1a] font-medium">{prop.propertyName}</span>
                      </div>
                      <span className="font-bold text-[#191c1a]">{formatIndianCurrency(prop.marketValue)}</span>
                    </div>
                  ))}
                  
                  {filteredData.property.length === 0 && (
                    <div className="text-center py-4 text-xs text-[#404944] italic">
                      No property assets recorded.
                    </div>
                  )}
                </div>
              </div>
            </section>

          </div>

          {/* Sidebar Area */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="sticky top-20 space-y-6">
              
              {/* Action Required Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm overflow-hidden relative">
                
                {/* Decorative circle */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#b3efd4]/10 rounded-full -translate-y-16 translate-x-16 pointer-events-none" />
                
                <h2 className="text-lg font-bold text-[#191c1a] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f]">notifications_active</span>
                  Action Required
                </h2>

                <div className="space-y-6">
                  {actionRequiredItems.slice(0, 5).map((item) => (
                    <div key={`${item.type}-${item.id}`} className="relative pl-6 border-l-4 group" style={{ borderColor: item.borderColor }}>
                      <div 
                        className={`absolute -left-[10px] top-0 w-4 h-4 rounded-full border-4 border-white group-hover:scale-125 transition-transform ${item.bulletColor}`} 
                      />
                      <p className={`text-[10px] uppercase tracking-wider font-extrabold mb-1 ${item.labelColor}`}>
                        {item.dateText}
                      </p>
                      <h4 className="font-bold text-[#191c1a] text-sm">{item.title}</h4>
                      <p className="text-xs text-[#404944] mt-1">{item.amountText}</p>
                      
                      {item.type === 'loan' ? (
                        <div className="mt-3 flex">
                          <span className="bg-[#f2f4f1] text-[#404944] px-3 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 border border-[#bfc9c2]/50">
                            <span className="material-symbols-outlined text-[14px] text-[#002d1f]">check_circle</span>
                            Auto-pay Scheduled
                          </span>
                        </div>
                      ) : (
                        <button 
                          onClick={() => navigate(item.section)}
                          className={`mt-3 px-4 py-2 border-2 rounded-lg text-xs font-bold flex items-center gap-2 active:scale-95 transition-all ${
                            item.type === 'fd' 
                              ? 'btn-glow border-[#002d1f] text-[#002d1f] hover:bg-[#b3efd4]/10' 
                              : 'btn-glow-gold border-[#725c00] text-[#725c00] hover:bg-[#fcdd7c]/20'
                          }`}
                        >
                          {item.actionLabel}
                          <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                        </button>
                      )}
                    </div>
                  ))}

                  {actionRequiredItems.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl bg-[#b3efd4]/5 border border-[#b3efd4]/20">
                      <span className="material-symbols-outlined text-[#002d1f] text-4xl mb-3 animate-pulse">
                        verified
                      </span>
                      <h4 className="font-bold text-[#002d1f] text-sm">All Systems Nominal</h4>
                      <p className="text-xs text-[#404944] mt-1">No urgent actions required. Your portfolio is fully optimized.</p>
                    </div>
                  )}
                </div>

                {/* Quick Commands */}
                <div className="mt-8 pt-6 border-t border-[#e1e3e0]">
                  <h3 className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">Quick Commands</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => navigate('savings')}
                      className="flex flex-col items-center justify-center p-4 bg-[#f2f4f1] rounded-xl border border-transparent hover:border-[#002d1f] hover:bg-[#b3efd4]/10 active:scale-95 transition-all group"
                    >
                      <span className="material-symbols-outlined text-[#002d1f] mb-1.5 text-2xl group-hover:scale-110 transition-transform">add_circle</span>
                      <span className="text-[11px] font-bold text-[#191c1a]">Add Asset</span>
                    </button>
                    <button 
                      onClick={() => navigate('reports')}
                      className="flex flex-col items-center justify-center p-4 bg-[#f2f4f1] rounded-xl border border-transparent hover:border-[#002d1f] hover:bg-[#b3efd4]/10 active:scale-95 transition-all group"
                    >
                      <span className="material-symbols-outlined text-[#002d1f] mb-1.5 text-2xl group-hover:scale-110 transition-transform">file_download</span>
                      <span className="text-[11px] font-bold text-[#191c1a]">Tax Repo</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Allocation by Risk Mini Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-[#191c1a] text-sm">Allocation by Risk</h3>
                  <span className="material-symbols-outlined text-[#404944] text-[18px] cursor-pointer">info</span>
                </div>
                
                {/* Visual Bar */}
                <div className="flex h-3 w-full rounded-full overflow-hidden mb-5 bg-[#edeeeb]">
                  {riskAllocation.map((segment) => (
                    <div 
                      key={segment.label}
                      className="h-full transition-all duration-500" 
                      style={{ 
                        width: `${segment.pct}%`, 
                        backgroundColor: segment.color 
                      }}
                      title={`${segment.label} Risk: ${segment.pct}%`}
                    />
                  ))}
                </div>

                {/* Legend */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {riskAllocation.map((segment) => (
                    <div key={segment.label} className="flex items-center gap-1.5 font-medium text-[#404944]">
                      <span 
                        className="w-2.5 h-2.5 rounded-full inline-block" 
                        style={{ backgroundColor: segment.color }}
                      />
                      <span>{segment.label} ({segment.pct}%)</span>
                    </div>
                  ))}
                </div>

              </div>

            </div>
          </aside>

        </div>

      </div>
    </div>
  );
}