// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Multi-Jurisdiction Financial Engine (India 🇮🇳 & United States 🇺🇸)
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect } from 'react';
import { DB } from './db';

export const REGIONS = {
  IN: {
    code: 'IN',
    name: 'India',
    flag: '🇮🇳',
    currency: 'INR',
    currencySymbol: '₹',
    locale: 'en-IN',
    denomination: 'indian', // Lakhs & Crores
    dateFormat: 'DD/MM/YYYY',
    goldUnit: 'gram',
    commoditiesBaseCity: 'Bengaluru',
    fiscalYear: 'apr-mar',
    taxAuthority: 'Income Tax Department (CBDT)'
  },
  US: {
    code: 'US',
    name: 'United States',
    flag: '🇺🇸',
    currency: 'USD',
    currencySymbol: '$',
    locale: 'en-US',
    denomination: 'international', // Millions & Billions
    dateFormat: 'MM/DD/YYYY',
    goldUnit: 'oz',
    commoditiesBaseCity: 'New York',
    fiscalYear: 'jan-dec',
    taxAuthority: 'Internal Revenue Service (IRS)'
  }
};

const STORAGE_KEY = 'mycfo_region_variant';

export function getRegionVariant() {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'US') {
        localStorage.setItem(STORAGE_KEY, 'IN');
      }
    }
    if (typeof DB !== 'undefined' && DB.getObj) {
      const profile = DB.getObj('family_office_profile', null);
      if (profile && (profile.region === 'US' || profile.currency === 'USD')) {
        DB.setObj('family_office_profile', {
          ...profile,
          region: 'IN',
          currency: 'INR',
          numberFormat: 'indian',
          fiscalYear: 'apr-mar',
          taxResidency: 'India'
        });
      }
    }
  } catch (e) {
    console.warn('Error reading region variant:', e);
  }
  return 'IN'; // Strictly India (INR ₹)
}

export function setRegionVariant(regionCode) {
  const code = 'IN';
  const info = REGIONS.IN;

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, 'IN');
      const locData = { id: 'in_blr', city: 'Bengaluru', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.0 };
      localStorage.setItem('mycfo_user_location', JSON.stringify(locData));
    }
    if (typeof DB !== 'undefined' && DB.getObj && DB.setObj) {
      const profile = DB.getObj('family_office_profile', null) || {};
      const updated = {
        ...profile,
        region: 'IN',
        currency: 'INR',
        numberFormat: 'indian',
        fiscalYear: 'apr-mar',
        taxResidency: 'India'
      };
      DB.setObj('family_office_profile', updated);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:region-changed', { detail: { region: 'IN', info } }));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
  } catch (err) {
    console.error('Failed to set region variant:', err);
  }
  return 'IN';
}

export function getActiveRegionInfo() {
  return REGIONS.IN;
}

export function getCurrencySymbol() {
  return '₹';
}

export function getRegionLocale() {
  return 'en-IN';
}

export function currSymbol() {
  return '₹';
}

/**
 * Replaces any hardcoded ₹ or currency text in a label with the active currency symbol
 * e.g. "Current Balance (₹)" -> "Current Balance ($)" in US mode
 */
export function currLabel(text) {
  if (!text) return '';
  const sym = getCurrencySymbol();
  return String(text)
    .replace(/\(₹\)/g, `(${sym})`)
    .replace(/₹\s?/g, sym)
    .replace(/\bINR\b/g, sym === '$' ? 'USD' : 'INR');
}

/**
 * Returns deposit insurance details:
 * US: FDIC ($250,000 per bank)
 * India: DICGC (₹5,00,000 per bank)
 */
export function getDepositInsuranceInfo() {
  const isUS = getRegionVariant() === 'US';
  return {
    name: isUS ? 'FDIC' : 'DICGC',
    limit: isUS ? 250000 : 500000,
    formattedLimit: isUS ? '$250,000' : '₹5,00,000',
    fullLabel: isUS ? 'FDIC $250,000 statutory limit per depositor' : 'DICGC ₹5,00,000 statutory limit per depositor',
    shortLabel: isUS ? 'FDIC ($250K)' : 'DICGC (₹5L)',
    agency: isUS ? 'Federal Deposit Insurance Corporation (FDIC)' : 'Deposit Insurance and Credit Guarantee Corporation (DICGC)'
  };
}

/**
 * Returns fiscal year / calendar year range info:
 * US: Jan 1 to Dec 31 (Calendar / Tax Year)
 * India: Apr 1 to Mar 31 (Financial Year)
 */
export function getFiscalYearInfo(date = new Date()) {
  const isUS = getRegionVariant() === 'US';
  const d = date instanceof Date ? date : new Date(date);
  const year = isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  const month = isNaN(d.getTime()) ? new Date().getMonth() : d.getMonth();

  if (isUS) {
    return {
      type: 'calendar',
      label: `CY ${year}`,
      shortLabel: `Tax Year ${year}`,
      longLabel: `Calendar Year ${year} (Jan 1 – Dec 31)`,
      startMonth: 'Jan',
      endMonth: 'Dec',
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`
    };
  } else {
    const startYear = month >= 3 ? year : year - 1;
    const endYear = startYear + 1;
    const shortEnd = String(endYear).slice(-2);
    return {
      type: 'fiscal',
      label: `FY ${startYear}-${shortEnd}`,
      shortLabel: `FY ${startYear}-${shortEnd}`,
      longLabel: `Financial Year ${startYear}-${shortEnd} (Apr 1 – Mar 31)`,
      startMonth: 'Apr',
      endMonth: 'Mar',
      startDate: `${startYear}-04-01`,
      endDate: `${endYear}-03-31`
    };
  }
}

/**
 * Format date localized according to active region:
 * IN: DD/MM/YYYY, 24 Oct 2026, 24 October 2026
 * US: MM/DD/YYYY, Oct 24, 2026, October 24, 2026
 */
export function formatDateLocalized(dateInput, mode = 'numeric') {
  if (!dateInput) return '—';
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const isUS = getRegionVariant() === 'US';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    if (mode === 'numeric') {
      return isUS ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
    }

    if (mode === 'short') {
      if (isUS) {
        const monthShort = d.toLocaleString('en-US', { month: 'short' });
        return `${monthShort} ${day}, ${year}`;
      } else {
        const monthShort = d.toLocaleString('en-IN', { month: 'short' });
        return `${day} ${monthShort} ${year}`;
      }
    }

    if (isUS) {
      const monthLong = d.toLocaleString('en-US', { month: 'long' });
      return `${monthLong} ${day}, ${year}`;
    } else {
      const monthLong = d.toLocaleString('en-IN', { month: 'long' });
      return `${day} ${monthLong} ${year}`;
    }
  } catch {
    return String(dateInput);
  }
}

/**
 * Format currency localized according to active region:
 * IN: ₹ with Lakhs (₹L) and Crores (₹Cr)
 * US: $ with Thousands (K), Millions (M), Billions (B)
 */
export function formatCurrencyLocalized(amount, compact = false, forceDecimals = true) {
  const n = Number(amount) || 0;
  const absNum = Math.abs(n);
  const prefix = n < 0 ? '−' : '';
  const isUS = getRegionVariant() === 'US';
  const sym = isUS ? '$' : '₹';
  const locale = isUS ? 'en-US' : 'en-IN';

  const decimalOpts = forceDecimals
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 2 };

  if (compact) {
    if (isUS) {
      if (absNum >= 1e9) {
        const b = absNum / 1e9;
        return `${prefix}${sym}${b.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} B`;
      }
      if (absNum >= 1e6) {
        const m = absNum / 1e6;
        return `${prefix}${sym}${m.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M`;
      }
      if (absNum >= 1e3) {
        const k = absNum / 1e3;
        return `${prefix}${sym}${k.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} K`;
      }
      return `${prefix}${sym}${absNum.toLocaleString('en-US', decimalOpts)}`;
    } else {
      if (absNum >= 1e7) {
        const cr = absNum / 1e7;
        return `${prefix}${sym}${cr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
      }
      if (absNum >= 1e5) {
        const l = absNum / 1e5;
        return `${prefix}${sym}${l.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
      }
      return `${prefix}${sym}${absNum.toLocaleString('en-IN', decimalOpts)}`;
    }
  }

  return `${prefix}${sym}${absNum.toLocaleString(locale, decimalOpts)}`;
}

/**
 * React Hook for dynamic region state & fast toggle
 */
export function useRegionVariant() {
  const [region] = useState('IN');

  const info = REGIONS.IN;
  const isIndia = true;
  const isUS = false;

  const toggleRegion = () => {
    return 'IN';
  };

  const setRegion = () => {
    setRegionVariant('IN');
  };

  return {
    region: 'IN',
    info,
    isIndia: true,
    isUS: false,
    toggleRegion,
    setRegion
  };
}
