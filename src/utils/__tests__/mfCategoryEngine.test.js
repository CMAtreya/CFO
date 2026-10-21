import { describe, it, expect, vi } from 'vitest';
import {
  ALL_MF_CATEGORIES,
  CATEGORY_NORMALIZATION_MAP,
  normalizeCategoryString,
  FUND_NAME_KEYWORD_MAP,
  inferCategoryFromFundName,
  resolveFundCategory,
  processMFImportRow,
  buildImportCategoryReport,
  buildCategoryAllocation
} from '../mfCategoryEngine';

describe('Mutual Funds Category Classification Engine', () => {
  describe('STEP 1: Category Normalization Map', () => {
    it('normalizes Large Cap variations correctly', () => {
      expect(normalizeCategoryString('Large Cap')).toBe('Large Cap');
      expect(normalizeCategoryString('largecap')).toBe('Large Cap');
      expect(normalizeCategoryString('large-cap')).toBe('Large Cap');
      expect(normalizeCategoryString('large cap fund')).toBe('Large Cap');
      expect(normalizeCategoryString('LC')).toBe('Large Cap');
      expect(normalizeCategoryString('Bluechip')).toBe('Large Cap');
      expect(normalizeCategoryString('blue chip')).toBe('Large Cap');
    });

    it('normalizes Mid Cap variations correctly', () => {
      expect(normalizeCategoryString('Mid Cap')).toBe('Mid Cap');
      expect(normalizeCategoryString('midcap')).toBe('Mid Cap');
      expect(normalizeCategoryString('mid-cap')).toBe('Mid Cap');
      expect(normalizeCategoryString('MC')).toBe('Mid Cap');
    });

    it('normalizes Small Cap variations correctly', () => {
      expect(normalizeCategoryString('Small Cap')).toBe('Small Cap');
      expect(normalizeCategoryString('smallcap')).toBe('Small Cap');
      expect(normalizeCategoryString('small-cap')).toBe('Small Cap');
      expect(normalizeCategoryString('SC')).toBe('Small Cap');
    });

    it('normalizes Flexi Cap & Multi Cap variations correctly', () => {
      expect(normalizeCategoryString('Flexi Cap')).toBe('Flexi Cap');
      expect(normalizeCategoryString('flexicap')).toBe('Flexi Cap');
      expect(normalizeCategoryString('flexi-cap')).toBe('Flexi Cap');
      expect(normalizeCategoryString('multi cap')).toBe('Multi Cap');
      expect(normalizeCategoryString('multicap')).toBe('Multi Cap');
    });

    it('normalizes Value and Contra variations correctly', () => {
      expect(normalizeCategoryString('Value')).toBe('Value');
      expect(normalizeCategoryString('value fund')).toBe('Value');
      expect(normalizeCategoryString('value discovery')).toBe('Value');
      expect(normalizeCategoryString('value opportunities')).toBe('Value');
      expect(normalizeCategoryString('Equity: Value')).toBe('Value');
      expect(normalizeCategoryString('Equity - Value')).toBe('Value');
      expect(normalizeCategoryString('Equity Value Oriented')).toBe('Value');
      expect(normalizeCategoryString('Value Oriented')).toBe('Value');
      expect(normalizeCategoryString('Equity (Value)')).toBe('Value');
      expect(normalizeCategoryString('Contra')).toBe('Contra');
      expect(normalizeCategoryString('contra fund')).toBe('Contra');
      expect(normalizeCategoryString('contrarian')).toBe('Contra');
      expect(normalizeCategoryString('contra equity')).toBe('Contra');
      expect(normalizeCategoryString('Equity: Contra')).toBe('Contra');
      expect(normalizeCategoryString('Equity - Contra')).toBe('Contra');
      expect(normalizeCategoryString('Equity (Contra)')).toBe('Contra');
    });

    it('normalizes ELSS variations correctly', () => {
      expect(normalizeCategoryString('ELSS')).toBe('ELSS');
      expect(normalizeCategoryString('tax saver')).toBe('ELSS');
      expect(normalizeCategoryString('tax saving')).toBe('ELSS');
      expect(normalizeCategoryString('elss fund')).toBe('ELSS');
    });

    it('normalizes Debt variations correctly', () => {
      expect(normalizeCategoryString('Debt')).toBe('Debt');
      expect(normalizeCategoryString('debt fund')).toBe('Debt');
      expect(normalizeCategoryString('corporate bond')).toBe('Debt');
      expect(normalizeCategoryString('liquid')).toBe('Debt');
      expect(normalizeCategoryString('liquid fund')).toBe('Debt');
      expect(normalizeCategoryString('gilt')).toBe('Debt');
      expect(normalizeCategoryString('ultra short')).toBe('Debt');
      expect(normalizeCategoryString('money market')).toBe('Debt');
    });

    it('normalizes Index & Passive variations correctly', () => {
      expect(normalizeCategoryString('Index')).toBe('Index');
      expect(normalizeCategoryString('index fund')).toBe('Index');
      expect(normalizeCategoryString('passive')).toBe('Index');
      expect(normalizeCategoryString('etf')).toBe('Index');
    });

    it('normalizes Hybrid and Multi Asset variations correctly', () => {
      expect(normalizeCategoryString('Hybrid')).toBe('Hybrid');
      expect(normalizeCategoryString('balanced')).toBe('Hybrid');
      expect(normalizeCategoryString('balanced advantage')).toBe('Hybrid');
      expect(normalizeCategoryString('aggressive hybrid')).toBe('Hybrid');
      expect(normalizeCategoryString('dynamic asset allocation')).toBe('Hybrid');
      expect(normalizeCategoryString('multi asset')).toBe('Multi Asset');
      expect(normalizeCategoryString('multi-asset')).toBe('Multi Asset');
      expect(normalizeCategoryString('multi asset allocation')).toBe('Multi Asset');
      expect(normalizeCategoryString('multi asset fund')).toBe('Multi Asset');
    });

    it('normalizes Sectoral / Thematic variations correctly', () => {
      expect(normalizeCategoryString('sectoral')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('thematic')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('sector fund')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('pharma')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('infra')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('technology fund')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('psu')).toBe('Sectoral/Thematic');
      expect(normalizeCategoryString('banking')).toBe('Sectoral/Thematic');
    });

    it('normalizes International & Gold variations correctly', () => {
      expect(normalizeCategoryString('international')).toBe('International');
      expect(normalizeCategoryString('global')).toBe('International');
      expect(normalizeCategoryString('us fund')).toBe('International');
      expect(normalizeCategoryString('gold')).toBe('Gold/Commodity');
      expect(normalizeCategoryString('gold etf')).toBe('Gold/Commodity');
    });

    it('returns null for blank or unrecognized category strings', () => {
      expect(normalizeCategoryString('')).toBeNull();
      expect(normalizeCategoryString(null)).toBeNull();
      expect(normalizeCategoryString(undefined)).toBeNull();
      expect(normalizeCategoryString('XYZ Random Category')).toBeNull();
    });
  });

  describe('STEP 2: Fallback Inference from Fund Name', () => {
    it('infers categories accurately from fund names across AMCs', () => {
      expect(inferCategoryFromFundName('Mirae Asset Large Cap Fund Direct Plan')).toBe('Large Cap');
      expect(inferCategoryFromFundName('ICICI Prudential Bluechip Fund')).toBe('Large Cap');
      expect(inferCategoryFromFundName('Nifty 50 Index Fund')).toBe('Large Cap');
      expect(inferCategoryFromFundName('Nippon India Small Cap Fund')).toBe('Small Cap');
      expect(inferCategoryFromFundName('HDFC Mid-Cap Opportunities Fund')).toBe('Mid Cap');
      expect(inferCategoryFromFundName('Parag Parikh Flexi Cap Fund')).toBe('Flexi Cap');
      expect(inferCategoryFromFundName('Quant Multi Cap Fund')).toBe('Multi Cap');
      expect(inferCategoryFromFundName('Axis ELSS Tax Saver Fund')).toBe('ELSS');
      expect(inferCategoryFromFundName('SBI Liquid Fund')).toBe('Debt');
      expect(inferCategoryFromFundName('HDFC Corporate Bond Fund')).toBe('Debt');
      expect(inferCategoryFromFundName('UTI Nifty Next 50 Index Fund')).toBe('Index');
      expect(inferCategoryFromFundName('Edelweiss Balanced Advantage Fund')).toBe('Hybrid');
      expect(inferCategoryFromFundName('ICICI Prudential Multi-Asset Fund')).toBe('Multi Asset');
      expect(inferCategoryFromFundName('SBI Multi Asset Allocation Fund')).toBe('Multi Asset');
      expect(inferCategoryFromFundName('SBI Contra Fund Direct Growth')).toBe('Contra');
      expect(inferCategoryFromFundName('Invesco India Contra Fund')).toBe('Contra');
      expect(inferCategoryFromFundName('ICICI Prudential Value Discovery Fund')).toBe('Value');
      expect(inferCategoryFromFundName('UTI Value Opportunities Fund')).toBe('Value');
      expect(inferCategoryFromFundName('Bandhan Sterling Value Fund')).toBe('Value');
      expect(inferCategoryFromFundName('Tata Equity P/E Fund Direct Growth')).toBe('Value');
      expect(inferCategoryFromFundName('Tata Equity PE Fund')).toBe('Value');
      expect(inferCategoryFromFundName('HDFC Capital Builder Value Fund')).toBe('Value');
      expect(inferCategoryFromFundName('Tata Digital India Fund')).toBe('Sectoral/Thematic');
      expect(inferCategoryFromFundName('Motilal Oswal Nasdaq 100 FOF')).toBe('International');
      expect(inferCategoryFromFundName('Nippon India Gold ETF')).toBe('Gold/Commodity');
    });

    it('returns Others when fund name has no matching keywords', () => {
      expect(inferCategoryFromFundName('XYZ Special Investment Fund')).toBe('Others');
      expect(inferCategoryFromFundName('')).toBe('Others');
      expect(inferCategoryFromFundName(null)).toBe('Others');
    });
  });

  describe('STEP 3: Combined Resolution Logic', () => {
    it('resolves clean file category with source = file', () => {
      const res = resolveFundCategory('Large Cap', 'Any Name Fund');
      expect(res).toEqual({ category: 'Large Cap', source: 'file' });
    });

    it('resolves messy file category with normalization and source = file', () => {
      const res1 = resolveFundCategory('large-cap fund', 'Any Name Fund');
      expect(res1).toEqual({ category: 'Large Cap', source: 'file' });

      const res2 = resolveFundCategory('MIDCAP', 'Any Name Fund');
      expect(res2).toEqual({ category: 'Mid Cap', source: 'file' });
    });

    it('infers from fund name when category is missing with source = inferred', () => {
      const res = resolveFundCategory('', 'Parag Parikh Flexi Cap Fund Direct Growth');
      expect(res).toEqual({ category: 'Flexi Cap', source: 'inferred' });
    });

    it('falls back to Others with source = unresolved when both category and name are uninformative', () => {
      const res = resolveFundCategory('Unknown Category', 'XYZ Special Fund');
      expect(res).toEqual({ category: 'Others', source: 'unresolved' });
    });

    it('disambiguates SEBI / CAS combined "Value / Contra" category using fund name', () => {
      const contraRes = resolveFundCategory('Value / Contra', 'SBI Contra Fund Direct Growth');
      expect(contraRes).toEqual({ category: 'Contra', source: 'file' });

      const contraRes2 = resolveFundCategory('Value / Contra', 'Invesco India Contra Fund');
      expect(contraRes2).toEqual({ category: 'Contra', source: 'file' });

      const valueRes = resolveFundCategory('Value / Contra', 'ICICI Prudential Value Discovery Fund');
      expect(valueRes).toEqual({ category: 'Value', source: 'file' });

      const valueRes2 = resolveFundCategory('Value / Contra', 'Tata Equity P/E Fund');
      expect(valueRes2).toEqual({ category: 'Value', source: 'file' });

      const defaultRes = resolveFundCategory('Value / Contra', 'Generic Scheme Name');
      expect(defaultRes).toEqual({ category: 'Value', source: 'file' });
    });
  });

  describe('STEP 4 & 5: Import Category Report & Review Detection', () => {
    it('skips review when all rows have recognized file categories (fast path)', () => {
      const rows = [
        { 'Fund Name': 'Fund 1', Category: 'Large Cap' },
        { 'Fund Name': 'Fund 2', Category: 'Mid Cap' },
        { 'Fund Name': 'Fund 3', Category: 'Flexi Cap' },
        { 'Fund Name': 'Fund 4', Category: 'ELSS' },
        { 'Fund Name': 'Fund 5', Category: 'Debt' },
        { 'Fund Name': 'Fund 6', Category: 'Index' },
        { 'Fund Name': 'Fund 7', Category: 'Small Cap' }
      ];

      const report = buildImportCategoryReport(rows);
      expect(report.needsReviewCount).toBe(0);
      expect(report.needsReview).toHaveLength(0);
    });

    it('flags rows needing review when category is missing or unresolved', () => {
      const rows = [
        { 'Fund Name': 'HDFC Top 100 Fund', Category: 'Large Cap' },
        { 'Fund Name': 'Axis Small Cap Fund', Category: '' }, // inferred from name
        { 'Fund Name': 'Alpha Beta Fund', Category: 'Strange Category' } // unresolved -> Others
      ];

      const report = buildImportCategoryReport(rows);
      expect(report.needsReviewCount).toBe(2);
      expect(report.needsReview[0].resolvedCategory).toBe('Small Cap');
      expect(report.needsReview[0].categorySource).toBe('inferred');
      expect(report.needsReview[1].resolvedCategory).toBe('Others');
      expect(report.needsReview[1].categorySource).toBe('unresolved');
    });
  });

  describe('STEP 7: Defensive Allocation Chart Guard', () => {
    it('aggregates values strictly into ALL_MF_CATEGORIES without duplicate slices', () => {
      const holdings = [
        { schemeName: 'Fund A', category: 'Large Cap', marketValue: 100000 },
        { schemeName: 'Fund B', fundSubType: 'large-cap', marketValue: 50000 },
        { schemeName: 'Fund C', category: 'Mid Cap', marketValue: 75000 },
        { schemeName: 'Fund D', category: 'Unrecognized Random', marketValue: 25000 }
      ];

      const totals = buildCategoryAllocation(holdings);

      // 'large-cap' should normalize into 'Large Cap'
      expect(totals['Large Cap']).toBe(150000);
      expect(totals['Mid Cap']).toBe(75000);
      expect(totals['Others']).toBe(25000);
      expect(totals['Small Cap']).toBe(0);

      // Verify no foreign keys exist
      const keys = Object.keys(totals);
      keys.forEach(k => {
        expect(ALL_MF_CATEGORIES).toContain(k);
      });
    });

    it('allocates Value and Contra funds accurately matching fund name even if category is ambiguous or Others', () => {
      const holdings = [
        { schemeName: 'SBI Contra Fund Direct Growth', category: 'Value / Contra', marketValue: 120000 },
        { schemeName: 'Invesco India Contra Fund', category: 'Others', marketValue: 80000 },
        { schemeName: 'ICICI Prudential Value Discovery Fund', category: 'Value / Contra', marketValue: 150000 },
        { schemeName: 'Bandhan Sterling Value Fund', fundSubType: 'Others', marketValue: 90000 },
        { schemeName: 'Tata Equity P/E Fund Direct Growth', category: '', marketValue: 60000 },
        { schemeName: 'Mirae Asset Large Cap Fund', category: 'Others', marketValue: 200000 }
      ];

      const totals = buildCategoryAllocation(holdings);

      expect(totals['Contra']).toBe(200000); // 120000 + 80000
      expect(totals['Value']).toBe(300000);  // 150000 + 90000 + 60000
      expect(totals['Large Cap']).toBe(200000);
      expect(totals['Others']).toBe(0);
    });

    it('honors user explicit category selection (fundSubType) for Value, Contra, and Multi Asset regardless of default category', () => {
      const holdings = [
        // User manually selected "Contra" from dropdown; category field may be initial 'Large Cap'
        { schemeName: 'Custom Growth Fund', fundSubType: 'Contra', category: 'Large Cap', marketValue: 100000 },
        // User manually selected "Value" from dropdown; category field is synced
        { schemeName: 'Alpha Opportunities Fund', fundSubType: 'Value', category: 'Value', marketValue: 200000 },
        // User manually selected "Multi Asset" from dropdown
        { schemeName: 'Dyn Allocation Fund', fundSubType: 'Multi Asset', category: 'Multi Asset', marketValue: 150000 }
      ];

      const totals = buildCategoryAllocation(holdings);

      expect(totals['Contra']).toBe(100000);
      expect(totals['Value']).toBe(200000);
      expect(totals['Multi Asset']).toBe(150000);
      expect(totals['Large Cap']).toBe(0);
    });
  });

  describe('STEP 8: Safe Import & Live NAV Batch Sync', () => {
    it('parses import row with or without Purchase Date without error', async () => {
      const { getImportRowVal, parseExcelDate } = await import('../importSchemas');
      const rowWithDate = {
        'Fund Name': 'Parag Parikh Flexi Cap Fund',
        'Units': 100,
        'Purchase Date': 44211 // Excel serial for 2021-01-15
      };
      const rowWithoutDate = {
        'Fund Name': 'Quant Small Cap Fund',
        'Units': 50
      };

      const date1 = parseExcelDate(getImportRowVal(rowWithDate, 'Purchase Date', 'mutualFunds'));
      expect(date1).toBe('2021-01-15');

      const date2 = parseExcelDate(getImportRowVal(rowWithoutDate, 'Purchase Date', 'mutualFunds'));
      expect(typeof date2).toBe('string');
      expect(date2.length).toBe(10);
    });

    it('batchUpdateMutualFundNAVs updates live valuations successfully', async () => {
      const priceUpdater = await import('../priceupdater');
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        return {
          ok: true,
          text: async () => JSON.stringify({
            meta: { scheme_code: 122639, scheme_name: 'Parag Parikh Flexi Cap Fund' },
            data: [{ date: '31-08-2026', nav: '75.50' }]
          })
        };
      });

      const funds = [
        { id: 'mf-1', schemeCode: '122639', schemeName: 'Parag Parikh Flexi Cap Fund', unitBalance: 100, costValue: 5000 }
      ];

      const res = await priceUpdater.batchUpdateMutualFundNAVs(funds);
      expect(res.stats.total).toBe(1);
      expect(res.updated).toHaveLength(1);
      expect(res.updated[0].nav).toBe(75.5);
      expect(res.updated[0].marketValue).toBe(7550);

      globalThis.fetch = originalFetch;
    });
  });
});



