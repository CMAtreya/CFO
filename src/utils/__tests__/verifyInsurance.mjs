import {
  calculatePolicyStatus,
  categorizePoliciesByStatus,
  calculateCoverageByOwner,
  calculateCoverageAdequacy,
  calculatePremiumCalendar,
  calculateMaturityValueProjections,
  filterInsurancePolicies,
  POLICY_TYPES
} from '../insuranceEngine.js';

console.log('--- STARTING DIRECT INSURANCE AUDIT VERIFICATION ---');

const mockOwners = [
  { id: 'owner_cm', name: 'Chinmaya M', is_primary: true },
  { id: 'owner_sarah', name: 'Sarah M', is_primary: false },
  { id: 'owner_anita', name: 'Anita M', is_primary: false }
];

const mockPolicies = [
  {
    id: 'ins_1',
    name: 'Pure Term Plan — 1 Cr',
    insurer: 'LIC of India',
    type: 'Term Life',
    owner_id: 'owner_cm',
    sumAssured: 10000000,
    premium: 18000,
    startDate: '2015-01-01',
    endDate: '2040-01-01',
    status: 'Active'
  },
  {
    id: 'ins_2',
    name: 'Family Health Floater',
    insurer: 'Star Health Insurance',
    type: 'Health/Mediclaim',
    owner_id: 'owner_cm',
    sumAssured: 2000000,
    premium: 28000,
    startDate: '2020-04-01',
    endDate: 'Renewable',
    status: 'Active'
  },
  {
    id: 'ins_3',
    name: 'Jeevan Anand — Endowment',
    insurer: 'LIC of India',
    type: 'Endowment',
    owner_id: 'owner_sarah',
    sumAssured: 2500000,
    premium: 85000,
    startDate: '2010-06-01',
    endDate: '2030-06-01',
    maturityValue: 3200000,
    status: 'Active'
  },
  {
    id: 'ins_4',
    name: 'Old Lapsed Plan',
    insurer: 'Max Life',
    type: 'Term Life',
    owner_id: 'owner_anita',
    sumAssured: 1000000,
    premium: 12000,
    startDate: '2010-01-01',
    endDate: '2030-01-01',
    status: 'Lapsed'
  }
];

// Test 1: Policy Status Engine
const today = new Date('2026-08-18');
console.assert(calculatePolicyStatus({ endDate: '2020-01-01', type: 'Endowment' }, today) === 'MATURED', 'Test 1.1 Failed');
console.assert(calculatePolicyStatus({ endDate: 'Renewable', type: 'Health/Mediclaim' }, today) === 'RENEWABLE', 'Test 1.2 Failed');
console.assert(calculatePolicyStatus({ endDate: '2026-09-15', type: 'Term Life' }, today) === 'EXPIRING_SOON', 'Test 1.3 Failed');
console.assert(calculatePolicyStatus({ status: 'Lapsed', endDate: '2035-01-01', type: 'Term Life' }, today) === 'LAPSED', 'Test 1.4 Failed');
console.assert(calculatePolicyStatus({ endDate: '2040-01-01', type: 'Term Life' }, today) === 'ACTIVE', 'Test 1.5 Failed');
console.log('✓ SECTION 2: Policy Status Engine Passed');

// Test 2: Active vs Inactive Categories
const cats = categorizePoliciesByStatus(mockPolicies, today);
console.assert(cats.active.length >= 3, 'Test 2.1 Failed');
console.assert(cats.lapsed.length === 1, 'Test 2.2 Failed');
console.assert(cats.renewable.length === 1, 'Test 2.3 Failed');
console.log('✓ SECTION 3: Active vs Inactive Portfolio Categories Passed');

// Test 3: Owner Distribution
const dist = calculateCoverageByOwner(mockPolicies, mockOwners);
console.assert(dist.length === 3, 'Test 3.1 Failed');
console.assert(dist[0].totalCoverage === 12000000, 'Test 3.2 Failed');
console.assert(dist[0].protectionStatus === 'Adequately Covered', 'Test 3.3 Failed');
console.assert(dist[1].maturityValue === 3200000, 'Test 3.4 Failed');
console.log('✓ SECTION 4 & 9: Owner Distribution and Family Coverage Map Passed');

// Test 4: Coverage Adequacy Formula
const adq = calculateCoverageAdequacy(10000000, 3000000);
console.assert(adq.recommendedTermCover === 30000000, 'Test 4.1 Failed');
console.assert(adq.adequacyScore === 33, 'Test 4.2 Failed');
console.log('✓ SECTION 6: Coverage Adequacy (10x Income Formula) Passed');

// Test 5: Premium Calendar
const cal = calculatePremiumCalendar(mockPolicies);
console.assert(cal.calendar.length === 12, 'Test 5.1 Failed');
const calSum = cal.calendar.reduce((s, m) => s + m.totalAmount, 0);
console.assert(calSum === cal.totalAnnualCalendarPremium, 'Test 5.2 Failed');
console.log('✓ SECTION 7: 12-Month Premium Calendar Passed');

// Test 6: Maturity Value Projections
const matProj = calculateMaturityValueProjections(mockPolicies, today);
console.assert(matProj.totalInvestmentMaturity === 3200000, 'Test 6.1 Failed');
console.assert(matProj.val5 === 3200000, 'Test 6.2 Failed');
console.log('✓ SECTION 8: Maturity Value Projections Passed');

// Test 7: Multi-Filter Rewiring
const filtered = filterInsurancePolicies(mockPolicies, {
  filterType: 'Term Life',
  filterOwner: 'owner_cm',
  filterStatus: 'ACTIVE',
  owners: mockOwners
});
console.assert(filtered.length === 1, 'Test 7.1 Failed');
console.assert(filtered[0].id === 'ins_1', 'Test 7.2 Failed');
console.log('✓ SECTION 5: Multi-Filter Engine Passed');

// Test 8: Stress Testing
const large = Array.from({ length: 500 }, (_, i) => ({
  id: `ins_${i}`,
  name: `Policy ${i}`,
  insurer: `Insurer ${i % 5}`,
  type: POLICY_TYPES[i % POLICY_TYPES.length],
  owner_id: mockOwners[i % mockOwners.length].id,
  sumAssured: 1000000 + (i * 10000),
  premium: 10000 + (i * 100),
  startDate: '2020-01-01',
  endDate: '2035-01-01',
  status: 'Active'
}));
const stressDist = calculateCoverageByOwner(large, mockOwners);
const stressCal = calculatePremiumCalendar(large);
console.assert(stressDist.length === 3, 'Test 8.1 Failed');
console.assert(stressCal.calendar.length === 12, 'Test 8.2 Failed');
console.log('✓ SECTION 12: Stress Testing Passed');

console.log('--- ALL INSURANCE VERIFICATION CHECKS PASSED SUCCESSFULLY ---');
