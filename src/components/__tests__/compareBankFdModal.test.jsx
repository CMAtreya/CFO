import { describe, it, expect } from 'vitest';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import CompareBankFdModal from '../CompareBankFdModal';
import { 
  MASTER_BANK_FD_REGISTRY, 
  fetchLiveBankFdRates, 
  calculateFdPayout, 
  formatSyncTime 
} from '../../utils/fdLiveRatesService';
import { DB } from '../../utils/db';

describe('CompareBankFdModal Comprehensive Accuracy & Stability Tests', () => {
  it('renders modal cleanly with header, controls, and institutional data', () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(CompareBankFdModal, {
        isOpen: true,
        onClose: () => {},
        showToast: () => {}
      })
    );
    expect(html).toContain('Bank Fixed Deposit Comparative Intelligence');
    expect(html).toContain('State Bank of India');
    expect(html).toContain('HDFC Bank');
    expect(html).toContain('Suryoday Small Finance Bank');
    expect(html).toContain('Bajaj Finance Limited');
    expect(html).toContain('Sync Live Rates');
  });

  it('calculates quarterly compounded maturity payouts with exact mathematical precision', () => {
    // 1 Lakh @ 8.00% for 12 months with quarterly compounding
    // Formula: A = P * (1 + 0.08 / 4)^4 = 100,000 * (1.02)^4 = 108,243.216 -> 108,243
    const payout1 = calculateFdPayout({
      principal: 100000,
      rate: 8.00,
      tenureMonths: 12
    });
    expect(payout1.maturityAmt).toBe(108243);
    expect(payout1.interestEarned).toBe(8243);
    expect(payout1.annualInterest).toBe(8000);

    // 5 Lakhs (DICGC max limit) @ 7.25% for 36 months (3 years)
    // Formula: A = 500,000 * (1 + 0.0725 / 4)^12 = 620,108
    const payout2 = calculateFdPayout({
      principal: 500000,
      rate: 7.25,
      tenureMonths: 36
    });
    expect(payout2.maturityAmt).toBeGreaterThan(620000);
    expect(payout2.maturityAmt).toBeLessThan(621000);
    expect(payout2.interestEarned).toBe(payout2.maturityAmt - 500000);
  });

  it('guarantees valid institutional data across all 18+ master banks', () => {
    expect(MASTER_BANK_FD_REGISTRY.length).toBeGreaterThanOrEqual(18);

    MASTER_BANK_FD_REGISTRY.forEach(bank => {
      expect(bank.id).toBeDefined();
      expect(typeof bank.id).toBe('string');
      expect(bank.bankName).toBeDefined();
      expect(bank.standardRate).toBeGreaterThan(5.0);
      expect(bank.seniorRate).toBeGreaterThan(bank.standardRate);
      expect(bank.safetyScore).toBeGreaterThanOrEqual(70);
      expect(bank.safetyScore).toBeLessThanOrEqual(100);
      expect(typeof bank.dicgcCovered).toBe('boolean');
      expect(bank.tier).toBeDefined();
      expect(bank.rating).toBeDefined();
    });
  });

  it('accurately categorizes institutions across all 4 regulatory tiers', () => {
    const dSibs = MASTER_BANK_FD_REGISTRY.filter(b => b.tier === 'D-SIB');
    expect(dSibs.length).toBe(3); // SBI, HDFC, ICICI
    expect(dSibs.every(b => b.safetyScore >= 95)).toBe(true);

    const commercial = MASTER_BANK_FD_REGISTRY.filter(b => 
      b.tier?.includes('Scheduled') || b.category?.includes('Public') || b.category?.includes('Commercial')
    );
    expect(commercial.length).toBeGreaterThanOrEqual(8);

    const sfbs = MASTER_BANK_FD_REGISTRY.filter(b => 
      b.tier?.includes('SFB') || b.category?.includes('Small Finance')
    );
    expect(sfbs.length).toBeGreaterThanOrEqual(5);
    expect(sfbs.every(b => b.dicgcCovered === true)).toBe(true);

    const corporates = MASTER_BANK_FD_REGISTRY.filter(b => 
      b.tier?.includes('Corporate') || b.category?.includes('Corporate') || b.category?.includes('NBFC')
    );
    expect(corporates.length).toBeGreaterThanOrEqual(2); // Bajaj, Shriram
    expect(corporates.every(b => b.dicgcCovered === false)).toBe(true);
  });

  it('handles custom simulation amounts and prefilled initial bank pinning', () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(CompareBankFdModal, {
        isOpen: true,
        onClose: () => {},
        showToast: () => {},
        initialDepositAmount: 350000,
        initialBankId: 'icici'
      })
    );
    // Should include 350,000 custom option in select
    expect(html).toContain('3,50,000');
    expect(html).toContain('ICICI Bank');
    expect(html).toContain('Your Current Holding');
  });

  it('renders nothing when isOpen is false', () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(CompareBankFdModal, {
        isOpen: false,
        onClose: () => {},
        showToast: () => {}
      })
    );
    expect(html).toBe('');
  });
});
