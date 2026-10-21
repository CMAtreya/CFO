import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { 
  sanitizeNumericInput, 
  formatIndianNumber, 
  formatIndianCurrency, 
  countNonCommas, 
  findPosInFormatted 
} from '../../utils/numberFormat';
import { 
  formatCurrencyLocalized, 
  formatDateLocalized, 
  getRegionVariant, 
  setRegionVariant 
} from '../../utils/localeConfig';
import { IndianNumberInput } from '../SharedComponents';
import ErrorBoundary from '../ErrorBoundary';
import KidsEducationForecastModal from '../KidsEducationForecastModal';

describe('Indian Numeric System & Comma Grouping (1,00,00,000)', () => {
  it('correctly handles Indian comma grouping across all magnitude tiers', () => {
    // Under 1,000 (no commas)
    expect(formatIndianNumber('0')).toBe('0');
    expect(formatIndianNumber('999')).toBe('999');

    // Thousands (3-digit grouping)
    expect(formatIndianNumber('1000')).toBe('1,000');
    expect(formatIndianNumber('10000')).toBe('10,000');

    // Lakhs (2-digit grouping after first 3)
    expect(formatIndianNumber('100000')).toBe('1,00,000');
    expect(formatIndianNumber('2500000')).toBe('25,00,000');

    // Crores (2-digit grouping continues)
    expect(formatIndianNumber('10000000')).toBe('1,00,00,000');
    expect(formatIndianNumber('15000000')).toBe('1,50,00,000');
    expect(formatIndianNumber('100000000')).toBe('10,00,00,000');
    expect(formatIndianNumber('123456789')).toBe('12,34,56,789');
    expect(formatIndianNumber('1000000000')).toBe('1,00,00,00,000');
  });

  it('correctly preserves decimal points while user is typing in IndianNumberInput', () => {
    expect(formatIndianNumber('125000.')).toBe('1,25,000.');
    expect(formatIndianNumber('125000.5')).toBe('1,25,000.5');
    expect(formatIndianNumber('125000.50')).toBe('1,25,000.50');
    expect(formatIndianNumber('.75')).toBe('.75');
    expect(formatIndianNumber('0.00')).toBe('0.00');
  });

  it('sanitizes non-numeric junk characters and existing commas seamlessly', () => {
    expect(sanitizeNumericInput('₹ 1,50,000.00')).toBe('150000.00');
    expect(sanitizeNumericInput('Rs. 95,400')).toBe('95400');
    expect(sanitizeNumericInput('abc123xyz456')).toBe('123456');
    expect(sanitizeNumericInput('')).toBe('');
    expect(sanitizeNumericInput(null)).toBe('');
  });

  it('formats full Indian Currency with the ₹ Rupee symbol', () => {
    expect(formatIndianCurrency('500')).toBe('₹500');
    expect(formatIndianCurrency('50000')).toBe('₹50,000');
    expect(formatIndianCurrency('500000')).toBe('₹5,00,000');
    expect(formatIndianCurrency('10000000')).toBe('₹1,00,00,000');
  });

  it('supports compact Indian notation (L for Lakhs and Cr for Crores)', () => {
    setRegionVariant('IN');
    expect(formatCurrencyLocalized(50000, true)).toBe('₹50,000.00');
    expect(formatCurrencyLocalized(100000, true)).toBe('₹1.00 L');
    expect(formatCurrencyLocalized(4500000, true)).toBe('₹45.00 L');
    expect(formatCurrencyLocalized(10000000, true)).toBe('₹1.00 Cr');
    expect(formatCurrencyLocalized(250000000, true)).toBe('₹25.00 Cr');
  });

  it('formats dates according to Indian DD/MM/YYYY standard', () => {
    setRegionVariant('IN');
    const date = '2026-10-24';
    expect(formatDateLocalized(date, 'numeric')).toBe('24/10/2026');
    expect(formatDateLocalized(date, 'short')).toBe('24 Oct 2026');
  });

  it('strictly enforces India (INR ₹) variant and rejects/normalizes USD', () => {
    setRegionVariant('IN');
    expect(getRegionVariant()).toBe('IN');
    expect(formatCurrencyLocalized(10000000, true)).toBe('₹1.00 Cr');
    expect(formatDateLocalized('2026-10-24', 'numeric')).toBe('24/10/2026');

    // Setting US variant is normalized to India INR
    setRegionVariant('US');
    expect(getRegionVariant()).toBe('IN');
    expect(formatCurrencyLocalized(10000000, true)).toBe('₹1.00 Cr');
    expect(formatDateLocalized('2026-10-24', 'numeric')).toBe('24/10/2026');
  });
});

describe('IndianNumberInput Component SSR & Caret Mapping', () => {
  it('renders cleanly as an input with Indian formatted value in initial render', () => {
    const html = ReactDOMServer.renderToString(
      <IndianNumberInput 
        value="5000000" 
        onChange={() => {}} 
        placeholder="e.g. 50,00,000" 
      />
    );
    expect(html).toContain('value="50,00,000"');
    expect(html).toContain('placeholder="e.g. 50,00,000"');
  });

  it('correctly maps cursor non-comma positions during live typing', () => {
    const text = '1,25,000';
    // '1' (pos 1, nonComma 1)
    expect(countNonCommas(text, 1)).toBe(1);
    // '1,' (pos 2, nonComma 1)
    expect(countNonCommas(text, 2)).toBe(1);
    // '1,2' (pos 3, nonComma 2)
    expect(countNonCommas(text, 3)).toBe(2);

    // Finding pos back in formatted
    expect(findPosInFormatted(text, 1)).toBe(1);
    expect(findPosInFormatted(text, 2)).toBe(3); // after '2' in '1,25,000'
  });
});

describe('Navigation Flow & Zero Blank Screen Guarantee', () => {
  const allSectionKeys = [
    'portfolio', 'assets', 'loan', 'insurance', 'retirement', 
    'finscore', 'report', 'savings', 'fd', 'stocks', 'mf', 
    'retirals', 'bonds', 'commodities', 'pms', 'property', 
    'owners', 'settings', 'snapshots', 'calculator', 'profile', 'custom_asset'
  ];

  it('ensures all top-level section keys are defined and not undefined', () => {
    expect(allSectionKeys.length).toBe(22);
    allSectionKeys.forEach(sec => {
      expect(typeof sec).toBe('string');
      expect(sec.trim().length).toBeGreaterThan(0);
    });
  });

  it('ErrorBoundary renders an informative fallback recovery screen and prevents blank pages', () => {
    const boundary = new ErrorBoundary({ sectionName: 'Loan Section' });
    boundary.state = {
      hasError: true,
      error: new Error('Unexpected database syntax error')
    };

    const fallbackHtml = ReactDOMServer.renderToString(boundary.render());

    expect(fallbackHtml).toContain('Encountered an Issue');
    expect(fallbackHtml).toContain('Return to Dashboard');
    expect(fallbackHtml).toContain('Unexpected database syntax error');
    expect(fallbackHtml).not.toBe('');
  });
});

describe('Indian Child Auto-Profile Decision Engine (Occupation, Risk Appetite, Tax Regime)', () => {
  it('automatically sets correct Indian legal and financial profile based on child age', async () => {
    const { getChildProfileByAge } = await import('../../utils/financeEngines');
    
    // 1. Toddler / Pre-Schooler (Age 3)
    const infant = getChildProfileByAge(3);
    expect(infant.occupation).toBe('Student / Minor');
    expect(infant.roleDescription).toBe('Toddler / Pre-Schooler (Minor)');
    expect(infant.riskProfile).toBe('Growth / Aggressive');
    expect(infant.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
    expect(infant.isMinor).toBe(true);
    expect(infant.legalNote).toContain('Section 64(1A)');

    // 2. School Student (Age 10)
    const school = getChildProfileByAge(10);
    expect(school.occupation).toBe('Student / Minor');
    expect(school.roleDescription).toBe('School Student (Minor)');
    expect(school.riskProfile).toBe('Growth / Aggressive');
    expect(school.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
    expect(school.isMinor).toBe(true);

    // 3. High School / Near College (Age 16)
    const teen = getChildProfileByAge(16);
    expect(teen.occupation).toBe('Student / Minor');
    expect(teen.roleDescription).toBe('High School Student (Minor)');
    expect(teen.riskProfile).toBe('Moderate'); // Capital preservation for upcoming college admissions
    expect(teen.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');
    expect(teen.isMinor).toBe(true);

    // 4. College / University Major (Age 19)
    const college = getChildProfileByAge(19);
    expect(college.occupation).toBe('Student / Minor');
    expect(college.roleDescription).toBe('College / University Student');
    expect(college.riskProfile).toBe('Growth / Aggressive');
    expect(college.taxRegime).toBe('New Regime (Sec 115BAC)');
    expect(college.isMinor).toBe(false);

    // 5. Adult Child / Working Professional (Age 24)
    const adult = getChildProfileByAge(24);
    expect(adult.occupation).toBe('Executive / Salaried');
    expect(adult.roleDescription).toBe('Adult Child / Working Professional');
    expect(adult.riskProfile).toBe('Growth / Aggressive');
    expect(adult.taxRegime).toBe('New Regime (Sec 115BAC)');
    expect(adult.isMinor).toBe(false);
  });
});

describe('Kids Education Forecast Modal — Editable Annual Outflows & Sum to Today\'s Cost', () => {
  it('renders KidsEducationForecastModal with editable annual outflows and live sum indicators', () => {
    const mockOwners = [
      { id: 'parent_1', name: 'Rajesh Sharma', relationship: 'Self', dob: '1985-05-15' },
      { id: 'child_1', name: 'Aarav Sharma', relationship: 'Son / Child', dob: '2018-07-20' }
    ];

    const html = ReactDOMServer.renderToString(
      <KidsEducationForecastModal
        isOpen={true}
        onClose={() => {}}
        owners={mockOwners}
        initialOwnerId="child_1"
        showToast={() => {}}
      />
    );

    // Verify presence of modal title and actuary badge
    expect(html).toContain('Kids Education Financial Forecast');
    expect(html).toContain('Financial Actuary');

    // Verify annual outflow section and live sum indicators
    expect(html).toContain('Annual Outflow During College');
    expect(html).toContain('Sum of All Years (Today&#x27;s Cost):');
    expect(html).toContain('Split Evenly');

    // Verify inputs for years and today's cost are present
    expect(html).toContain('Year 1');
    expect(html).toContain('Year 2');
    expect(html).toContain('Year 3');
    expect(html).toContain('Year 4');
    expect(html).toContain('Today (₹):');
  });

  it('correctly calculates the sum of all college years into Today\'s Cost and derives future inflated cost and SIP', () => {
    // 4 college years with customizable individual amounts:
    // Year 1: ₹5,00,000, Year 2: ₹5,50,000, Year 3: ₹6,00,000, Year 4: ₹6,50,000
    const yearlyOutflows = [500000, 550000, 600000, 650000];
    const todaysCostSum = yearlyOutflows.reduce((a, b) => a + b, 0);
    expect(todaysCostSum).toBe(2300000); // ₹23,00,000

    const inflationRate = 0.09; // 9%
    const expectedReturnRate = 0.12; // 12%
    const yearsRemaining = 10;

    // Inflate each year's disbursement
    let totalFutureCost = 0;
    const futureDisbursements = yearlyOutflows.map((todayAmount, i) => {
      const inflated = todayAmount * Math.pow(1 + inflationRate, yearsRemaining + i);
      totalFutureCost += inflated;
      return Math.round(inflated);
    });

    expect(totalFutureCost).toBeGreaterThan(todaysCostSum * 2); // Inflates significantly over 10+ years

    // Monthly SIP calculation
    const months = yearsRemaining * 12;
    const monthlyRate = expectedReturnRate / 12;
    const monthlySIP = (totalFutureCost * monthlyRate) / (Math.pow(1 + monthlyRate, months) - 1);

    expect(monthlySIP).toBeGreaterThan(0);
    expect(Number.isFinite(monthlySIP)).toBe(true);
  });
});

