import { describe, it, expect } from 'vitest';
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

    it('normalizes Hybrid variations correctly', () => {
      expect(normalizeCategoryString('Hybrid')).toBe('Hybrid');
      expect(normalizeCategoryString('balanced')).toBe('Hybrid');
      expect(normalizeCategoryString('balanced advantage')).toBe('Hybrid');
      expect(normalizeCategoryString('aggressive hybrid')).toBe('Hybrid');
      expect(normalizeCategoryString('dynamic asset allocation')).toBe('Hybrid');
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
  });
});
