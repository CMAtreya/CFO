const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'components', 'Dashboard.jsx');
let content = fs.readFileSync(filePath, 'utf8');

const marker = 'const sparklineData = useMemo(() => buildPath(trendSnapshots.map((point) => point.value), 400, 100, 8), [trendSnapshots]);';
const index = content.indexOf(marker);

if (index === -1) {
  console.error("Marker not found!");
  process.exit(1);
}

const before = content.substring(0, index + marker.length);

const newReturn = `

  return (
    <div className="max-w-[1200px] mx-auto pb-20 space-y-8">
      {/* Welcome Header */}
      <header className="flex justify-between items-end mb-8">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">Good Morning, {ownerFirstName}! 👋</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">Here's your financial overview and recommended actions for today.</p>
        </div>
        <div className="flex items-center gap-2 text-on-surface-variant font-label-sm">
          <span className="material-symbols-outlined text-sm">update</span>
          Last updated: Today, 9:30 AM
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
            <div className="flex items-center gap-1 text-growth-indicator font-label-md mt-1">
              <span className="material-symbols-outlined">trending_up</span>
              <span className="">6.0% <span className="text-on-surface-variant font-normal">vs last month</span></span>
            </div>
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
            <button onClick={() => onNavigateToSection('savings')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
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
                        <span className={\`font-bold \${isMe ? 'text-primary' : 'text-on-surface'}\`}>
                          {member.name} {isMe && <span className="font-normal text-on-surface-variant">(You)</span>}
                        </span>
                        <div className="flex gap-8 items-center">
                          <span className="font-numeric-data text-right w-24">{formatIndianCurrency(member.netWorth, true)}</span>
                          <span className="w-28 flex items-center justify-end">
                            <span className={\`px-2 py-0.5 rounded-full bg-\${efficiency.color}/10 text-\${efficiency.color} text-[10px] font-bold border border-\${efficiency.color}/20\`}>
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
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#ba1a1a" strokeDasharray={\`\${homeDash} 251.3\`} strokeWidth="12"></circle>
                    {/* Personal Loan */}
                    {personalDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#725c00" strokeDasharray={\`\${personalDash} 251.3\` } strokeDashoffset={-homeDash} strokeWidth="12"></circle>
                    )}
                    {/* Credit Card */}
                    {creditCardDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={\`\${creditCardDash} 251.3\` } strokeDashoffset={-(homeDash + personalDash)} strokeWidth="12"></circle>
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
                <div className="flex items-center gap-1 text-loss-indicator text-[11px] font-bold">
                  <span className="material-symbols-outlined text-xs">trending_up</span> 4.2% <span className="text-on-surface-variant font-normal">vs last month</span>
                </div>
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
            <span className={\`bg-\${insuranceColor}/10 text-\${insuranceColor} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider\`}>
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
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={\`\${(insuranceScore / 100) * 251.3} 251.3\`} strokeWidth="10"></circle>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-primary">{insuranceScore}</span>
                  <span className="text-[10px] text-on-surface-variant font-bold uppercase">/100</span>
                </div>
              </div>
              <div className="mt-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Insurance Score</div>
                <div className={\`text-\${insuranceColor} font-bold text-label-md\`}>{insuranceScoreText}</div>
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
            <span className={\`bg-\&{onTrack ? 'growth-indicator' : 'loss-indicator'}/10 text-\&{onTrack ? 'growth-indicator' : 'loss-indicator'} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider\`}>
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
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={\`\${(retirementData.readinessPercentage / 100) * 200} 251.3\`} strokeLinecap="round" strokeWidth="8"></circle>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-primary">{retirementData.readinessPercentage}%</span>
                  <span className="text-[9px] text-on-surface-variant font-bold uppercase">Ready</span>
                </div>
              </div>
              <div className={\`mt-4 bg-\${onTrack ? 'growth-indicator' : 'loss-indicator'}/5 p-3 rounded-lg border border-\${onTrack ? 'growth-indicator' : 'loss-indicator'}/20 w-full\`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className={\`material-symbols-outlined text-\${onTrack ? 'growth-indicator' : 'loss-indicator'} text-sm\`}>
                    {onTrack ? 'verified' : 'warning'}
                  </span>
                  <span className={\`text-[10px] font-bold text-\${onTrack ? 'growth-indicator' : 'loss-indicator'}\`}>
                    {onTrack ? 'You are on track!' : 'Review recommended!'}
                  </span>
                </div>
                <p className="text-[9px] leading-tight text-on-surface-variant">
                  {onTrack 
                    ? \`You can comfortably retire at age \${retirementData.retireAge} with your current trajectory.\`
                    : \`Your projected corpus may run short; consider increasing your savings rate.\`}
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
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Global portfolio asset distribution status">info</span>
            </div>
            <span className={\`bg-\${isBalanced ? 'growth-indicator' : 'secondary'}/10 text-\&{isBalanced ? 'growth-indicator' : 'secondary'} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider\`}>
              {isBalanced ? "Well Balanced" : "Imbalanced"}
            </span>
          </div>
          <div className="flex gap-4 items-center">
            <div className="relative w-36 h-36 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {totalAllocated > 0 ? (
                  <>
                    {/* Equity */}
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#004532" strokeDasharray={\`\${equityDash} 251.3\`} strokeWidth="12"></circle>
                    {/* Debt */}
                    {debtDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#78b299" strokeDasharray={\`\${debtDash} 251.3\`} strokeDashoffset={-equityDash} strokeWidth="12"></circle>
                    )}
                    {/* Gold */}
                    {goldDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e2c466" strokeDasharray={\`\${goldDash} 251.3\`} strokeDashoffset={-(equityDash + debtDash)} strokeWidth="12"></circle>
                    )}
                    {/* Real Estate */}
                    {reDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={\`\${reDash} 251.3\`} strokeDashoffset={-(equityDash + debtDash + goldDash)} strokeWidth="12"></circle>
                    )}
                    {/* Others */}
                    {othersDash > 0 && (
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#bec9c2" strokeDasharray={\`\${othersDash} 251.3\`} strokeDashoffset={-(equityDash + debtDash + goldDash + reDash)} strokeWidth="12"></circle>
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
                  <div className="w-3 h-3 rounded-full bg-primary-container shrink-0"></div>
                  <span className="text-[10px] font-bold">Equity</span>
                </div>
                <span className="text-[10px] text-right truncate">{equityPct}% <span className="text-on-surface-variant">({formatIndianCurrency(equityVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-primary-fixed-dim shrink-0"></div>
                  <span className="text-[10px] font-bold">Debt</span>
                </div>
                <span className="text-[10px] text-right truncate">{debtPct}% <span className="text-on-surface-variant">({formatIndianCurrency(debtVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-secondary-fixed-dim shrink-0"></div>
                  <span className="text-[10px] font-bold">Gold</span>
                </div>
                <span className="text-[10px] text-right truncate">{goldPct}% <span className="text-on-surface-variant">({formatIndianCurrency(goldVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-growth-indicator shrink-0"></div>
                  <span className="text-[10px] font-bold">Real Estate</span>
                </div>
                <span className="text-[10px] text-right truncate">{rePct}% <span className="text-on-surface-variant">({formatIndianCurrency(reVal, true)})</span></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-3 h-3 rounded-full bg-outline-muted shrink-0"></div>
                  <span className="text-[10px] font-bold">Others</span>
                </div>
                <span className="text-[10px] text-right truncate">{othersPct}% <span className="text-on-surface-variant">({formatIndianCurrency(othersVal, true)})</span></span>
              </div>
            </div>
          </div>
          <div className="mt-8 pt-4 border-t border-outline-variant">
            <div className="text-[9px] font-bold uppercase text-on-surface-variant mb-2">vs Industry Standard</div>
            <div className="grid grid-cols-5 gap-1 text-center">
              <div><div className="text-[9px] font-bold">Equity</div><div className="text-[9px] text-on-surface-variant">45-55%</div></div>
              <div><div className="text-[9px] font-bold">Debt</div><div className="text-[9px] text-on-surface-variant">25-35%</div></div>
              <div><div className="text-[9px] font-bold">Gold</div><div className="text-[9px] text-on-surface-variant">5-15%</div></div>
              <div><div className="text-[9px] font-bold">Real Estate</div><div className="text-[9px] text-on-surface-variant">5-10%</div></div>
              <div><div className="text-[9px] font-bold">Others</div><div className="text-[9px] text-on-surface-variant">0-5%</div></div>
            </div>
          </div>
          <div className="mt-6 flex justify-center">
            <button onClick={() => onNavigateToSection('stocks')} className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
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
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/30 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-growth-indicator/10 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-growth-indicator">trending_up</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Increase Equity Allocation</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {equityGap > 0 
                  ? \`Add \${formatIndianCurrency(equityGap, true)} more to equity mutual funds for better long-term growth.\`
                  : \`Maintain your healthy equity allocation to ensure consistent long-term growth.\`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-growth-indicator">Potential gain:</span>
                <div className="text-label-md font-bold text-growth-indicator">
                  {equityGain > 0 ? \`+\${formatIndianCurrency(equityGain, true)}\` : 'N/A'} <span className="text-on-surface-variant font-normal">at age 95</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('stocks')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-growth-indicator transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 2 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/30 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-secondary-fixed/30 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-secondary">health_and_safety</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Improve Health Coverage</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {healthCover < 1500000 
                  ? \`Increase health cover to at least ₹15 Lakhs. You are currently under-insured.\`
                  : \`Your health cover is adequate. Maintain regular renewals.\`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-loss-indicator">
                  {healthCover < 1500000 ? 'Gap identified:' : 'Current Coverage:'}
                </span>
                <div className="text-label-md font-bold text-loss-indicator">
                  {healthCover < 1500000 
                    ? \`\${formatIndianCurrency(underinsuredGap, true)}\`
                    : \`\${formatIndianCurrency(healthCover, true)}\`}
                  <span className="text-on-surface-variant font-normal"> {healthCover < 1500000 ? 'in coverage' : 'total'}</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('insurance')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-primary transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 3 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/30 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-primary-fixed-dim/30 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-primary">percent</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Reduce Interest Outgo</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {personalLoanAmt > 0 
                  ? \`Optimize your high-interest personal loans. Balance transfer is recommended.\`
                  : \`No high-interest personal loans detected. Great debt management!\`}
              </p>
            </div>
            <div>
              <div className="mb-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-growth-indicator">
                  {personalLoanAmt > 0 ? 'Annual savings:' : 'Interest Outgo:'}
                </span>
                <div className="text-label-md font-bold text-growth-indicator">
                  {personalLoanAmt > 0 
                    ? \`\${formatIndianCurrency(interestSavings, true)}\`
                    : \`₹0\`}
                  <span className="text-on-surface-variant font-normal"> yearly</span>
                </div>
              </div>
              <button onClick={() => onNavigateToSection('loans')} className="w-full text-label-md text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-4 group-hover:text-primary transition-colors">
                Take Action <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>

          {/* Action 4 */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/30 group hover:border-primary transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-full bg-on-tertiary-fixed-variant/10 flex items-center justify-center mb-4 shrink-0">
                <span className="material-symbols-outlined text-tertiary-container">group</span>
              </div>
              <h3 className="font-bold text-label-md mb-2">Improve Tax Efficiency</h3>
              <p className="text-[11px] text-on-surface-variant mb-4">
                {lowEfficiencyMembers.length > 0 
                  ? \`Re-allocate assets to \${lowEfficiencyMembers.map(m => m.name.split(' ')[0]).join(' & ')} to lower taxable income.\`
                  : \`Your family asset distribution is optimized for tax efficiency.\`}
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
`;

const result = before + newReturn;
fs.writeFileSync(filePath, result, 'utf8');
console.log("Dashboard.jsx updated successfully!");
