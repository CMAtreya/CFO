import { describe, it, expect } from 'vitest';
import {
  getCalculationReferenceDate,
  normalizeDateOnly,
  calculateYearsHeld,
  calculateStockCAGR,
  calculatePortfolioCAGR,
  calculatePortfolioXIRR,
  calculateStockXIRR,
  calculateXIRR,
  classifyStockPerformance,
  calculateLossHoldingsSummary,
  buildWatchlist,
  formatCAGRDisplay,
  formatXIRRDisplay,
  getSector,
  isValidSector,
  buildSectorAllocation,
  generateConcentrationAlert,
  SECTOR_MAP,
  VALID_SECTORS
} from '../cagrCalculator';
import { formatINR, fmtCurr, fmtPct, formatPL } from '../formatters';

describe('CAGR & XIRR Financial Engine & 7 Permanent Rules', () => {
  describe('RULE 1 & 2: Date Reference & Precise Years-Held (365.25)', () => {
    it('normalizes getCalculationReferenceDate to UTC midnight', () => {
      const refDate = getCalculationReferenceDate();
      expect(refDate.getUTCHours()).toBe(0);
      expect(refDate.getUTCMinutes()).toBe(0);
      expect(refDate.getUTCSeconds()).toBe(0);
      expect(refDate.getUTCMilliseconds()).toBe(0);
    });

    it('calculates years held using 365.25 with normalized UTC dates', () => {
      const asOf = new Date(Date.UTC(2026, 0, 1));
      // 730.5 days prior = exactly 2.0 years
      const purchaseDate = new Date(Date.UTC(2024, 0, 1)); // 731 calendar days / 365.25 = 2.001368
      const years = calculateYearsHeld(purchaseDate, asOf);
      expect(years).toBeCloseTo(731 / 365.25, 4);
    });
  });

  describe('RULE 3: Universal calculateStockCAGR', () => {
    it('calculates accurate annualized CAGR for multi-year gains with return type "cagr"', () => {
      // 100 to 144 over 2 calendar years (2024-01-01 to 2026-01-01 = 731 days / 365.25 = 2.0014 years -> 19.99%)
      const asOf = new Date(Date.UTC(2026, 0, 1));
      const buyDate = new Date(Date.UTC(2024, 0, 1));
      
      const res = calculateStockCAGR(100, 144, buyDate, asOf);
      expect(res.type).toBe('cagr');
      expect(res.value).toBe(19.99);
      expect(res.yearsHeld).toBe(2.0);
      expect(res.isNegative).toBe(false);
    });

    it('calculates accurate annualized CAGR for losses with return type "cagr"', () => {
      // 100 to 64 over 2 calendar years -> (64/100)^(1/2.0014) - 1 = -19.99%
      const asOf = new Date(Date.UTC(2026, 0, 1));
      const buyDate = new Date(Date.UTC(2024, 0, 1));
      
      const res = calculateStockCAGR(100, 64, buyDate, asOf);
      expect(res.type).toBe('cagr');
      expect(res.value).toBe(-19.99);
      expect(res.isNegative).toBe(true);
    });

    it('handles sub-30-day holding periods returning type "simpleReturn"', () => {
      const asOf = new Date(Date.UTC(2026, 0, 15));
      const buyDate = new Date(Date.UTC(2026, 0, 1)); // 14 days
      
      const res = calculateStockCAGR(1000, 1100, buyDate, asOf);
      expect(res.type).toBe('simpleReturn');
      expect(res.value).toBe(10);
      expect(res.daysHeld).toBe(14);
      expect(res.note).toBe('Held 14 days — too short for annualized CAGR');
    });

    it('handles hand-recalculated stocks precisely to 2 decimal places', () => {
      const asOf = new Date(Date.UTC(2026, 0, 1));
      
      // Stock A: Bought on 2023-01-01 (1096 days), price 2500 -> 3600 (ratio 1.44)
      // yearsHeld = 1096 / 365.25 = 3.00068 -> (1.44)^(1/3.00068) - 1 = 12.92%
      const buyDateA = new Date(Date.UTC(2023, 0, 1));
      const resA = calculateStockCAGR(2500, 3600, buyDateA, asOf);
      expect(resA.type).toBe('cagr');
      expect(resA.value).toBe(12.92);

      // Stock B: Bought on 2025-01-01 (365 days), price 500 -> 750 (ratio 1.50)
      // yearsHeld = 365 / 365.25 = 0.9993155 -> (1.50)^(1/0.9993155) - 1 = 50.04%
      const buyDateB = new Date(Date.UTC(2025, 0, 1));
      const resB = calculateStockCAGR(500, 750, buyDateB, asOf);
      expect(resB.type).toBe('cagr');
      expect(resB.value).toBe(50.04);
    });

    it('handles 100% total loss correctly (-100%)', () => {
      const asOf = new Date(Date.UTC(2026, 0, 1));
      const buyDate = new Date(Date.UTC(2024, 0, 1));
      
      const res = calculateStockCAGR(500, 0, buyDate, asOf);
      expect(res.type).toBe('cagr');
      expect(res.value).toBe(-100);
      expect(res.isNegative).toBe(true);
    });

    it('handles future purchase dates returning type "error"', () => {
      const asOf = new Date(Date.UTC(2026, 0, 1));
      const futureDate = new Date(Date.UTC(2026, 5, 1));
      
      const res = calculateStockCAGR(500, 600, futureDate, asOf);
      expect(res.type).toBe('error');
      expect(res.message).toBe('Purchase date is in the future');
    });
  });

  describe('RULE 5: Portfolio-Weighted CAGR', () => {
    it('computes invested-amount weighted CAGR and excludes short-term positions', () => {
      const asOf = new Date(Date.UTC(2026, 0, 15));
      const twoYearsAgo = new Date(Date.UTC(2024, 0, 15)).toISOString().split('T')[0];
      const fiveDaysAgo = new Date(Date.UTC(2026, 0, 10)).toISOString().split('T')[0];

      const holdings = [
        { tickerSymbol: 'RELIANCE', quantity: 50, avgPurchasePrice: 2000, currentMarketPrice: 2880, dateOfPurchase: twoYearsAgo }, // 1L invested, CAGR 19.99%
        { tickerSymbol: 'INFY', quantity: 100, avgPurchasePrice: 1000, currentMarketPrice: 1210, dateOfPurchase: twoYearsAgo }, // 1L invested, CAGR 9.99%
        { tickerSymbol: 'TATASTEEL', quantity: 100, avgPurchasePrice: 150, currentMarketPrice: 165, dateOfPurchase: fiveDaysAgo } // Short term (<30d)
      ];

      const res = calculatePortfolioCAGR(holdings, asOf);
      // RELIANCE (1L @ 19.99%) + INFY (1L @ 9.99%) = 14.99% weighted average
      expect(res.portfolioCagr).toBe(14.99);
      expect(res.basedOn).toBe(2);
      expect(res.totalHoldings).toBe(3);
      expect(res.excluded.length).toBe(1);
      expect(res.excluded[0].symbol).toBe('TATASTEEL');
    });
  });

  describe('RULE 6 & 7: Sector Classification & Concentration Alert', () => {
    it('maps known tickers to correct sectors', () => {
      expect(getSector('INFY')).toBe('Information Technology');
      expect(getSector('HDFCBANK')).toBe('Financial Services');
      expect(getSector('RELIANCE')).toBe('Energy & Petrochemicals');
      expect(getSector('TATAMOTORS')).toBe('Automobile');
    });

    it('unmapped tickers always fall back to "Others", never to market cap labels', () => {
      expect(getSector('UNKNOWN_TICKER_XYZ')).toBe('Others');
      expect(getSector({ symbol: 'NEW_IPO', category: 'Large Cap' })).toBe('Others');
    });

    it('isValidSector blocks market cap categories', () => {
      expect(isValidSector('Information Technology')).toBe(true);
      expect(isValidSector('Others')).toBe(true);
      expect(isValidSector('Large Cap')).toBe(false);
      expect(isValidSector('Mid Cap')).toBe(false);
      expect(isValidSector('Small Cap')).toBe(false);
    });

    it('buildSectorAllocation and generateConcentrationAlert agree on exact percentages', () => {
      const holdings = [
        { tickerSymbol: 'INFY', quantity: 100, avgPurchasePrice: 1000, currentMarketPrice: 1000 }, // 1L IT (50%)
        { tickerSymbol: 'TCS', quantity: 50, avgPurchasePrice: 1000, currentMarketPrice: 1000 }, // 50k IT (25%) -> Total IT 75%
        { tickerSymbol: 'HDFCBANK', quantity: 50, avgPurchasePrice: 1000, currentMarketPrice: 1000 } // 50k Fin (25%)
      ];

      const sectorTotals = buildSectorAllocation(holdings);
      expect(sectorTotals['Information Technology']).toBe(150000);
      expect(sectorTotals['Financial Services']).toBe(50000);

      const alertText = generateConcentrationAlert(holdings);
      expect(alertText).toContain('Information Technology sector accounts for 75.00% of portfolio');
      expect(alertText).toContain('Financial Services at 25.00%');
    });
  });

  describe('Low Performing Stocks Engine (Rules 1 - 8)', () => {
    describe('RULE 1: Performance Tier Classification', () => {
      it('classifies loss-making stocks as "loss"', () => {
        const stock = { tickerSymbol: 'ABC', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 80 };
        const cagrRes = { type: 'cagr', value: -10 };
        const res = classifyStockPerformance(stock, cagrRes, 12);
        expect(res.performanceTier).toBe('loss');
        expect(res.isLoss).toBe(true);
        expect(res.absoluteGainLoss).toBe(-200);
      });

      it('classifies profitable but severely underperforming stocks (<50% benchmark) as "underperforming"', () => {
        const stock = { tickerSymbol: 'DEF', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 110 };
        const cagrRes = { type: 'cagr', value: 4 }; // 4% < 12 * 0.5 = 6%
        const res = classifyStockPerformance(stock, cagrRes, 12);
        expect(res.performanceTier).toBe('underperforming');
        expect(res.isLoss).toBe(false);
      });

      it('classifies profitable stocks below benchmark as "belowBenchmark"', () => {
        const stock = { tickerSymbol: 'GHI', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 120 };
        const cagrRes = { type: 'cagr', value: 9 }; // 9% < 12%
        const res = classifyStockPerformance(stock, cagrRes, 12);
        expect(res.performanceTier).toBe('belowBenchmark');
      });

      it('classifies strong CAGR stocks as "healthy"', () => {
        const stock = { tickerSymbol: 'JKL', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 150 };
        const cagrRes = { type: 'cagr', value: 22 };
        const res = classifyStockPerformance(stock, cagrRes, 12);
        expect(res.performanceTier).toBe('healthy');
      });
    });

    describe('RULE 2: Loss Holdings Summary Calculations', () => {
      it('handles all-gainers portfolio with 0 loss holdings', () => {
        const asOf = new Date(Date.UTC(2026, 0, 1));
        const twoYearsAgo = new Date(Date.UTC(2024, 0, 1)).toISOString().split('T')[0];

        const holdings = [
          { tickerSymbol: 'RELIANCE', quantity: 10, avgPurchasePrice: 2000, currentMarketPrice: 2500, dateOfPurchase: twoYearsAgo },
          { tickerSymbol: 'TCS', quantity: 10, avgPurchasePrice: 3000, currentMarketPrice: 3500, dateOfPurchase: twoYearsAgo }
        ];

        const summary = calculateLossHoldingsSummary(holdings, asOf);
        expect(summary.lossHoldingsCount).toBe(0);
        expect(summary.capitalInLoss).toBe(0);
        expect(summary.capitalInLossPercent).toBe(0);
        expect(summary.totalLossDrag).toBe(0);
        expect(summary.avgDrawdownPercent).toBe(0);
      });

      it('handles mixed portfolio with exact loss drag and drawdown', () => {
        const asOf = new Date(Date.UTC(2026, 0, 1));
        const twoYearsAgo = new Date(Date.UTC(2024, 0, 1)).toISOString().split('T')[0];

        const holdings = [
          { tickerSymbol: 'STOCK1', quantity: 100, avgPurchasePrice: 100, currentMarketPrice: 80, dateOfPurchase: twoYearsAgo }, // Cost 10,000, Loss -2,000 (-20%)
          { tickerSymbol: 'STOCK2', quantity: 100, avgPurchasePrice: 100, currentMarketPrice: 90, dateOfPurchase: twoYearsAgo }, // Cost 10,000, Loss -1,000 (-10%)
          { tickerSymbol: 'STOCK3', quantity: 100, avgPurchasePrice: 100, currentMarketPrice: 150, dateOfPurchase: twoYearsAgo } // Cost 10,000, Gain +5,000 (+50%)
        ];

        const summary = calculateLossHoldingsSummary(holdings, asOf);
        expect(summary.lossHoldingsCount).toBe(2);
        expect(summary.capitalInLoss).toBe(20000);
        expect(summary.capitalInLossPercent).toBe(66.67);
        expect(summary.totalLossDrag).toBe(-3000);
        expect(summary.avgDrawdownPercent).toBe(-15);
      });

      it('handles empty portfolio state gracefully', () => {
        const summary = calculateLossHoldingsSummary([]);
        expect(summary.lossHoldingsCount).toBe(0);
        expect(summary.capitalInLoss).toBe(0);
        expect(summary.capitalInLossPercent).toBe(0);
        expect(summary.totalLossDrag).toBe(0);
        expect(summary.avgDrawdownPercent).toBe(0);
      });
    });

    describe('RULE 5 & 6: Adaptive Watchlist Switching & Sub-30-day Exclusion', () => {
      it('switches to showing actual loss holdings sorted worst-loss-first when losses exist', () => {
        const asOf = new Date(Date.UTC(2026, 0, 1));
        const twoYearsAgo = new Date(Date.UTC(2024, 0, 1)).toISOString().split('T')[0];

        const holdings = [
          { tickerSymbol: 'A', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 90, dateOfPurchase: twoYearsAgo }, // -100 (-10%)
          { tickerSymbol: 'B', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 70, dateOfPurchase: twoYearsAgo }, // -300 (-30%) - Worst
          { tickerSymbol: 'C', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 85, dateOfPurchase: twoYearsAgo }, // -150 (-15%)
          { tickerSymbol: 'D', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 150, dateOfPurchase: twoYearsAgo }  // Gainer
        ];

        const summary = calculateLossHoldingsSummary(holdings, asOf);
        expect(summary.lossHoldings.length).toBe(3);
        expect(summary.lossHoldings[0].stock.tickerSymbol).toBe('B'); // worst loss (-300) first
        expect(summary.lossHoldings[1].stock.tickerSymbol).toBe('C'); // middle loss (-150)
        expect(summary.lossHoldings[2].stock.tickerSymbol).toBe('A'); // smallest loss (-100)

        const watchlist = buildWatchlist(summary.classified, summary, asOf);
        expect(Array.isArray(watchlist)).toBe(true);
        expect(watchlist.length).toBe(3);
        expect(watchlist[0].symbol).toBe('B'); // worst loss first
        expect(watchlist[1].symbol).toBe('C');
        expect(watchlist[2].symbol).toBe('A');
      });

      it('shows lowest-CAGR eligible holdings when 0 losses exist', () => {
        const asOf = new Date(Date.UTC(2026, 0, 1));
        const twoYearsAgo = new Date(Date.UTC(2024, 0, 1)).toISOString().split('T')[0];

        const holdings = [
          { tickerSymbol: 'HIGH', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 200, dateOfPurchase: twoYearsAgo },
          { tickerSymbol: 'LOW', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 110, dateOfPurchase: twoYearsAgo },
          { tickerSymbol: 'MED', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 130, dateOfPurchase: twoYearsAgo }
        ];

        const summary = calculateLossHoldingsSummary(holdings, asOf);
        const watchlist = buildWatchlist(summary.classified, summary, asOf);
        expect(watchlist.length).toBe(3);
        expect(watchlist[0].symbol).toBe('LOW'); // lowest CAGR first
        expect(watchlist[1].symbol).toBe('MED');
        expect(watchlist[2].symbol).toBe('HIGH');
      });

      it('excludes sub-30-day holdings from CAGR watchlist mode', () => {
        const asOf = new Date(Date.UTC(2026, 0, 15));
        const twoDaysAgo = new Date(Date.UTC(2026, 0, 13)).toISOString().split('T')[0];

        // Only holding is recent buy (simpleReturn, <30d)
        const holdings = [
          { tickerSymbol: 'RECENT', quantity: 10, avgPurchasePrice: 100, currentMarketPrice: 110, dateOfPurchase: twoDaysAgo }
        ];

        const summary = calculateLossHoldingsSummary(holdings, asOf);
        const watchlist = buildWatchlist(summary.classified, summary, asOf);
        expect(watchlist.empty).toBe(true);
        expect(watchlist.reason).toContain('No holdings have a long enough history');
      });
    });
  });

  describe('ACT/365.25 XIRR & Formatting', () => {
    it('calculates portfolio-level XIRR', () => {
      const asOf = new Date(Date.UTC(2026, 0, 1));
      const buyDate = new Date(Date.UTC(2024, 0, 1)).toISOString().split('T')[0];

      const holdings = [
        { symbol: 'TCS', qty: 10, avgCost: 3000, cmp: 3630, purchaseDate: buyDate }
      ];

      const xirr = calculatePortfolioXIRR(holdings, asOf);
      expect(xirr).toBeCloseTo(9.98, 1);
    });

    it('formats numbers in Indian notation with 2 decimals', () => {
      expect(formatINR(1234567.89)).toBe('₹12,34,567.89');
      expect(fmtCurr(1250000, true)).toBe('₹12.50 L');
      expect(formatPL(45678.9)).toBe('+₹45,678.90');
      expect(formatPL(-12345.67)).toBe('−₹12,345.67');
      expect(fmtPct(14.472, true)).toBe('+14.47%');
      expect(formatCAGRDisplay(18.756, true)).toBe('+18.76%');
      expect(formatCAGRDisplay({ type: 'simpleReturn', value: 10.5 })).toBe('10.50%');
      expect(formatXIRRDisplay(22.4, true)).toBe('+22.40%');
    });
  });

  describe('NSE Market Hours & Live Status Tracker', () => {
    it('returns valid market status structure with IST timestamps and status codes', async () => {
      const { isNSEMarketLive } = await import('../priceUpdater');
      const status = isNSEMarketLive();
      expect(status).toHaveProperty('isLive');
      expect(status).toHaveProperty('status');
      expect(status).toHaveProperty('label');
      expect(status).toHaveProperty('subtext');
      expect(status).toHaveProperty('istTime');
      expect(status).toHaveProperty('istDate');
      expect(typeof status.isLive).toBe('boolean');
      expect(['LIVE', 'PRE_MARKET', 'POST_MARKET', 'PRE_OPEN', 'CLOSED']).toContain(status.status);
    });
  });
});
