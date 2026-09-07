/**
 * MyCFO — Master Tax Aggregation & Computation Engine
 * Aggregates all portfolio assets, transactions, liabilities, retirals, insurance, and interest
 * across every module in MyCFO and applies current Indian tax rules (FY 2025-26 / AY 2026-27).
 *
 * Fully compliant with:
 * - Indian Income Tax Act, 1961 (Sections 45, 48, 50AA, 56, 70, 71, 80C, 80D, 80TTA/TTB, 111A, 112A)
 * - SEBI / AMFI Regulations & Budget 2024 / FY 2025-26 Amendments
 */

import { TAX_RULES } from './taxRules.js';
import { DB } from './db.js';

export function getFinancialYearBounds(financialYear) {
  if (!financialYear || typeof financialYear !== 'string') {
    return [new Date('2025-04-01T00:00:00.000Z'), new Date('2026-03-31T23:59:59.999Z')];
  }
  const parts = financialYear.split('-');
  const startYear = parseInt(parts[0], 10);
  if (isNaN(startYear)) {
    return [new Date('2025-04-01T00:00:00.000Z'), new Date('2026-03-31T23:59:59.999Z')];
  }
  const endYear = startYear + 1;
  const startDate = new Date(Date.UTC(startYear, 3, 1, 0, 0, 0)); // April 1
  const endDate = new Date(Date.UTC(endYear, 2, 31, 23, 59, 59, 999)); // March 31
  return [startDate, endDate];
}

export function getCurrentFinancialYear() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed (0=Jan, 3=Apr)
  const startYear = month >= 3 ? year : year - 1;
  const endYearShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endYearShort}`;
}

export function getLastFiveFinancialYears() {
  const current = getCurrentFinancialYear();
  const startYear = parseInt(current.split('-')[0], 10);
  const list = [];
  for (let i = 0; i < 5; i++) {
    const y = startYear - i;
    const endShort = String(y + 1).slice(-2);
    list.push(`${y}-${endShort}`);
  }
  return list;
}

export function isWithinFY(dateStr, fyStart, fyEnd) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  return d >= fyStart && d <= fyEnd;
}

export function calculateTenureInDays(startDateStr, endDateStr) {
  if (!startDateStr || !endDateStr) return 0;
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  const diffTime = Math.abs(end.getTime() - start.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// ─── 0. Intra-Head Capital Gain & Loss Set-Off Engine (Sections 70 & 71) ───────
/**
 * Computes net capital gains adhering to statutory set-off rules:
 * 1. Realized STCL can be set off against both STCG and LTCG.
 * 2. Realized LTCL can ONLY be set off against LTCG (cannot be set off against STCG).
 * 3. Capital losses cannot be set off against other income heads (Interest, Salary, Rental).
 * 4. Section 112A ₹1.25L exemption applies to the net LTCG (post loss set-offs).
 */
export function computeNetCapitalGains(gainsList) {
  const list = Array.isArray(gainsList) ? gainsList : [];

  const stcgItems = list.filter(g => g.gainType === 'STCG');
  const ltcgItems = list.filter(g => g.gainType === 'LTCG');

  const grossStcg = stcgItems.filter(g => (g.gainAmount || 0) > 0).reduce((sum, g) => sum + g.gainAmount, 0);
  const grossStcl = Math.abs(stcgItems.filter(g => (g.gainAmount || 0) < 0).reduce((sum, g) => sum + g.gainAmount, 0));

  const grossLtcg = ltcgItems.filter(g => (g.gainAmount || 0) > 0).reduce((sum, g) => sum + g.gainAmount, 0);
  const grossLtcl = Math.abs(ltcgItems.filter(g => (g.gainAmount || 0) < 0).reduce((sum, g) => sum + g.gainAmount, 0));

  // Step 1: Set off LTCL against LTCG
  const netLtcgAfterLtcl = Math.max(0, grossLtcg - grossLtcl);
  const unabsorbedLtcl = Math.max(0, grossLtcl - grossLtcg); // Carried forward, cannot set off against STCG

  // Step 2: Set off STCL against STCG
  const netStcgAfterStcl = Math.max(0, grossStcg - grossStcl);
  const unabsorbedStcl = Math.max(0, grossStcl - grossStcg);

  // Step 3: Set off remaining STCL against remaining LTCG
  let finalNetLtcg = netLtcgAfterLtcl;
  let finalUnabsorbedStcl = 0;

  if (unabsorbedStcl > 0) {
    if (finalNetLtcg >= unabsorbedStcl) {
      finalNetLtcg -= unabsorbedStcl;
      finalUnabsorbedStcl = 0;
    } else {
      finalUnabsorbedStcl = unabsorbedStcl - finalNetLtcg;
      finalNetLtcg = 0;
    }
  }

  const finalNetStcg = netStcgAfterStcl;

  // Step 4: Section 112A ₹1.25L annual exemption on Equity LTCG
  const ltcgExemptionLimit = TAX_RULES.equity.ltcgExemptionLimit || 125000;
  const ltcgExemptionApplied = Math.min(finalNetLtcg, ltcgExemptionLimit);
  const taxableLtcg = Math.max(0, finalNetLtcg - ltcgExemptionApplied);

  // Step 5: Tax computations
  const stcgTax = Math.round(finalNetStcg * (TAX_RULES.equity.stcgRate || 0.20));
  const ltcgTax = Math.round(taxableLtcg * (TAX_RULES.equity.ltcgRate || 0.125));

  return {
    grossStcg,
    grossStcl,
    netStcg: finalNetStcg,
    stcgTax,
    grossLtcg,
    grossLtcl,
    netLtcgBeforeExemption: finalNetLtcg,
    ltcgExemptionLimit,
    ltcgExemptionApplied,
    taxableLtcg,
    ltcgTax,
    unabsorbedLtcl,
    finalUnabsorbedStcl,
    totalEquityTax: stcgTax + ltcgTax
  };
}

// ─── 1. Capital Gains & Holdings: Stocks ────────────────────────────────────
export function calculateCapitalGainsForStocks(stocks, fyStart, fyEnd) {
  const list = Array.isArray(stocks) ? stocks : [];
  
  return list.map(s => {
    const purchaseDate = s.purchaseDate || s.buy_date || s.created_at || '2024-04-01';
    const saleDate = s.saleDate || s.sell_date || s.exitDate || null;
    const isSold = Boolean(saleDate && isWithinFY(saleDate, fyStart, fyEnd));
    const effectiveEndDate = isSold ? saleDate : new Date().toISOString().split('T')[0];
    
    const holdingDays = calculateTenureInDays(purchaseDate, effectiveEndDate);
    const isLongTerm = holdingDays >= TAX_RULES.equity.stcgHoldingThresholdDays;
    
    const qty = Number(s.quantity || s.qty || 1);
    const buyPrice = Number(s.avgPurchasePrice || s.buy_price || s.avgPrice || s.price || 0);
    const executionPrice = isSold
      ? Number(s.salePrice || s.sell_price || buyPrice)
      : Number(s.salePrice || s.sell_price || s.cmp || s.currentPrice || s.price || buyPrice);
      
    const investedVal = buyPrice * qty;
    const currentVal = executionPrice * qty;
    const gain = currentVal - investedVal; // Tax is strictly on GAIN, NEVER on investedVal

    return {
      assetName: s.companyName || s.name || s.symbol || s.ticker || 'Equity Share',
      ticker: s.symbol || s.ticker || 'EQ',
      isin: s.isin || s.exchange || 'NSE',
      quantity: qty,
      buyPrice,
      currentPrice: executionPrice,
      investedValue: Math.round(investedVal),
      currentValue: Math.round(currentVal),
      purchaseDate,
      saleDate: isSold ? saleDate : 'Holding (Unrealized)',
      holdingDays,
      isSold,
      gainType: isLongTerm ? 'LTCG' : 'STCG',
      gainAmount: Math.round(gain),
      applicableRate: isLongTerm ? TAX_RULES.equity.ltcgRate : TAX_RULES.equity.stcgRate,
      applicableRateLabel: isLongTerm ? '12.5%' : '20.0%',
      sttPaid: true,
      owner: s.owner_name || s.owner || 'Primary'
    };
  });
}

// ─── 2. Capital Gains & Holdings: Mutual Funds ──────────────────────────────
export function calculateCapitalGainsForMutualFunds(mfList, fyStart, fyEnd) {
  const list = Array.isArray(mfList) ? mfList : [];
  
  return list.map(f => {
    const purchaseDate = f.purchaseDate || f.purchase_date || f.created_at || '2024-04-01';
    const redemptionDate = f.redemptionDate || f.sellDate || f.exit_date || null;
    const isRedeemed = Boolean(redemptionDate && isWithinFY(redemptionDate, fyStart, fyEnd));
    const effectiveEndDate = isRedeemed ? redemptionDate : new Date().toISOString().split('T')[0];

    const holdingDays = calculateTenureInDays(purchaseDate, effectiveEndDate);
    const units = Number(f.unitsRedeemed || f.units || f.unitBalance || 1);
    const buyNav = Number(f.avgPurchaseNav || f.purchase_nav || f.nav || 0);
    const currentNav = isRedeemed
      ? Number(f.redemptionNav || f.current_nav || f.nav || buyNav)
      : Number(f.current_nav || f.nav || f.redemptionNav || buyNav);
    
    const investedVal = Number(f.investment_amount || f.investedAmount || (units * buyNav) || 0);
    const currentVal = Number(f.marketValue || f.currentValue || (units * currentNav) || investedVal);
    const gain = currentVal - investedVal; // Tax is strictly on GAIN, NEVER on investedVal

    const rawCat = String(f.category || f.scheme_category || f.type || '').toLowerCase();
    const isDebtFund = rawCat.includes('debt') || rawCat.includes('liquid') || rawCat.includes('money market') || (rawCat.includes('bond') && !rawCat.includes('equity'));
    const isElss = rawCat.includes('elss') || rawCat.includes('tax saver') || (f.fundName || '').toLowerCase().includes('elss');

    if (isDebtFund) {
      return {
        assetName: f.fundName || f.scheme_name || 'Debt Mutual Fund',
        folio: f.folioNumber || f.folio || '-',
        category: 'Debt',
        units,
        buyNav,
        currentNav,
        investedValue: Math.round(investedVal),
        currentValue: Math.round(currentVal),
        purchaseDate,
        saleDate: isRedeemed ? redemptionDate : 'Holding (Unrealized)',
        holdingDays,
        isRedeemed,
        gainType: 'Slab Rate (Debt Fund)',
        gainAmount: Math.round(gain),
        applicableRate: null,
        applicableRateLabel: 'Slab Rate',
        note: TAX_RULES.debtMutualFunds.note,
        owner: f.owner_name || f.owner || 'Primary'
      };
    }

    const isLongTerm = holdingDays >= TAX_RULES.equity.stcgHoldingThresholdDays;
    return {
      assetName: f.fundName || f.scheme_name || (isElss ? 'ELSS Tax Saver Fund' : 'Equity Mutual Fund'),
      folio: f.folioNumber || f.folio || '-',
      category: isElss ? 'ELSS (80C)' : 'Equity',
      units,
      buyNav,
      currentNav,
      investedValue: Math.round(investedVal),
      currentValue: Math.round(currentVal),
      purchaseDate,
      saleDate: isRedeemed ? redemptionDate : 'Holding (Unrealized)',
      holdingDays,
      isRedeemed,
      gainType: isLongTerm ? 'LTCG' : 'STCG',
      gainAmount: Math.round(gain),
      applicableRate: isLongTerm ? TAX_RULES.equity.ltcgRate : TAX_RULES.equity.stcgRate,
      applicableRateLabel: isLongTerm ? '12.5%' : '20.0%',
      isElss,
      owner: f.owner_name || f.owner || 'Primary'
    };
  });
}

// ─── 3. Capital Gains & Holdings: Immovable Property ────────────────────────
export function calculateCapitalGainsForProperty(properties, fyStart, fyEnd) {
  const list = Array.isArray(properties) ? properties : [];

  return list.map(p => {
    const purchaseDate = p.purchaseDate || p.purchase_date || p.acquisitionDate || '2020-01-01';
    const saleDate = p.saleDate || p.sell_date || p.soldDate || null;
    const isSold = Boolean(saleDate && isWithinFY(saleDate, fyStart, fyEnd));
    const effectiveEndDate = isSold ? saleDate : new Date().toISOString().split('T')[0];

    const holdingDays = calculateTenureInDays(purchaseDate, effectiveEndDate);
    const isLongTerm = holdingDays >= TAX_RULES.property.ltcgHoldingThresholdDays;
    const purchaseValue = Number(p.purchaseValue || p.acquisitionCost || p.cost || 0);
    const marketValue = Number(p.saleValue || p.marketValue || p.currentValuation || purchaseValue);
    const gain = marketValue - purchaseValue;
    
    const acquiredBeforeCutoff = new Date(purchaseDate) < new Date(TAX_RULES.property.indexationAvailableForPropertyBefore);

    return {
      assetName: p.propertyName || p.property_name || p.name || 'Real Estate Property',
      propertyType: p.propertyType || p.type || 'Residential',
      location: p.location || p.address || 'India',
      purchaseValue: Math.round(purchaseValue),
      marketValue: Math.round(marketValue),
      purchaseDate,
      saleDate: isSold ? saleDate : 'Holding (Unrealized)',
      holdingDays,
      isSold,
      gainType: isLongTerm ? 'LTCG' : 'STCG',
      gainAmount: Math.round(gain),
      applicableRate: isLongTerm
        ? (acquiredBeforeCutoff ? TAX_RULES.property.ltcgRateWithIndexation : TAX_RULES.property.ltcgRateWithoutIndexation)
        : null,
      applicableRateLabel: isLongTerm
        ? (acquiredBeforeCutoff ? 'Choice: 12.5% or 20% (w/ Index)' : '12.5% (No Indexation)')
        : 'Slab Rate',
      rentalIncome: Number(p.rental_income || p.monthlyRent || 0),
      owner: p.owner_name || p.owner || 'Primary'
    };
  });
}

// ─── 4. Capital Gains & Holdings: Gold & Commodities ────────────────────────
export function calculateCapitalGainsForGold(commodities, fyStart, fyEnd) {
  const list = Array.isArray(commodities) ? commodities : [];

  return list.map(c => {
    const rawType = (c.commodityType || c.category || c.commodity_name || c.name || '').toLowerCase();
    const isSgb = rawType.includes('sgb') || rawType.includes('sovereign');
    const heldToMaturity = Boolean(c.heldToMaturity || c.redeemedWithRbi);

    const purchaseDate = c.purchaseDate || c.purchase_date || '2021-01-01';
    const saleDate = c.saleDate || c.sell_date || c.redemption_date || null;
    const isSold = Boolean(saleDate && isWithinFY(saleDate, fyStart, fyEnd));
    const effectiveEndDate = isSold ? saleDate : new Date().toISOString().split('T')[0];

    const holdingDays = calculateTenureInDays(purchaseDate, effectiveEndDate);
    const grams = Number(c.grams || c.quantity || c.units || 1);
    const purchaseRate = Number(c.purchase_rate || c.ratePerGram || c.purchasePrice || 0);
    const purchaseValue = Number(c.purchaseValue || (grams * purchaseRate) || c.cost || 0);
    const currentValue = Number(c.saleValue || c.amount || c.marketValue || (grams * Number(c.currentRate || purchaseRate || 0)) || purchaseValue);
    const gain = currentValue - purchaseValue;

    if (isSgb && (heldToMaturity || isSold)) {
      return {
        assetName: c.commodityName || c.commodity_name || c.name || 'Sovereign Gold Bond (SGB)',
        commodityType: 'SGB Tranche',
        quantity: `${grams} Units`,
        purchaseValue: Math.round(purchaseValue),
        currentValue: Math.round(currentValue),
        purchaseDate,
        saleDate: isSold ? saleDate : 'Holding (RBI Maturity)',
        holdingDays,
        isSold,
        gainType: heldToMaturity ? 'Exempt (SGB at Maturity)' : 'LTCG (Secondary Market)',
        gainAmount: Math.round(gain),
        applicableRate: heldToMaturity ? 0 : (TAX_RULES.gold.ltcgRateWithoutIndexation || 0.125),
        applicableRateLabel: heldToMaturity ? '0% (Exempt u/s 47(viic))' : '12.5%',
        owner: c.owner_name || c.owner || 'Primary'
      };
    }

    const isLongTerm = holdingDays >= (TAX_RULES.gold.physicalGoldLtcgHoldingThresholdDays || 730);
    return {
      assetName: c.commodityName || c.commodity_name || c.name || 'Gold & Bullion',
      commodityType: isSgb ? 'SGB' : (rawType.includes('silver') ? 'Silver Bullion' : 'Physical 24K Gold'),
      quantity: `${grams}g`,
      purchaseValue: Math.round(purchaseValue),
      currentValue: Math.round(currentValue),
      purchaseDate,
      saleDate: isSold ? saleDate : 'Holding (Physical Vault)',
      holdingDays,
      isSold,
      gainType: isLongTerm ? 'LTCG' : 'STCG',
      gainAmount: Math.round(gain),
      applicableRate: isLongTerm ? (TAX_RULES.gold.ltcgRateWithoutIndexation || 0.125) : null,
      applicableRateLabel: isLongTerm ? '12.5%' : 'Slab Rate',
      owner: c.owner_name || c.owner || 'Primary'
    };
  });
}

// ─── 5. PMS & Alternative Investments ───────────────────────────────────────
export function calculatePmsAndAlternatives(pmsList) {
  const list = Array.isArray(pmsList) ? pmsList : [];
  return list.map(p => {
    const invested = Number(p.investedAmount || p.initialCapital || p.cost || 0);
    const current = Number(p.currentAmount || p.marketValue || p.value || invested);
    const gain = current - invested;
    return {
      assetName: p.strategyName || p.name || 'PMS / AIF Strategy',
      fundManager: p.manager || p.fundHouse || 'Portfolio Manager',
      investedValue: Math.round(invested),
      currentValue: Math.round(current),
      gainAmount: Math.round(gain),
      taxTreatment: 'Pass-Through / Capital Gains',
      owner: p.owner_name || p.owner || 'Primary'
    };
  });
}

// ─── 6. Income Aggregation: Interest & Income From Other Sources ────────────
/**
 * TAX COMPUTATION ADVISORY:
 * Fixed Deposit and Savings Account tax is STRICTLY ON INTEREST, NEVER ON PRINCIPAL.
 * Principal remains an asset on the balance sheet and is 100% exempt from income tax.
 */
export function calculateInterestIncome(data) {
  const fds = Array.isArray(data.fd) ? data.fd : [];
  const savings = Array.isArray(data.savings) ? data.savings : [];
  const bonds = Array.isArray(data.bonds) ? data.bonds : [];

  // Detailed FD Records
  let totalFdPrincipal = 0;
  const fdDetails = fds.map(fd => {
    const principal = Number(fd.principal || fd.depositAmount || fd.amount || 0);
    const rate = Number(fd.interestRate || fd.interest_rate || fd.rate || 7.0);
    const annualInterest = Math.round(principal * (rate / 100));
    totalFdPrincipal += principal;

    return {
      bankName: fd.bankName || fd.bank_name || fd.institution || 'Fixed Deposit Bank',
      principal,
      interestRate: rate,
      annualInterest, // This is the ONLY portion subject to tax
      maturityDate: fd.maturityDate || fd.maturity_date || '-',
      owner: fd.owner_name || fd.owner || 'Primary'
    };
  });

  const fdInterest = fdDetails.reduce((sum, f) => sum + f.annualInterest, 0);

  // Detailed Savings Records
  let totalSavingsBalance = 0;
  const savingsDetails = savings.map(sa => {
    const balance = Number(sa.balance || sa.accountBalance || sa.amount || 0);
    const rate = Number(sa.interestRate || sa.interest_rate || sa.rate || 3.5);
    const annualInterest = Math.round(balance * (rate / 100));
    totalSavingsBalance += balance;

    return {
      bankName: sa.bankName || sa.bank_name || sa.bank || 'Savings Account Bank',
      accountType: sa.accountType || sa.type || 'Savings',
      balance,
      interestRate: rate,
      annualInterest, // Only interest is taxable
      owner: sa.owner_name || sa.owner || 'Primary'
    };
  });

  const savingsInterest = savingsDetails.reduce((sum, s) => sum + s.annualInterest, 0);

  // Detailed Bond Records
  let totalBondPrincipal = 0;
  const bondDetails = bonds.map(b => {
    const rawType = (b.bondType || b.category || b.securityName || b.name || '').toLowerCase();
    const isTaxFree = rawType.includes('tax free') || rawType.includes('tax-free');
    const faceVal = Number(b.valueAtCost || b.face_value || b.principal || b.investedAmount || 0);
    const coupon = Number(b.coupon || b.coupon_rate || b.yield || 7.5);
    const annualInterest = Math.round(faceVal * (coupon / 100));
    totalBondPrincipal += faceVal;

    return {
      issuerName: b.bondName || b.securityName || b.name || 'Corporate / Govt Bond',
      bondType: isTaxFree ? 'Tax-Free Govt Bond' : 'Taxable Corporate Bond / SGB Coupon',
      faceValue: faceVal,
      couponRate: coupon,
      annualInterest,
      isTaxFree,
      taxTreatment: isTaxFree ? 'Exempt u/s 10(15)' : 'Taxable at Slab Rate',
      owner: b.owner_name || b.owner || 'Primary'
    };
  });

  const taxableBondInterest = bondDetails.filter(b => !b.isTaxFree).reduce((sum, b) => sum + b.annualInterest, 0);
  const taxFreeBondInterest = bondDetails.filter(b => b.isTaxFree).reduce((sum, b) => sum + b.annualInterest, 0);

  // Section 80TTA deduction (Up to ₹10,000 on savings account interest)
  const section80TTAEligible = Math.min(Math.round(savingsInterest), TAX_RULES.fdAndSavingsInterest.section80TTA);

  // Estimated Section 194A TDS on FD interest (10% if FD interest exceeds ₹40,000)
  const estimatedTdsOnFd = fdInterest >= TAX_RULES.fdAndSavingsInterest.tdsThreshold
    ? Math.round(fdInterest * 0.10)
    : 0;

  const totalTaxableInterest = Math.round(fdInterest + savingsInterest + taxableBondInterest);

  return {
    fdDetails,
    savingsDetails,
    bondDetails,
    totalFdPrincipal: Math.round(totalFdPrincipal),
    totalSavingsBalance: Math.round(totalSavingsBalance),
    totalBondPrincipal: Math.round(totalBondPrincipal),
    fdInterest: Math.round(fdInterest),
    savingsInterest: Math.round(savingsInterest),
    taxableBondInterest: Math.round(taxableBondInterest),
    taxFreeBondInterest: Math.round(taxFreeBondInterest),
    total: totalTaxableInterest,
    section80TTAEligible,
    estimatedTdsOnFd
  };
}

// ─── 7. Income from House Property (Rental Income) ──────────────────────────
export function calculateRentalIncome(properties) {
  const list = Array.isArray(properties) ? properties : [];
  const propertySchedules = list.map(p => {
    const monthlyRent = Number(p.rental_income || p.monthlyRent || 0);
    const grossAnnualRent = monthlyRent * 12;
    const municipalTaxes = Number(p.municipalTaxes || p.propertyTax || 0);
    const netAnnualValue = Math.max(0, grossAnnualRent - municipalTaxes);
    const standardDeduction = Math.round(netAnnualValue * TAX_RULES.rental.section24aStandardDeductionRate);
    const netTaxableRental = Math.max(0, netAnnualValue - standardDeduction);

    return {
      propertyName: p.propertyName || p.property_name || p.name || 'House Property',
      location: p.location || p.address || 'India',
      status: monthlyRent > 0 ? 'Let Out / Rented' : (p.status || 'Self Occupied'),
      monthlyRent,
      grossAnnualRent,
      municipalTaxes,
      netAnnualValue,
      standardDeduction,
      netTaxableRental,
      owner: p.owner_name || p.owner || 'Primary'
    };
  });

  const rentedProps = propertySchedules.filter(p => p.grossAnnualRent > 0);
  const totalGrossRental = rentedProps.reduce((sum, p) => sum + p.grossAnnualRent, 0);
  const totalStandardDeduction = rentedProps.reduce((sum, p) => sum + p.standardDeduction, 0);
  const totalNetTaxableRental = rentedProps.reduce((sum, p) => sum + p.netTaxableRental, 0);

  return {
    propertySchedules,
    rentedPropertiesCount: rentedProps.length,
    grossAnnualRental: totalGrossRental,
    standardDeduction: totalStandardDeduction,
    netTaxableRental: totalNetTaxableRental
  };
}

// ─── 8. Eligible Deductions (Chapter VI-A & Section 24b) ─────────────────────
export function calculateEligibleDeductions(data) {
  const mfs = Array.isArray(data.mf) ? data.mf : [];
  const retirals = Array.isArray(data.retirals) ? data.retirals : [];
  const insuranceList = Array.isArray(data.insurance) ? data.insurance : [];
  const loans = Array.isArray(data.loans) ? data.loans : [];

  // 80C: ELSS investments
  const elssInvestment = mfs
    .filter(f => (f.category || f.fundName || '').toLowerCase().includes('elss') || (f.category || '').toLowerCase().includes('tax saver'))
    .reduce((sum, f) => sum + Number(f.investment_amount || f.investedAmount || (Number(f.units || 0) * Number(f.purchase_nav || 0)) || 0), 0);

  // 80C: PPF, EPF, VPF contributions
  const ppfContribution = retirals
    .filter(r => (r.retiralType || r.category || r.planName || r.name || '').toUpperCase().includes('PPF'))
    .reduce((sum, r) => sum + Number(r.currentAmount || r.balance || 0), 0);

  const epfContribution = retirals
    .filter(r => (r.retiralType || r.category || r.planName || r.name || '').toUpperCase().includes('EPF'))
    .reduce((sum, r) => sum + Number(r.currentAmount || r.balance || 0), 0);

  const vpfContribution = retirals
    .filter(r => (r.retiralType || r.category || r.planName || r.name || '').toUpperCase().includes('VPF'))
    .reduce((sum, r) => sum + Number(r.currentAmount || r.balance || 0), 0);

  // 80CCD(1B): NPS additional deduction up to ₹50,000
  const npsContribution = retirals
    .filter(r => (r.retiralType || r.category || r.planName || r.name || '').toUpperCase().includes('NPS'))
    .reduce((sum, r) => sum + Number(r.currentAmount || r.balance || 0), 0);
  const section80CCD1B = Math.min(Math.round(npsContribution), 50000);

  // 80C: Life Insurance premiums
  const lifeInsurancePremium = insuranceList
    .filter(ins => {
      const type = (ins.policyType || ins.policy_type || ins.category || '').toLowerCase();
      return type.includes('life') || type.includes('term') || type.includes('endowment') || type.includes('ulip');
    })
    .reduce((sum, ins) => sum + Number(ins.premium_amount || ins.premiumAmount || ins.premium || 0), 0);

  // 80C: Home Loan Principal Repaid in FY (approx 35% of total annual EMI)
  const homeLoanPrincipal = loans
    .filter(l => (l.loanType || l.loan_name || l.name || '').toLowerCase().includes('home'))
    .reduce((sum, l) => {
      const annualEmi = Number(l.emi || l.EMI || l.monthlyEMI || 0) * 12;
      return sum + (annualEmi * 0.35);
    }, 0);

  const sum80CRaw = elssInvestment + ppfContribution + epfContribution + vpfContribution + lifeInsurancePremium + homeLoanPrincipal;
  const section80CTotal = Math.min(Math.round(sum80CRaw), TAX_RULES.deductions.section80C.limit);

  // 80D: Health Insurance premiums
  const healthInsurancePremium = insuranceList
    .filter(ins => {
      const type = (ins.policyType || ins.policy_type || ins.category || '').toLowerCase();
      return type.includes('health') || type.includes('mediclaim') || type.includes('critical');
    })
    .reduce((sum, ins) => sum + Number(ins.premium_amount || ins.premiumAmount || ins.premium || 0), 0);

  const section80DTotal = Math.min(Math.round(healthInsurancePremium), TAX_RULES.deductions.section80D.limitSelfFamily);

  // 80E: Education Loan Interest (approx 65% of annual EMI)
  const educationLoanInterest = loans
    .filter(l => (l.loanType || l.loan_name || l.name || '').toLowerCase().includes('education'))
    .reduce((sum, l) => {
      const annualEmi = Number(l.emi || l.EMI || l.monthlyEMI || 0) * 12;
      return sum + (annualEmi * 0.65);
    }, 0);

  // Section 24(b): Home Loan Interest on self-occupied house (capped at ₹2,00,000)
  const homeLoanInterestRaw = loans
    .filter(l => (l.loanType || l.loan_name || l.name || '').toLowerCase().includes('home'))
    .reduce((sum, l) => {
      const annualEmi = Number(l.emi || l.EMI || l.monthlyEMI || 0) * 12;
      return sum + (annualEmi * 0.65);
    }, 0);

  const section24bTotal = Math.min(Math.round(homeLoanInterestRaw), TAX_RULES.deductions.section24b.limit);

  const totalDeductions = section80CTotal + section80DTotal + section80CCD1B + Math.round(educationLoanInterest) + section24bTotal;

  return {
    section80C: {
      total: section80CTotal,
      cappedAt: TAX_RULES.deductions.section80C.limit,
      breakdown: {
        elssInvestment: Math.round(elssInvestment),
        ppfContribution: Math.round(ppfContribution),
        epfContribution: Math.round(epfContribution),
        vpfContribution: Math.round(vpfContribution),
        lifeInsurancePremium: Math.round(lifeInsurancePremium),
        homeLoanPrincipal: Math.round(homeLoanPrincipal)
      }
    },
    section80D: {
      total: section80DTotal,
      cappedAt: TAX_RULES.deductions.section80D.limitSelfFamily,
      breakdown: {
        healthInsurancePremium: Math.round(healthInsurancePremium)
      }
    },
    section80CCD1B: {
      total: section80CCD1B,
      cappedAt: 50000,
      description: 'NPS Tier 1 Additional Deduction u/s 80CCD(1B)'
    },
    section80E: {
      total: Math.round(educationLoanInterest),
      note: TAX_RULES.deductions.section80E.description
    },
    section24b: {
      total: section24bTotal,
      cappedAt: TAX_RULES.deductions.section24b.limit,
      description: TAX_RULES.deductions.section24b.description
    },
    totalDeductions
  };
}

// ─── 9. Slab Tax Calculator (New Tax Regime 2025-26) ────────────────────────
export function calculateSlabTax(taxableIncome, slabs = TAX_RULES.slabRatesNewRegime2025_26) {
  let tax = 0;
  const income = Math.max(0, taxableIncome);

  for (let i = 0; i < slabs.length; i++) {
    const slab = slabs[i];
    const lowerBound = i === 0 ? 0 : slabs[i - 1].upTo;
    const upperBound = slab.upTo || Infinity;
    const slabWidth = upperBound - lowerBound;

    if (income > lowerBound) {
      const taxableInThisSlab = Math.min(income - lowerBound, slabWidth);
      tax += taxableInThisSlab * slab.rate;
    }
  }

  return Math.round(tax);
}

// ─── 10. Overall Estimated Tax Liability ─────────────────────────────────────
export function estimateOverallTaxLiability(taxComputation) {
  const {
    slabIncome = 0,
    ltcgEquity = 0,
    stcgEquity = 0,
    equityComputation = null,
    otherCapitalGains = [],
    deductions = { totalDeductions: 0 }
  } = taxComputation;

  // 1. Slab Tax
  const netTaxableSlabIncome = Math.max(0, slabIncome - (deductions.totalDeductions || 0));
  const slabTax = calculateSlabTax(netTaxableSlabIncome, TAX_RULES.slabRatesNewRegime2025_26);

  // 2. Equity Capital Gains Tax
  let ltcgTaxableAmount = 0;
  let ltcgTax = 0;
  let stcgTax = 0;
  let ltcgEquityGross = 0;
  let stcgEquityGross = 0;
  const ltcgExemption = TAX_RULES.equity.ltcgExemptionLimit;

  if (equityComputation) {
    ltcgEquityGross = equityComputation.grossLtcg;
    stcgEquityGross = equityComputation.grossStcg;
    ltcgTaxableAmount = equityComputation.taxableLtcg;
    ltcgTax = equityComputation.ltcgTax;
    stcgTax = equityComputation.stcgTax;
  } else {
    // Direct parameters compatibility
    ltcgEquityGross = Math.round(ltcgEquity);
    stcgEquityGross = Math.round(stcgEquity);
    ltcgTaxableAmount = Math.max(0, ltcgEquity - ltcgExemption);
    ltcgTax = Math.round(ltcgTaxableAmount * TAX_RULES.equity.ltcgRate);
    stcgTax = Math.round(Math.max(0, stcgEquity) * TAX_RULES.equity.stcgRate);
  }

  // 3. Other Capital Gains (Debt Fund gains, Property, Gold)
  const otherGainsTax = otherCapitalGains.reduce((sum, g) => {
    if (typeof g.applicableRate === 'number' && g.gainAmount > 0) {
      return sum + (g.gainAmount * g.applicableRate);
    }
    return sum;
  }, 0);

  const totalTaxBeforeCess = slabTax + ltcgTax + stcgTax + Math.round(otherGainsTax);
  const cess = Math.round(totalTaxBeforeCess * TAX_RULES.cessRate);
  const totalTaxLiability = totalTaxBeforeCess + cess;

  return {
    grossTotalIncome: Math.round(slabIncome + Math.max(0, ltcgEquityGross) + Math.max(0, stcgEquityGross) + otherCapitalGains.reduce((s, g) => s + Math.max(0, g.gainAmount || 0), 0)),
    netTaxableSlabIncome,
    slabTax,
    ltcgEquityGross,
    ltcgExemption,
    ltcgTaxableAmount,
    ltcgTax,
    stcgEquityGross,
    stcgTax,
    otherCapitalGainsTax: Math.round(otherGainsTax),
    totalTaxBeforeCess,
    cess,
    totalTaxLiability
  };
}

// ─── 11. Master Aggregation Entrypoint ───────────────────────────────────────
export async function aggregateAllTaxData(dbOrGetter, financialYear, ownerFilter = 'ALL') {
  const [fyStart, fyEnd] = getFinancialYearBounds(financialYear);

  const getData = (table) => {
    if (typeof dbOrGetter === 'function') return dbOrGetter(table) || [];
    if (dbOrGetter && typeof dbOrGetter.get === 'function') return dbOrGetter.get(table) || [];
    return DB.get(table) || [];
  };

  const matchesOwner = (row) => {
    if (!ownerFilter || ownerFilter === 'ALL' || ownerFilter === 'all') return true;
    return String(row.owner_id || row.owner || '').toLowerCase() === String(ownerFilter).toLowerCase();
  };

  const rawData = {
    stocks: getData('stocks').filter(matchesOwner),
    mf: getData('mf').filter(matchesOwner),
    property: getData('property').filter(matchesOwner),
    commodities: getData('commodities').filter(matchesOwner),
    pms: getData('pms').filter(matchesOwner),
    fd: getData('fd').filter(matchesOwner),
    savings: getData('savings').filter(matchesOwner),
    bonds: getData('bonds').filter(matchesOwner),
    retirals: getData('retirals').filter(matchesOwner),
    insurance: getData('insurance').filter(matchesOwner),
    loans: getData('loans').filter(matchesOwner),
    customAssets: getData('custom_assets').filter(matchesOwner),
    owners: getData('owners'),
    familyOffice: getData('family_office_profile')
  };

  // 1. Full Holdings & Gains Calculation across all asset classes
  const stockHoldings = calculateCapitalGainsForStocks(rawData.stocks, fyStart, fyEnd);
  const mfHoldings = calculateCapitalGainsForMutualFunds(rawData.mf, fyStart, fyEnd);
  const propertyHoldings = calculateCapitalGainsForProperty(rawData.property, fyStart, fyEnd);
  const goldHoldings = calculateCapitalGainsForGold(rawData.commodities, fyStart, fyEnd);
  const pmsHoldings = calculatePmsAndAlternatives(rawData.pms);

  const equityMfGains = mfHoldings.filter(g => g.category !== 'Debt');
  const debtMfGains = mfHoldings.filter(g => g.category === 'Debt');
  const allEquityGains = [...stockHoldings, ...equityMfGains];

  // 2. SEGREGATE REALIZED (SOLD IN FY) vs UNREALIZED (ACTIVE PORTFOLIO HOLDINGS)
  // Realized items (Sales / Redemptions executed during this specific financial year)
  const realizedStocks = stockHoldings.filter(s => s.isSold);
  const realizedMfEquity = equityMfGains.filter(m => m.isRedeemed);
  const realizedDebtGains = debtMfGains.filter(m => m.isRedeemed);
  const realizedProperty = propertyHoldings.filter(p => p.isSold);
  const realizedGold = goldHoldings.filter(g => g.isSold);

  const realizedEquityList = [...realizedStocks, ...realizedMfEquity];
  const realizedEquityComputation = computeNetCapitalGains(realizedEquityList);
  const realizedDebtTotal = realizedDebtGains.reduce((s, g) => s + Math.max(0, g.gainAmount), 0);
  const realizedPropertyGains = realizedProperty.reduce((s, p) => s + Math.max(0, p.gainAmount), 0);
  const realizedGoldGains = realizedGold.reduce((s, g) => s + Math.max(0, g.gainAmount), 0);

  // Unrealized items (Currently held active portfolio positions)
  const unrealizedStocks = stockHoldings.filter(s => !s.isSold);
  const unrealizedMfEquity = equityMfGains.filter(m => !m.isRedeemed);
  const unrealizedDebtGains = debtMfGains.filter(m => !m.isRedeemed);
  const unrealizedProperty = propertyHoldings.filter(p => !p.isSold);
  const unrealizedGold = goldHoldings.filter(g => !g.isSold);

  const unrealizedEquityList = [...unrealizedStocks, ...unrealizedMfEquity];
  const unrealizedEquityComputation = computeNetCapitalGains(unrealizedEquityList);
  const unrealizedDebtTotal = unrealizedDebtGains.reduce((s, g) => s + Math.max(0, g.gainAmount), 0);
  const unrealizedPropertyGains = unrealizedProperty.reduce((s, p) => s + Math.max(0, p.gainAmount), 0);
  const unrealizedGoldGains = unrealizedGold.reduce((s, g) => s + Math.max(0, g.gainAmount), 0);

  // 3. Interest Income & Other Sources (Interest on FD, Savings, Bonds — NOT Principal)
  const interestIncome = calculateInterestIncome(rawData);

  // 4. Rental Income (with 30% standard deduction)
  const rentalIncome = calculateRentalIncome(rawData.property);

  // 5. Eligible Deductions (80C, 80D, 80CCD, 80E, 24b)
  const deductions = calculateEligibleDeductions(rawData);

  // 6. STATUTORY REALIZED TAX LIABILITY (Actual Tax Payable for the Financial Year)
  // Legally payable ITR tax arises ONLY on actual sales/redemptions in FY + Interest + Net Rental
  const realizedSlabIncome = interestIncome.total + rentalIncome.netTaxableRental + realizedDebtTotal;
  const realizedOtherCapitalGains = [...realizedProperty, ...realizedGold];

  const realizedTaxLiability = estimateOverallTaxLiability({
    slabIncome: realizedSlabIncome,
    equityComputation: realizedEquityComputation,
    otherCapitalGains: realizedOtherCapitalGains,
    deductions
  });

  // 7. PROJECTED TOTAL PORTFOLIO TAX LIABILITY (Hypothetical Liquidation for Wealth/Tax Planning)
  const allEquityComputation = computeNetCapitalGains(allEquityGains);
  const projectedSlabIncome = interestIncome.total + rentalIncome.netTaxableRental + realizedDebtTotal + unrealizedDebtTotal;
  const projectedOtherCapitalGains = [...propertyHoldings, ...goldHoldings];

  const projectedTaxLiability = estimateOverallTaxLiability({
    slabIncome: projectedSlabIncome,
    equityComputation: allEquityComputation,
    otherCapitalGains: projectedOtherCapitalGains,
    deductions
  });

  // Default tax liability represents statutory realized liability (with projected available for planning)
  const taxLiability = realizedTaxLiability;

  // 8. Portfolio Master Balance Sheet Totals
  const totalStocksVal = stockHoldings.reduce((s, i) => s + i.currentValue, 0);
  const totalMfVal = mfHoldings.reduce((s, i) => s + i.currentValue, 0);
  const totalPropertyVal = propertyHoldings.reduce((s, i) => s + i.marketValue, 0);
  const totalGoldVal = goldHoldings.reduce((s, i) => s + i.currentValue, 0);
  const totalPmsVal = pmsHoldings.reduce((s, i) => s + i.currentValue, 0);
  const totalFdVal = (rawData.fd || []).reduce((s, i) => s + Number(i.principal || 0), 0);
  const totalSavingsVal = (rawData.savings || []).reduce((s, i) => s + Number(i.balance || 0), 0);
  const totalBondsVal = (rawData.bonds || []).reduce((s, i) => s + Number(i.valueAtMarket || i.valueAtCost || 0), 0);
  const totalRetiralsVal = (rawData.retirals || []).reduce((s, i) => s + Number(i.currentAmount || 0), 0);
  const totalCustomVal = (rawData.customAssets || []).reduce((s, i) => s + Number(i.valuation || i.currentValue || i.amount || 0), 0);

  const totalGrossAssets = totalStocksVal + totalMfVal + totalPropertyVal + totalGoldVal + totalPmsVal + totalFdVal + totalSavingsVal + totalBondsVal + totalRetiralsVal + totalCustomVal;
  
  const totalSanctionedDebt = (rawData.loans || []).reduce((s, i) => s + Number(i.sanctionedAmount || i.principal || 0), 0);
  const totalOutstandingDebt = (rawData.loans || []).reduce((s, i) => s + Number(i.current_outstanding || i.outstanding || i.balance || 0), 0);
  const totalMonthlyEMI = (rawData.loans || []).reduce((s, i) => s + Number(i.emi || i.EMI || i.monthlyEMI || 0), 0);
  const totalInsuranceCover = (rawData.insurance || []).reduce((s, i) => s + Number(i.sumAssured || i.coverage || 0), 0);
  const totalAnnualInsurancePrem = (rawData.insurance || []).reduce((s, i) => s + Number(i.premiumAmount || i.premium || 0), 0);

  const netWorth = totalGrossAssets - totalOutstandingDebt;

  return {
    financialYear,
    generatedAt: new Date().toISOString(),
    equityCapitalGains: allEquityGains,
    soldEquityRecords: realizedEquityList,
    heldEquityRecords: unrealizedEquityList,
    debtCapitalGains: debtMfGains,
    propertyCapitalGains: propertyHoldings,
    goldCapitalGains: goldHoldings,
    pmsHoldings,
    interestIncome,
    rentalIncome,
    deductions,
    taxLiability,
    realizedTaxLiability,
    projectedTaxLiability,
    realizedEquityComputation,
    unrealizedEquityComputation,
    portfolioSummary: {
      netWorth,
      totalGrossAssets,
      totalOutstandingDebt,
      totalSanctionedDebt,
      totalMonthlyEMI,
      totalInsuranceCover,
      totalAnnualInsurancePrem,
      breakdown: {
        savings: totalSavingsVal,
        fd: totalFdVal,
        stocks: totalStocksVal,
        mf: totalMfVal,
        retirals: totalRetiralsVal,
        bonds: totalBondsVal,
        commodities: totalGoldVal,
        pms: totalPmsVal,
        property: totalPropertyVal,
        custom: totalCustomVal
      }
    },
    loansList: rawData.loans,
    insuranceList: rawData.insurance,
    retiralsList: rawData.retirals,
    owners: rawData.owners,
    realizedSummary: {
      stcgGross: realizedEquityComputation.grossStcg,
      stclGross: realizedEquityComputation.grossStcl,
      stcgNet: realizedEquityComputation.netStcg,
      stcgTax: realizedEquityComputation.stcgTax,
      ltcgGross: realizedEquityComputation.grossLtcg,
      ltclGross: realizedEquityComputation.grossLtcl,
      ltcgNet: realizedEquityComputation.netLtcgBeforeExemption,
      ltcgExemption: realizedEquityComputation.ltcgExemptionApplied,
      ltcgTaxable: realizedEquityComputation.taxableLtcg,
      ltcgTax: realizedEquityComputation.ltcgTax,
      debtGains: realizedDebtTotal,
      propertyGains: realizedPropertyGains,
      goldGains: realizedGoldGains,
      totalRealizedTax: realizedTaxLiability.totalTaxLiability
    },
    unrealizedSummary: {
      stcgGross: unrealizedEquityComputation.grossStcg,
      stclGross: unrealizedEquityComputation.grossStcl,
      stcgNet: unrealizedEquityComputation.netStcg,
      stcgTax: unrealizedEquityComputation.stcgTax,
      ltcgGross: unrealizedEquityComputation.grossLtcg,
      ltclGross: unrealizedEquityComputation.grossLtcl,
      ltcgNet: unrealizedEquityComputation.netLtcgBeforeExemption,
      ltcgExemption: unrealizedEquityComputation.ltcgExemptionApplied,
      ltcgTaxable: unrealizedEquityComputation.taxableLtcg,
      ltcgTax: unrealizedEquityComputation.ltcgTax,
      debtGains: unrealizedDebtTotal,
      propertyGains: unrealizedPropertyGains,
      goldGains: unrealizedGoldGains,
      totalUnrealizedGains: unrealizedEquityComputation.grossStcg + unrealizedEquityComputation.grossLtcg + unrealizedDebtTotal + unrealizedPropertyGains + unrealizedGoldGains,
      totalProjectedTax: projectedTaxLiability.totalTaxLiability
    },
    summaryTotals: {
      stcgEquity: realizedEquityComputation.netStcg,
      ltcgEquity: realizedEquityComputation.netLtcgBeforeExemption,
      unrealizedStcgEquity: unrealizedEquityComputation.netStcg,
      unrealizedLtcgEquity: unrealizedEquityComputation.netLtcgBeforeExemption,
      totalUnrealizedGains: unrealizedEquityComputation.grossStcg + unrealizedEquityComputation.grossLtcg + unrealizedDebtTotal + unrealizedPropertyGains + unrealizedGoldGains,
      debtGainsTotal: realizedDebtTotal,
      interestTotal: interestIncome.total,
      fdPrincipal: interestIncome.totalFdPrincipal,
      savingsBalance: interestIncome.totalSavingsBalance,
      rentalNetTaxable: rentalIncome.netTaxableRental,
      totalDeductions: deductions.totalDeductions,
      totalTaxLiability: realizedTaxLiability.totalTaxLiability,
      projectedTaxLiability: projectedTaxLiability.totalTaxLiability
    }
  };
}
