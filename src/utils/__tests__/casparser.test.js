import { describe, test, expect } from 'vitest';
import { 
  parseCAMSTextDirect, 
  extractCASData, 
  inferCategoryFromName, 
  inferAMCOrFundHouse, 
  cleanFolioNumber,
  generateCandidatePasswords
} from '../casparser';

describe('casParser - parseCAMSTextDirect', () => {
  test('accurately parses standard CAMS statement with transaction rows and summary', () => {
    const text = `
    Folio No: 1234567/89
    Scheme: SBI Bluechip Fund - Direct Growth
    ISIN: INF200K01UV4
    Registrar: CAMS
    10/04/2026 SIP Purchase 5,000.00 @ 120.456 Units: 41.502
    10/05/2026 SIP Purchase 5,000.00 @ 125.678 Units: 39.784
    Closing Balance Units: 81.286 NAV: 123.0220 Value: 10,000.00 Cost Value: 10,000.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('SBI Bluechip Fund - Direct Growth');
    expect(record.folioNo).toBe('1234567/89');
    expect(record.units).toBe(81.286);
    expect(record.nav).toBe(123.022);
    expect(record.marketValue).toBe(10000.00);
    expect(record.investedAmount).toBe(10000.00);
  });

  test('accurately parses statement with summary only and no transactions', () => {
    const text = `
    Folio No: 987654321
    Scheme: HDFC Mid-Cap Opportunities Fund - Growth
    ISIN: INF179K01990
    Registrar: KFintech
    Closing Unit Balance: 1,234.567  NAV (19-Mar-2026): 150.2500  Current Value: 1,85,493.70  Cost Value: 1,50,000.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.units).toBe(1234.567);
    expect(record.nav).toBe(150.25);
    expect(record.marketValue).toBe(185493.70);
    expect(record.investedAmount).toBe(150000.00);
  });

  test('calculates accurate costValue from transaction list if not printed in summary', () => {
    const text = `
    Folio No: 1111111/22
    Scheme: Nippon India Small Cap Fund - Growth
    ISIN: INF251K01UV4
    Registrar: Nippon
    12/04/2026 SIP Purchase 5,000.00 @ 100.000 Units: 50.000
    12/05/2026 SIP Purchase 5,000.00 @ 125.000 Units: 40.000
    Closing Balance Units: 90.000 NAV: 150.0000 Value: 13,500.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.units).toBe(90.000);
    expect(record.nav).toBe(150.0);
    expect(record.marketValue).toBe(13500.00);
    expect(record.investedAmount).toBe(10000.00);
  });

  test('accurately parses CAMS tabular statement with side-by-side cost and current value columns', () => {
    const text = `
    Folio No: 51065018052
    Scheme: quant Mid Cap Fund - Direct Plan - Growth
    ISIN: INF966K01234
    Registrar: CAMS
    quant Mid Cap Fund - Direct Plan - Growth 51065018052 3.541 239.4917 848.04 246.9814 874.56 26.52
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('quant Mid Cap Fund - Direct Plan - Growth');
    expect(record.folioNo).toBe('51065018052');
    expect(record.units).toBe(3.541);
    expect(record.nav).toBe(246.9814);
    expect(record.marketValue).toBe(874.56);
    expect(record.investedAmount).toBe(848.04);
  });

  test('accurately parses NSDL e-CAS tabular statement where folio number is after ISIN', () => {
    const text = `
    Mutual Fund Folios (F)
    ISIN Description Folio No. No. of Units Average Cost Per Units Total Cost Current NAV per unit Current Value Unrealised Profit/(Loss)
    INF966L01887
    120841
    quant Mid Cap Fund
    - Direct Plan -
    Growth
    51065018052 3.541 239.4917 848.04 246.9814 874.56 26.52
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('quant Mid Cap Fund - Direct Plan - Growth');
    expect(record.folioNo).toBe('51065018052');
    expect(record.units).toBe(3.541);
    expect(record.nav).toBe(246.9814);
    expect(record.marketValue).toBe(874.56);
    expect(record.investedAmount).toBe(848.04);
  });
});

describe('casParser - extractCASData & Classifications', () => {
  test('extracts full statement structure with investor metadata and rich columns', () => {
    const raw = `
    Consolidated Account Statement
    Investor Name: Vikram Malhotra
    PAN: ABCDE1234F
    Statement Period: 01-Apr-2025 To 31-Mar-2026
    
    Folio No: 40192837/99
    Scheme: Parag Parikh Flexi Cap Fund - Direct Growth
    ISIN: INF879O01018
    Registrar: CAMS
    Closing Balance Units: 500.000 NAV: 75.5000 Value: 37,750.00 Cost Value: 30,000.00
    `;

    const result = extractCASData(raw);
    expect(result.isValidCAS).toBe(true);
    expect(result.investorName).toBe('Vikram Malhotra');
    expect(result.pan).toBe('ABCDE1234F');
    expect(result.schemes.length).toBe(1);

    const s = result.schemes[0];
    expect(s.schemeName).toBe('Parag Parikh Flexi Cap Fund - Direct Growth');
    expect(s.fundHouse).toBe('PPFAS Mutual Fund');
    expect(s.fundSubType).toBe('Flexi Cap');
    expect(s.unitBalance).toBe(500);
    expect(s.nav).toBe(75.5);
    expect(s.costValue).toBe(30000);
    expect(s.marketValue).toBe(37750);
    expect(s.gain).toBe(7750);
  });

  test('correctly infers AMCs across fund houses', () => {
    expect(inferAMCOrFundHouse('HDFC Top 100 Fund')).toBe('HDFC Mutual Fund');
    expect(inferAMCOrFundHouse('ICICI Prudential Bluechip Fund')).toBe('ICICI Prudential Mutual Fund');
    expect(inferAMCOrFundHouse('Mirae Asset Large Cap Fund')).toBe('Mirae Asset Mutual Fund');
    expect(inferAMCOrFundHouse('Kotak Emerging Equity Fund')).toBe('Kotak Mahindra Mutual Fund');
    expect(inferAMCOrFundHouse('PPFAS Flexi Cap Fund')).toBe('PPFAS Mutual Fund');
    expect(inferAMCOrFundHouse('Quant Small Cap Fund')).toBe('Quant Mutual Fund');
  });

  test('correctly infers categories and fund types', () => {
    expect(inferCategoryFromName('SBI Small Cap Fund')).toEqual({ fundType: 'Equity', fundSubType: 'Small Cap' });
    expect(inferCategoryFromName('Mirae Asset Midcap Fund')).toEqual({ fundType: 'Equity', fundSubType: 'Mid Cap' });
    expect(inferCategoryFromName('Axis ELSS Tax Saver Fund')).toEqual({ fundType: 'Equity', fundSubType: 'ELSS (Tax Saver)' });
    expect(inferCategoryFromName('HDFC Liquid Fund Direct Plan')).toEqual({ fundType: 'Debt', fundSubType: 'Liquid' });
    expect(inferCategoryFromName('ICICI Prudential Balanced Advantage Fund')).toEqual({ fundType: 'Hybrid', fundSubType: 'Balanced Advantage' });
    expect(inferCategoryFromName('Nippon India Silver ETF')).toEqual({ fundType: 'Commodity', fundSubType: 'Silver ETF / Fund' });
  });

  test('cleans and normalizes folios', () => {
    expect(cleanFolioNumber('Folio No: 12345678/90')).toBe('12345678/90');
    expect(cleanFolioNumber('  /9102938472/ ')).toBe('9102938472');
    expect(cleanFolioNumber('')).toBe('N/A');
  });

  test('generates candidate passwords for PAN and DOB variations', () => {
    const list = generateCandidatePasswords('abcde1234f', '1990-03-19');
    expect(list).toContain('ABCDE1234F');
    expect(list).toContain('abcde1234f');
    expect(list).toContain('19031990');
    expect(list).toContain('ABCDE1234F19031990');
  });
});

