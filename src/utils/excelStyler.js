import XLSX from 'xlsx-js-style';
import { IMPORT_SCHEMAS } from './importSchemas';
import { formatDateLocalized } from './localeConfig';

/**
 * Standard Palette for MyCFO Styled Excel Workbooks
 */
const PALETTE = {
  headerBg: '004532',          // Deep Emerald
  headerText: 'FFFFFF',        // White
  requiredHeaderBg: '004532',  // Deep Emerald
  optionalHeaderBg: '2B6CB0',  // Slate Blue
  zebraLight: 'F8FAF8',        // Very subtle green-gray tint
  zebraWhite: 'FFFFFF',
  gainBg: 'E6F4EA',            // Soft emerald green
  gainText: '137333',          // Dark green text
  lossBg: 'FCE8E6',            // Soft rose red
  lossText: 'C5221F',          // Dark rose text
  summaryBg: 'E6F0EB',         // Mint gray summary
  summaryText: '002D1F',       // Deep green
  borderColor: 'D1D5DB',       // Light gray border
  subtleText: '6B7280',        // Medium gray
  instructionBg: 'F0F7F4'      // Pale mint tint
};

const BORDER_STYLE = {
  top: { style: 'thin', color: { rgb: PALETTE.borderColor } },
  bottom: { style: 'thin', color: { rgb: PALETTE.borderColor } },
  left: { style: 'thin', color: { rgb: PALETTE.borderColor } },
  right: { style: 'thin', color: { rgb: PALETTE.borderColor } }
};

const DOUBLE_BOTTOM_BORDER = {
  top: { style: 'thin', color: { rgb: PALETTE.borderColor } },
  bottom: { style: 'double', color: { rgb: '002D1F' } },
  left: { style: 'thin', color: { rgb: PALETTE.borderColor } },
  right: { style: 'thin', color: { rgb: PALETTE.borderColor } }
};

/**
 * Sample hints for Downloadable Templates
 */
const TEMPLATE_SAMPLE_HINTS = {
  stocks: {
    'Ticker Symbol': 'RELIANCE',
    'Quantity': 50,
    'Avg Purchase Price': 2450.00,
    'Company Name': 'Reliance Industries Ltd',
    'Current Market Price': 2890.50,
    'Exchange': 'NSE',
    'Date of Purchase': '2023-04-15',
    'Owner': 'Primary Member',
    'Portfolio Category': 'Large Cap'
  },
  mutualFunds: {
    'Fund Name': 'Parag Parikh Flexi Cap Fund - Direct Growth',
    'Units': 1250.45,
    'Category': 'Flexi Cap Fund',
    'Owner': 'Primary Member',
    'Purchase NAV': 45.20,
    'Current NAV': 72.80,
    'Investment Amount': 56520.34,
    'Current Value': 91032.76,
    'Purchase Date': '2022-06-10',
    'SIP Amount': 5000,
    'Folio Number': '12345678/90',
    'ISIN': 'INF879O01019',
    'Fund House': 'PPFAS Mutual Fund'
  },
  fixedDeposits: {
    'Bank Name': 'HDFC Bank',
    'Category': 'Cumulative',
    'Receipt/FD Number': 'FD-98765432',
    'Owner': 'Primary Member',
    'Principal Amount': 500000,
    'Maturity Amount': 685000,
    'Interest Rate': 7.25,
    'Invested Date': '2023-01-15',
    'Maturity Date': '2026-01-15',
    'Nominee Name': 'Spouse',
    'Maturity Instruction': 'Auto Renew Principal & Interest'
  },
  savings: {
    'Bank Name': 'ICICI Bank',
    'Account Owner': 'Primary Member',
    'Account Number': '9876543210',
    'Current Balance': 185400.50,
    'Branch Name': 'Main Branch',
    'Nominee': 'Spouse',
    'Interest Rate': 3.5
  },
  bonds: {
    'Bond Name': 'NHAI 54EC Tax Free Bonds',
    'Issuer': 'National Highways Authority of India',
    'Category': 'Government',
    'Owner': 'Primary Member',
    'Face Value': 10000,
    'Quantity': 25,
    'Purchase Value': 250000,
    'Coupon Rate': 5.75,
    'Maturity Date': '2028-03-31',
    'Credit Rating': 'AAA',
    'Payment Frequency': 'Annual',
    'Notes': 'Tax saving under section 54EC'
  },
  commodities: {
    'Asset Name': 'Gold 24K Sovereign Bar',
    'Category': 'Physical Gold',
    'Commodity Type': 'Gold 24K',
    'Primary Owner': 'Primary Member',
    'Weight (Grams)': 50,
    'Purchase Rate/Gram': 5850.00,
    'Purchase Date': '2023-08-20',
    'Joint Owner': '',
    'Storage Location': 'Bank Locker #42'
  },
  pmsAlternatives: {
    'Investment Name': 'Ask Financial Services Growth Strategy',
    'Category': 'PMS',
    'Owner': 'Primary Member',
    'Invested Amount': 5000000,
    'Current Value': 6450000,
    'Investment Date': '2022-09-01',
    'Fund Manager': 'ASK Investment Managers',
    'Status': 'Active'
  },
  property: {
    'Property Name': 'Prestige Green Acres 3BHK',
    'Property Type': 'Residential',
    'Owner': 'Primary Member',
    'City': 'Bengaluru',
    'Area': 1850,
    'Purchase Value': 12500000,
    'Current Value': 17500000,
    'Purchase Date': '2020-11-15',
    'Rental Income': 45000,
    'Occupancy Status': 'Rented',
    'Tax Amount': 18500
  },
  loans: {
    'Loan Name': 'SBI Home Loan - Green Acres',
    'Lender': 'State Bank of India',
    'Loan Type': 'Home Loan',
    'Owner': 'Primary Member',
    'Principal Amount': 8000000,
    'Outstanding Amount': 6420000,
    'Interest Rate': 8.40,
    'EMI Amount': 68900,
    'Maturity Date': '2038-12-31',
    'Sanctioned Amount': 8000000,
    'EMI Due Date': '5th of every month',
    'Start Date': '2020-12-01',
    'Status': 'Active',
    'Collateral': 'Property Title Deed',
    'Notes': 'Eligible for Sec 24(b) deduction'
  },
  insurance: {
    'Policy Name': 'HDFC Life Click 2 Protect Super',
    'Insurer': 'HDFC Life Insurance',
    'Policy Type': 'Term Life',
    'Sum Assured': 20000000,
    'Premium Amount': 24500,
    'Premium Frequency': 'Annual',
    'Owner': 'Primary Member',
    'Policy Start Date': '2021-05-10',
    'Next Due Date': '2026-05-10',
    'Maturity Date': '2056-05-10',
    'Maturity Value': 0,
    'Nominee': 'Spouse (100%)',
    'Status': 'Active',
    'Notes': 'Pure term cover till age 70'
  },
  retirals: {
    'Asset Name': 'EPF Employee Provident Fund',
    'Asset Type': 'EPF',
    'Owner': 'Primary Member',
    'Corpus Amount': 2850000,
    'Monthly Contribution': 35000,
    'Interest Rate': 8.25,
    'Target Amount': 15000000
  }
};

/**
 * Generate and Download Color-Coded Excel Template with Schema Validation Hints
 */
export function downloadStyledTemplate(schemaKey) {
  const schema = IMPORT_SCHEMAS[schemaKey];
  if (!schema) return;

  const requiredCols = schema.requiredColumns || [];
  const optionalCols = schema.optionalColumns || [];
  const allHeaders = [...requiredCols, ...optionalCols];
  const hints = TEMPLATE_SAMPLE_HINTS[schemaKey] || {};

  // Row 1: Header Titles
  // Row 2: Guide / Sample Hint Row
  const sampleRow = allHeaders.map(h => hints[h] !== undefined ? hints[h] : '');

  const aoa = [allHeaders, sampleRow];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Set column widths
  ws['!cols'] = allHeaders.map(h => ({
    wch: Math.max(String(h).length + 4, 16)
  }));

  // Row 1 (Headers): Color Coded
  allHeaders.forEach((colName, colIdx) => {
    const isRequired = requiredCols.includes(colName);
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: colIdx });
    if (!ws[cellRef]) return;

    ws[cellRef].s = {
      fill: {
        fgColor: { rgb: isRequired ? PALETTE.requiredHeaderBg : PALETTE.optionalHeaderBg }
      },
      font: {
        name: 'Segoe UI',
        sz: 11,
        bold: true,
        color: { rgb: PALETTE.headerText }
      },
      alignment: {
        horizontal: 'center',
        vertical: 'center',
        wrapText: true
      },
      border: BORDER_STYLE
    };
  });

  // Row 2 (Sample / Hint row): Italic gray with subtle border
  allHeaders.forEach((colName, colIdx) => {
    const cellRef = XLSX.utils.encode_cell({ r: 1, c: colIdx });
    if (!ws[cellRef]) return;

    ws[cellRef].s = {
      fill: {
        fgColor: { rgb: 'F9FAFB' }
      },
      font: {
        name: 'Segoe UI',
        sz: 10,
        italic: true,
        color: { rgb: PALETTE.subtleText }
      },
      alignment: {
        horizontal: typeof sampleRow[colIdx] === 'number' ? 'right' : 'left',
        vertical: 'center'
      },
      border: BORDER_STYLE
    };
  });

  // Set row heights
  ws['!rows'] = [
    { hpt: 28 }, // Header row
    { hpt: 22 }  // Sample row
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${schema.label} Template`);

  const cleanLabel = schema.label.replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `MyCFO_${cleanLabel}_Template.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * High-Fidelity Color-Coded Report Exporter
 * 
 * @param {Object} options
 * @param {string} options.filename - e.g. 'MyCFO_Stocks_Portfolio_2026-08-30.xlsx'
 * @param {string} options.sheetName - Tab title
 * @param {string} options.title - Document Title Banner
 * @param {string} [options.subtitle] - Metadata summary
 * Helper to sanitize worksheet names to meet Excel's strict specification:
 * - Maximum 31 characters
 * - No characters: \ / ? * [ ] :
 * - Unique across the workbook
 */
function sanitizeSheetName(rawName, fallbackIndex = 1, usedNames = new Set()) {
  let name = String(rawName || `Sheet${fallbackIndex}`).trim();
  // Remove prohibited characters
  name = name.replace(/[\\/?*\[\]:]/g, '_').replace(/\s+/g, ' ').trim();
  if (name.length > 31) {
    name = name.substring(0, 31).trim();
  }
  if (!name) name = `Sheet${fallbackIndex}`;

  let candidate = name;
  let counter = 1;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = `_${counter}`;
    candidate = name.substring(0, 31 - suffix.length) + suffix;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * High-Fidelity Color-Coded Report Exporter (Single Sheet)
 */
export function exportStyledReport({
  filename = 'MyCFO_Report.xlsx',
  sheetName = 'Portfolio Report',
  title = 'MyCFO Financial Report',
  subtitle = `Generated on ${formatDateLocalized(new Date(), 'short')}`,
  headers = [],
  rows = [],
  summaryRow = null,
  columnMeta = {}
}) {
  exportMultiSheetWorkbook({
    filename,
    sheets: [
      {
        sheetName,
        title,
        subtitle,
        headers,
        rows,
        summaryRow,
        columnMeta
      }
    ]
  });
}

/**
 * Multi-Sheet Excel Workbook Exporter with full palette styling per sheet
 */
export function exportMultiSheetWorkbook({
  filename = 'MyCFO_Master_Financial_Report.xlsx',
  sheets = []
}) {
  if (!sheets || sheets.length === 0) return;
  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set();

  sheets.forEach((sheetConfig, sheetIdx) => {
    const rawHeaders = Array.isArray(sheetConfig.headers) ? sheetConfig.headers : [];
    if (rawHeaders.length === 0) return;

    const numCols = rawHeaders.length;
    const cleanHeaders = rawHeaders.map(h => (h === undefined || h === null ? '' : String(h)));

    const cleanSheetName = sanitizeSheetName(sheetConfig.sheetName, sheetIdx + 1, usedSheetNames);
    const title = String(sheetConfig.title || 'MyCFO Financial Report');
    const subtitle = String(sheetConfig.subtitle || `Generated on ${formatDateLocalized(new Date(), 'short')}`);
    const columnMeta = sheetConfig.columnMeta || {};

    // Clean data rows (ensure proper width & types)
    const rawRows = Array.isArray(sheetConfig.rows) ? sheetConfig.rows : [];
    const cleanRows = rawRows.map(r => {
      const rowArr = Array.isArray(r) ? [...r] : [r];
      while (rowArr.length < numCols) rowArr.push('');
      return rowArr.slice(0, numCols).map(val => {
        if (val === undefined || val === null) return '';
        if (typeof val === 'number') {
          return isNaN(val) ? 0 : val;
        }
        return val;
      });
    });

    // Clean summary row (if present)
    let cleanSummaryRow = null;
    if (sheetConfig.summaryRow && Array.isArray(sheetConfig.summaryRow) && sheetConfig.summaryRow.length > 0) {
      const sumArr = [...sheetConfig.summaryRow];
      while (sumArr.length < numCols) sumArr.push('');
      cleanSummaryRow = sumArr.slice(0, numCols).map(val => {
        if (val === undefined || val === null) return '';
        if (typeof val === 'number') {
          return isNaN(val) ? 0 : val;
        }
        return val;
      });
    }

    const titleRow = [title, ...Array(numCols - 1).fill('')];
    const subtitleRow = [subtitle, ...Array(numCols - 1).fill('')];
    const spacerRow = Array(numCols).fill('');

    const aoa = [
      titleRow,
      subtitleRow,
      spacerRow,
      cleanHeaders,
      ...cleanRows
    ];

    if (cleanSummaryRow) {
      aoa.push(cleanSummaryRow);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Merge banners across the full table width
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: numCols - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: numCols - 1 } }
    ];

    // Compute optimal column widths
    ws['!cols'] = cleanHeaders.map((h, colIdx) => {
      let maxLen = String(h).length;
      cleanRows.forEach(r => {
        const cellVal = r[colIdx];
        if (cellVal !== undefined && cellVal !== null) {
          const valStr = typeof cellVal === 'number' ? cellVal.toLocaleString('en-IN') : String(cellVal);
          maxLen = Math.max(maxLen, valStr.length);
        }
      });
      if (cleanSummaryRow && cleanSummaryRow[colIdx] !== undefined) {
        const sumVal = cleanSummaryRow[colIdx];
        const sumStr = typeof sumVal === 'number' ? sumVal.toLocaleString('en-IN') : String(sumVal);
        maxLen = Math.max(maxLen, sumStr.length);
      }
      return { wch: Math.min(Math.max(maxLen + 4, 14), 55) };
    });

    // Style Title Row (Row 0)
    const titleCellRef = 'A1';
    if (ws[titleCellRef]) {
      ws[titleCellRef].s = {
        fill: { fgColor: { rgb: PALETTE.headerBg } },
        font: { name: 'Segoe UI', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
      };
    }

    // Style Subtitle Row (Row 1)
    const subtitleCellRef = 'A2';
    if (ws[subtitleCellRef]) {
      ws[subtitleCellRef].s = {
        fill: { fgColor: { rgb: '003324' } },
        font: { name: 'Segoe UI', sz: 10, italic: true, color: { rgb: 'E0EFE8' } },
        alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
      };
    }

    // Style Headers (Row 3)
    const headerRowIdx = 3;
    cleanHeaders.forEach((_, colIdx) => {
      const cellRef = XLSX.utils.encode_cell({ r: headerRowIdx, c: colIdx });
      if (!ws[cellRef]) return;
      ws[cellRef].s = {
        fill: { fgColor: { rgb: PALETTE.requiredHeaderBg } },
        font: { name: 'Segoe UI', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: BORDER_STYLE
      };
    });

    // Style Data Rows (Row 4 onwards)
    cleanRows.forEach((row, rowIdx) => {
      const actualRowIdx = 4 + rowIdx;
      const isEven = rowIdx % 2 === 0;
      const rowBg = isEven ? PALETTE.zebraWhite : PALETTE.zebraLight;

      row.forEach((cellVal, colIdx) => {
        const cellRef = XLSX.utils.encode_cell({ r: actualRowIdx, c: colIdx });
        if (!ws[cellRef]) return;

        const meta = columnMeta[colIdx] || {};
        let cellBg = rowBg;
        let fontColor = '1F2937';
        let isBold = false;
        let align = meta.align || (typeof cellVal === 'number' ? 'right' : 'left');

        if (meta.type === 'gainLoss' || meta.type === 'pl') {
          const num = Number(String(cellVal).replace(/[^0-9.-]/g, ''));
          if (!isNaN(num)) {
            if (num > 0) {
              cellBg = PALETTE.gainBg;
              fontColor = PALETTE.gainText;
              isBold = true;
            } else if (num < 0) {
              cellBg = PALETTE.lossBg;
              fontColor = PALETTE.lossText;
              isBold = true;
            }
          }
        }

        if (meta.type === 'status') {
          align = 'center';
          isBold = true;
          const str = String(cellVal).toLowerCase();
          if (str.includes('active') || str.includes('current') || str.includes('passed') || str.includes('yes') || str.includes('liquid') || str.includes('holding') || str.includes('covered')) {
            cellBg = PALETTE.gainBg;
            fontColor = PALETTE.gainText;
          } else if (str.includes('closed') || str.includes('overdue') || str.includes('failed') || str.includes('high') || str.includes('debt')) {
            cellBg = PALETTE.lossBg;
            fontColor = PALETTE.lossText;
          }
        }

        ws[cellRef].s = {
          fill: { fgColor: { rgb: cellBg } },
          font: { name: 'Segoe UI', sz: 10, color: { rgb: fontColor }, bold: isBold },
          alignment: { horizontal: align, vertical: 'center' },
          border: BORDER_STYLE
        };
      });
    });

    // Style Summary Row (if present)
    if (cleanSummaryRow) {
      const summaryRowIdx = 4 + cleanRows.length;
      cleanSummaryRow.forEach((cellVal, colIdx) => {
        const cellRef = XLSX.utils.encode_cell({ r: summaryRowIdx, c: colIdx });
        if (!ws[cellRef]) return;
        const meta = columnMeta[colIdx] || {};
        let align = meta.align || (typeof cellVal === 'number' ? 'right' : 'left');
        ws[cellRef].s = {
          fill: { fgColor: { rgb: PALETTE.summaryBg } },
          font: { name: 'Segoe UI', sz: 11, bold: true, color: { rgb: PALETTE.summaryText } },
          alignment: { horizontal: align, vertical: 'center' },
          border: DOUBLE_BOTTOM_BORDER
        };
      });
    }

    // Set Row Heights
    ws['!rows'] = [
      { hpt: 30 },
      { hpt: 18 },
      { hpt: 8 },
      { hpt: 24 },
      ...cleanRows.map(() => ({ hpt: 20 })),
      ...(cleanSummaryRow ? [{ hpt: 24 }] : [])
    ];

    XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);
  });

  const finalFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, finalFilename);
}
