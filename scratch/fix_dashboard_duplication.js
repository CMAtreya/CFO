const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'components', 'Dashboard.jsx');
let content = fs.readFileSync(filePath, 'utf8');

const marker = '}, [loadDashboardData]);';
const index = content.indexOf(marker);

if (index === -1) {
  console.error("Marker not found!");
  process.exit(1);
}

const before = content.substring(0, index + marker.length);

const returnMarker = '  return (\n    <div className="max-w-[1200px] mx-auto pb-20 space-y-8">';
const returnIndex = content.lastIndexOf(returnMarker);

if (returnIndex === -1) {
  console.error("Return marker not found!");
  process.exit(1);
}

const returnContent = content.substring(returnIndex);

const middleBlock = `

  const formatIndianCurrency = (value, compact = false, forceDecimals = null) => {
    const n = Number(value) || 0;
    const absNum = Math.abs(n);
    const prefix = n < 0 ? '-' : '';
    if (compact) {
      if (absNum >= 1e7) {
        const dec = forceDecimals !== null ? forceDecimals : 2;
        return \`\${prefix}₹\${(absNum / 1e7).toFixed(dec)} Cr\`;
      }
      if (absNum >= 1e5) {
        const dec = forceDecimals !== null ? forceDecimals : (absNum % 1e5 === 0 ? 0 : 1);
        return \`\${prefix}₹\${(absNum / 1e5).toFixed(dec)} L\`;
      }
      return \`\${prefix}₹\${absNum.toLocaleString("en-IN")}\`;
    }
    return \`\${prefix}₹\${absNum.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}\`;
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

  const equityDash = (equityPct / 100) * 251.3;
  const debtDash = (debtPct / 100) * 251.3;
  const goldDash = (goldPct / 100) * 251.3;
  const reDash = (rePct / 100) * 251.3;
  const othersDash = (othersPct / 100) * 251.3;

  const isBalanced = (equityPct >= 40 && equityPct <= 60) && (debtPct >= 20 && debtPct <= 40);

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

`;

const result = before + middleBlock + returnContent;
fs.writeFileSync(filePath, result, 'utf8');
console.log("Dashboard.jsx duplication resolved and cleaned successfully!");
