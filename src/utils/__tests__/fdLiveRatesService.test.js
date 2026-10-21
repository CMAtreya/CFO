import { describe, it, expect, beforeEach } from 'vitest';
import { 
  MASTER_BANK_FD_REGISTRY, 
  fetchLiveBankFdRates, 
  parseLiveFdRatesFromHtml,
  calculateFdPayout, 
  formatSyncTime 
} from '../fdLiveRatesService';
import { DB } from '../db';

describe('Live Bank FD Rates Portal Synchronization Service', () => {
  beforeEach(() => {
    DB.clearMemoryCache();
  });

  it('contains comprehensive institutional data for D-SIBs, Scheduled Commercial, SFBs, and Corporate FDs', () => {
    expect(MASTER_BANK_FD_REGISTRY.length).toBeGreaterThanOrEqual(15);

    const sbi = MASTER_BANK_FD_REGISTRY.find(b => b.id === 'sbi');
    expect(sbi).toBeDefined();
    expect(sbi.tier).toBe('D-SIB');
    expect(sbi.standardRate).toBeGreaterThanOrEqual(7.0);
    expect(sbi.dicgcCovered).toBe(true);

    const hdfc = MASTER_BANK_FD_REGISTRY.find(b => b.id === 'hdfc');
    expect(hdfc).toBeDefined();
    expect(hdfc.safetyScore).toBeGreaterThanOrEqual(95);

    const suryoday = MASTER_BANK_FD_REGISTRY.find(b => b.id === 'suryoday');
    expect(suryoday).toBeDefined();
    expect(suryoday.standardRate).toBeGreaterThanOrEqual(8.0);
    expect(suryoday.dicgcCovered).toBe(true);

    const bajaj = MASTER_BANK_FD_REGISTRY.find(b => b.id === 'bajaj');
    expect(bajaj).toBeDefined();
    expect(bajaj.dicgcCovered).toBe(false); // Corporate FD
  });

  it('calculates quarterly compounded maturity payouts accurately', () => {
    const payout1Y = calculateFdPayout({
      principal: 100000,
      rate: 7.25,
      tenureMonths: 12
    });

    // 100,000 * (1 + 0.0725/4)^4 = 107,450
    expect(payout1Y.maturityAmt).toBeGreaterThan(107400);
    expect(payout1Y.maturityAmt).toBeLessThan(107500);
    expect(payout1Y.interestEarned).toBe(payout1Y.maturityAmt - 100000);
  });

  it('parses live rates HTML tables correctly including tenure labels and ranges', () => {
    const sampleHtml = `
      <table>
        <tr>
          <td><a href="/sbi">State Bank of India</a></td>
          <td>6.45</td><td>6.25</td><td>6.30</td><td>6.05</td>
        </tr>
        <tr>
          <td><a href="/boi">Bank of India</a></td>
          <td>6.85</td><td>6.50</td><td>6.70</td><td>6.00</td><td>0.50</td>
        </tr>
        <tr>
          <td><a href="/shriram">Shriram Finance</a></td>
          <td>7.50%</td><td>3 years to 5 years</td><td>6.85%</td><td>7.50%</td><td>7.50%</td><td>0.50%</td>
        </tr>
        <tr>
          <td><a href="/suryoday">Suryoday Small Finance Bank</a></td>
          <td>8.25</td><td>7.25</td><td>7.25</td><td>8.25</td><td>0.25</td>
        </tr>
      </table>
    `;
    const parsed = parseLiveFdRatesFromHtml(sampleHtml);
    expect(parsed['state bank of india']).toBeDefined();
    expect(parsed['state bank of india'].highestRate).toBe(6.45);
    expect(parsed['state bank of india'].rate1y).toBe(6.25);

    expect(parsed['bank of india']).toBeDefined();
    expect(parsed['bank of india'].highestRate).toBe(6.85);

    expect(parsed['shriram finance']).toBeDefined();
    expect(parsed['shriram finance'].highestRate).toBe(7.50);
    expect(parsed['shriram finance'].rate1y).toBe(6.85);
    expect(parsed['shriram finance'].seniorBonus).toBe(0.50);
    expect(parsed['shriram finance'].tenureLabel).toBe('3 years to 5 years');

    expect(parsed['suryoday small finance bank']).toBeDefined();
    expect(parsed['suryoday small finance bank'].highestRate).toBe(8.25);
  });

  it('fetches live rates or returns cached/verified institutional baseline without ever returning empty array', async () => {
    const result = await fetchLiveBankFdRates(true);
    expect(result).toBeDefined();
    expect(Array.isArray(result.rates)).toBe(true);
    expect(result.rates.length).toBeGreaterThanOrEqual(15);
    expect(result.lastSynced).toBeDefined();
    expect(result.isLive).toBe(true);
  });

  it('formats relative sync time appropriately', () => {
    expect(formatSyncTime(new Date().toISOString())).toBe('Just now');
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    expect(formatSyncTime(tenMinAgo)).toBe('10 min ago');
    expect(formatSyncTime(null)).toBe('Just now');
  });
});
