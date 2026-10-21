// Utilities for Indian number formatting and caret mapping
export const sanitizeNumericInput = (value) => {
  let str = String(value ?? '');
  // Remove currency words and prefixes (e.g. "Rs.", "₹", "INR", "$")
  str = str.replace(/\b(?:rs|inr|usd)\.?\s*/gi, '').replace(/[₹$]/g, '').trim();
  // Remove commas and spaces and non-numeric chars
  str = str.replace(/,/g, '').replace(/[^\d.\-]/g, '');
  // If multiple decimal dots exist, retain only the first
  const parts = str.split('.');
  if (parts.length > 2) {
    str = parts[0] + '.' + parts.slice(1).join('');
  }
  return str;
};

import { getRegionVariant } from './localeConfig';

export const formatIndianNumber = (value, forceRegion = null) => {
  const clean = sanitizeNumericInput(value);
  if (clean === '' || clean === '-' || clean === '.' || clean === '-.') return clean;
  const parts = clean.split('.');
  const intPart = parts[0];
  const decPart = parts.length > 1 ? parts[1] : null;

  const intNumber = Number(intPart || 0);
  const region = forceRegion || (typeof getRegionVariant === 'function' ? getRegionVariant() : 'IN');
  const locale = region === 'US' ? 'en-US' : 'en-IN';
  const formattedInt = intPart === '' ? '' : intNumber.toLocaleString(locale);

  return decPart !== null ? `${formattedInt}.${decPart}` : formattedInt;
};

export const formatIndianCurrency = (value, forceRegion = null) => {
  const num = Number(String(value ?? '').replace(/,/g, ''));
  const region = forceRegion || (typeof getRegionVariant === 'function' ? getRegionVariant() : 'IN');
  if (region === 'US') {
    if (isNaN(num)) return '$0';
    return `$${num.toLocaleString('en-US')}`;
  }
  if (isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

export const countNonCommas = (s, pos) => {
  let c = 0;
  for (let i = 0; i < pos && i < s.length; i++) if (s[i] !== ',') c++;
  return c;
};

export const findPosInFormatted = (formatted, nonCommaCountTarget) => {
  let c = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] !== ',') c++;
    if (c === nonCommaCountTarget) return i + 1;
  }
  return formatted.length;
};
