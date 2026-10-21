/**
 * MyCFO V10.0 Product Truth & Claims Policy
 * 
 * STRICT COMPLIANCE RULE:
 * The UI renders ONLY 'verified' claims.
 * Claims flagged as 'needs-verification' are withheld from public copy
 * and documented in the README pre-launch checklist.
 * Claims flagged as 'forbidden' are permanently blocked from marketing copy.
 */

export type ClaimStatus = 'verified' | 'needs-verification' | 'forbidden';

export interface ProductClaim {
  id: string;
  text: string;
  status: ClaimStatus;
  category: 'privacy' | 'architecture' | 'wealth' | 'security';
  description?: string;
}

export const ALL_PRODUCT_CLAIMS: ProductClaim[] = [
  // VERIFIED CLAIMS (Rendered in UI)
  {
    id: 'local_first_default',
    text: 'Local-first. Private by default.',
    status: 'verified',
    category: 'privacy',
  },
  {
    id: 'balance_sheet_silicon',
    text: 'Your balance sheet lives on your machine, not on our servers.',
    status: 'verified',
    category: 'privacy',
  },
  {
    id: 'no_ads_cross_sell',
    text: 'No ads. No cross-selling.',
    status: 'verified',
    category: 'privacy',
  },
  {
    id: 'institutional_grade',
    text: 'Institutional-grade retirement, tax and family-office tooling.',
    status: 'verified',
    category: 'wealth',
  },
  {
    id: 'optional_gdrive',
    text: 'Optional backup to your own Google Drive.',
    status: 'verified',
    category: 'architecture',
  },

  // NEEDS VERIFICATION (Withheld from UI until verified; listed in README checklist)
  {
    id: 'zero_telemetry',
    text: 'Zero telemetry',
    status: 'needs-verification',
    category: 'security',
    description: 'Verify all desktop outbound network requests in network tab during release.',
  },
  {
    id: 'no_third_party_analytics',
    text: 'No third-party analytics',
    status: 'needs-verification',
    category: 'privacy',
    description: 'Verify Electron bundle contains no Google Analytics, Sentry, or telemetry scripts.',
  },
  {
    id: 'encrypted_at_rest',
    text: 'Encrypted at rest',
    status: 'needs-verification',
    category: 'security',
    description: 'Confirm SQLCipher or file-system level encryption key management implementation.',
  },
  {
    id: 'aes_256',
    text: 'AES-256',
    status: 'needs-verification',
    category: 'security',
    description: 'Confirm exact cipher suite used in SQLite encryption wrapper.',
  },

  // FORBIDDEN CLAIMS (Never publish)
  {
    id: 'air_gapped',
    text: 'Air-gapped',
    status: 'forbidden',
    category: 'security',
  },
  {
    id: 'zero_cloud',
    text: 'Zero Cloud',
    status: 'forbidden',
    category: 'architecture',
  },
  {
    id: 'zero_hallucination',
    text: 'Zero-hallucination',
    status: 'forbidden',
    category: 'wealth',
  },
  {
    id: 'certified',
    text: 'Certified',
    status: 'forbidden',
    category: 'wealth',
  },
  {
    id: 'cfa_standardized',
    text: 'CFA/Actuarial Society standardized',
    status: 'forbidden',
    category: 'wealth',
  },
];

/**
 * Filter helper returning strictly verified claims
 */
export function getVerifiedClaims(): ProductClaim[] {
  return ALL_PRODUCT_CLAIMS.filter((c) => c.status === 'verified');
}

/**
 * Safe marketing facts sourced from the MyCFO V10.0 manual
 */
export const VERIFIED_STATS = [
  { value: '12', label: 'Asset Modules', sub: 'Savings to Real Estate' },
  { value: '1,000', label: 'Monte Carlo Scenarios', sub: 'Actuarial stress-testing' },
  { value: '5', label: 'FinScore Pillars', sub: 'Holistic wealth health' },
  { value: '100', label: 'FinScore Rating Scale', sub: 'Institutional standard' },
  { value: '100%', label: 'Local-First Execution', sub: 'Zero mandatory cloud' },
];

/**
 * Trackable Asset Modules for Chapter III Chip Configurator
 */
export interface AssetModuleConfig {
  id: string;
  name: string;
  category: string;
  defaultActive: boolean;
  illustrativeValue: string;
}

export const ASSET_MODULES: AssetModuleConfig[] = [
  { id: 'savings', name: 'Savings Accounts', category: 'Liquid', defaultActive: true, illustrativeValue: '₹ 45,00,000' },
  { id: 'fds', name: 'Fixed Deposits (DICGC)', category: 'Liquid', defaultActive: true, illustrativeValue: '₹ 1,20,00,000' },
  { id: 'stocks', name: 'Direct Equities', category: 'Market', defaultActive: true, illustrativeValue: '₹ 5,80,00,000' },
  { id: 'mutual_funds', name: 'Mutual Funds (CAS)', category: 'Market', defaultActive: true, illustrativeValue: '₹ 3,40,00,000' },
  { id: 'retirals', name: 'Retirals (EPF/PPF/NPS)', category: 'Retirement', defaultActive: true, illustrativeValue: '₹ 2,15,00,000' },
  { id: 'bonds', name: 'Sovereign & Corporate Bonds', category: 'Debt', defaultActive: true, illustrativeValue: '₹ 85,00,000' },
  { id: 'commodities', name: 'Physical & Digital Gold', category: 'Hedge', defaultActive: false, illustrativeValue: '₹ 60,00,000' },
  { id: 'pms_aif', name: 'PMS & AIF Portfolios', category: 'Alternative', defaultActive: false, illustrativeValue: '₹ 2,50,00,000' },
  { id: 'real_estate', name: 'Residential & Commercial', category: 'Illiquid', defaultActive: true, illustrativeValue: '₹ 8,90,00,000' },
  { id: 'loans', name: 'Liabilities & Mortgages', category: 'Debt', defaultActive: true, illustrativeValue: '₹ 1,10,00,000' },
  { id: 'insurance', name: 'Term & Health Cover', category: 'Protection', defaultActive: true, illustrativeValue: '₹ 10,00,00,000' },
  { id: 'custom', name: 'Private Equity / Custom Assets', category: 'Special', defaultActive: false, illustrativeValue: '₹ 75,00,000' },
];

export const CORE_CLAIMS = {
  heroHeadline: 'Local-first. Private by default.',
  siliconSubhead: 'Your balance sheet lives on your machine, not on our servers.',
  actuarialPillars: 'Institutional-grade retirement, tax and family-office tooling.',
  airGapTagline: 'No ads. No cross-selling. Optional backup to your own Google Drive.',
  updatePolicyNote: 'Calculations run 100% locally. Updates are optional, signed and user-initiated.',
};

export interface ComparisonPoint {
  dimension: string;
  cloudTools: string;
  mycfo: string;
}

export const COMPARISON_MATRIX: ComparisonPoint[] = [
  {
    dimension: 'Data Storage & Sovereign Ownership',
    cloudTools: 'Multi-tenant cloud databases; credentials mirrored on external servers.',
    mycfo: '100% local-first private database per user account on your machine.',
  },
  {
    dimension: 'Actuarial & Inflation Modeling',
    cloudTools: 'Uniform flat compound growth ignoring sequence-of-returns risk.',
    mycfo: 'Dual-inflation decoupling, 7 asset buckets, 1,000-scenario Monte Carlo.',
  },
  {
    dimension: 'Family Office Entity Modeling',
    cloudTools: 'Single individual login; joint and multi-member holdings cannot be isolated.',
    mycfo: 'Multi-generational hierarchy with isolated or consolidated balance sheets.',
  },
  {
    dimension: 'Monetization & Privacy',
    cloudTools: 'Financial product cross-selling, loan offers, credit cards, data harvesting.',
    mycfo: 'Zero monetization of user data. Zero ads, zero tracking, zero cross-sell.',
  },
];

export const SYSTEM_REQUIREMENTS = {
  os: 'Windows 10 / Windows 11 (64-bit)',
  architecture: 'x64 architecture (Intel / AMD)',
  storage: '500 MB free SSD space for engine & local vaults',
  memory: '4 GB RAM minimum (8 GB recommended for CAS imports)',
  network: '0% Internet required for calculations and reporting',
  databaseEngine: 'Separate private database per user account',
};

/**
 * Indian Rupee Lakh/Crore Formatter (e.g. ₹ 18,42,80,000)
 */
export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

