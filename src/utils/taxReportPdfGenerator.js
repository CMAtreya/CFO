/**
 * MyCFO — Master Professional Tax Report PDF Generator
 * Generates an exhaustive, CA-grade 14-page Tax Computation Statement & Portfolio Audit
 * covering every asset class, liability, retiral, insurance policy, and interest stream.
 */

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { formatIndianNumber } from './numberFormat';

// Color Palette Constants
const COLOR_EMERALD = rgb(0.0, 0.27, 0.19); // #004532 Deep Emerald
const COLOR_EMERALD_LIGHT = rgb(0.94, 0.97, 0.95);
const COLOR_EMERALD_ACCENT = rgb(0.08, 0.48, 0.35);
const COLOR_TEXT_PRIMARY = rgb(0.1, 0.11, 0.1);
const COLOR_TEXT_MUTED = rgb(0.38, 0.42, 0.39);
const COLOR_BORDER = rgb(0.85, 0.88, 0.86);
const COLOR_RED = rgb(0.78, 0.15, 0.15);
const COLOR_GOLD = rgb(0.45, 0.36, 0.0);

const TOTAL_PAGES = 14;

function formatDateShort(dateStr) {
  if (!dateStr || dateStr === 'Holding (Unrealized)') return 'Holding';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function safeString(val) {
  if (val === undefined || val === null) return '-';
  return String(val);
}

// ─── Header Band ────────────────────────────────────────────────────────────
function drawPageHeader(page, title, subtitle, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  
  page.drawRectangle({
    x: 0,
    y: height - 40,
    width,
    height: 40,
    color: COLOR_EMERALD
  });

  page.drawText('MyCFO Wealth Architecture - Comprehensive Tax Computation Dossier', {
    x: 40,
    y: height - 25,
    size: 9,
    font: helveticaBold,
    color: rgb(1, 1, 1)
  });

  const startYr = parseInt(financialYear?.split('-')[0]) || 2025;
  page.drawText(`FY ${financialYear} (AY ${startYr + 1}-${String(startYr + 2).slice(-2)})`, {
    x: width - 140,
    y: height - 25,
    size: 9,
    font: helvetica,
    color: rgb(0.8, 0.95, 0.88)
  });

  page.drawText(title, {
    x: 40,
    y: height - 70,
    size: 13,
    font: helveticaBold,
    color: COLOR_EMERALD
  });

  if (subtitle) {
    page.drawText(subtitle, {
      x: 40,
      y: height - 85,
      size: 8,
      font: helvetica,
      color: COLOR_TEXT_MUTED
    });
  }

  page.drawLine({
    start: { x: 40, y: height - 95 },
    end: { x: width - 40, y: height - 95 },
    thickness: 1,
    color: COLOR_BORDER
  });
}

// ─── Footer Band ────────────────────────────────────────────────────────────
function drawPageFooter(page, pageNum, { helvetica }) {
  const { width } = page.getSize();
  page.drawLine({
    start: { x: 40, y: 35 },
    end: { x: width - 40, y: 35 },
    thickness: 0.5,
    color: COLOR_BORDER
  });

  page.drawText('Confidential * Comprehensive CA-Grade Portfolio & Tax Computation Dossier under Income Tax Act, 1961', {
    x: 40,
    y: 22,
    size: 7,
    font: helvetica,
    color: COLOR_TEXT_MUTED
  });

  page.drawText(`Page ${pageNum} of ${TOTAL_PAGES}`, {
    x: width - 85,
    y: 22,
    size: 7.5,
    font: helvetica,
    color: COLOR_TEXT_MUTED
  });
}

// ─── Reusable Schedule Table Renderer ───────────────────────────────────────
function drawScheduleTable(page, {
  title,
  subtitle,
  pageNum,
  financialYear,
  columns,
  data,
  totalLabel = 'Total Value / Gains',
  totalSumKey = 'gainAmount',
  noteText = '',
  helveticaBold,
  helvetica
}) {
  const { width, height } = page.getSize();
  drawPageHeader(page, title, subtitle, financialYear, { helveticaBold, helvetica });

  let y = height - 120;

  // Header Row
  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD });
  columns.forEach(col => {
    page.drawText(col.label, { x: col.x, y: y + 2, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  });
  y -= 22;

  let totalAmount = 0;

  if (!data || data.length === 0) {
    page.drawRectangle({ x: 40, y: y - 30, width: width - 80, height: 35, color: COLOR_EMERALD_LIGHT });
    page.drawText('No assets or transaction records registered in this schedule category.', {
      x: 55,
      y: y - 18,
      size: 8.5,
      font: helvetica,
      color: COLOR_TEXT_MUTED
    });
    y -= 50;
  } else {
    data.slice(0, 18).forEach((row, idx) => {
      if (y < 90) return;
      const isEven = idx % 2 === 0;
      if (isEven) {
        page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 17, color: COLOR_EMERALD_LIGHT });
      }

      columns.forEach(col => {
        let val = row[col.key];
        if (col.formatter) {
          val = col.formatter(val, row);
        }
        const textStr = safeString(val).substring(0, col.maxLen || 32);
        const font = col.bold ? helveticaBold : helvetica;
        const color = (col.key === 'gainAmount' && row.gainAmount < 0) ? COLOR_RED : (col.color || COLOR_TEXT_PRIMARY);

        page.drawText(textStr, {
          x: col.x,
          y,
          size: 7.5,
          font,
          color
        });
      });

      const numVal = Number(row[totalSumKey] ?? row.gainAmount ?? row.currentValue ?? row.amount ?? 0);
      totalAmount += isNaN(numVal) ? 0 : numVal;
      y -= 17;
    });

    // Total Row
    y -= 5;
    page.drawLine({ start: { x: 40, y: y + 12 }, end: { x: width - 40, y: y + 12 }, thickness: 1, color: COLOR_EMERALD });
    page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    page.drawText(totalLabel, { x: 50, y: y + 1, size: 8, font: helveticaBold, color: COLOR_EMERALD });
    page.drawText(`Rs. ${formatIndianNumber(totalAmount)}`, { x: width - 130, y: y + 1, size: 8.5, font: helveticaBold, color: totalAmount < 0 ? COLOR_RED : COLOR_EMERALD });
    y -= 25;
  }

  if (noteText) {
    page.drawRectangle({ x: 40, y: y - 25, width: width - 80, height: 30, color: rgb(0.96, 0.97, 0.96), borderColor: COLOR_BORDER, borderWidth: 0.8 });
    page.drawText(`Statutory Note: ${noteText}`, { x: 50, y: y - 15, size: 7, font: helvetica, color: COLOR_TEXT_MUTED });
  }

  drawPageFooter(page, pageNum, { helvetica });
}

// ─── 1. Cover Page ──────────────────────────────────────────────────────────
function drawCoverPage(page, { userName, financialYear, helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  const startYr = parseInt(financialYear?.split('-')[0]) || 2025;

  page.drawRectangle({
    x: 0,
    y: height - 210,
    width,
    height: 210,
    color: COLOR_EMERALD
  });

  page.drawRectangle({
    x: 0,
    y: height - 215,
    width,
    height: 5,
    color: COLOR_EMERALD_ACCENT
  });

  page.drawText('MyCFO', {
    x: 50,
    y: height - 75,
    size: 32,
    font: helveticaBold,
    color: rgb(1, 1, 1)
  });

  page.drawText('Comprehensive Tax Computation Statement & Portfolio Audit', {
    x: 50,
    y: height - 110,
    size: 15,
    font: helveticaBold,
    color: rgb(1, 1, 1)
  });

  page.drawText(`Assessment Year ${startYr + 1}-${String(startYr + 2).slice(-2)} | Financial Year ${financialYear}`, {
    x: 50,
    y: height - 135,
    size: 11,
    font: helvetica,
    color: rgb(0.85, 0.95, 0.9)
  });

  page.drawText('Prepared in accordance with the Indian Income Tax Act, 1961 & Post-July 2024 Budget Amendments', {
    x: 50,
    y: height - 160,
    size: 8.5,
    font: helvetica,
    color: rgb(0.7, 0.88, 0.8)
  });

  // Taxpayer Info
  page.drawText('TAXPAYER / FAMILY PORTFOLIO', { x: 50, y: height - 255, size: 9, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(userName || 'Family Portfolio Client', { x: 50, y: height - 275, size: 16, font: helveticaBold, color: COLOR_TEXT_PRIMARY });

  const genDateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  page.drawText(`Generated On: ${genDateStr} | Base Currency: INR (Rs.)`, { x: 50, y: height - 295, size: 8.5, font: helvetica, color: COLOR_TEXT_MUTED });

  // Table of Contents (All 14 Pages)
  page.drawRectangle({
    x: 50,
    y: height - 640,
    width: width - 100,
    height: 320,
    color: COLOR_EMERALD_LIGHT,
    borderColor: COLOR_BORDER,
    borderWidth: 1
  });

  page.drawText('COMPREHENSIVE TABLE OF CONTENTS', { x: 70, y: height - 340, size: 10, font: helveticaBold, color: COLOR_EMERALD });

  const tocItems = [
    { num: '1', title: 'Executive Summary & Tax Liability Overview', page: '2' },
    { num: '2', title: 'Master Asset Allocation & Net Worth Audit (All 10 Classes)', page: '3' },
    { num: '3', title: 'Schedule CG - Part A: Direct Equities & Stocks (u/s 111A & 112A)', page: '4' },
    { num: '4', title: 'Schedule CG - Part B: Equity Mutual Funds & ELSS (u/s 112A)', page: '5' },
    { num: '5', title: 'Schedule CG - Part C: Debt Mutual Funds (Section 50AA)', page: '6' },
    { num: '6', title: 'Schedule CG - Part D: Immovable Property & Real Estate', page: '7' },
    { num: '7', title: 'Schedule CG - Part E: Gold, Bullion & Sovereign Gold Bonds (SGB)', page: '8' },
    { num: '8', title: 'Schedule CG - Part F: PMS, AIF & Alternative Assets', page: '9' },
    { num: '9', title: 'Schedule OS - Income From Other Sources (FD, Savings & Bonds Interest)', page: '10' },
    { num: '10', title: 'Schedule HP - Income From House Property (Rental Income u/s 24)', page: '11' },
    { num: '11', title: 'Schedule VIA - Chapter VI-A Deductions (80C, 80D, 80CCD, 80E, 24b)', page: '12' },
    { num: '12', title: 'Schedule LIAB & INS - Loans, Amortization & Insurance Risk Cover', page: '13' },
    { num: '13', title: 'CA Final Tax Computation Sheet & Statutory Filing Notice', page: '14' }
  ];

  tocItems.forEach((item, idx) => {
    const itemY = height - 365 - (idx * 19);
    page.drawText(`${item.num}.`, { x: 70, y: itemY, size: 8, font: helveticaBold, color: COLOR_EMERALD });
    page.drawText(item.title, { x: 92, y: itemY, size: 8, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(`Page ${item.page}`, { x: width - 110, y: itemY, size: 8, font: helveticaBold, color: COLOR_TEXT_MUTED });
  });

  drawPageFooter(page, 1, { helvetica });
}

// ─── 2. Executive Summary Page ──────────────────────────────────────────────
function drawExecutiveSummary(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '1. Executive Summary & Tax Position at a Glance', 'Consolidated financial health and tax overview for the assessment year', financialYear, { helveticaBold, helvetica });

  const summary = taxData.taxLiability || {};
  let y = height - 125;

  const cardWidth = (width - 110) / 2;
  const cardHeight = 65;

  // 4 Top Metric Cards
  page.drawRectangle({ x: 40, y: y - cardHeight, width: cardWidth, height: cardHeight, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('GROSS TOTAL INCOME', { x: 52, y: y - 20, size: 8, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(`Rs. ${formatIndianNumber(summary.grossTotalIncome || 0)}`, { x: 52, y: y - 48, size: 15, font: helveticaBold, color: COLOR_EMERALD });

  page.drawRectangle({ x: 40 + cardWidth + 15, y: y - cardHeight, width: cardWidth, height: cardHeight, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('TOTAL ELIGIBLE DEDUCTIONS', { x: 52 + cardWidth + 15, y: y - 20, size: 8, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(`Rs. ${formatIndianNumber(taxData.deductions?.totalDeductions || 0)}`, { x: 52 + cardWidth + 15, y: y - 48, size: 15, font: helveticaBold, color: COLOR_TEXT_PRIMARY });

  y -= (cardHeight + 15);

  page.drawRectangle({ x: 40, y: y - cardHeight, width: cardWidth, height: cardHeight, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('NET TAXABLE SLAB INCOME', { x: 52, y: y - 20, size: 8, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(`Rs. ${formatIndianNumber(summary.netTaxableSlabIncome || 0)}`, { x: 52, y: y - 48, size: 15, font: helveticaBold, color: COLOR_TEXT_PRIMARY });

  page.drawRectangle({ x: 40 + cardWidth + 15, y: y - cardHeight, width: cardWidth, height: cardHeight, color: rgb(0.98, 0.95, 0.95), borderColor: COLOR_RED, borderWidth: 1.5 });
  page.drawText('ESTIMATED TAX LIABILITY (INCL. CESS)', { x: 52 + cardWidth + 15, y: y - 20, size: 8, font: helveticaBold, color: COLOR_RED });
  page.drawText(`Rs. ${formatIndianNumber(summary.totalTaxLiability || 0)}`, { x: 52 + cardWidth + 15, y: y - 48, size: 15, font: helveticaBold, color: COLOR_RED });

  y -= (cardHeight + 35);

  page.drawText('TAX HEAD BREAKDOWN SUMMARY', { x: 40, y, size: 10, font: helveticaBold, color: COLOR_EMERALD });
  y -= 15;

  page.drawRectangle({ x: 40, y: y - 18, width: width - 80, height: 22, color: COLOR_EMERALD });
  page.drawText('Income Head / Capital Gain Category', { x: 50, y: y - 12, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Gross Amount', { x: 290, y: y - 12, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Exemption / Deductions', { x: 390, y: y - 12, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Estimated Tax', { x: 495, y: y - 12, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 25;

  const rows = [
    { label: 'Income from Interest & Other Sources (Schedule OS, Interest Only)', gross: taxData.interestIncome?.total || 0, ded: taxData.interestIncome?.section80TTAEligible || 0, tax: 'Slab Rate' },
    { label: 'Income from House Property (Schedule HP, Net Rental)', gross: taxData.rentalIncome?.grossAnnualRental || 0, ded: taxData.rentalIncome?.standardDeduction || 0, tax: 'Slab Rate' },
    { label: 'Realized STCG on FY Sales - Equity (@ 20% u/s 111A)', gross: taxData.realizedSummary?.stcgGross || taxData.summaryTotals?.stcgEquity || 0, ded: taxData.realizedSummary?.stclGross ? `Set-off: Rs. ${formatIndianNumber(taxData.realizedSummary.stclGross)}` : 'Nil', tax: `Rs. ${formatIndianNumber(summary.stcgTax || 0)}` },
    { label: 'Realized LTCG on FY Sales - Equity (@ 12.5% u/s 112A)', gross: taxData.realizedSummary?.ltcgGross || taxData.summaryTotals?.ltcgEquity || 0, ded: `Rs. ${formatIndianNumber(taxData.realizedSummary?.ltcgExemption ?? Math.min(taxData.summaryTotals?.ltcgEquity || 0, 125000))}`, tax: `Rs. ${formatIndianNumber(summary.ltcgTax || 0)}` },
    { label: 'Realized Debt Mutual Funds Gains (Taxed at Slab u/s 50AA)', gross: taxData.realizedSummary?.debtGains || taxData.summaryTotals?.debtGainsTotal || 0, ded: 'Nil (u/s 50AA)', tax: 'Slab Rate' },
    { label: 'Realized Property & Real Estate Capital Gains', gross: taxData.realizedSummary?.propertyGains || 0, ded: 'Indexation / Choice', tax: '12.5% / 20%' },
    { label: 'Active Portfolio Unrealized Gains (Planning, Not Taxable)', gross: taxData.unrealizedSummary?.totalUnrealizedGains || taxData.summaryTotals?.totalUnrealizedGains || 0, ded: 'Unsold in FY', tax: 'Rs. 0 (ITR Exempt)' }
  ];

  rows.forEach((r, idx) => {
    const isEven = idx % 2 === 0;
    if (isEven) {
      page.drawRectangle({ x: 40, y: y - 14, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    }
    page.drawText(r.label, { x: 50, y: y - 9, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(`Rs. ${formatIndianNumber(r.gross)}`, { x: 290, y: y - 9, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(typeof r.ded === 'number' ? `Rs. ${formatIndianNumber(r.ded)}` : String(r.ded), { x: 390, y: y - 9, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(String(r.tax), { x: 495, y: y - 9, size: 7.5, font: helveticaBold, color: COLOR_EMERALD });
    y -= 20;
  });

  drawPageFooter(page, 2, { helvetica });
}

// ─── 3. Master Asset Allocation & Net Worth Audit Page ──────────────────────
function drawMasterAssetAllocation(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '2. Master Portfolio Asset Allocation & Net Worth Audit', 'Consolidated audit across all 10 wealth asset classes and outstanding liabilities', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const p = taxData.portfolioSummary || { breakdown: {} };
  const b = p.breakdown || {};

  // Net Worth KPI Strip
  page.drawRectangle({ x: 40, y: y - 50, width: width - 80, height: 50, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('FAMILY NET WORTH', { x: 55, y: y - 18, size: 8, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(`Rs. ${formatIndianNumber(p.netWorth || 0)}`, { x: 55, y: y - 38, size: 16, font: helveticaBold, color: COLOR_EMERALD });

  page.drawText('TOTAL GROSS ASSETS', { x: 240, y: y - 18, size: 8, font: helveticaBold, color: COLOR_TEXT_MUTED });
  page.drawText(`Rs. ${formatIndianNumber(p.totalGrossAssets || 0)}`, { x: 240, y: y - 38, size: 14, font: helveticaBold, color: COLOR_TEXT_PRIMARY });

  page.drawText('TOTAL LIABILITIES (DEBT)', { x: 400, y: y - 18, size: 8, font: helveticaBold, color: COLOR_RED });
  page.drawText(`Rs. ${formatIndianNumber(p.totalOutstandingDebt || 0)}`, { x: 400, y: y - 38, size: 14, font: helveticaBold, color: COLOR_RED });

  y -= 70;

  // Table
  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD });
  page.drawText('Asset Class / Wealth Module', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Tax Classification & Rules', { x: 250, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Holding Valuation (Rs.)', { x: 450, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 22;

  const assetRows = [
    { name: 'Direct Equities & Stocks', tax: 'STCG 20% / LTCG 12.5% u/s 112A', val: b.stocks || 0 },
    { name: 'Mutual Funds (Equity & Debt)', tax: 'Equity 12.5% / Debt at Slab Rate u/s 50AA', val: b.mf || 0 },
    { name: 'Fixed Deposits (FD)', tax: 'Taxed at Slab Rate (TDS u/s 194A)', val: b.fd || 0 },
    { name: 'Savings Bank Accounts', tax: 'Section 80TTA deduction up to Rs. 10,000', val: b.savings || 0 },
    { name: 'Retirement Assets (EPF, PPF, NPS)', tax: 'Section 80C & 80CCD(1B) / EEE Exemption', val: b.retirals || 0 },
    { name: 'Bonds & Fixed Income Securities', tax: 'Tax-Free u/s 10(15) vs Slab Rate', val: b.bonds || 0 },
    { name: 'Commodities & Gold (Physical + SGB)', tax: 'SGB Exempt at Maturity u/s 47(viic)', val: b.commodities || 0 },
    { name: 'PMS & Alternative Investments (AIF)', tax: 'Pass-through taxation / Capital Gains', val: b.pms || 0 },
    { name: 'Real Estate & Immovable Property', tax: '30% Standard Deduction on rent u/s 24', val: b.property || 0 },
    { name: 'Custom & Alternative Assets', tax: 'Standard Capital Gains / Slab Income', val: b.custom || 0 }
  ];

  assetRows.forEach((r, idx) => {
    const isEven = idx % 2 === 0;
    if (isEven) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    }
    page.drawText(r.name, { x: 50, y, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(r.tax, { x: 250, y, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(`Rs. ${formatIndianNumber(r.val)}`, { x: 450, y, size: 8, font: helveticaBold, color: COLOR_TEXT_PRIMARY });
    y -= 20;
  });

  drawPageFooter(page, 3, { helvetica });
}

// ─── 4. Schedule CG — Direct Equities & Stocks ──────────────────────────────
function drawStocksSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'Security / Stock Name', key: 'assetName', x: 50, maxLen: 24 },
    { label: 'Buy Date', key: 'purchaseDate', x: 180, formatter: formatDateShort },
    { label: 'Sell / Status', key: 'saleDate', x: 240, formatter: formatDateShort },
    { label: 'Invested', key: 'investedValue', x: 300, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Market Val', key: 'currentValue', x: 375, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Gain / Loss', key: 'gainAmount', x: 450, bold: true, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Tax Rate', key: 'applicableRateLabel', x: 520, bold: true, color: COLOR_EMERALD_ACCENT }
  ];

  drawScheduleTable(page, {
    title: '3. Schedule CG - Part A: Direct Equities & Stocks',
    subtitle: 'Section 111A (STCG @ 20%) & Section 112A (LTCG @ 12.5% beyond Rs. 1.25L Exemption) — Tax applies upon sale in FY',
    pageNum: 4,
    financialYear,
    columns,
    data: taxData.equityCapitalGains?.filter(g => g.ticker !== 'EQ-MF') || [],
    totalLabel: 'Net Equity Stocks Value & Gains Breakdown',
    noteText: 'Under Section 111A & 112A, tax applies ONLY upon sale during the FY on Net Gain (Sale - Cost Basis), NEVER on invested principal. Active holdings carry Rs. 0 tax in this FY.',
    helveticaBold,
    helvetica
  });
}

// ─── 5. Schedule CG — Equity Mutual Funds ───────────────────────────────────
function drawEquityMfSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'Mutual Fund Scheme Name', key: 'assetName', x: 50, maxLen: 28 },
    { label: 'Category', key: 'category', x: 210, maxLen: 14 },
    { label: 'Units', key: 'units', x: 285, formatter: (v) => String(v || 0) },
    { label: 'Cost Basis', key: 'investedValue', x: 340, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Market Value', key: 'currentValue', x: 415, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Gain / Status', key: 'gainAmount', x: 490, bold: true, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` }
  ];

  drawScheduleTable(page, {
    title: '4. Schedule CG - Part B: Equity Mutual Funds & ELSS',
    subtitle: 'Holdings and redemptions qualifying for Section 112A / 111A capital gains treatment',
    pageNum: 5,
    financialYear,
    columns,
    data: taxData.equityCapitalGains?.filter(g => g.category?.includes('Equity') || g.isElss) || [],
    totalLabel: 'Total Equity Mutual Fund Portfolio Valuation',
    noteText: 'Capital gains tax arises strictly upon redemption in the FY. Units currently held remain unrealized with Rs. 0 statutory tax in current FY. ELSS lock-in: 3 years.',
    helveticaBold,
    helvetica
  });
}

// ─── 6. Schedule CG — Debt Mutual Funds ─────────────────────────────────────
function drawDebtMfSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'Debt Scheme Scheme Name', key: 'assetName', x: 50, maxLen: 28 },
    { label: 'Folio Ref', key: 'folio', x: 210, maxLen: 12 },
    { label: 'Units', key: 'units', x: 285, formatter: (v) => String(v || 0) },
    { label: 'Cost Basis', key: 'investedValue', x: 340, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Market Value', key: 'currentValue', x: 415, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Tax Treatment', key: 'applicableRateLabel', x: 490, bold: true, color: COLOR_GOLD }
  ];

  drawScheduleTable(page, {
    title: '5. Schedule CG - Part C: Debt Mutual Funds (Section 50AA)',
    subtitle: 'Specified Mutual Funds (Less than 35% Indian Equity) deemed 100% short-term slab rate',
    pageNum: 6,
    financialYear,
    columns,
    data: taxData.debtCapitalGains || [],
    totalLabel: 'Total Debt Mutual Fund Valuation',
    noteText: 'Finance Act 2023 amended Section 50AA: All capital gains arising from specified debt mutual funds acquired on or after 1 April 2023 are taxed at applicable income tax slab rates.',
    helveticaBold,
    helvetica
  });
}

// ─── 7. Schedule CG — Immovable Property ────────────────────────────────────
function drawPropertySchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'Property Description', key: 'assetName', x: 50, maxLen: 24 },
    { label: 'Type / Location', key: 'location', x: 180, maxLen: 16 },
    { label: 'Acq. Date', key: 'purchaseDate', x: 270, formatter: formatDateShort },
    { label: 'Acq. Cost', key: 'purchaseValue', x: 340, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Current FMV', key: 'marketValue', x: 420, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Tax Basis', key: 'applicableRateLabel', x: 495, bold: true }
  ];

  drawScheduleTable(page, {
    title: '6. Schedule CG - Part D: Immovable Property (Real Estate)',
    subtitle: 'Residential, commercial, and land plots held across family portfolios',
    pageNum: 7,
    financialYear,
    columns,
    data: taxData.propertyCapitalGains || [],
    totalLabel: 'Total Real Estate Valuation',
    totalSumKey: 'marketValue',
    noteText: 'Properties held >=24 months qualify as LTCG. Properties acquired before 23 July 2024 allow choice of 12.5% (no indexation) or 20% (with indexation). Post-23 July 2024 taxed at flat 12.5%.',
    helveticaBold,
    helvetica
  });
}

// ─── 8. Schedule CG — Gold, Bullion & SGB ───────────────────────────────────
function drawGoldSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'Asset / Tranche Name', key: 'assetName', x: 50, maxLen: 26 },
    { label: 'Form', key: 'commodityType', x: 195, maxLen: 16 },
    { label: 'Quantity', key: 'quantity', x: 280 },
    { label: 'Invested Cost', key: 'purchaseValue', x: 340, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Current Value', key: 'currentValue', x: 415, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Tax Status', key: 'applicableRateLabel', x: 490, bold: true, color: COLOR_GOLD }
  ];

  drawScheduleTable(page, {
    title: '7. Schedule CG - Part E: Gold, Bullion & Sovereign Gold Bonds (SGB)',
    subtitle: 'Physical gold, silver, and Sovereign Gold Bonds (RBI Maturity Exemption)',
    pageNum: 8,
    financialYear,
    columns,
    data: taxData.goldCapitalGains || [],
    totalLabel: 'Total Precious Bullion & SGB Valuation',
    totalSumKey: 'currentValue',
    noteText: 'SGB redeemed upon maturity (8 years) directly from RBI is 100% tax exempt u/s 47(viic). Early market sales on stock exchanges are subject to capital gains tax.',
    helveticaBold,
    helvetica
  });
}

// ─── 9. Schedule CG — PMS & Alternatives ────────────────────────────────────
function drawPmsSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const columns = [
    { label: 'PMS / AIF Strategy Name', key: 'assetName', x: 50, maxLen: 28 },
    { label: 'Portfolio Manager', key: 'fundManager', x: 210, maxLen: 18 },
    { label: 'Allocated Capital', key: 'investedValue', x: 320, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Current Valuation', key: 'currentValue', x: 410, formatter: (v) => `Rs. ${formatIndianNumber(v || 0)}` },
    { label: 'Tax Treatment', key: 'taxTreatment', x: 495, bold: true, color: COLOR_EMERALD }
  ];

  drawScheduleTable(page, {
    title: '8. Schedule CG - Part F: PMS, AIF & Alternative Assets',
    subtitle: 'Discretionary PMS strategies, Category I/II/III AIFs, and private market assets',
    pageNum: 9,
    financialYear,
    columns,
    data: taxData.pmsHoldings || [],
    totalLabel: 'Total PMS & Alternative Assets Valuation',
    totalSumKey: 'currentValue',
    noteText: 'Category I & II Alternative Investment Funds enjoy pass-through tax status. Gains are characterized in the hands of the investor as Capital Gains / Business Income.',
    helveticaBold,
    helvetica
  });
}

// ─── 10. Schedule OS — Income from Other Sources ────────────────────────────
function drawIncomeFromOtherSources(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '9. Schedule OS - Income from Other Sources', 'Interest income on FDs, Savings, & Bonds (Taxed strictly on Interest, NOT on Principal)', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const os = taxData.interestIncome || {};

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD });
  page.drawText('Interest Stream / Institution', { x: 50, y: y + 2, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Applicable Section', { x: 230, y: y + 2, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Principal / Balance (Exempt)', { x: 340, y: y + 2, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Annual Interest (Taxable)', { x: 460, y: y + 2, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 25;

  const items = [
    { name: 'Fixed Deposit (FD) Accrued Interest', sec: 'Section 56(2)(id)', bal: `Rs. ${formatIndianNumber(os.totalFdPrincipal || 0)} Principal`, amt: os.fdInterest || 0 },
    { name: 'Savings Bank Accounts Interest', sec: 'Section 56(2)(id) (u/s 80TTA)', bal: `Rs. ${formatIndianNumber(os.totalSavingsBalance || 0)} Balance`, amt: os.savingsInterest || 0 },
    { name: 'Taxable Corporate Bonds & SGB Coupon (2.5%)', sec: 'Section 56(2)(id)', bal: `Rs. ${formatIndianNumber(os.totalBondPrincipal || 0)} Cost`, amt: os.taxableBondInterest || 0 },
    { name: 'Tax-Free PSU Bonds (Exempt u/s 10(15))', sec: 'Section 10(15)(iv)(h)', bal: 'Exempt Yields', amt: os.taxFreeBondInterest || 0 }
  ];

  items.forEach((item, idx) => {
    if (idx % 2 === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    }
    page.drawText(item.name, { x: 50, y, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(item.sec, { x: 230, y, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(item.bal, { x: 340, y, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(`Rs. ${formatIndianNumber(item.amt)}`, { x: 460, y, size: 8, font: helveticaBold, color: COLOR_TEXT_PRIMARY });
    y -= 22;
  });

  page.drawLine({ start: { x: 40, y: y + 10 }, end: { x: width - 40, y: y + 10 }, thickness: 1, color: COLOR_EMERALD });
  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD_LIGHT });
  page.drawText('Total Gross Taxable Interest Income (Added to Slab)', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: COLOR_EMERALD });
  page.drawText(`Rs. ${formatIndianNumber(os.total || 0)}`, { x: 460, y: y + 2, size: 9, font: helveticaBold, color: COLOR_EMERALD });

  y -= 30;
  page.drawRectangle({ x: 40, y: y - 25, width: width - 80, height: 30, color: rgb(0.96, 0.97, 0.96), borderColor: COLOR_BORDER, borderWidth: 0.8 });
  page.drawText('Statutory Note: Under Section 56(2)(id), ONLY interest earned/accrued is added to gross slab income. Deposit principal is a balance sheet capital asset and is 100% tax exempt.', { x: 50, y: y - 15, size: 6.8, font: helvetica, color: COLOR_TEXT_MUTED });

  drawPageFooter(page, 10, { helvetica });
}

// ─── 11. Schedule HP — Income from House Property ───────────────────────────
function drawHouseProperty(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '10. Schedule HP - Income From House Property', 'Rental computation and statutory deductions under Section 24', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const hp = taxData.rentalIncome || {};

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD });
  page.drawText('Computation Particulars', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Statutory Basis', { x: 290, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Amount (Rs.)', { x: 480, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 25;

  const hpItems = [
    { label: 'Gross Annual Rental Income from Properties', basis: `Across ${hp.rentedPropertiesCount || 0} rented units`, amt: `Rs. ${formatIndianNumber(hp.grossAnnualRental || 0)}` },
    { label: 'Less: Municipal Taxes paid (if any)', basis: 'Section 23(1) Actuals', amt: 'Rs. 0' },
    { label: 'Annual Value of Property (Gross)', basis: 'Section 23(1)', amt: `Rs. ${formatIndianNumber(hp.grossAnnualRental || 0)}` },
    { label: 'Less: Standard Deduction u/s 24(a)', basis: '30% flat for repairs & maintenance', amt: `- Rs. ${formatIndianNumber(hp.standardDeduction || 0)}` }
  ];

  hpItems.forEach((item, idx) => {
    if (idx % 2 === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    }
    page.drawText(item.label, { x: 50, y, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(item.basis, { x: 290, y, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(item.amt, { x: 480, y, size: 8, font: helvetica, color: COLOR_TEXT_PRIMARY });
    y -= 22;
  });

  page.drawLine({ start: { x: 40, y: y + 10 }, end: { x: width - 40, y: y + 10 }, thickness: 1, color: COLOR_EMERALD });
  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD_LIGHT });
  page.drawText('Net Taxable Income from House Property', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: COLOR_EMERALD });
  page.drawText(`Rs. ${formatIndianNumber(hp.netTaxableRental || 0)}`, { x: 480, y: y + 2, size: 9, font: helveticaBold, color: COLOR_EMERALD });

  drawPageFooter(page, 11, { helvetica });
}

// ─── 12. Schedule VIA — Chapter VI-A Deductions ─────────────────────────────
function drawDeductionsSchedule(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '11. Schedule VIA & Section 24(b) Deductions', 'Itemized tax savings instruments and statutory limits', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const ded = taxData.deductions || {};
  const c = ded.section80C || { breakdown: {} };

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD });
  page.drawText('Deduction Section & Instrument', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Claimed Amount', { x: 280, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Statutory Cap', { x: 380, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Eligible Total', { x: 480, y: y + 2, size: 8, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 25;

  const dedRows = [
    { name: 'Section 80C: ELSS Mutual Funds', amt: c.breakdown?.elssInvestment || 0, cap: 'Rs. 1,50,000', eligible: '-' },
    { name: 'Section 80C: PPF / EPF / VPF Contributions', amt: (c.breakdown?.ppfContribution || 0) + (c.breakdown?.epfContribution || 0) + (c.breakdown?.vpfContribution || 0), cap: 'Rs. 1,50,000', eligible: '-' },
    { name: 'Section 80C: Life & Term Insurance Premiums', amt: c.breakdown?.lifeInsurancePremium || 0, cap: 'Rs. 1,50,000', eligible: '-' },
    { name: 'Section 80C: Home Loan Principal Repaid', amt: c.breakdown?.homeLoanPrincipal || 0, cap: 'Rs. 1,50,000', eligible: `Rs. ${formatIndianNumber(c.total || 0)}` },
    { name: 'Section 80D: Health Insurance Premiums', amt: ded.section80D?.breakdown?.healthInsurancePremium || 0, cap: 'Rs. 25,000 / Rs. 50,000', eligible: `Rs. ${formatIndianNumber(ded.section80D?.total || 0)}` },
    { name: 'Section 80CCD(1B): NPS Tier 1 Contribution', amt: ded.section80CCD1B?.total || 0, cap: 'Rs. 50,000 Extra', eligible: `Rs. ${formatIndianNumber(ded.section80CCD1B?.total || 0)}` },
    { name: 'Section 80E: Education Loan Interest Paid', amt: ded.section80E?.total || 0, cap: 'No Upper Limit', eligible: `Rs. ${formatIndianNumber(ded.section80E?.total || 0)}` },
    { name: 'Section 24(b): Self-Occupied Home Loan Interest', amt: ded.section24b?.total || 0, cap: 'Rs. 2,00,000 Max', eligible: `Rs. ${formatIndianNumber(ded.section24b?.total || 0)}` }
  ];

  dedRows.forEach((r, idx) => {
    if (idx % 2 === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD_LIGHT });
    }
    page.drawText(r.name, { x: 50, y, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(`Rs. ${formatIndianNumber(r.amt)}`, { x: 280, y, size: 7.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(r.cap, { x: 380, y, size: 7.5, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(r.eligible, { x: 480, y, size: 8, font: helveticaBold, color: COLOR_EMERALD });
    y -= 22;
  });

  page.drawLine({ start: { x: 40, y: y + 10 }, end: { x: width - 40, y: y + 10 }, thickness: 1, color: COLOR_EMERALD });
  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 20, color: COLOR_EMERALD_LIGHT });
  page.drawText('Total Allowable Deductions', { x: 50, y: y + 2, size: 8, font: helveticaBold, color: COLOR_EMERALD });
  page.drawText(`Rs. ${formatIndianNumber(ded.totalDeductions || 0)}`, { x: 480, y: y + 2, size: 9, font: helveticaBold, color: COLOR_EMERALD });

  drawPageFooter(page, 12, { helvetica });
}

// ─── 13. Schedule LIAB & INS — Loans & Insurance Audit ──────────────────────
function drawLiabilitiesAndInsurance(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '12. Schedule LIAB & INS - Loans, Liabilities & Insurance Audit', 'Detailed audit of outstanding borrowing facilities and family risk protection', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const p = taxData.portfolioSummary || {};

  // Top summary strip
  page.drawRectangle({ x: 40, y: y - 45, width: width - 80, height: 45, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('ACTIVE BORROWING LIABILITIES', { x: 55, y: y - 16, size: 8, font: helveticaBold, color: COLOR_RED });
  page.drawText(`Rs. ${formatIndianNumber(p.totalOutstandingDebt || 0)} (Monthly EMI: Rs. ${formatIndianNumber(p.totalMonthlyEMI || 0)})`, { x: 55, y: y - 34, size: 11, font: helveticaBold, color: COLOR_TEXT_PRIMARY });

  page.drawText('INSURANCE SUM ASSURED', { x: 360, y: y - 16, size: 8, font: helveticaBold, color: COLOR_EMERALD_ACCENT });
  page.drawText(`Rs. ${formatIndianNumber(p.totalInsuranceCover || 0)} (Prem: Rs. ${formatIndianNumber(p.totalAnnualInsurancePrem || 0)})`, { x: 360, y: y - 34, size: 11, font: helveticaBold, color: COLOR_EMERALD });

  y -= 60;

  // Loans Table
  page.drawText('1. ACTIVE LOAN FACILITIES & INTEREST TAX DEDUCTIONS', { x: 40, y, size: 9, font: helveticaBold, color: COLOR_EMERALD });
  y -= 15;

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD });
  page.drawText('Facility / Lender', { x: 50, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Type', { x: 180, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Outstanding', { x: 260, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Rate', { x: 340, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('EMI / mo', { x: 400, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Tax Benefit', { x: 470, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 20;

  (taxData.loansList || []).slice(0, 5).forEach((l, idx) => {
    if (idx % 2 === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 16, color: COLOR_EMERALD_LIGHT });
    }
    const out = Number(l.current_outstanding ?? l.outstanding ?? l.balance ?? 0);
    const emi = Number(l.emi ?? l.EMI ?? l.monthlyEMI ?? 0);
    const isHome = (l.loanType || l.name || '').toLowerCase().includes('home');
    page.drawText(safeString(l.name || l.loanName || 'Loan Facility').substring(0, 20), { x: 50, y, size: 7, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(safeString(l.loanType || 'Loan'), { x: 180, y, size: 7, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(`Rs. ${formatIndianNumber(out)}`, { x: 260, y, size: 7, font: helvetica, color: COLOR_RED });
    page.drawText(`${l.rate || l.interest_rate || 8.5}%`, { x: 340, y, size: 7, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(`Rs. ${formatIndianNumber(emi)}`, { x: 400, y, size: 7, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(isHome ? 'Sec 24(b) + 80C' : 'Sec 80E (if Edu)', { x: 470, y, size: 7, font: helveticaBold, color: COLOR_EMERALD });
    y -= 17;
  });

  y -= 15;

  // Insurance Table
  page.drawText('2. INSURANCE RISK PROTECTION POLICIES', { x: 40, y, size: 9, font: helveticaBold, color: COLOR_EMERALD });
  y -= 15;

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 18, color: COLOR_EMERALD });
  page.drawText('Policy Name / Insurer', { x: 50, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Type', { x: 200, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Sum Assured', { x: 310, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Annual Premium', { x: 400, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('Tax Section', { x: 490, y: y - 1, size: 7.5, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 20;

  (taxData.insuranceList || []).slice(0, 5).forEach((ins, idx) => {
    if (idx % 2 === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 16, color: COLOR_EMERALD_LIGHT });
    }
    const cover = Number(ins.sumAssured ?? ins.coverage ?? 0);
    const prem = Number(ins.premiumAmount ?? ins.premium ?? 0);
    const isHealth = (ins.policyType || '').toLowerCase().includes('health');
    page.drawText(safeString(ins.policyName || ins.name || 'Insurance Policy').substring(0, 24), { x: 50, y, size: 7, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(safeString(ins.policyType || 'Life'), { x: 200, y, size: 7, font: helvetica, color: COLOR_TEXT_MUTED });
    page.drawText(`Rs. ${formatIndianNumber(cover)}`, { x: 310, y, size: 7, font: helvetica, color: COLOR_EMERALD });
    page.drawText(`Rs. ${formatIndianNumber(prem)}`, { x: 400, y, size: 7, font: helvetica, color: COLOR_TEXT_PRIMARY });
    page.drawText(isHealth ? 'Sec 80D' : 'Sec 80C', { x: 490, y, size: 7, font: helveticaBold, color: COLOR_EMERALD });
    y -= 17;
  });

  drawPageFooter(page, 13, { helvetica });
}

// ─── 14. Final Tax Computation Sheet & Disclaimers ──────────────────────────
function drawFinalTaxComputationAndDisclaimers(page, taxData, financialYear, { helveticaBold, helvetica }) {
  const { width, height } = page.getSize();
  drawPageHeader(page, '13. Comprehensive Tax Computation Statement & Filing Notice', 'CA-Structured computation of total income, tax liability, and statutory advisory', financialYear, { helveticaBold, helvetica });

  let y = height - 120;
  const summary = taxData.taxLiability || {};

  page.drawRectangle({
    x: 40,
    y: y - 350,
    width: width - 80,
    height: 370,
    color: rgb(1, 1, 1),
    borderColor: COLOR_BORDER,
    borderWidth: 1
  });

  page.drawRectangle({ x: 40, y: y - 5, width: width - 80, height: 25, color: COLOR_EMERALD });
  page.drawText('PARTICULARS OF TOTAL INCOME & TAX', { x: 55, y: y + 4, size: 8.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('AMOUNT (Rs.)', { x: width - 140, y: y + 4, size: 8.5, font: helveticaBold, color: rgb(1, 1, 1) });
  y -= 28;

  const lines = [
    { label: 'Income from Interest & Other Sources (Schedule OS)', val: taxData.interestIncome?.total || 0 },
    { label: 'Income from House Property (Net Rental, Schedule HP)', val: taxData.rentalIncome?.netTaxableRental || 0 },
    { label: 'Short-Term Capital Gains (Equity @ 20%, Schedule CG-A)', val: taxData.summaryTotals?.stcgEquity || 0 },
    { label: 'Long-Term Capital Gains (Equity @ 12.5%, Schedule CG-B)', val: taxData.summaryTotals?.ltcgEquity || 0 },
    { label: 'Other Capital Gains (Debt Fund / Property / Gold / PMS)', val: (taxData.summaryTotals?.debtGainsTotal || 0) + (taxData.propertyCapitalGains?.reduce((s, p) => s + p.gainAmount, 0) || 0) + (taxData.goldCapitalGains?.reduce((s, g) => s + g.gainAmount, 0) || 0) },
    { isSeparator: true },
    { label: 'GROSS TOTAL INCOME', val: summary.grossTotalIncome || 0, isBold: true },
    { label: 'Less: Allowable Deductions (Chapter VI-A & Sec 24b)', val: -1 * (taxData.deductions?.totalDeductions || 0), isDeduction: true },
    { isSeparator: true },
    { label: 'NET TAXABLE SLAB INCOME', val: summary.netTaxableSlabIncome || 0, isBold: true, isEmerald: true },
    { isSeparator: true },
    { label: 'Tax Computed on Slab Income (New Regime 2025-26)', val: summary.slabTax || 0 },
    { label: 'Tax on STCG (Equity @ 20%)', val: summary.stcgTax || 0 },
    { label: 'Tax on LTCG (Equity @ 12.5%, after Rs. 1.25L Exemption)', val: summary.ltcgTax || 0 },
    { label: 'Tax on Other Capital Gains', val: summary.otherCapitalGainsTax || 0 },
    { isSeparator: true },
    { label: 'TOTAL TAX BEFORE CESS', val: summary.totalTaxBeforeCess || 0, isBold: true },
    { label: 'Health & Education Cess @ 4%', val: summary.cess || 0 },
    { isDoubleSeparator: true },
    { label: 'ESTIMATED TOTAL TAX LIABILITY', val: summary.totalTaxLiability || 0, isHighlight: true }
  ];

  lines.forEach(line => {
    if (line.isSeparator) {
      page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.5, color: COLOR_BORDER });
      y -= 11;
      return;
    }
    if (line.isDoubleSeparator) {
      page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 1.5, color: COLOR_EMERALD });
      y -= 13;
      return;
    }

    if (line.isHighlight) {
      page.drawRectangle({ x: 41, y: y - 5, width: width - 82, height: 20, color: rgb(0.98, 0.95, 0.95) });
      page.drawText(line.label, { x: 55, y: y - 1, size: 8.5, font: helveticaBold, color: COLOR_RED });
      page.drawText(`Rs. ${formatIndianNumber(line.val)}`, { x: width - 140, y: y - 1, size: 9.5, font: helveticaBold, color: COLOR_RED });
    } else {
      const font = line.isBold ? helveticaBold : helvetica;
      const color = line.isEmerald ? COLOR_EMERALD : (line.isDeduction ? COLOR_RED : COLOR_TEXT_PRIMARY);
      page.drawText(line.label, { x: 55, y, size: 7.5, font, color });
      page.drawText(line.val < 0 ? `- Rs. ${formatIndianNumber(Math.abs(line.val))}` : `Rs. ${formatIndianNumber(line.val)}`, {
        x: width - 130,
        y,
        size: 7.5,
        font: line.isBold ? helveticaBold : helvetica,
        color
      });
    }
    y -= 15;
  });

  // Statutory Disclaimers at the bottom of the final sheet
  y -= 15;
  page.drawRectangle({ x: 40, y: y - 75, width: width - 80, height: 80, color: COLOR_EMERALD_LIGHT, borderColor: COLOR_BORDER, borderWidth: 1 });
  page.drawText('STATUTORY FILING ADVISORY NOTICE', { x: 50, y: y - 14, size: 7.5, font: helveticaBold, color: COLOR_EMERALD });
  page.drawText('1. Planning Aid: Generated automatically from portfolio records in MyCFO. It serves as an analytical estimation aid.', { x: 50, y: y - 28, size: 6.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
  page.drawText('2. CA Verification: Please verify this computation statement with your Chartered Accountant and AIS/TIS before ITR submission.', { x: 50, y: y - 40, size: 6.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
  page.drawText('3. External Incomes: Excludes salary Form 16, business P&L profits, and prior year carry-forward capital losses.', { x: 50, y: y - 52, size: 6.5, font: helvetica, color: COLOR_TEXT_PRIMARY });
  page.drawText('4. Legislative Amendments: Surcharge and tax slab computations adhere to the Indian Income Tax Act as of AY 2026-27.', { x: 50, y: y - 64, size: 6.5, font: helvetica, color: COLOR_TEXT_PRIMARY });

  drawPageFooter(page, 14, { helvetica });
}

// ─── Master Entrypoint: Generate Tax Report PDF Bytes ───────────────────────
export async function generateTaxReportPDF(taxData, financialYear = '2025-26', userName = 'Family Portfolio Client') {
  const pdfDoc = await PDFDocument.create();
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // 1. Cover Page
  const coverPage = pdfDoc.addPage([595, 842]);
  drawCoverPage(coverPage, { userName, financialYear, helveticaBold, helvetica });

  // 2. Executive Summary
  const summaryPage = pdfDoc.addPage([595, 842]);
  drawExecutiveSummary(summaryPage, taxData, financialYear, { helveticaBold, helvetica });

  // 3. Master Asset Allocation & Net Worth Audit
  const allocationPage = pdfDoc.addPage([595, 842]);
  drawMasterAssetAllocation(allocationPage, taxData, financialYear, { helveticaBold, helvetica });

  // 4. Schedule CG - Stocks & Equities
  const stocksPage = pdfDoc.addPage([595, 842]);
  drawStocksSchedule(stocksPage, taxData, financialYear, { helveticaBold, helvetica });

  // 5. Schedule CG - Equity Mutual Funds & ELSS
  const equityMfPage = pdfDoc.addPage([595, 842]);
  drawEquityMfSchedule(equityMfPage, taxData, financialYear, { helveticaBold, helvetica });

  // 6. Schedule CG - Debt Mutual Funds
  const debtPage = pdfDoc.addPage([595, 842]);
  drawDebtMfSchedule(debtPage, taxData, financialYear, { helveticaBold, helvetica });

  // 7. Schedule CG - Immovable Property
  const propertyPage = pdfDoc.addPage([595, 842]);
  drawPropertySchedule(propertyPage, taxData, financialYear, { helveticaBold, helvetica });

  // 8. Schedule CG - Gold & Commodities
  const goldPage = pdfDoc.addPage([595, 842]);
  drawGoldSchedule(goldPage, taxData, financialYear, { helveticaBold, helvetica });

  // 9. Schedule CG - PMS & Alternatives
  const pmsPage = pdfDoc.addPage([595, 842]);
  drawPmsSchedule(pmsPage, taxData, financialYear, { helveticaBold, helvetica });

  // 10. Schedule OS - Income from Other Sources
  const osPage = pdfDoc.addPage([595, 842]);
  drawIncomeFromOtherSources(osPage, taxData, financialYear, { helveticaBold, helvetica });

  // 11. Schedule HP - Income from House Property
  const hpPage = pdfDoc.addPage([595, 842]);
  drawHouseProperty(hpPage, taxData, financialYear, { helveticaBold, helvetica });

  // 12. Chapter VI-A Deductions
  const deductionsPage = pdfDoc.addPage([595, 842]);
  drawDeductionsSchedule(deductionsPage, taxData, financialYear, { helveticaBold, helvetica });

  // 13. Schedule LIAB & INS - Loans & Insurance
  const liabPage = pdfDoc.addPage([595, 842]);
  drawLiabilitiesAndInsurance(liabPage, taxData, financialYear, { helveticaBold, helvetica });

  // 14. CA Final Tax Computation Statement Sheet & Disclaimers
  const finalCompPage = pdfDoc.addPage([595, 842]);
  drawFinalTaxComputationAndDisclaimers(finalCompPage, taxData, financialYear, { helveticaBold, helvetica });

  return await pdfDoc.save();
}

/**
 * Browser-compatible trigger to download the generated PDF
 */
export async function downloadTaxReportInBrowser(taxDataOrBytes, financialYear = '2025-26', userName = 'Family Portfolio Client') {
  const pdfBytes = (taxDataOrBytes instanceof Uint8Array)
    ? taxDataOrBytes
    : await generateTaxReportPDF(taxDataOrBytes, financialYear, userName);

  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `MyCFO_Tax_Report_FY_${financialYear}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, fileName: `MyCFO_Tax_Report_FY_${financialYear}.pdf` };
}
