import { describe, it, expect } from 'vitest';
import { validateImportFile, detectSchemaFromHeaders } from '../importSchemas';
import { calculateTotalNetWorth, calculateTotalAssets, calculateTotalLiabilities, getFamilyIncome } from '../financeEngines';

describe('Audit Verification: Cross-Page Import Validation', () => {
  it('correctly rejects cross-page file imports across modules', () => {
    // A Stock CSV header set uploaded to Mutual Funds or Fixed Deposits must fail validation
    const stockRow = [{
      'Ticker Symbol': 'TCS',
      'Exchange': 'NSE',
      'Company Name': 'Tata Consultancy Services',
      'Quantity': '50',
      'Avg Purchase Price': '3800'
    }];

    const mfValidation = validateImportFile(stockRow, 'mutualFunds');
    expect(mfValidation.isValid).toBe(false);
    expect(mfValidation.error).toBeDefined();

    const fdValidation = validateImportFile(stockRow, 'fixedDeposits');
    expect(fdValidation.isValid).toBe(false);

    const savingsValidation = validateImportFile(stockRow, 'savings');
    expect(savingsValidation.isValid).toBe(false);

    const propertyValidation = validateImportFile(stockRow, 'property');
    expect(propertyValidation.isValid).toBe(false);
  });

  it('correctly detects schema from valid headers and accepts legitimate rows', () => {
    const validBondRow = [{
      'Bond Name': 'NHAI Tax Free 8.20%',
      'Issuer': 'NHAI',
      'Category': 'Tax Free',
      'Owner': 'Self',
      'Face Value': '1000',
      'Quantity': '100',
      'Purchase Value': '100000',
      'Coupon Rate': '8.2',
      'Maturity Date': '2032-01-15'
    }];

    const bondValidation = validateImportFile(validBondRow, 'bonds');
    expect(bondValidation.isValid).toBe(true);
    expect(bondValidation.error).toBeNull();
  });
});

describe('Audit Verification: Shared Calculation Consistency', () => {
  it('computes identical Net Worth and Asset totals across modules', () => {
    const sampleDb = {
      savings: [{ balance: 250000 }],
      fd: [{ principal: 500000 }],
      stocks: [{ qty: 100, cmp: 2500 }],
      mf: [{ marketValue: 800000 }],
      retirals: [{ currentAmount: 1200000 }],
      bonds: [{ valueAtMarket: 300000 }],
      commodities: [{ amount: 450000 }],
      pms: [{ currentAmount: 1000000 }],
      property: [{ marketValue: 8500000 }],
      loans: [{ outstanding: 2000000 }]
    };

    const getter = (tbl) => sampleDb[tbl] || [];
    const totalAssets = calculateTotalAssets(getter);
    const totalLiabilities = calculateTotalLiabilities(getter);
    const netWorth = calculateTotalNetWorth(getter);

    expect(totalAssets).toBe(13250000); // 1.325 Cr
    expect(totalLiabilities).toBe(2000000); // 20 L
    expect(netWorth).toBe(11250000); // 1.125 Cr
  });
});
