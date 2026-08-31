// Utilities for Indian number formatting and caret mapping
export const sanitizeNumericInput = (value) => {
  const str = String(value ?? '');
  return str.replace(/,/g, '').replace(/[^\d.\-]/g, '');
};

export const formatIndianNumber = (value) => {
  const clean = sanitizeNumericInput(value);
  if (clean === '' || clean === '-' || clean === '.' || clean === '-.') return clean;
  const parts = clean.split('.');
  const intPart = parts[0];
  const decPart = parts.length > 1 ? parts[1] : null;

  const intNumber = Number(intPart || 0);
  const formattedInt = intPart === '' ? '' : intNumber.toLocaleString('en-IN');

  return decPart !== null ? `${formattedInt}.${decPart}` : formattedInt;
};

export const formatIndianCurrency = (value) => {
  const num = Number(String(value ?? '').replace(/,/g, ''));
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
