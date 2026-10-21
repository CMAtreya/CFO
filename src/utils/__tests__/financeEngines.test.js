import { describe, test, expect } from 'vitest';
import { 
  fvCompoundPeriodic, 
  fvCompoundMonthly, 
  sipFutureValue, 
  cagr,
  calculateTotalAssets,
  calculateTotalLiabilities,
  calculateTotalNetWorth,
  getFamilyIncome,
  calculateAgeFromDob,
  getOwnerAge,
  getChildProfileByAge,
  isSalaryIncomeSource,
  isOwnerRetired
} from '../financeEngines';

describe('financeEngines', () => {
  test('fvCompoundPeriodic annual', () => {
    const fv = fvCompoundPeriodic(1000, 10, 1, 1);
    expect(Math.round(fv)).toBe(1100);
  });

  test('fvCompoundMonthly with contributions', () => {
    const fv = fvCompoundMonthly(0, 12, 1, 100);
    // monthly contribution of 100 at 12% should grow to >1200
    expect(fv).toBeGreaterThan(1200);
  });

  test('sipFutureValue step-up increases value', () => {
    const base = sipFutureValue(1000, 8, 5, 0);
    const stepped = sipFutureValue(1000, 8, 5, 5);
    expect(stepped).toBeGreaterThan(base);
  });

  test('calculateTotalNetWorth and calculateTotalAssets produce consistent aggregates', () => {
    const mockDb = {
      savings: [{ balance: 100000 }],
      fd: [{ principal: 200000 }],
      stocks: [{ qty: 10, cmp: 5000 }],
      mf: [{ marketValue: 150000 }],
      retirals: [{ currentAmount: 300000 }],
      bonds: [{ valueAtMarket: 50000 }],
      commodities: [{ amount: 100000 }],
      pms: [{ currentAmount: 200000 }],
      property: [{ marketValue: 5000000 }],
      loans: [{ outstanding: 1500000 }]
    };
    const dbGetter = (table) => mockDb[table] || [];

    const totalAssets = calculateTotalAssets(dbGetter);
    const totalLiabilities = calculateTotalLiabilities(dbGetter);
    const netWorth = calculateTotalNetWorth(dbGetter);

    expect(totalAssets).toBe(6150000);
    expect(totalLiabilities).toBe(1500000);
    expect(netWorth).toBe(4650000);
  });

  test('calculateAgeFromDob accurately computes chronological age', () => {
    // Current year is 2026
    expect(calculateAgeFromDob('1990-01-15')).toBe(36);
    expect(calculateAgeFromDob('1965-05-20')).toBe(61);
    expect(calculateAgeFromDob('', 42)).toBe(42);
    expect(calculateAgeFromDob(null, 35)).toBe(35);
  });

  test('getOwnerAge accurately extracts age from dob or fallback', () => {
    const memberWithDob = { name: 'Rahul', dob: '1965-01-01', age: 35 };
    expect(getOwnerAge(memberWithDob)).toBe(61);

    const memberWithoutDob = { name: 'Anita', age: 45 };
    expect(getOwnerAge(memberWithoutDob)).toBe(45);
  });

  test('isSalaryIncomeSource identifies earned compensation correctly', () => {
    expect(isSalaryIncomeSource({ name: 'Tech Mahindra Monthly Salary' })).toBe(true);
    expect(isSalaryIncomeSource({ category: 'Employment Wage' })).toBe(true);
    expect(isSalaryIncomeSource({ type: 'Executive Stipend' })).toBe(true);
    expect(isSalaryIncomeSource({ name: 'Commercial Property Rental', category: 'Rental Income' })).toBe(false);
    expect(isSalaryIncomeSource({ name: 'Dividend Yield', type: 'Investment' })).toBe(false);
  });

  test('isOwnerRetired compares age against retirement age from plan settings', () => {
    const activeMember = { dob: '1990-05-10' }; // ~36 in 2026
    const retiredMember = { dob: '1965-01-01' }; // 61 in 2026

    expect(isOwnerRetired(activeMember, 58)).toBe(false);
    expect(isOwnerRetired(retiredMember, 58)).toBe(true);
    expect(isOwnerRetired(retiredMember, 65)).toBe(false);
  });

  test('getFamilyIncome zeros salary if member reaches retirement age while keeping passive income', () => {
    const mockDbActive = {
      owners: [{ id: 'own-1', name: 'Ramesh', dob: '1990-01-01', is_primary: 1 }], // age 36
      retirement_assumptions: { retirementAge: 58 },
      income_sources: [
        { ownerId: 'own-1', name: 'Corporate Salary', amount: 100000, frequency: 'Monthly' },
        { ownerId: 'own-1', name: 'Rental Income', amount: 20000, frequency: 'Monthly' }
      ]
    };
    // Age 36 < 58 => Both Salary (100k) and Rental (20k) are active => 120,000/mo
    expect(getFamilyIncome((t) => mockDbActive[t] || [])).toBe(120000);

    const mockDbRetired = {
      owners: [{ id: 'own-1', name: 'Ramesh', dob: '1965-01-01', is_primary: 1 }], // age 61
      retirement_assumptions: { retirementAge: 58 },
      income_sources: [
        { ownerId: 'own-1', name: 'Corporate Salary', amount: 100000, frequency: 'Monthly' },
        { ownerId: 'own-1', name: 'Rental Income', amount: 20000, frequency: 'Monthly' }
      ]
    };
    // Age 61 >= 58 => Salary becomes 0, Rental (20k) remains => 20,000/mo
    expect(getFamilyIncome((t) => mockDbRetired[t] || [])).toBe(20000);
  });

  describe('getChildProfileByAge Indian Legal & Financial Logic', () => {
    test('Age 0–5 (Toddler/Pre-School) gets Minor clubbing and Aggressive growth compounding', () => {
      const p0 = getChildProfileByAge(0);
      expect(p0.occupation).toBe('Student / Minor');
      expect(p0.riskProfile).toBe('Growth / Aggressive');
      expect(p0.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
      expect(p0.isMinor).toBe(true);

      const p4 = getChildProfileByAge(4);
      expect(p4.occupation).toBe('Student / Minor');
      expect(p4.riskProfile).toBe('Growth / Aggressive');
      expect(p4.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
    });

    test('Age 6–14 (School Student) gets Minor clubbing and Growth/Aggressive equity compounding', () => {
      const p8 = getChildProfileByAge(8);
      expect(p8.occupation).toBe('Student / Minor');
      expect(p8.roleDescription).toBe('School Student (Minor)');
      expect(p8.riskProfile).toBe('Growth / Aggressive');
      expect(p8.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
      expect(p8.isMinor).toBe(true);
    });

    test('Age 15–17 (High School / Nearing College) shifts to Moderate risk for capital preservation', () => {
      const p16 = getChildProfileByAge(16);
      expect(p16.occupation).toBe('Student / Minor');
      expect(p16.roleDescription).toBe('High School Student (Minor)');
      expect(p16.riskProfile).toBe('Moderate'); // Preserving higher education tuition
      expect(p16.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
      expect(p16.isMinor).toBe(true);
    });

    test('Age 18–22 (College / Major) gets independent PAN eligibility & New Tax Regime (Sec 115BAC)', () => {
      const p20 = getChildProfileByAge(20);
      expect(p20.occupation).toBe('Student / Minor');
      expect(p20.roleDescription).toBe('College / University Student');
      expect(p20.riskProfile).toBe('Growth / Aggressive');
      expect(p20.taxRegime).toBe('New Regime (Sec 115BAC)');
      expect(p20.isMinor).toBe(false);
    });

    test('Age 23+ (Adult Child) becomes Executive/Salaried under New Tax Regime', () => {
      const p25 = getChildProfileByAge(25);
      expect(p25.occupation).toBe('Executive / Salaried');
      expect(p25.riskProfile).toBe('Growth / Aggressive');
      expect(p25.taxRegime).toBe('New Regime (Sec 115BAC)');
      expect(p25.isMinor).toBe(false);
    });
  });
});

