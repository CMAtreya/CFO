import React, { useState, useEffect, useCallback } from 'react';
import './onboarding.css';

export const ONBOARDING_STEPS = [
  {
    id: 'welcome',
    tab: 'portfolio',
    section: 'dashboard',
    badge: 'WELCOME',
    icon: '🏛️',
    title: 'Welcome to MyCFO',
    subtitle: 'Your Private Family Office & Wealth Command Center',
    description: 'MyCFO is a secure, 100% private, institutional-grade wealth management workstation designed to track, audit, and grow your entire multi-member family balance sheet in one unified place.',
    buttonsExplained: [
      { icon: '🔒', name: '100% Private Offline DB', actionDesc: 'All sensitive balances and family assets remain strictly on your local device.' },
      { icon: '👨‍👩‍👧‍👦', name: 'Multi-Member Allocation', actionDesc: 'Track assets by individual family members or consolidated family office views.' },
      { icon: '📊', name: '12 Asset Classes', actionDesc: 'Complete coverage from liquid deposits and equities to real estate and private alternatives.' }
    ],
    proTip: 'Use this 2-minute tour to discover the powerful tools available across each financial dashboard.',
    position: 'onboarding-pos-center'
  },
  {
    id: 'header',
    tab: 'portfolio',
    section: 'dashboard',
    badge: 'NAVIGATION',
    icon: '🧭',
    title: 'Executive Top Navigation',
    subtitle: 'Instant Access to All Strategic Modules',
    description: 'The top navigation header remains accessible throughout your session, enabling seamless navigation across all financial pillars and security settings.',
    buttonsExplained: [
      { icon: '⊞', name: 'Top Module Tabs', actionDesc: 'Switch instantly between Portfolio, Assets, Loans, Insurance, Retirement, FinScore, and Reports.' },
      { icon: '🔔', name: 'Data Audit Bell', actionDesc: 'Alerts you if any asset class has statement data or valuations older than 30 days.' },
      { icon: '⚙️', name: 'Settings Gear', actionDesc: 'Access per-user JSON database backups, Google Drive sync, PIN locks, and migrations.' },
      { icon: '👤', name: 'Profile Avatar', actionDesc: 'View and update your Family Office entity name, tax residency, and KYC profiles.' },
      { icon: '🚪', name: 'Sign Out / Lock', actionDesc: 'Securely closes your encrypted active session cache.' }
    ],
    proTip: 'Look for the notification bell to verify that all your data tables and asset classes are up to date.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'dashboard',
    tab: 'portfolio',
    section: 'dashboard',
    badge: 'OVERVIEW',
    icon: '📈',
    title: 'Portfolio Dashboard',
    subtitle: 'Consolidated Net Worth & Wealth Trajectory',
    description: 'The central command dashboard aggregates all your assets, active liabilities, insurance shields, and net worth trajectory in real-time.',
    buttonsExplained: [
      { icon: '💰', name: 'Net Worth Hero Card', actionDesc: 'Displays total aggregated family assets minus all debts and loans.' },
      { icon: '📸', name: 'Take Snapshot Button', actionDesc: 'Freezes current balances into an immutable historical point-in-time record.' },
      { icon: '📉', name: 'Timeline Duration Filters', actionDesc: 'Toggle historical net worth growth between 3M, 6M, 1Y, and All-Time.' },
      { icon: '💡', name: 'AI Advisory Cards', actionDesc: 'Real-time recommendations for emergency fund liquidity and debt optimization.' }
    ],
    proTip: 'Take a monthly snapshot to maintain an accurate multi-year audit trail of your wealth accumulation.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'asset_workspace',
    tab: 'assets',
    section: 'dashboard',
    badge: 'UNIFIED HUB',
    icon: '💎',
    title: 'Asset Workspace',
    subtitle: 'Central Hub for All 12 Asset Classes',
    description: 'A unified directory showcasing your total holdings across standard financial instruments and bespoke custom assets.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Custom Asset Class', actionDesc: 'Create bespoke asset classes such as Cryptocurrencies, Art, Rare Collectibles, or Startups.' },
      { icon: '📄', name: 'Import CAS Statement', actionDesc: 'One-click consolidated statement parser for CAMS and KFintech mutual fund statements.' },
      { icon: '📥', name: 'Download Excel Templates', actionDesc: 'Get pre-formatted spreadsheet templates for rapid bulk offline data entry.' },
      { icon: '↗', name: 'Asset Class Cards', actionDesc: 'Click any card to jump directly into the dedicated management page for that asset.' }
    ],
    proTip: 'Custom assets support custom icons, currencies, and automated valuation multiplier calculations.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'savings',
    tab: 'portfolio',
    section: 'savings',
    badge: 'LIQUID ASSETS',
    icon: '🏦',
    title: 'Savings & Bank Accounts',
    subtitle: 'Liquid Cash Reserves & Emergency Funds',
    description: 'Track liquid deposits across all family bank accounts, monitor interest yields, and ensure adequate emergency buffer.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Savings Account', actionDesc: 'Record bank name, account number, branch, IFSC code, and current cleared balance.' },
      { icon: '📥', name: 'Import Excel', actionDesc: 'Bulk import bank account balances from Excel or CSV files.' },
      { icon: '📤', name: 'Export Excel', actionDesc: 'Export bank balance statements for tax filings or net worth certification.' },
      { icon: '👥', name: 'Member Filter Tabs', actionDesc: 'Filter liquid balances by individual family members or consolidated total.' }
    ],
    proTip: 'Keep at least 6 months of living expenses in high-yield liquid savings accounts as an emergency buffer.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'fd',
    tab: 'portfolio',
    section: 'fd',
    badge: 'LIQUID ASSETS',
    icon: '📋',
    title: 'Fixed Deposits & Maturities',
    subtitle: 'Guaranteed Returns & Cash Flow Timing',
    description: 'Manage term deposits across commercial banks, post office schemes, and corporate FDs with maturity tracking.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Fixed Deposit', actionDesc: 'Enter deposit principal, tenure, interest rate, compounding frequency, and maturity date.' },
      { icon: '⏳', name: 'Maturity Schedule View', actionDesc: 'Visual timeline showing deposits maturing within 30, 60, and 90 days.' },
      { icon: '🔄', name: 'Auto-Renew Toggle', actionDesc: 'Flag deposits intended for automatic rollover versus bank account redemption.' },
      { icon: '💵', name: 'Interest Payout Mode', actionDesc: 'Track cumulative growth vs monthly/quarterly income distributions.' }
    ],
    proTip: 'Ladder your fixed deposits across different maturity buckets to optimize liquidity and reinvestment yields.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'stocks',
    tab: 'portfolio',
    section: 'stocks',
    badge: 'EQUITIES',
    icon: '📈',
    title: 'Stocks & Listed Equities',
    subtitle: 'Direct Equity Holdings, P&L & Corporate Actions',
    description: 'Monitor your direct equity portfolio across NSE and BSE with live valuations, unrealized gains, and sector weights.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Stock Holding', actionDesc: 'Log company ticker, exchange, quantity, average buy price, and current market price (CMP).' },
      { icon: '📊', name: 'Import Broker Statement', actionDesc: 'Upload broker holdings statements (Zerodha, Groww, AngelOne, ICICI Direct) via Excel.' },
      { icon: '🔀', name: 'Stock Merge & Corporate Actions', actionDesc: 'Apply stock splits, demergers, and bonus share allocations accurately.' },
      { icon: '⚡', name: 'P&L / XIRR Metric Badges', actionDesc: 'Instant calculation of unrealized profit/loss and annualized return percentage.' }
    ],
    proTip: 'Use the Stock Merge modal whenever a company completes a demerger or merger to keep historical cost basis accurate.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'mf',
    tab: 'portfolio',
    section: 'mf',
    badge: 'MANAGED ASSETS',
    icon: '🏛️',
    title: 'Mutual Funds & SIPs',
    subtitle: 'Direct & Regular Funds, Folios & SIP Tracker',
    description: 'Track equity, debt, and hybrid mutual funds across all AMCs with automated Consolidated Account Statement (CAS) imports.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Mutual Fund', actionDesc: 'Enter AMC scheme name, folio number, category (Large/Mid/Small Cap/Debt), units, and NAV.' },
      { icon: '📄', name: 'Import CAS (CAMS / KFin)', actionDesc: 'Upload your official password-protected or decrypted CAS PDF/Excel for instant portfolio import.' },
      { icon: '🔁', name: 'Active SIP Tracker', actionDesc: 'Monitor recurring Monthly Systematic Investment Plans and upcoming SIP deduction dates.' },
      { icon: '🥧', name: 'Category Allocation Chart', actionDesc: 'Visual breakdown across Large Cap, Flexi Cap, Mid Cap, Small Cap, and Debt funds.' }
    ],
    proTip: 'Importing your latest CAS file once a quarter automatically syncs all mutual fund folios across every family member.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'bonds',
    tab: 'portfolio',
    section: 'bonds',
    badge: 'FIXED INCOME',
    icon: '🔗',
    title: 'Bonds & Debentures',
    subtitle: 'Sovereign Gold Bonds, Corporate NCDs & Yields',
    description: 'Track fixed-income securities, Sovereign Gold Bonds (SGB), Tax-Free bonds, and non-convertible debentures.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Bond Holding', actionDesc: 'Record bond title, bond type, face value, coupon interest rate, frequency, and maturity date.' },
      { icon: '📅', name: 'Coupon Payout Calendar', actionDesc: 'Forecast annual coupon cash flow and upcoming semi-annual interest payment dates.' },
      { icon: '📊', name: 'Yield to Maturity (YTM)', actionDesc: 'Compute annualized real returns factoring in buy price discount or premium.' }
    ],
    proTip: 'Sovereign Gold Bonds held until 8-year maturity enjoy complete capital gains tax exemption in India.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'commodities',
    tab: 'portfolio',
    section: 'commodities',
    badge: 'COMMODITIES',
    icon: '🪙',
    title: 'Commodities & Precious Metals',
    subtitle: 'Physical Gold, Silver Bars, Coins & Jewelry',
    description: 'Keep a comprehensive inventory of physical bullion, gold ornaments, silver bars, and digital metal holdings.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Commodity', actionDesc: 'Log metal type (24K Gold, 22K Jewelry, Silver, Platinum), weight in grams, and purchase price.' },
      { icon: '⚖️', name: 'Gram to Troy Oz Converter', actionDesc: 'Automated valuation converter linking weight in grams with current spot market rates.' },
      { icon: '🏷️', name: 'Locker & Storage Location', actionDesc: 'Tag safe deposit lockers or physical storage locations for insurance and estate planning.' }
    ],
    proTip: 'Precious metals serve as an inflation hedge; a 5% to 10% allocation provides steady portfolio resilience.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'pms',
    tab: 'portfolio',
    section: 'pms',
    badge: 'ALTERNATIVES',
    icon: '💼',
    title: 'PMS & Alternative Investments',
    subtitle: 'Private Wealth Portfolios, AIFs & REITs',
    description: 'Track institutional Portfolio Management Schemes, Category I/II/III Alternative Investment Funds, REITs, and InvITs.',
    buttonsExplained: [
      { icon: '+', name: '+ Add PMS / AIF Holding', actionDesc: 'Enter fund manager, strategy name, commitment capital, drawn capital, and current NAV/valuation.' },
      { icon: '📈', name: 'Hurdle Rate & Fee Tracker', actionDesc: 'Record management fees and hurdle rates for net-of-fee performance tracking.' },
      { icon: '🏢', name: 'REITs & InvITs Yields', actionDesc: 'Monitor commercial real estate and infrastructure trusts with quarterly dividend yields.' }
    ],
    proTip: 'Include your capital commitment calls and uncalled capital obligations for accurate cash-flow planning.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'property',
    tab: 'portfolio',
    section: 'property',
    badge: 'REAL ESTATE',
    icon: '🏠',
    title: 'Real Estate & Properties',
    subtitle: 'Residential, Commercial, Land & Rental Yields',
    description: 'Manage physical real estate assets, land holdings, capital appreciation, and monthly rental cash flows.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Property', actionDesc: 'Log property type, address, purchase price, registration date, and estimated current market value.' },
      { icon: '🏢', name: 'Rental Cash Flow Tracker', actionDesc: 'Record monthly rental income, tenant details, and calculate gross rental yield %.' },
      { icon: '📜', name: 'Document & Valuation Audit', actionDesc: 'Track ownership deeds, property tax receipts, and registry valuation dates.' }
    ],
    proTip: 'Regularly update property market estimates based on recent neighborhood circle rates or registered transactions.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'retirals',
    tab: 'portfolio',
    section: 'retirals',
    badge: 'PENSION & RETIRALS',
    icon: '🧓',
    title: 'Retirement Benefits & Pension',
    subtitle: 'EPF, PPF, NPS Tier I/II & Gratuity',
    description: 'Track statutory provident funds, employer retirement contributions, and National Pension Scheme accounts.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Retiral Plan', actionDesc: 'Record EPF, VPF, PPF, NPS, Gratuity, or Superannuation account balance and member ownership.' },
      { icon: '💼', name: 'Employer vs Employee Split', actionDesc: 'Maintain records of employee share, employer share, and annual statutory interest accruals.' },
      { icon: '🛡️', name: 'NPS Tier I vs II Allocations', actionDesc: 'Monitor asset distribution between Equities (E), Corporate Debt (C), and Govt Bonds (G).' }
    ],
    proTip: 'EPF and PPF provide guaranteed tax-exempt compounding; monitor these balances alongside your market portfolios.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'loans',
    tab: 'loan',
    section: 'dashboard',
    badge: 'LIABILITIES',
    icon: '💳',
    title: 'Loans & Liabilities',
    subtitle: 'Debt Obligations, EMIs & Amortization',
    description: 'Audit all active debt including Home Loans, Vehicle Loans, Mortgages, and Personal credit to optimize interest outflow.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Loan', actionDesc: 'Enter loan type, lending bank, sanctioned amount, outstanding balance, interest rate, and tenure.' },
      { icon: '📅', name: 'EMI Amortization Schedule', actionDesc: 'Calculates monthly EMI payments, principal vs interest splits, and remaining tenure.' },
      { icon: '💡', name: 'Prepayment Simulator', actionDesc: 'Simulate lump-sum prepayments to calculate interest savings and tenure reduction.' },
      { icon: '📉', name: 'Debt-to-Asset Ratio', actionDesc: 'Audits family debt leverage to ensure healthy financial risk levels.' }
    ],
    proTip: 'Prioritize prepaying high-interest personal or vehicle loans first to dramatically reduce your total interest liability.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'insurance',
    tab: 'insurance',
    section: 'dashboard',
    badge: 'FAMILY PROTECTION',
    icon: '🛡️',
    title: 'Insurance Policies & Risk Shield',
    subtitle: 'Term Life, Health Mediclaim & Renewals',
    description: 'Protect your family wealth with comprehensive policy tracking, sum assured audits, and renewal calendars.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Policy', actionDesc: 'Record insurer name, policy number, policy type (Term/Health/Motor/Home), sum assured, and premium.' },
      { icon: '🛡️', name: 'Human Life Value (HLV) Audit', actionDesc: 'Compares total term life sum assured against recommended 10x to 15x annual family expenses.' },
      { icon: '📅', name: 'Upcoming Premium Calendar', actionDesc: 'Alerts you 30 days prior to premium due dates to prevent policy lapse.' }
    ],
    proTip: 'Ensure every earning family member has pure term life coverage equal to at least 10x to 15x their annual income.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'retirement',
    tab: 'retirement',
    section: 'dashboard',
    badge: 'FINANCIAL GOALS',
    icon: '⏳',
    title: 'Retirement & FIRE Planning',
    subtitle: 'Target Corpus, Inflation & FIRE Modeling',
    description: 'Calculate your exact retirement corpus requirement factoring in inflation, life expectancy, and post-retirement lifestyle.',
    buttonsExplained: [
      { icon: '🎯', name: 'Target Age & Lifespan Sliders', actionDesc: 'Adjust current age, planned retirement age, and expected life horizon in real-time.' },
      { icon: '📈', name: 'Monthly Expense & Inflation Modeler', actionDesc: 'Simulate future monthly spending accounting for 6% to 7% annual inflation.' },
      { icon: '📊', name: 'Corpus Gap & SIP Calculator', actionDesc: 'Calculates additional monthly SIP investment required to close any retirement corpus gap.' }
    ],
    proTip: 'Factoring in inflation is critical: a monthly expense of $5,000 / ₹1 Lakh today will require over 3x more in 20 years to maintain purchasing power.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'finscore',
    tab: 'finscore',
    section: 'dashboard',
    badge: 'ANALYTICS',
    icon: '⭐',
    title: 'Financial Health Score (FinScore)',
    subtitle: 'Institutional-Grade Financial Vitality Index',
    description: 'A proprietary algorithm that evaluates your balance sheet across 5 core pillars and generates a comprehensive 0–100 score.',
    buttonsExplained: [
      { icon: '🎯', name: 'Overall FinScore Dial (0-100)', actionDesc: 'Composite score benchmarking emergency liquidity, debt burden, savings, and protection.' },
      { icon: '💧', name: '5 Core Pillar Breakdown', actionDesc: 'Detailed metrics for Liquidity, Debt-to-Income, Savings Rate, Insurance Cover, and Diversification.' },
      { icon: '📋', name: 'Score Improvement Checklist', actionDesc: 'Actionable steps to eliminate vulnerabilities and elevate your score above 90.' }
    ],
    proTip: 'A FinScore above 85 indicates robust family office resilience against economic downturns.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'reports',
    tab: 'report',
    section: 'dashboard',
    badge: 'EXECUTIVE REPORTS',
    icon: '📊',
    title: 'Reports & Document Export',
    subtitle: 'Boardroom-Ready PDF & Excel Exports',
    description: 'Generate comprehensive financial reports, balance sheets, and tax statements ready for family meetings or tax advisors.',
    buttonsExplained: [
      { icon: '📄', name: 'Export PDF / Print View', actionDesc: 'Creates clean, beautifully styled PDF summaries formatted for high-resolution printing.' },
      { icon: '📊', name: 'Multi-Sheet Excel Workbook', actionDesc: 'Exports an exhaustive Excel file containing separate worksheets for all 12 asset classes.' },
      { icon: '📑', name: 'Report Selector Tabs', actionDesc: 'Switch between Net Worth Summary, Consolidated Balance Sheet, Member Allocation, and Asset Class Breakdown.' }
    ],
    proTip: 'Export an annual Excel package before tax filing season to provide complete documentation to your Chartered Accountant.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'snapshots',
    tab: 'portfolio',
    section: 'snapshots',
    badge: 'AUDIT & HISTORY',
    icon: '📸',
    title: 'Snapshots & Audit Trail',
    subtitle: 'Point-in-Time Wealth History Archives',
    description: 'Review historical snapshots of your wealth, audit monthly balance sheet progressions, or revert historical states.',
    buttonsExplained: [
      { icon: '📸', name: '+ Take New Snapshot', actionDesc: 'Captures an immediate point-in-time timestamped freeze of your complete financial state.' },
      { icon: '📊', name: 'Snapshot Comparison Table', actionDesc: 'View month-on-month and year-on-year growth across every individual asset category.' },
      { icon: '🔄', name: 'Restore / Delete Snapshot', actionDesc: 'Manage previous archives or clean up outdated test entries safely.' }
    ],
    proTip: 'Taking a snapshot on the 1st of every month provides crystal-clear compounding analytics over time.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'settings',
    tab: 'portfolio',
    section: 'settings',
    badge: 'SYSTEM & SECURITY',
    icon: '⚙️',
    title: 'Settings & Data Sovereignty',
    subtitle: 'Offline Encrypted Backups & Customization',
    description: 'Take full control of your private financial data with JSON backups, Google Drive syncing, and custom preferences.',
    buttonsExplained: [
      { icon: '💾', name: 'Backup Database (JSON)', actionDesc: 'Download an encrypted full backup package containing all 12 tables and profiles.' },
      { icon: '📥', name: 'Restore / Migrate Database', actionDesc: 'Restore your entire portfolio on another laptop or web browser in seconds.' },
      { icon: '🔄', name: 'Replay Onboarding Walkthrough', actionDesc: 'Relaunch this interactive step-by-step tour anytime you want a refresher.' },
      { icon: '🔐', name: 'Security PIN & Credentials', actionDesc: 'Update your login password and security recovery questions.' }
    ],
    proTip: 'Store a monthly JSON backup on an encrypted USB drive or secure cloud storage for complete peace of mind.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'owners',
    tab: 'portfolio',
    section: 'owners',
    badge: 'FAMILY MEMBERS',
    icon: '👨‍👩‍👧‍👦',
    title: 'Family Members & KYC',
    subtitle: 'Multi-Generational Wealth Allocation',
    description: 'Manage individual family member profiles, PAN credentials, avatars, and ownership shares across the portfolio.',
    buttonsExplained: [
      { icon: '+', name: '+ Add Family Member', actionDesc: 'Add profiles for Self, Spouse, Children, Parents, or Family Trust / HUF entities.' },
      { icon: '🖼️', name: 'Custom Avatars & Photo Capture', actionDesc: 'Upload custom profile photos or capture live pictures using your laptop webcam.' },
      { icon: '👑', name: 'Primary Taxpayer Designation', actionDesc: 'Set the primary household contact and link PAN identifiers for compliance.' }
    ],
    proTip: 'Assigning exact ownership to each asset ensures accurate individual tax reporting and estate distribution.',
    position: 'onboarding-pos-bottom-right'
  },
  {
    id: 'finish',
    tab: 'portfolio',
    section: 'owners',
    badge: 'ALL SET!',
    icon: '🚀',
    title: "You're Ready to Build Wealth!",
    subtitle: 'Add Your Family Members to Begin',
    description: 'Congratulations! You now have a complete overview of all modules in MyCFO. Begin by adding your family members (Spouse, Children, Parents) to allocate assets and model college education or FIRE goals.',
    buttonsExplained: [],
    proTip: 'Next Step: Add your family members below so every asset and retirement plan is tracked under their name.',
    position: 'onboarding-pos-center',
    isFinishStep: true
  }
];

export default function OnboardingWalkthrough({
  isOpen,
  onComplete,
  onNavigateToSection,
  onNavigateToTab,
  currentSection,
  currentTab
}) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [showConfirmSkip, setShowConfirmSkip] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const step = ONBOARDING_STEPS[currentStepIndex] || ONBOARDING_STEPS[0];
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === ONBOARDING_STEPS.length - 1;

  // Auto navigate background application when step changes
  useEffect(() => {
    if (!isOpen || isFinishing) return;

    if (step.tab && onNavigateToTab && currentTab !== step.tab) {
      onNavigateToTab(step.tab);
    }
    if (step.section && onNavigateToSection && currentSection !== step.section) {
      onNavigateToSection(step.section);
    }
  }, [currentStepIndex, isOpen, isFinishing, step, onNavigateToSection, onNavigateToTab, currentSection, currentTab]);

  // Keyboard navigation support
  useEffect(() => {
    if (!isOpen || isFinishing) return;

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (!isLastStep) {
          handleNext();
        } else {
          handleFinish('owners');
        }
      } else if (e.key === 'ArrowLeft') {
        if (!isFirstStep) {
          handleBack();
        }
      } else if (e.key === 'Escape') {
        handleSkip();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFinishing, currentStepIndex, isFirstStep, isLastStep]);

  const handleNext = () => {
    if (isFinishing) return;
    if (currentStepIndex < ONBOARDING_STEPS.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      handleFinish('owners');
    }
  };

  const handleBack = () => {
    if (isFinishing) return;
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  };

  const handleJumpToStep = (index) => {
    if (isFinishing) return;
    const idx = Number(index);
    if (!isNaN(idx) && idx >= 0 && idx < ONBOARDING_STEPS.length) {
      setCurrentStepIndex(idx);
    }
  };

  const handleSkip = () => {
    if (isFinishing) return;
    setIsFinishing(true);
    if (onComplete) {
      try {
        onComplete({ skipped: true, targetSection: 'owners' });
      } catch (err) {
        console.warn('Error completing onboarding skip:', err);
      }
    }
  };

  const handleFinish = (targetSection = 'owners') => {
    if (isFinishing) return;
    setIsFinishing(true);
    if (onComplete) {
      try {
        onComplete({ skipped: false, targetSection: targetSection || 'owners' });
      } catch (err) {
        console.warn('Error completing onboarding finish:', err);
      }
    }
  };

  if (!isOpen || isFinishing) return null;

  const progressPercent = Math.round(((currentStepIndex + 1) / ONBOARDING_STEPS.length) * 100);

  return (
    <>
      {/* Translucent Backdrop */}
      <div 
        className="onboarding-overlay-backdrop"
        onClick={() => {
          // Subtle click animation or skip confirmation
        }}
      />

      {/* Floating Glassmorphic Tour Card */}
      <div className={`onboarding-tour-card ${step.position || 'onboarding-pos-bottom-right'}`}>
        
        {/* Card Header */}
        <div className="onboarding-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span className="onboarding-category-pill">
              <span>{step.icon}</span>
              <span>{step.badge}</span>
            </span>
            <span className="onboarding-step-counter">
              Step {currentStepIndex + 1} of {ONBOARDING_STEPS.length}
            </span>
          </div>

          <button 
            type="button"
            className="onboarding-close-btn"
            onClick={handleSkip}
            title="Skip Walkthrough"
            aria-label="Skip Walkthrough"
          >
            <span style={{ fontSize: '18px', lineHeight: 1 }}>✕</span>
          </button>
        </div>

        {/* Progress Track */}
        <div className="onboarding-progress-container">
          <div className="onboarding-progress-bar-bg">
            <div 
              className="onboarding-progress-bar-fill" 
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Card Body */}
        <div className="onboarding-card-body">
          {step.isFinishStep ? (
            <div className="onboarding-celebration-hero">
              <div className="onboarding-celebration-badge">🚀</div>
              <h3 className="onboarding-step-title" style={{ justifyContent: 'center' }}>
                {step.title}
              </h3>
              <div className="onboarding-step-subtitle" style={{ textAlign: 'center' }}>
                {step.subtitle}
              </div>
              <p className="onboarding-step-desc" style={{ textAlign: 'center' }}>
                {step.description}
              </p>

              <div className="onboarding-action-grid">
                <div 
                  className="onboarding-action-card"
                  style={{ border: '2px solid #004532', background: 'rgba(0, 69, 50, 0.05)' }}
                  onClick={() => {
                    if (onNavigateToSection) onNavigateToSection('owners');
                    if (onNavigateToTab) onNavigateToTab('portfolio');
                    handleFinish('owners');
                  }}
                >
                  <h4 style={{ color: '#004532' }}>👨‍👩‍👧‍👦 Add Family Members</h4>
                  <p>Add spouse, children, or parents to allocate assets and set up multi-generational tracking.</p>
                </div>

                <div 
                  className="onboarding-action-card"
                  onClick={() => {
                    if (onNavigateToSection) onNavigateToSection('retirement');
                    if (onNavigateToTab) onNavigateToTab('retirement');
                    handleFinish('retirement');
                  }}
                >
                  <h4>🎓 Kids Education & FIRE</h4>
                  <p>Model higher education costs with inflation, or calculate your early retirement trajectory.</p>
                </div>

                <div 
                  className="onboarding-action-card"
                  onClick={() => {
                    if (onNavigateToSection) onNavigateToSection('savings');
                    if (onNavigateToTab) onNavigateToTab('portfolio');
                    handleFinish('savings');
                  }}
                >
                  <h4>🏦 Add Bank Balance</h4>
                  <p>Log your current liquid savings to initialize your consolidated net worth.</p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                <span className="onboarding-step-icon">{step.icon}</span>
                <div>
                  <h3 className="onboarding-step-title">{step.title}</h3>
                  <div className="onboarding-step-subtitle">{step.subtitle}</div>
                </div>
              </div>

              <p className="onboarding-step-desc">{step.description}</p>

              {/* What each button does breakdown */}
              {step.buttonsExplained && step.buttonsExplained.length > 0 && (
                <div>
                  <div className="onboarding-features-header">
                    <span>⚡ Key Buttons & Features Explained</span>
                  </div>
                  <div className="onboarding-features-list">
                    {step.buttonsExplained.map((feature, idx) => (
                      <div key={idx} className="onboarding-feature-item">
                        <span className="onboarding-feature-icon-chip">{feature.icon}</span>
                        <div className="onboarding-feature-details">
                          <div className="onboarding-feature-name">{feature.name}</div>
                          <div className="onboarding-feature-desc">{feature.actionDesc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pro Tip Callout */}
              {step.proTip && (
                <div className="onboarding-protip">
                  <span className="onboarding-protip-icon">💡</span>
                  <div>
                    <strong className="onboarding-protip-title">Private Office Insight: </strong>
                    {step.proTip}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Card Footer */}
        <div className="onboarding-card-footer">
          <div className="onboarding-footer-left">
            <button 
              type="button" 
              className="onboarding-skip-btn"
              onClick={handleSkip}
            >
              Skip Tour
            </button>

            {/* Quick Jump Selector */}
            <select 
              className="onboarding-jump-select"
              value={currentStepIndex}
              onChange={(e) => handleJumpToStep(e.target.value)}
              aria-label="Jump to tour step"
            >
              {ONBOARDING_STEPS.map((s, idx) => (
                <option key={s.id} value={idx}>
                  {idx + 1}. {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="onboarding-footer-right">
            <button
              type="button"
              className="onboarding-back-btn"
              onClick={handleBack}
              disabled={isFirstStep}
            >
              <span>←</span>
              <span>Back</span>
            </button>

            {isLastStep ? (
              <button
                id="onboarding-finish-btn"
                type="button"
                className="onboarding-finish-btn"
                onClick={() => handleFinish('owners')}
                disabled={isFinishing}
                style={{ cursor: isFinishing ? 'wait' : 'pointer', opacity: isFinishing ? 0.7 : 1 }}
              >
                <span>{isFinishing ? 'Finalizing Setup...' : 'Finish Tour & Get Started'}</span>
                <span>{isFinishing ? '⏳' : '✓'}</span>
              </button>
            ) : (
              <button
                type="button"
                className="onboarding-next-btn"
                onClick={handleNext}
              >
                <span>Next</span>
                <span>→</span>
              </button>
            )}
          </div>
        </div>

        {/* Keyboard Hints */}
        <div className="onboarding-keyboard-hints">
          <span><span className="onboarding-key">←</span> Back</span>
          <span><span className="onboarding-key">→</span> Next</span>
          <span><span className="onboarding-key">Esc</span> Skip</span>
        </div>
      </div>
    </>
  );
}
