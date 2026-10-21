import * as XLSX from 'xlsx';

/**
 * Clean column header: Strip parenthetical currency/unit suffixes like (₹), (₹/mo), (grams), (sqft)
 */
export function cleanColHeader(col) {
  return String(col || '').replace(/\s*\([^)]*\)/gi, '').trim().toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
}

/**
 * COLUMN ALIAS REGISTRY
 * Maps standardized schema fields to acceptable synonyms and currency-suffixed column headers.
 */
export const COLUMN_ALIASES = {
  stocks: {
    'Ticker Symbol': ['ticker symbol', 'symbol', 'ticker', 'instrument', 'stock code', 'code', 'scrip code', 'security code', 'trading symbol', 'underlying', 'stock name', 'stock', 'security name', 'scrip name', 'scrip', 'company/symbol'],
    'Exchange': ['exchange', 'segment', 'market'],
    'Company Name': ['company name', 'company', 'security description', 'stock name', 'name', 'instrument', 'security name', 'scrip name', 'symbol', 'description'],
    'Quantity': ['quantity', 'qty', 'qty.', 'units', 'total qty', 'holding qty', 'no. of shares', 'shares', 'available qty', 'allocated qty', 'open qty'],
    'Avg Purchase Price': ['avg purchase price', 'avg cost', 'avg. cost', 'average buy price', 'avg buy price', 'buy avg', 'buy average', 'buy price', 'purchase price', 'average cost', 'avg price', 'buy avg.', 'cost price', 'avg rate', 'price', 'average cost price', 'average price'],
    'Current Market Price': ['current market price', 'cmp', 'current price', 'ltp', 'last price', 'last traded price', 'market price', 'close price', 'cur. val', 'cur val', 'present value'],
    'Date of Purchase': ['date of purchase', 'purchase date', 'trade date', 'order date', 'buy date', 'date', 'transaction date'],
    'Owner': ['owner', 'account owner', 'primary owner', 'client name', 'user'],
    'ISIN': ['isin', 'isin code', 'isin no', 'isin number', 'isin_code']
  },
  mutualFunds: {
    'Fund Name': ['fund name', 'scheme name', 'scheme', 'fund', 'scheme description', 'mutual fund scheme', 'security name', 'scrip', 'scheme / plan', 'name'],
    'Category': ['category', 'scheme category', 'fund category', 'asset class', 'sub category', 'sub-category', 'sub_category', 'scheme type', 'type', 'market cap', 'cap', 'fund classification', 'classification', 'scheme sub category', 'scheme sub-category', 'fund sub type', 'fund subtype'],
    'Owner': ['owner', 'account owner', 'primary owner', 'investor name', 'first holder name', 'holder name', 'client name', 'user', 'investor', 'folio holder'],
    'Units': ['units', 'quantity', 'unit balance', 'closing balance', 'total units', 'available units', 'balance units', 'qty', 'units balance'],
    'Purchase NAV': ['purchase nav', 'buy nav', 'avg nav', 'purchase price', 'avg cost', 'average cost', 'cost per unit', 'cost nav', 'avg price'],
    'Current NAV': ['current nav', 'nav', 'latest nav', 'nav as on date', 'cmp', 'current price', 'market nav', 'nav price'],
    'Investment Amount': ['investment amount', 'invested amount', 'amount invested', 'invested value', 'purchase value', 'cost value', 'total cost', 'total invested', 'purchase cost', 'cost of investment'],
    'Current Value': ['current value', 'market value', 'valuation', 'present value', 'current valuation', 'total value', 'cur val'],
    'Purchase Date': ['purchase date', 'date of purchase', 'investment date', 'transaction date', 'trade date', 'date', 'nav date', 'start date'],
    'Folio Number': ['folio number', 'folio no', 'folio no.', 'folio', 'account no', 'account number'],
    'ISIN': ['isin', 'isin code']
  },
  fixedDeposits: {
    'Bank Name': ['bank name', 'bank', 'institution', 'issuer'],
    'Category': ['category', 'fd type', 'type'],
    'Receipt/FD Number': ['receipt/fd number', 'fd number', 'receipt number', 'account number', 'fd no'],
    'Owner': ['owner', 'account owner', 'primary owner'],
    'Principal Amount': ['principal amount', 'principal', 'deposit amount', 'invested amount'],
    'Maturity Amount': ['maturity amount', 'maturity value', 'maturity corpus'],
    'Interest Rate': ['interest rate', 'rate', 'roi'],
    'Invested Date': ['invested date', 'start date', 'deposit date', 'issue date', 'date'],
    'Maturity Date': ['maturity date', 'end date', 'expiry date']
  },
  savings: {
    'Bank Name': ['bank name', 'bank', 'institution'],
    'Account Owner': ['account owner', 'owner', 'primary owner'],
    'Account Number': ['account number', 'account no', 'acc no'],
    'Current Balance': ['current balance', 'balance', 'account balance', 'amount']
  },
  bonds: {
    'Bond Name': ['bond name', 'security name', 'bond', 'asset name'],
    'Issuer': ['issuer', 'issuing entity', 'company'],
    'Category': ['category', 'bond category', 'type'],
    'Owner': ['owner', 'account owner', 'primary owner'],
    'Face Value': ['face value', 'par value'],
    'Quantity': ['quantity', 'qty', 'units', 'no of bonds'],
    'Purchase Value': ['purchase value', 'invested amount', 'total purchase price', 'purchase cost'],
    'Coupon Rate': ['coupon rate', 'coupon', 'rate', 'interest rate'],
    'Maturity Date': ['maturity date', 'maturity', 'end date']
  },
  commodities: {
    'Asset Name': ['asset name', 'commodity name', 'name', 'item'],
    'Category': ['category', 'commodity category', 'form'],
    'Commodity Type': ['commodity type', 'type', 'metal', 'item type'],
    'Primary Owner': ['primary owner', 'owner', 'account owner'],
    'Weight (Grams)': ['weight (grams)', 'weight', 'quantity', 'weight in grams', 'qty'],
    'Purchase Rate/Gram': ['purchase rate/gram', 'purchase rate per gram', 'purchase price/gram', 'buy rate/gram', 'rate/gram'],
    'Purchase Date': ['purchase date', 'date of purchase', 'date']
  },
  pmsAlternatives: {
    'Investment Name': ['investment name', 'asset name', 'pms name', 'fund name', 'strategy name', 'name'],
    'Category': ['category', 'investment type', 'type'],
    'Owner': ['owner', 'account owner', 'primary owner'],
    'Invested Amount': ['invested amount', 'invested value', 'purchase value', 'initial investment'],
    'Current Value': ['current value', 'market value', 'present value', 'nav value']
  },
  property: {
    'Property Name': ['property name', 'asset name', 'name', 'title'],
    'Property Type': ['property type', 'type', 'category'],
    'Owner': ['owner', 'account owner', 'primary owner'],
    'City': ['city', 'location', 'address'],
    'Area': ['area (sqft)', 'area', 'sqft', 'built-up area', 'size'],
    'Purchase Value': ['purchase value', 'purchase price', 'cost of acquisition'],
    'Current Value': ['current value', 'market value', 'estimated value'],
    'Rental Income': ['rental income (₹/mo)', 'rental income', 'monthly rental income', 'monthly rent', 'rent'],
    'Tax Amount': ['tax amount (₹)', 'tax amount', 'property tax', 'tax'],
    'Occupancy Status': ['occupancy status', 'occupancy', 'status'],
    'Purchase Date': ['purchase date', 'acquisition date', 'date of purchase', 'date']
  },
  loans: {
    'Loan Name': ['loan name', 'account name', 'name'],
    'Lender': ['lender', 'bank', 'institution', 'lending entity'],
    'Loan Type': ['loan type', 'type', 'category'],
    'Owner': ['owner', 'borrower', 'account owner', 'primary owner'],
    'Sanctioned Amount': ['sanctioned amount', 'sanctioned', 'sanction amount', 'sanctioned principal', 'original principal', 'principal amount', 'principal', 'loan amount', 'original loan amount'],
    'Principal Amount': ['principal amount', 'principal', 'sanctioned amount', 'loan amount', 'original principal'],
    'Outstanding Amount': ['outstanding amount', 'outstanding', 'current outstanding', 'current balance', 'balance', 'closing balance'],
    'Interest Rate': ['interest rate', 'rate', 'roi', 'rate of interest', 'interest'],
    'EMI Amount': ['emi amount', 'emi', 'monthly emi', 'installment'],
    'EMI Due Date': ['emi due date', 'emi due day', 'emi date', 'due date', 'due day'],
    'Start Date': ['start date', 'disbursement date', 'loan date', 'date'],
    'Maturity Date': ['maturity date', 'maturity', 'end date', 'tenure end date'],
    'Status': ['status', 'loan status', 'account status'],
    'Collateral': ['collateral', 'security', 'hypothecation', 'collateral details'],
    'Notes': ['notes', 'remarks', 'tax benefit', 'notes/remarks']
  },
  insurance: {
    'Policy Name': ['policy name', 'policy', 'policy name / number', 'policy number', 'name', 'plan name', 'scheme name', 'policy description'],
    'Insurer': ['insurer', 'insurance company', 'company', 'provider', 'insurance provider', 'institution'],
    'Policy Type': ['policy type', 'type', 'insurance type', 'category', 'plan type'],
    'Owner': ['owner', 'policy owner', 'holder', 'insured', 'policyholder', 'account owner', 'primary owner', 'client name'],
    'Sum Assured': ['sum assured', 'sum assured (₹)', 'coverage', 'coverage amount', 'sa', 'cover amount', 'cover', 'life cover', 'health cover'],
    'Premium Amount': ['premium amount', 'premium', 'premium (₹)', 'annual premium', 'premium payable', 'installment amount'],
    'Premium Frequency': ['premium frequency', 'frequency', 'payment frequency', 'payment mode', 'mode', 'freq'],
    'Policy Start Date': ['policy start date', 'start date', 'commencement date', 'issue date', 'date', 'inception date'],
    'Next Due Date': ['next due date', 'next due', 'next premium date', 'due date', 'next premium due date', 'renewal date'],
    'Maturity Date': ['maturity date', 'expiry date', 'end date', 'tenure end date', 'valid till'],
    'Maturity Value': ['maturity value', 'maturity value (₹)', 'expected maturity', 'maturity proceeds', 'maturity amt', 'estimated maturity'],
    'Nominee': ['nominee', 'beneficiary', 'nominee name'],
    'Status': ['status', 'policy status', 'account status'],
    'Notes': ['notes', 'remarks', 'notes/remarks', 'comments']
  },
  retirals: {
    'Asset Name': ['asset name', 'asset', 'scheme name', 'account name', 'name'],
    'Asset Type': ['asset type', 'type', 'category'],
    'Owner': ['owner', 'subscriber', 'account owner', 'primary owner'],
    'Corpus Amount': ['corpus amount', 'corpus', 'current balance', 'accumulated corpus', 'current corpus'],
    'Monthly Contribution': ['monthly contribution', 'contribution', 'sip/contribution', 'monthly deposit']
  }
};

export const IMPORT_SCHEMAS = {
  stocks: {
    label: 'Stocks',
    requiredColumns: ['Ticker Symbol', 'Quantity', 'Avg Purchase Price'],
    optionalColumns: ['Company Name', 'Current Market Price', 'Exchange', 'Date of Purchase', 'Owner', 'Portfolio Category', 'ISIN']
  },
  mutualFunds: {
    label: 'Mutual Funds',
    requiredColumns: ['Fund Name', 'Units'],
    optionalColumns: [
      'Category', 'Owner', 'Purchase NAV', 'Current NAV', 
      'Investment Amount', 'Current Value', 'Purchase Date', 
      'SIP Amount', 'Folio Number', 'ISIN', 'Fund House'
    ]
  },
  fixedDeposits: {
    label: 'Fixed Deposits',
    requiredColumns: [
      'Bank Name', 'Category', 'Receipt/FD Number', 'Owner',
      'Principal Amount', 'Maturity Amount', 'Interest Rate',
      'Invested Date', 'Maturity Date'
    ],
    optionalColumns: ['Nominee Name', 'Maturity Instruction']
  },
  savings: {
    label: 'Savings Accounts',
    requiredColumns: ['Bank Name', 'Account Owner', 'Account Number', 'Current Balance'],
    optionalColumns: ['Branch Name', 'Nominee', 'Interest Rate']
  },
  bonds: {
    label: 'Bonds',
    requiredColumns: [
      'Bond Name', 'Issuer', 'Category', 'Owner', 'Face Value',
      'Quantity', 'Purchase Value', 'Coupon Rate', 'Maturity Date'
    ],
    optionalColumns: ['Credit Rating', 'Payment Frequency', 'Notes']
  },
  commodities: {
    label: 'Commodities',
    requiredColumns: [
      'Asset Name', 'Category', 'Commodity Type', 'Primary Owner',
      'Weight (Grams)', 'Purchase Rate/Gram', 'Purchase Date'
    ],
    optionalColumns: ['Joint Owner', 'Storage Location']
  },
  pmsAlternatives: {
    label: 'PMS & Alternatives',
    requiredColumns: [
      'Investment Name', 'Category', 'Owner', 'Invested Amount',
      'Current Value'
    ],
    optionalColumns: ['Investment Date', 'Fund Manager', 'Status']
  },
  property: {
    label: 'Property',
    requiredColumns: [
      'Property Name', 'Property Type', 'Owner', 'City', 'Purchase Value',
      'Current Value', 'Purchase Date'
    ],
    optionalColumns: ['Rental Income', 'Occupancy Status', 'Tax Amount']
  },
  loans: {
    label: 'Loans',
    requiredColumns: [
      'Loan Name', 'Lender', 'Loan Type', 'Owner', 'Principal Amount',
      'Outstanding Amount', 'Interest Rate', 'EMI Amount', 'Maturity Date'
    ],
    optionalColumns: ['Sanctioned Amount', 'EMI Due Date', 'Start Date', 'Status', 'Collateral', 'Notes']
  },
  insurance: {
    label: 'Insurance',
    requiredColumns: [
      'Policy Name', 'Insurer', 'Policy Type', 'Sum Assured',
      'Premium Amount', 'Premium Frequency'
    ],
    optionalColumns: ['Owner', 'Policy Start Date', 'Next Due Date', 'Maturity Date', 'Maturity Value', 'Nominee', 'Status', 'Notes']
  },
  retirals: {
    label: 'Retirement Assets',
    requiredColumns: [
      'Asset Name', 'Asset Type', 'Owner', 'Corpus Amount', 'Monthly Contribution'
    ],
    optionalColumns: ['Interest Rate', 'Target Amount']
  }
};

/**
 * Robustly parse Excel serial numbers, Date objects, or string dates into YYYY-MM-DD format.
 */
export function parseExcelDate(val, fallback = '') {
  const todayStr = new Date().toISOString().split('T')[0];
  if (!val) return fallback || todayStr;
  if (val instanceof Date) return val.toISOString().split('T')[0];

  const num = Number(val);
  if (!isNaN(num) && num > 25569) {
    const dateObj = new Date((num - 25569) * 86400 * 1000);
    const tzOffset = dateObj.getTimezoneOffset() * 60 * 1000;
    const localDate = new Date(dateObj.getTime() + tzOffset);
    const year = localDate.getFullYear();
    const month = String(localDate.getMonth() + 1).padStart(2, '0');
    const day = String(localDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const str = String(val).trim();
  const parsed = Date.parse(str);
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  return str || fallback || todayStr;
}

/**
 * Extract worksheet rows cleanly, skipping leading title or empty rows.
 */
export function extractSheetRows(worksheet) {
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  if (!rawRows || rawRows.length === 0) return [];
  const headerIdx = rawRows.findIndex(row => Array.isArray(row) && row.filter(cell => String(cell).trim() !== '').length >= 3);
  if (headerIdx === -1) return [];

  const headers = rawRows[headerIdx].map(h => String(h).trim());
  return rawRows.slice(headerIdx + 1)
    .filter(row => Array.isArray(row) && row.some(cell => String(cell).trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = row[idx] !== undefined ? row[idx] : '';
      });
      return obj;
    });
}

/**
 * Safely retrieve a row cell value matching standard field or any registered aliases/synonyms
 */
export function getImportRowVal(row, standardField, schemaKey, fallback = '') {
  if (!row) return fallback;

  let aliases = [standardField];
  if (schemaKey && COLUMN_ALIASES[schemaKey] && COLUMN_ALIASES[schemaKey][standardField]) {
    aliases = COLUMN_ALIASES[schemaKey][standardField];
  }

  const rowKeys = Object.keys(row);
  for (const alias of aliases) {
    const normAlias = cleanColHeader(alias);
    const matchedKey = rowKeys.find(k => cleanColHeader(k) === normAlias);
    if (matchedKey !== undefined && row[matchedKey] !== undefined && row[matchedKey] !== '') {
      return row[matchedKey];
    }
  }

  return fallback;
}

/**
 * Shared Validator for Spreadsheet Imports
 * Validates parsed rows against the strict schema for a specific page.
 */
export function validateImportFile(parsedRows, schemaKey) {
  const schema = IMPORT_SCHEMAS[schemaKey];
  if (!schema) {
    return { valid: false, isValid: false, error: 'Unknown import type.', errorMsg: 'Unknown import type.' };
  }

  if (!parsedRows || parsedRows.length === 0) {
    return { valid: false, isValid: false, error: 'The file is empty or could not be read.', errorMsg: 'The file is empty or could not be read.' };
  }

  const firstRow = parsedRows[0];
  if (!firstRow || typeof firstRow !== 'object') {
    return { valid: false, isValid: false, error: 'The file contains invalid row structure.', errorMsg: 'The file contains invalid row structure.' };
  }

  const fileColumns = Object.keys(firstRow);
  const normalizedFileCols = fileColumns.map(cleanColHeader);
  const schemaAliasMap = COLUMN_ALIASES[schemaKey] || {};

  const missingColumns = schema.requiredColumns.filter(reqCol => {
    const aliases = schemaAliasMap[reqCol] || [reqCol];
    return !aliases.some(alias => normalizedFileCols.includes(cleanColHeader(alias)));
  });

  if (missingColumns.length > 0) {
    const errMsg = `This file does not match the ${schema.label} format. Missing required columns: ${missingColumns.join(', ')}. Please use the correct template for this page.`;
    return {
      valid: false,
      isValid: false,
      error: errMsg,
      errorMsg: errMsg
    };
  }

  const extraColumns = fileColumns.filter(fc => {
    const norm = cleanColHeader(fc);
    if (!norm || norm === '#' || norm === 's' || norm === 'sl no' || norm === 'sr no') return false;

    const isRequired = schema.requiredColumns.some(rc => {
      const aliases = schemaAliasMap[rc] || [rc];
      return aliases.some(alias => cleanColHeader(alias) === norm);
    });
    const isOptional = schema.optionalColumns.some(oc => cleanColHeader(oc) === norm);
    return !isRequired && !isOptional;
  });

  return {
    valid: true,
    isValid: true,
    error: null,
    errorMsg: null,
    matchedColumns: fileColumns,
    unrecognizedColumns: extraColumns,
    rowCount: parsedRows.length
  };
}

import { downloadStyledTemplate } from './excelStyler';

/**
 * Download Color-Coded Excel Template for a Specific Schema
 */
export function downloadImportTemplate(schemaKey) {
  return downloadStyledTemplate(schemaKey);
}

/**
 * BROKER IMPORT STANDARDIZATION & AGGREGATION
 */
export const BROKER_COLUMN_MAPS = {
  zerodha_holdings: {
    label: 'Zerodha Holdings',
    detectColumns: ['Instrument', 'Qty.', 'Avg. cost', 'LTP'],
    mapping: {
      'Instrument': 'Ticker Symbol',
      'Qty.': 'Quantity',
      'Avg. cost': 'Avg Purchase Price',
      'LTP': 'Current Market Price'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: true
  },
  zerodha_tradebook: {
    label: 'Zerodha Tradebook',
    detectColumns: ['Symbol', 'Trade Type', 'Quantity', 'Price', 'Trade Date'],
    mapping: {
      'Symbol': 'Ticker Symbol',
      'Quantity': 'Quantity',
      'Price': 'Avg Purchase Price',
      'Trade Date': 'Date of Purchase'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: false
  },
  groww_holdings: {
    label: 'Groww Holdings',
    detectColumns: ['Stock Name', 'Quantity', 'Average Buy Price', 'Current Price'],
    mapping: {
      'Stock Name': 'Company Name',
      'Quantity': 'Quantity',
      'Average Buy Price': 'Avg Purchase Price',
      'Current Price': 'Current Market Price'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: true
  },
  groww_transactions: {
    label: 'Groww Transactions',
    detectColumns: ['Stock Name', 'Order Type', 'Quantity', 'Price', 'Order Date'],
    mapping: {
      'Stock Name': 'Company Name',
      'Quantity': 'Quantity',
      'Price': 'Avg Purchase Price',
      'Order Date': 'Date of Purchase'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: false
  },
  icicidirect_portfolio: {
    label: 'ICICI Direct Equity Portfolio',
    detectColumns: ['Stock Code', 'Company Name', 'Quantity', 'Average Cost Price'],
    mapping: {
      'Stock Code': 'Ticker Symbol',
      'Company Name': 'Company Name',
      'Quantity': 'Quantity',
      'Average Cost Price': 'Avg Purchase Price',
      'Current Market Price': 'Current Market Price',
      'ISIN': 'ISIN'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: true
  },
  icicidirect_holdings: {
    label: 'ICICI Direct Demat Holdings',
    detectColumns: ['Stock Code', 'Quantity', 'Avg Cost'],
    mapping: {
      'Stock Code': 'Ticker Symbol',
      'Quantity': 'Quantity',
      'Avg Cost': 'Avg Purchase Price',
      'ISIN': 'ISIN'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: true
  },
  icicidirect_tradebook: {
    label: 'ICICI Direct Tradebook',
    detectColumns: ['Stock Code', 'Quantity', 'Average Price', 'Trade Date'],
    mapping: {
      'Stock Code': 'Ticker Symbol',
      'Quantity': 'Quantity',
      'Average Price': 'Avg Purchase Price',
      'Trade Date': 'Date of Purchase'
    },
    exchangeDefault: 'NSE',
    isPreAggregated: false
  }
};

/**
 * Detect if uploaded columns match any registered broker export schema.
 */
export function detectBrokerFormat(fileColumns) {
  if (!fileColumns || !Array.isArray(fileColumns)) return null;
  const cleanCols = fileColumns.map(cleanColHeader);
  for (const [key, format] of Object.entries(BROKER_COLUMN_MAPS)) {
    const matches = format.detectColumns.every(col =>
      cleanCols.includes(cleanColHeader(col))
    );
    if (matches) return key;
  }
  return null;
}

/**
 * Consolidate tradebook/transaction history into weighted-average holdings.
 */
export function aggregateTransactionRows(rows, defaultOwner = 'Primary') {
  const grouped = {};

  rows.forEach(row => {
    const key = (row['Ticker Symbol'] || row['Company Name'] || '').trim();
    if (!key) return;

    const groupKey = key.toLowerCase();

    if (!grouped[groupKey]) {
      grouped[groupKey] = {
        symbol: row['Ticker Symbol'] || key,
        companyName: row['Company Name'] || key,
        exchange: row['Exchange'] || 'NSE',
        totalQuantity: 0,
        totalCost: 0,
        currentMarketPrice: parseFloat(row['Current Market Price']) || parseFloat(row['Avg Purchase Price']) || 0,
        earliestDate: row['Date of Purchase'] || '',
        owner: row['Owner'] || defaultOwner
      };
    }

    const qty = parseFloat(String(row['Quantity']).replace(/[^0-9.]/g, '')) || 0;
    const price = parseFloat(String(row['Avg Purchase Price']).replace(/[^0-9.]/g, '')) || 0;
    const tradeType = String(row['Trade Type'] || row['Order Type'] || '').trim().toLowerCase();
    const isSell = tradeType === 'sell';

    if (isSell) {
      grouped[groupKey].totalQuantity -= qty;
      grouped[groupKey].totalCost -= qty * price;
    } else {
      grouped[groupKey].totalQuantity += qty;
      grouped[groupKey].totalCost += qty * price;
      
      const rowDate = row['Date of Purchase'];
      if (rowDate) {
        if (!grouped[groupKey].earliestDate || new Date(rowDate) < new Date(grouped[groupKey].earliestDate)) {
          grouped[groupKey].earliestDate = rowDate;
        }
      }
    }
  });

  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  return Object.values(grouped)
    .filter(g => g.totalQuantity > 0)
    .map(g => ({
      'Ticker Symbol': g.symbol,
      'Company Name': g.companyName,
      'Exchange': g.exchange,
      'Quantity': g.totalQuantity,
      'Avg Purchase Price': Math.round((g.totalCost / g.totalQuantity) * 100) / 100,
      'Current Market Price': g.currentMarketPrice || Math.round((g.totalCost / g.totalQuantity) * 100) / 100,
      'Date of Purchase': g.earliestDate || todayStr,
      'Owner': g.owner
    }));
}

/**
 * Remap raw broker export columns into standard MyCFO stock fields.
 */
export function remapBrokerRows(parsedRows, brokerFormatKey, defaultOwner = 'Primary') {
  const formatConfig = BROKER_COLUMN_MAPS[brokerFormatKey];
  if (!formatConfig) return parsedRows;

  const mapping = formatConfig.mapping;

  const remapped = parsedRows.map(row => {
    const newRow = { ...row };

    Object.entries(mapping).forEach(([srcCol, targetCol]) => {
      const srcKey = Object.keys(row).find(
        k => String(k).trim().toLowerCase() === srcCol.toLowerCase()
      );
      if (srcKey !== undefined && row[srcKey] !== undefined) {
        newRow[targetCol] = row[srcKey];
      }
    });

    if (!newRow['Ticker Symbol'] && newRow['Company Name']) {
      newRow['Ticker Symbol'] = String(newRow['Company Name']).trim();
    }
    if (!newRow['Company Name'] && newRow['Ticker Symbol']) {
      newRow['Company Name'] = String(newRow['Ticker Symbol']).trim();
    }
    if (!newRow['Exchange']) {
      newRow['Exchange'] = formatConfig.exchangeDefault || 'NSE';
    }
    if (!newRow['Owner']) {
      newRow['Owner'] = defaultOwner;
    }
    if (newRow['Current Market Price'] === undefined || newRow['Current Market Price'] === '') {
      newRow['Current Market Price'] = newRow['Avg Purchase Price'] || 0;
    }
    if (!newRow['Date of Purchase']) {
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      newRow['Date of Purchase'] = `${year}-${month}-${day}`;
    }

    return newRow;
  });

  if (!formatConfig.isPreAggregated) {
    return aggregateTransactionRows(remapped, defaultOwner);
  }

  return remapped;
}

/**
 * Check whether an imported stock position already exists in portfolio.
 */
export function checkStockMergeOrInsert(newRecord, existingStocks) {
  if (!existingStocks || !Array.isArray(existingStocks)) {
    return { action: 'insert', record: newRecord };
  }

  const normSymbol = String(newRecord.symbol || '').trim().toLowerCase();
  const normCompany = String(newRecord.companyName || '').trim().toLowerCase();
  const ownerId = newRecord.owner_id;

  const existing = existingStocks.find(s => {
    const sSym = String(s.symbol || '').trim().toLowerCase();
    const sComp = String(s.companyName || '').trim().toLowerCase();
    const sOwner = s.owner_id;

    const matchesStock = (normSymbol && sSym === normSymbol) || (normCompany && sComp === normCompany);
    const matchesOwner = String(sOwner || '') === String(ownerId || '');

    return matchesStock && matchesOwner;
  });

  if (!existing) {
    return { action: 'insert', record: newRecord };
  }

  const existingQty = Number(existing.qty) || 0;
  const existingAvgCost = Number(existing.avgCost) || 0;
  const newQty = Number(newRecord.qty) || 0;
  const newAvgCost = Number(newRecord.avgCost) || 0;

  const combinedQty = existingQty + newQty;
  const combinedCost = (existingQty * existingAvgCost) + (newQty * newAvgCost);
  const newAvgPrice = combinedQty > 0 ? Math.round((combinedCost / combinedQty) * 100) / 100 : 0;

  const combinedPurchaseDate = existing.purchaseDate && newRecord.purchaseDate 
    ? (existing.purchaseDate < newRecord.purchaseDate ? existing.purchaseDate : newRecord.purchaseDate)
    : (existing.purchaseDate || newRecord.purchaseDate || new Date().toISOString().split('T')[0]);

  return {
    action: 'merge',
    existingItem: existing,
    newItem: newRecord,
    updatedQuantity: combinedQty,
    updatedAvgPrice: newAvgPrice,
    updatedPurchaseDate: combinedPurchaseDate
  };
}


