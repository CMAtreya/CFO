import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { theme } from '../utils/constants';
import { fmtCurr, daysUntil } from '../utils/formatters';
import { DB } from '../utils/db';
import { Icon, ownerName } from './SharedComponents';
import './dashboard.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const buildPath = (values, width = 1000, height = 200, padding = 12) => {
  if (!values.length) {
    return { line: '', area: '' };
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  const points = values.map((value, index) => {
    const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
    const y = padding + (1 - ((value - min) / range)) * usableHeight;
    return { x, y };
  });

  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
  return { line, area };
};

function SectionLabel({ title }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.16em', color: theme.textMuted, marginBottom: 10 }}>
      {title}
    </div>
  );
}

export function Dashboard({ owners = [], onNavigateToSection, onNavigateToTab, showToast }) {
  const [data, setData] = useState({
    netWorth: 0,
    totalAssets: 0,
    totalLiabilities: 0,
    liquidCash: 0,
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
    snapshots: [],
  });
  const [upcomingDues, setUpcomingDues] = useState([]);
  const [familyData, setFamilyData] = useState([]);
  const [familyAssetRows, setFamilyAssetRows] = useState([]);
  const [range, setRange] = useState('1Y');
  const [forecastMode, setForecastMode] = useState('conservative');
  const [interestProjection, setInterestProjection] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const lastDataStrRef = useRef('');

  const loadDashboardData = useCallback((isMount = false) => {
    try {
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
        const snapshots = DB.get('snapshots') || [];
        const savedInterestProjection = DB.getObj('interest_projection_latest', null);

        const currentDataStr = JSON.stringify({
          savings, fds, stocks, mfs, retirals, bonds, property, loans, commodities, pms, insurance, snapshots, owners
        });

        if (!isMount && currentDataStr === lastDataStrRef.current) {
          if (showToast) {
            showToast('No new updates in assets', 'info');
          }
          return;
        }

        lastDataStrRef.current = currentDataStr;
        setLastUpdated(new Date());

        if (!isMount && showToast) {
          showToast('Dashboard assets refreshed successfully', 'success');
        }

        const totalSavings = savings.reduce((sum, row) => sum + Number(row.balance || 0), 0);
        const totalFD = fds.reduce((sum, row) => sum + Number(row.principal || 0), 0);
        const totalStocks = stocks.reduce((sum, row) => {
          const marketValue = Number(row.valueAtMarket || 0);
          const qtyValue = Number(row.qty || 0) * Number(row.cmp || 0);
          return sum + (marketValue || qtyValue);
        }, 0);
        const totalMF = mfs.reduce((sum, row) => sum + Number(row.marketValue || 0), 0);
        const totalRetirals = retirals.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0);
        const totalBonds = bonds.reduce((sum, row) => sum + Number(row.valueAtMarket || 0), 0);
        const totalProperty = property.reduce((sum, row) => sum + Number(row.marketValue || 0), 0);
        const totalLoans = loans.reduce((sum, row) => sum + Number(row.outstanding || 0), 0);
        const totalCommodities = commodities.reduce((sum, row) => sum + Number(row.amount || 0), 0);
        const totalPMS = pms.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0);
        const totalInsurance = insurance.reduce((sum, row) => sum + Number(row.sumAssured || 0), 0);

        const liquidAssets = totalSavings + totalFD + totalStocks + totalMF + totalRetirals + totalBonds + totalCommodities + totalPMS;
        const totalAssets = liquidAssets + totalProperty;
        const netWorth = totalAssets - totalLoans;

        setData({
          netWorth,
          totalAssets,
          totalLiabilities: totalLoans,
          liquidCash: totalSavings + totalCommodities,
          savings: totalSavings,
          fd: totalFD,
          stocks: totalStocks,
          mf: totalMF,
          retirals: totalRetirals,
          bonds: totalBonds,
          property: totalProperty,
          loans: totalLoans,
          commodities: totalCommodities,
          pms: totalPMS,
          insurance: totalInsurance,
          snapshots,
        });
        setInterestProjection(savedInterestProjection);

        const ownerBuckets = new Map();
        const allOwnerIds = new Set([
          ...owners.map((owner) => owner.id),
          ...savings.map((row) => row.owner_id),
          ...fds.map((row) => row.owner_id),
          ...stocks.map((row) => row.owner_id),
          ...mfs.map((row) => row.owner_id),
          ...retirals.map((row) => row.owner_id),
          ...bonds.map((row) => row.owner_id),
          ...property.map((row) => row.owner_id),
          ...loans.map((row) => row.owner_id),
          ...commodities.map((row) => row.owner_id),
          ...pms.map((row) => row.owner_id),
          ...insurance.map((row) => row.owner_id),
        ].filter(Boolean));

        const ensureBucket = (ownerId) => {
          const resolvedOwner = owners.find((owner) => owner.id === ownerId);
          const bucket = ownerBuckets.get(ownerId) || {
            id: ownerId || 'unassigned',
            name: resolvedOwner?.name || ownerName(ownerId, owners) || 'Unassigned',
            savings: 0,
            fd: 0,
            stocks: 0,
            mf: 0,
            retirals: 0,
            bonds: 0,
            commodities: 0,
            pms: 0,
            property: 0,
            insurance: 0,
            loans: 0,
          };
          ownerBuckets.set(ownerId || 'unassigned', bucket);
          return bucket;
        };

        const sumByOwner = (rows, valueGetter, ownerField = 'owner_id', targetField) => {
          rows.forEach((row) => {
            const ownerId = row?.[ownerField] || 'unassigned';
            const bucket = ensureBucket(ownerId);
            bucket[targetField] += Number(valueGetter(row) || 0);
          });
        };

        sumByOwner(savings, (row) => row.balance, 'owner_id', 'savings');
        sumByOwner(fds, (row) => row.principal, 'owner_id', 'fd');
        sumByOwner(stocks, (row) => Number(row.valueAtMarket || (Number(row.qty || 0) * Number(row.cmp || 0))), 'owner_id', 'stocks');
        sumByOwner(mfs, (row) => row.marketValue, 'owner_id', 'mf');
        sumByOwner(retirals, (row) => row.currentAmount, 'owner_id', 'retirals');
        sumByOwner(bonds, (row) => row.valueAtMarket, 'owner_id', 'bonds');
        sumByOwner(commodities, (row) => row.amount, 'owner_id', 'commodities');
        sumByOwner(pms, (row) => row.currentAmount, 'owner_id', 'pms');
        sumByOwner(property, (row) => row.marketValue, 'owner_id', 'property');
        sumByOwner(insurance, (row) => row.sumAssured, 'owner_id', 'insurance');
        sumByOwner(loans, (row) => row.outstanding, 'owner_id', 'loans');

        const byOwner = [...allOwnerIds].map((ownerId) => {
          const bucket = ensureBucket(ownerId);
          const positiveTotal = bucket.savings + bucket.fd + bucket.stocks + bucket.mf + bucket.retirals + bucket.bonds + bucket.commodities + bucket.pms + bucket.property;
          const netWorthByOwner = positiveTotal - bucket.loans;
          return {
            id: bucket.id,
            name: bucket.name,
            savings: bucket.savings,
            fd: bucket.fd,
            stocks: bucket.stocks,
            mf: bucket.mf,
            retirals: bucket.retirals,
            bonds: bucket.bonds,
            commodities: bucket.commodities,
            pms: bucket.pms,
            property: bucket.property,
            insurance: bucket.insurance,
            loans: bucket.loans,
            totalAssets: positiveTotal,
            netWorth: netWorthByOwner,
          };
        }).filter((row) => row.totalAssets > 0 || row.loans > 0);

        setFamilyAssetRows(byOwner.length ? byOwner : [
          { id: 'unassigned', name: 'No linked assets yet', savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, commodities: 0, pms: 0, property: 0, insurance: 0, loans: 0, totalAssets: 0, netWorth: 0 },
        ]);

        const dues = [];
        fds.forEach((fd) => {
          const daysLeft = daysUntil(fd.maturityDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'FD Maturity',
              entity: fd.bankName || 'Bank FD',
              daysLeft,
              amount: fd.maturityAmt || fd.principal,
            });
          }
        });

        insurance.forEach((insuranceRow) => {
          const daysLeft = daysUntil(insuranceRow.nextPremiumDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'Premium Due',
              entity: insuranceRow.planName || insuranceRow.insurer || 'Insurance',
              daysLeft,
              amount: insuranceRow.premium,
            });
          }
        });

        bonds.forEach((bond) => {
          const daysLeft = daysUntil(bond.couponDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'Bond Coupon',
              entity: bond.issuer || 'Bond',
              daysLeft,
              amount: bond.couponAmount || 0,
            });
          }
        });
        setUpcomingDues(dues);

      if (owners?.length) {
        const familyList = owners.map((owner) => ({
          id: owner.id,
          name: owner.name,
          isPrimary: !!owner.is_primary,
          percentage: Math.round((100 / owners.length) * 10) / 10,
        }));
        setFamilyData(familyList);
      } else {
        setFamilyData([]);
      }
    } catch (error) {
      console.error('Dashboard load error:', error);
    }
  }, [owners, showToast]);

  useEffect(() => {
    loadDashboardData(true);
    const handleInterestProjectionUpdate = (event) => {
      const snapshot = event?.detail || DB.getObj('interest_projection_latest', null);
      if (snapshot) {
        setInterestProjection(snapshot);
      }
    };
    window.addEventListener('mycfo:interest-projection-updated', handleInterestProjectionUpdate);
    return () => {
      window.removeEventListener('mycfo:interest-projection-updated', handleInterestProjectionUpdate);
    };
  }, [loadDashboardData]);

  const formatIndianCurrency = (value, compact = false, forceDecimals = null) => {
    const n = Number(value) || 0;
    const absNum = Math.abs(n);
    const prefix = n < 0 ? '-' : '';
    if (compact) {
      if (absNum >= 1e7) {
        const dec = forceDecimals !== null ? forceDecimals : 2;
        return `${prefix}₹${(absNum / 1e7).toFixed(dec)} Cr`;
      }
      if (absNum >= 1e5) {
        const dec = forceDecimals !== null ? forceDecimals : (absNum % 1e5 === 0 ? 0 : 1);
        return `${prefix}₹${(absNum / 1e5).toFixed(dec)} L`;
      }
      return `${prefix}₹${absNum.toLocaleString("en-IN")}`;
    }
    return `${prefix}₹${absNum.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  };

  const getTaxEfficiency = (member) => {
    const taxEfficient = Number(member.retirals || 0) + Number(member.insurance || 0);
    const total = Number(member.totalAssets || 0);
    if (total === 0) return { label: 'Low', color: 'loss-indicator' };
    const ratio = taxEfficient / total;
    if (ratio > 0.15) {
      return { label: 'Highly Efficient', color: 'growth-indicator' };
    } else if (ratio > 0.05) {
      return { label: 'Moderate', color: 'secondary' };
    } else {
      return { label: 'Low', color: 'loss-indicator' };
    }
  };

  const primaryOwner = owners.find(o => o.is_primary) || owners[0];
  const ownerFirstName = primaryOwner ? primaryOwner.name.split(' ')[0] : 'Guest';

  // Loans calculations
  const displayTotalLoans = data.totalLiabilities || 0;
  const loansList = DB.get('loans') || [];
  const homeLoanAmt = loansList.filter(l => l.loanType?.toLowerCase().includes('home') || l.loanType?.toLowerCase().includes('property') || l.loanType?.toLowerCase().includes('mortgage')).reduce((sum, l) => sum + Number(l.outstanding || 0), 0);
  const creditCardAmt = loansList.filter(l => l.loanType?.toLowerCase().includes('card') || l.loanType?.toLowerCase().includes('credit')).reduce((sum, l) => sum + Number(l.outstanding || 0), 0);
  const personalLoanAmt = loansList.filter(l => 
    !l.loanType?.toLowerCase().includes('home') && !l.loanType?.toLowerCase().includes('property') && !l.loanType?.toLowerCase().includes('mortgage') &&
    !l.loanType?.toLowerCase().includes('card') && !l.loanType?.toLowerCase().includes('credit')
  ).reduce((sum, l) => sum + Number(l.outstanding || 0), 0);
  const totalLoansCalculated = homeLoanAmt + creditCardAmt + personalLoanAmt;

  const displayHomeLoan = totalLoansCalculated > 0 ? homeLoanAmt : displayTotalLoans;
  const displayPersonalLoan = totalLoansCalculated > 0 ? personalLoanAmt : 0;
  const displayCreditCard = totalLoansCalculated > 0 ? creditCardAmt : 0;

  const homeLoanPct = displayTotalLoans > 0 ? Math.round((displayHomeLoan / displayTotalLoans) * 100) : 0;
  const personalLoanPct = displayTotalLoans > 0 ? Math.round((displayPersonalLoan / displayTotalLoans) * 100) : 0;
  const creditCardPct = displayTotalLoans > 0 ? Math.round((displayCreditCard / displayTotalLoans) * 100) : 0;

  const homeDash = (homeLoanPct / 100) * 251.3;
  const personalDash = (personalLoanPct / 100) * 251.3;
  const creditCardDash = (creditCardPct / 100) * 251.3;

  // Insurance calculations
  const insuranceList = DB.get('insurance') || [];
  const lifeCover = insuranceList.filter(ins => ins.insuranceType?.toLowerCase().includes('life') || ins.insuranceType?.toLowerCase().includes('term') || ins.insuranceType?.toLowerCase().includes('endowment') || ins.insuranceType?.toLowerCase().includes('ulip')).reduce((sum, ins) => sum + Number(ins.sumAssured || 0), 0);
  const healthCover = insuranceList.filter(ins => ins.insuranceType?.toLowerCase().includes('health')).reduce((sum, ins) => sum + Number(ins.sumAssured || 0), 0);
  const criticalCover = insuranceList.filter(ins => ins.insuranceType?.toLowerCase().includes('critical') || ins.insuranceType?.toLowerCase().includes('illness')).reduce((sum, ins) => sum + Number(ins.sumAssured || 0), 0);
  const accidentCover = insuranceList.filter(ins => ins.insuranceType?.toLowerCase().includes('accident') || ins.insuranceType?.toLowerCase().includes('motor') || ins.insuranceType?.toLowerCase().includes('travel')).reduce((sum, ins) => sum + Number(ins.sumAssured || 0), 0);
  
  const lifeAdequacy = displayTotalLoans > 0 ? Math.min(1.0, lifeCover / displayTotalLoans) : (lifeCover > 0 ? 1.0 : 0.0);
  const healthAdequacy = Math.min(1.0, healthCover / 1500000);
  const criticalAdequacy = Math.min(1.0, criticalCover / 1000000);
  const accidentAdequacy = Math.min(1.0, accidentCover / 1000000);
  
  const hasAnyInsurance = insuranceList.length > 0;
  const insuranceScore = hasAnyInsurance 
    ? Math.round((lifeAdequacy * 0.4 + healthAdequacy * 0.3 + criticalAdequacy * 0.15 + accidentAdequacy * 0.15) * 100)
    : 0;
  
  let insuranceAdequacyLabel = "Inadequate";
  let insuranceScoreText = "Under Insured";
  let insuranceColor = "loss-indicator";
  if (insuranceScore >= 80) {
    insuranceAdequacyLabel = "Adequate";
    insuranceScoreText = "Good Coverage";
    insuranceColor = "growth-indicator";
  } else if (insuranceScore >= 50) {
    insuranceAdequacyLabel = "Needs Review";
    insuranceScoreText = "Average Coverage";
    insuranceColor = "secondary";
  }

  // Retirement calculations
  const retirementData = useMemo(() => {
    const retiralsList = DB.get("retirals") || [];
    const retiralsSum = retiralsList.reduce((sum, item) => sum + Number(item.currentAmount || 0), 0);
    
    const cfg = DB.getObj("retirement_cfg", {
      currentAge: 35,
      retireAge: 60,
      lifeExp: 95,
      monthlyExpenses: 50000,
      monthlyIncome: 150000,
      expectedReturn: 10,
      inflation: 6,
      postRetirementSpendingPct: 80
    });
    
    const goals = DB.getObj("retirement_goals", []);
    
    const currentAge = Number(cfg.currentAge) || 35;
    const retireAge = Number(cfg.retireAge) || 60;
    const lifeExp = Number(cfg.lifeExp) || 95;
    const r = (Number(cfg.expectedReturn) || 10) / 100;
    const inf = (Number(cfg.inflation) || 6) / 100;
    const monthlyExpenses = Number(cfg.monthlyExpenses) || 50000;
    const monthlyIncome = Number(cfg.monthlyIncome) || 150000;
    const postRetirePct = (Number(cfg.postRetirementSpendingPct) || 80) / 100;
    
    let simulatedCorpus = retiralsSum;
    if (simulatedCorpus === 0) {
      simulatedCorpus = data.savings + data.fd + data.stocks + data.mf + data.bonds + data.commodities + data.pms;
    }
    
    const trajectory = [];
    let currentCorpus = simulatedCorpus;
    for (let age = currentAge; age <= lifeExp; age++) {
      trajectory.push({ age, corpus: Math.max(0, currentCorpus) });
      
      const yearOffset = age - currentAge;
      const targetYear = new Date().getFullYear() + yearOffset;
      const yearGoals = goals.filter(g => Number(g.year) === targetYear);
      const goalsCost = yearGoals.reduce((sum, g) => sum + Number(g.amount || 0), 0);
      
      if (age < retireAge) {
        const annualSavings = (monthlyIncome - monthlyExpenses) * 12;
        currentCorpus = currentCorpus * (1 + r) + annualSavings - goalsCost;
      } else {
        const inflationMultiplier = Math.pow(1 + inf, age - retireAge);
        const annualWithdrawal = monthlyExpenses * postRetirePct * 12 * inflationMultiplier;
        currentCorpus = currentCorpus * (1 + r) - annualWithdrawal - goalsCost;
      }
    }
    
    const corpusAtAge95 = trajectory.find(t => t.age === 95)?.corpus || trajectory[trajectory.length - 1]?.corpus || 0;
    
    const N = Math.max(1, lifeExp - retireAge);
    const realRate = Math.abs(r - inf) < 0.0001 ? 0.0001 : (1 + r) / (1 + inf) - 1;
    const annualExpensesFuture = monthlyExpenses * postRetirePct * 12 * Math.pow(1 + inf, Math.max(0, retireAge - currentAge));
    const requiredCorpusFuture = annualExpensesFuture * ((1 - Math.pow(1 + realRate, -N)) / realRate);
    const corpusAtRetireAge = trajectory.find(t => t.age === retireAge)?.corpus || 0;
    const fundingRatio = requiredCorpusFuture > 0 ? corpusAtRetireAge / requiredCorpusFuture : 1.0;
    const readinessPercentage = Math.min(99, Math.max(25, Math.round(Math.min(1.05, fundingRatio) * 94)));
    
    return {
      corpusAtAge95,
      monthlyIncome,
      expectedMonthlyExpenseAtRetirement: monthlyExpenses * postRetirePct,
      retireAge,
      lifeExp,
      readinessPercentage
    };
  }, [data, interestProjection]);

  const onTrack = retirementData.readinessPercentage >= 75;

  // User age calculation for Industry Standard Asset Allocation
  const userAge = (primaryOwner && Number(primaryOwner.age)) || 
    (owners && owners.length ? Math.round(owners.reduce((s, o) => s + (Number(o.age) || 35), 0) / owners.length) : 35);

  // Asset allocation calculations
  const totalAllocated = data.totalAssets || 0;
  const equityVal = data.stocks + data.mf;
  const debtVal = data.savings + data.fd + data.retirals + data.bonds;
  const goldVal = data.commodities;
  const reVal = data.property;
  const othersVal = data.pms;

  const equityPct = totalAllocated > 0 ? Math.round((equityVal / totalAllocated) * 100) : 0;
  const debtPct = totalAllocated > 0 ? Math.round((debtVal / totalAllocated) * 100) : 0;
  const goldPct = totalAllocated > 0 ? Math.round((goldVal / totalAllocated) * 100) : 0;
  const rePct = totalAllocated > 0 ? Math.round((reVal / totalAllocated) * 100) : 0;
  const othersPct = totalAllocated > 0 ? Math.round((othersVal / totalAllocated) * 100) : 0;

  // Industry Standard Benchmark Formulas (Rule of 110: Target Equity % = 110 - User Age)
  const targetEquityPct = Math.max(20, Math.min(80, 110 - userAge));
  const targetDebtPct = Math.max(15, Math.min(65, userAge - 10));
  const remainingPct = Math.max(0, 100 - (targetEquityPct + targetDebtPct));
  const targetGoldPct = Math.round(remainingPct * 0.35);
  const targetRePct = Math.round(remainingPct * 0.40);
  const targetOthersPct = Math.max(0, 100 - (targetEquityPct + targetDebtPct + targetGoldPct + targetRePct));

  const equityDiff = equityPct - targetEquityPct;
  const debtDiff = debtPct - targetDebtPct;
  const isBalanced = Math.abs(equityDiff) <= 8 && Math.abs(debtDiff) <= 8;

  const equityDash = (equityPct / 100) * 251.3;
  const debtDash = (debtPct / 100) * 251.3;
  const goldDash = (goldPct / 100) * 251.3;
  const reDash = (rePct / 100) * 251.3;
  const othersDash = (othersPct / 100) * 251.3;

  // Recommendations data
  const equityGap = (0.50 * totalAllocated) - equityVal;
  const equityGain = equityGap * 0.8;
  const underinsuredGap = 1500000 - healthCover;
  const interestSavings = personalLoanAmt * 0.02;
  const taxSavings = totalAllocated * 0.001;

  const lowEfficiencyMembers = familyAssetRows.filter(m => getTaxEfficiency(m).label === "Low");

  const scrollToRecommendations = () => {
    document.getElementById('recommended-actions')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Sparkline calculations
  const trendSnapshots = useMemo(() => {
    const snaps = data.snapshots || [];
    if (snaps.length > 0) {
      return snaps.map(s => ({
        value: Number(s.totals?.netWorth || s.value || 0),
        label: s.snapshotDate || ''
      }));
    }
    const nw = data.netWorth || 48150000;
    return [
      { value: nw * 0.9, label: 'Jan' },
      { value: nw * 0.92, label: 'Feb' },
      { value: nw * 0.91, label: 'Mar' },
      { value: nw * 0.95, label: 'Apr' },
      { value: nw * 0.98, label: 'May' },
      { value: nw, label: 'Jun' }
    ];
  }, [data.snapshots, data.netWorth]);

  const sparklinePoints = useMemo(() => {
    const values = trendSnapshots.map(pt => pt.value);
    if (!values.length) return [];
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = Math.max(max - min, 1);
    const padding = 8;
    const width = 400;
    const height = 100;
    const usableWidth = width - padding * 2;
    const usableHeight = height - padding * 2;
    return values.map((value, index) => {
      const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
      const y = padding + (1 - ((value - min) / range)) * usableHeight;
      return { x, y };
    });
  }, [trendSnapshots]);

  const lastPoint = sparklinePoints[sparklinePoints.length - 1] || { x: 400, y: 10 };
  const sparklineData = useMemo(() => buildPath(trendSnapshots.map((point) => point.value), 400, 100, 8), [trendSnapshots]);

  const greeting = (() => {
    const hours = new Date().getHours();
    if (hours < 12) return 'Good Morning';
    if (hours < 17) return 'Good Afternoon';
    return 'Good Evening';
  })();

  const formatLastUpdated = (date) => {
    if (!date) return 'Today, 9:30 AM';
    const hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `Today, ${displayHours}:${minutes}:${seconds} ${ampm}`;
  };

  return (
    <div className="w-full pb-20 space-y-8">
      {/* Welcome Header */}
      <header className="flex justify-between items-end mb-8">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">{greeting}, {ownerFirstName}! 👋</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">Here's your financial overview and recommended actions for today.</p>
        </div>
        <div className="flex items-center gap-2 text-on-surface-variant font-label-sm">
          <span className="material-symbols-outlined text-sm">update</span>
          Last updated: {formatLastUpdated(lastUpdated)}
          <button onClick={() => { loadDashboardData(); }} className="ml-4 flex items-center gap-1 text-primary font-bold hover:underline">
            <span className="material-symbols-outlined text-sm">refresh</span> Refresh
          </button>
        </div>
      </header>

      {/* Top Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 1. Net Worth */}
        <section className="glass-card p-6 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden">
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-on-surface-variant uppercase">1. Family Net Worth</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Total net worth across all family members">info</span>
            </div>
            <span className="bg-surface-container px-3 py-1 rounded-full text-[12px] font-bold text-primary">{formatIndianCurrency(data.netWorth, true)}</span>
          </div>
          <div className="mt-2">
            <h2 className="font-display-lg text-display-lg text-primary tracking-tighter">{formatIndianCurrency(data.netWorth, true)}</h2>
          </div>
          {/* Sparkline */}
          <div className="h-24 w-full mt-6 relative">
            <svg className="w-full h-full" viewBox="0 0 400 100">
              <path d={sparklineData.line} fill="none" stroke="#1b6b51" strokeLinecap="round" strokeWidth="3"></path>
              {sparklinePoints.length > 0 && (
                <circle cx={lastPoint.x} cy={lastPoint.y} fill="#1b6b51" r="4"></circle>
              )}
            </svg>
          </div>
          <div className="grid grid-cols-2 mt-6 pt-4 border-t border-outline-variant">
            <div>
              <div className="text-[10px] text-growth-indicator font-bold uppercase tracking-wider mb-1">Assets</div>
              <div className="font-numeric-data text-numeric-data">{formatIndianCurrency(data.totalAssets, true)}</div>
            </div>
            <div className="pl-4 border-l border-outline-variant">
              <div className="text-[10px] text-loss-indicator font-bold uppercase tracking-wider mb-1">Liabilities</div>
              <div className="font-numeric-data text-numeric-data text-loss-indicator">{formatIndianCurrency(data.totalLiabilities, true)}</div>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button onClick={() => {
              if (onNavigateToTab) {
                onNavigateToTab('assets');
              } else {
                onNavigateToSection('savings');
              }
            }} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
              View Details <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* 2. Net Worth by Family */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-6">
              <span className="font-label-sm text-on-surface-variant uppercase">2. Net Worth by Family</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Individual net worth contributions and tax status">info</span>
            </div>
            <div className="flex-grow space-y-4">
              <div className="flex justify-between items-center text-[11px] text-on-surface-variant font-bold uppercase tracking-wider border-b border-outline-variant pb-2">
                <span>Member</span>
                <div className="flex gap-12">
                  <span className="w-24 text-right">Net Worth</span>
                  <span className="w-28 text-right">Tax Efficiency</span>
                </div>
              </div>
              <div className="h-40 overflow-y-auto custom-scroll pr-2 space-y-3">
                <div className="space-y-4">
                  {familyAssetRows.map((member) => {
                    const efficiency = getTaxEfficiency(member);
                    const isMe = member.name.toLowerCase().includes(ownerFirstName.toLowerCase()) || member.isPrimary;
                    return (
                      <div key={member.name} className="flex justify-between items-center text-label-md py-1">
                        <span className={`font-bold ${isMe ? 'text-primary' : 'text-on-surface'}`}>
                          {member.name} {isMe && <span className="font-normal text-on-surface-variant">(You)</span>}
                        </span>
                        <div className="flex gap-8 items-center">
                          <span className="font-numeric-data text-right w-24">{formatIndianCurrency(member.netWorth, true)}</span>
                          <span className="w-28 flex items-center justify-end">
                            <span className={`px-2 py-0.5 rounded-full bg-${efficiency.color}/10 text-${efficiency.color} text-[10px] font-bold border border-${efficiency.color}/20`}>
                              {efficiency.label}
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          {lowEfficiencyMembers.length > 0 && (
            <div className="mt-6 bg-surface-container-low p-4 rounded-xl border border-outline-variant/30 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-secondary-fixed/30 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-secondary">lightbulb</span>
              </div>
              <div className="text-[11px] leading-tight">
                <span className="font-bold block text-primary mb-0.5">Improve Tax Efficiency</span>
                <span className="text-on-surface-variant">
                  Reallocate assets to increase {lowEfficiencyMembers.map(m => m.name.split(' ')[0]).join(' and ')}'s net worth.
                </span>
              </div>
              <button onClick={scrollToRecommendations} className="ml-auto text-[10px] bg-primary text-white px-3 py-1.5 rounded-lg font-bold hover:bg-primary-container transition-all shadow-sm shrink-0">
                View
              </button>
            </div>
          )}
        </section>

        {/* 3. Liabilities Overview */}
        <section className="glass-card p-6 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <span className="font-label-sm text-on-surface-variant uppercase">3. Liabilities Overview</span>
            <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Outstanding loans and debts breakdown">info</span>
          </div>
          <div className="flex gap-6 items-center">
            <div className="relative w-36 h-36 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {/* Background circle */}
                <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="12"></circle>
                {displayTotalLoans > 0 && (
                  <>
                    {/* Home Loan */}
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#ba1a1a" strokeDasharray={`${homeDash} 251.3`} strokeWidth="12"></circle>
                    {/* Personal Loan */}
                    {personalDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#725c00" strokeDasharray={`${personalDash} 251.3` } strokeDashoffset={-homeDash} strokeWidth="12"></circle>
                    )}
                    {/* Credit Card */}
                    {creditCardDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${creditCardDash} 251.3` } strokeDashoffset={-(homeDash + personalDash)} strokeWidth="12"></circle>
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-bold text-sm text-center px-1 truncate max-w-full">{formatIndianCurrency(displayTotalLoans, true)}</span>
                <span className="text-[10px] text-on-surface-variant font-bold uppercase">Total</span>
              </div>
            </div>
            <div className="flex-grow space-y-4 min-w-0">
              <div>
                <div className="font-numeric-data text-numeric-data truncate">{formatIndianCurrency(displayTotalLoans, true)}</div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-3 h-3 rounded-sm bg-loss-indicator shrink-0"></div>
                    <span className="text-[11px] font-bold">Home Loan</span>
                  </div>
                  <span className="text-[11px] text-right truncate">{formatIndianCurrency(displayHomeLoan, true)} <span className="text-on-surface-variant">({homeLoanPct}%)</span></span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-3 h-3 rounded-sm bg-secondary shrink-0"></div>
                    <span className="text-[11px] font-bold">Personal Loan</span>
                  </div>
                  <span className="text-[11px] text-right truncate">{formatIndianCurrency(displayPersonalLoan, true)} <span className="text-on-surface-variant">({personalLoanPct}%)</span></span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-3 h-3 rounded-sm bg-growth-indicator shrink-0"></div>
                    <span className="text-[11px] font-bold">Credit Card</span>
                  </div>
                  <span className="text-[11px] text-right truncate">{formatIndianCurrency(displayCreditCard, true)} <span className="text-on-surface-variant">({creditCardPct}%)</span></span>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-10 flex justify-end">
            <button onClick={() => onNavigateToSection('loans')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
              View Liabilities <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>
      </div>

      {/* Middle Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 4. Insurance Coverage */}
        <section className="glass-card p-6 rounded-xl shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-on-surface-variant uppercase">4. Insurance Coverage</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Health and Life policy sufficiency metrics">info</span>
            </div>
            <span className={`bg-${insuranceColor}/10 text-${insuranceColor} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider`}>
              {insuranceAdequacyLabel}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-6 items-center">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary text-xl">verified_user</span>
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Life Cover</div>
                    <div className="font-bold text-label-md">{formatIndianCurrency(lifeCover, true)}</div>
                  </div>
                </div>
                {lifeCover > 0 ? (
                  <span className="material-symbols-outlined text-growth-indicator text-sm">check_circle</span>
                ) : (
                  <span className="material-symbols-outlined text-loss-indicator text-sm">cancel</span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-loss-indicator text-xl">favorite</span>
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Health Cover</div>
                    <div className="font-bold text-label-md">
                      {formatIndianCurrency(healthCover, true)}
                      {healthCover < 1500000 && healthCover > 0 && (
                        <span className="text-[9px] bg-secondary-fixed text-on-secondary-container px-1 rounded ml-1">Needs Increase</span>
                      )}
                    </div>
                  </div>
                </div>
                {healthCover >= 1500000 ? (
                  <span className="material-symbols-outlined text-growth-indicator text-sm">check_circle</span>
                ) : (
                  <span className="material-symbols-outlined text-secondary text-sm">warning</span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary text-xl">medical_services</span>
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Critical Illness</div>
                    <div className="font-bold text-label-md">{formatIndianCurrency(criticalCover, true)}</div>
                  </div>
                </div>
                {criticalCover >= 1000000 ? (
                  <span className="material-symbols-outlined text-growth-indicator text-sm">check_circle</span>
                ) : (
                  <span className="material-symbols-outlined text-secondary text-sm">warning</span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary text-xl">emergency</span>
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Personal Accident</div>
                    <div className="font-bold text-label-md">{formatIndianCurrency(accidentCover, true)}</div>
                  </div>
                </div>
                {accidentCover >= 1000000 ? (
                  <span className="material-symbols-outlined text-growth-indicator text-sm">check_circle</span>
                ) : (
                  <span className="material-symbols-outlined text-secondary text-sm">warning</span>
                )}
              </div>
            </div>
            <div className="flex flex-col items-center">
              <div className="relative w-28 h-28">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="10"></circle>
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${(insuranceScore / 100) * 251.3} 251.3`} strokeWidth="10"></circle>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-primary">{insuranceScore}</span>
                  <span className="text-[10px] text-on-surface-variant font-bold uppercase">/100</span>
                </div>
              </div>
              <div className="mt-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Insurance Score</div>
                <div className={`text-${insuranceColor} font-bold text-label-md`}>{insuranceScoreText}</div>
              </div>
            </div>
          </div>
          <div className="mt-6 flex justify-center">
            <button onClick={() => onNavigateToSection('insurance')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
              Review Insurance <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* 5. Retirement Overview */}
        <section className="glass-card p-6 rounded-xl shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-on-surface-variant uppercase">5. Retirement Overview</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Retirement readiness index and target corpus status">info</span>
            </div>
            <span className={`bg-&{onTrack ? 'growth-indicator' : 'loss-indicator'}/10 text-&{onTrack ? 'growth-indicator' : 'loss-indicator'} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider`}>
              {onTrack ? "On Track" : "Needs Review"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-8 h-full">
            <div className="space-y-6">
              <div>
                <div className="text-[10px] text-on-surface-variant font-bold uppercase mb-1">Corpus at Age 95</div>
                <div className="font-display-lg text-[28px] text-primary">{formatIndianCurrency(retirementData.corpusAtAge95, true, 1)}</div>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-[10px] text-on-surface-variant font-bold uppercase">Monthly Income (Today)</div>
                  <div className="font-bold text-label-md">{formatIndianCurrency(retirementData.monthlyIncome, true, 1)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-on-surface-variant font-bold uppercase">Monthly Expense (At Ret.)</div>
                  <div className="font-bold text-label-md">{formatIndianCurrency(retirementData.expectedMonthlyExpenseAtRetirement, true, 1)}</div>
                </div>
              </div>
              <div className="flex gap-4 pt-2">
                <div>
                  <div className="text-[9px] text-on-surface-variant font-bold uppercase">Ret. Age</div>
                  <div className="font-bold text-primary">{retirementData.retireAge}</div>
                </div>
                <div>
                  <div className="text-[9px] text-on-surface-variant font-bold uppercase">Life Exp.</div>
                  <div className="font-bold text-primary">{retirementData.lifeExp}</div>
                </div>
              </div>
            </div>
            <div className="flex flex-col items-center">
              <div className="relative w-32 h-32">
                <svg className="w-full h-full transform rotate-120" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeDasharray="200 251.3" strokeLinecap="round" strokeWidth="8"></circle>
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${(retirementData.readinessPercentage / 100) * 200} 251.3`} strokeLinecap="round" strokeWidth="8"></circle>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-primary">{retirementData.readinessPercentage}%</span>
                  <span className="text-[9px] text-on-surface-variant font-bold uppercase">Ready</span>
                </div>
              </div>
              <div className={`mt-4 bg-${onTrack ? 'growth-indicator' : 'loss-indicator'}/5 p-3 rounded-lg border border-${onTrack ? 'growth-indicator' : 'loss-indicator'}/20 w-full`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`material-symbols-outlined text-${onTrack ? 'growth-indicator' : 'loss-indicator'} text-sm`}>
                    {onTrack ? 'verified' : 'warning'}
                  </span>
                  <span className={`text-[10px] font-bold text-${onTrack ? 'growth-indicator' : 'loss-indicator'}`}>
                    {onTrack ? 'You are on track!' : 'Review recommended!'}
                  </span>
                </div>
                <p className="text-[9px] leading-tight text-on-surface-variant">
                  {onTrack 
                    ? `You can comfortably retire at age ${retirementData.retireAge} with your current trajectory.`
                    : `Your projected corpus may run short; consider increasing your savings rate.`}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-center">
            <button onClick={() => onNavigateToSection('retirement')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
              View Retirement Plan <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* 6. Asset Allocation */}
        <section className="glass-card p-6 rounded-xl shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-on-surface-variant uppercase">6. Asset Allocation</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title={`Industry Benchmark for Age ${userAge}: Rule of 110 (Target Equity = 110 - Age)`}>info</span>
            </div>
            <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isBalanced ? "bg-[#e1f0da] text-[#1b6b51]" : "bg-amber-100 text-amber-800"
            }`}>
              {isBalanced ? `Optimal (Age ${userAge})` : equityDiff > 8 ? "Over-Equity" : equityDiff < -8 ? "Under-Equity" : "Needs Rebalance"}
            </span>
          </div>
          <div className="flex gap-4 items-center">
            <div className="relative w-36 h-36 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {totalAllocated > 0 ? (
                  <>
                    {/* Equity */}
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#004532" strokeDasharray={`${equityDash} 251.3`} strokeWidth="12"></circle>
                    {/* Debt */}
                    {debtDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#78b299" strokeDasharray={`${debtDash} 251.3`} strokeDashoffset={-equityDash} strokeWidth="12"></circle>
                    )}
                    {/* Gold */}
                    {goldDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e2c466" strokeDasharray={`${goldDash} 251.3`} strokeDashoffset={-(equityDash + debtDash)} strokeWidth="12"></circle>
                    )}
                    {/* Real Estate */}
                    {reDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${reDash} 251.3`} strokeDashoffset={-(equityDash + debtDash + goldDash)} strokeWidth="12"></circle>
                    )}
                    {/* Others */}
                    {othersDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#bec9c2" strokeDasharray={`${othersDash} 251.3`} strokeDashoffset={-(equityDash + debtDash + goldDash + reDash)} strokeWidth="12"></circle>
                    )}
                  </>
                ) : (
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="12"></circle>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-bold text-center px-1 truncate max-w-full">{formatIndianCurrency(totalAllocated, true)}</span>
              </div>
            </div>
            <div className="flex-grow space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#004532] shrink-0"></div>
                  <span className="text-[10px] font-bold">Equity</span>
                </div>
                <span className="text-[10px] text-right truncate">{equityPct}% <span className="text-on-surface-variant">({formatIndianCurrency(equityVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#78b299] shrink-0"></div>
                  <span className="text-[10px] font-bold">Debt</span>
                </div>
                <span className="text-[10px] text-right truncate">{debtPct}% <span className="text-on-surface-variant">({formatIndianCurrency(debtVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#e2c466] shrink-0"></div>
                  <span className="text-[10px] font-bold">Gold</span>
                </div>
                <span className="text-[10px] text-right truncate">{goldPct}% <span className="text-on-surface-variant">({formatIndianCurrency(goldVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#1b6b51] shrink-0"></div>
                  <span className="text-[10px] font-bold">Real Estate</span>
                </div>
                <span className="text-[10px] text-right truncate">{rePct}% <span className="text-on-surface-variant">({formatIndianCurrency(reVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#bec9c2] shrink-0"></div>
                  <span className="text-[10px] font-bold">Others</span>
                </div>
                <span className="text-[10px] text-right truncate">{othersPct}% <span className="text-on-surface-variant">({formatIndianCurrency(othersVal, true)})</span></span>
              </div>
            </div>
          </div>

          {/* Dynamic Industry Standard Comparison vs Profile User Age */}
          <div className="mt-6 pt-4 border-t border-outline-variant">
            <div className="flex justify-between items-center mb-2">
              <div className="text-[9px] font-bold uppercase text-on-surface-variant">vs Industry Standard (Rule of 110)</div>
              <span className="text-[9px] font-extrabold text-[#002d1f] bg-[#f1f4f0] px-2 py-0.5 rounded">User Age: {userAge} Yrs</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              <div className="bg-surface-container-low p-1.5 rounded border border-outline-variant/30">
                <div className="text-[9px] font-extrabold text-[#002d1f]">Equity</div>
                <div className="text-[10px] font-black text-[#1b6b51]">{targetEquityPct}%</div>
                <div className="text-[8px] text-on-surface-variant">Act: {equityPct}%</div>
              </div>
              <div className="bg-surface-container-low p-1.5 rounded border border-outline-variant/30">
                <div className="text-[9px] font-extrabold text-[#002d1f]">Debt</div>
                <div className="text-[10px] font-black text-[#1b6b51]">{targetDebtPct}%</div>
                <div className="text-[8px] text-on-surface-variant">Act: {debtPct}%</div>
              </div>
              <div className="bg-surface-container-low p-1.5 rounded border border-outline-variant/30">
                <div className="text-[9px] font-extrabold text-[#002d1f]">Gold</div>
                <div className="text-[10px] font-black text-[#1b6b51]">{targetGoldPct}%</div>
                <div className="text-[8px] text-on-surface-variant">Act: {goldPct}%</div>
              </div>
              <div className="bg-surface-container-low p-1.5 rounded border border-outline-variant/30">
                <div className="text-[9px] font-extrabold text-[#002d1f]">Real Estate</div>
                <div className="text-[10px] font-black text-[#1b6b51]">{targetRePct}%</div>
                <div className="text-[8px] text-on-surface-variant">Act: {rePct}%</div>
              </div>
              <div className="bg-surface-container-low p-1.5 rounded border border-outline-variant/30">
                <div className="text-[9px] font-extrabold text-[#002d1f]">Others</div>
                <div className="text-[10px] font-black text-[#1b6b51]">{targetOthersPct}%</div>
                <div className="text-[8px] text-on-surface-variant">Act: {othersPct}%</div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-center">
            <button onClick={() => onNavigateToSection('stocks')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none">
              Improve Allocation <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>
      </div>

      {/* Recommended Actions Section */}
      <section id="recommended-actions" className="mt-12 bg-surface-container-low rounded-2xl p-8 border border-outline-variant">
        <div className="flex items-center gap-2 mb-8">
          <span className="material-symbols-outlined text-secondary font-variation-settings: 'FILL' 1;">star</span>
          <h2 className="font-headline-md text-headline-md text-primary">Top Recommended Actions for You</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Action 1 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/70 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-growth-indicator/10 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-growth-indicator">trending_up</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Increase Equity Allocation</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {equityGap > 0 
                  ? `Add ${formatIndianCurrency(equityGap, true)} more to equity mutual funds for better long-term growth.`
                  : `Maintain your healthy equity allocation to ensure consistent long-term growth.`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-growth-indicator">Potential gain:</span>
                <div className="text-label-md font-bold text-growth-indicator">
                  {equityGain > 0 ? `+${formatIndianCurrency(equityGain, true)}` : 'N/A'} <span className="text-on-surface-variant font-normal">at age 95</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('stocks')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-growth-indicator transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 2 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/70 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-secondary-fixed/30 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-secondary">health_and_safety</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Improve Health Coverage</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {healthCover < 1500000 
                  ? `Increase health cover to at least ₹15 Lakhs. You are currently under-insured.`
                  : `Your health cover is adequate. Maintain regular renewals.`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-loss-indicator">
                  {healthCover < 1500000 ? 'Gap identified:' : 'Current Coverage:'}
                </span>
                <div className="text-label-md font-bold text-loss-indicator">
                  {healthCover < 1500000 
                    ? `${formatIndianCurrency(underinsuredGap, true)}`
                    : `${formatIndianCurrency(healthCover, true)}`}
                  <span className="text-on-surface-variant font-normal"> {healthCover < 1500000 ? 'in coverage' : 'total'}</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('insurance')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-primary transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 3 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/70 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-primary-fixed-dim/30 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-primary">percent</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Reduce Interest Outgo</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {personalLoanAmt > 0 
                  ? `Optimize your high-interest personal loans. Balance transfer is recommended.`
                  : `No high-interest personal loans detected. Great debt management!`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-growth-indicator">
                  {personalLoanAmt > 0 ? 'Annual savings:' : 'Interest Outgo:'}
                </span>
                <div className="text-label-md font-bold text-growth-indicator">
                  {personalLoanAmt > 0 
                    ? `${formatIndianCurrency(interestSavings, true)}`
                    : `₹0`}
                  <span className="text-on-surface-variant font-normal"> yearly</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('loans')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-primary transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 4 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/70 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-on-tertiary-fixed-variant/10 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-tertiary-container">group</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Improve Tax Efficiency</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {lowEfficiencyMembers.length > 0 
                  ? `Re-allocate assets to ${lowEfficiencyMembers.map(m => m.name.split(' ')[0]).join(' & ')} to lower taxable income.`
                  : `Your family asset distribution is optimized for tax efficiency.`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-growth-indicator">Tax Savings:</span>
                <div className="text-label-md font-bold text-growth-indicator">
                  {formatIndianCurrency(taxSavings, true)} <span className="text-on-surface-variant font-normal">in taxes</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('profile')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-primary transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>
        </div>
        <div className="mt-8 flex justify-center">
          <button onClick={scrollToRecommendations} className="px-8 py-3 bg-primary text-white rounded-full font-bold text-label-md flex items-center gap-3 hover:bg-primary-container transition-all hover:shadow-lg">
            View All Recommendations (4)
            <span className="material-symbols-outlined text-sm">open_in_new</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
