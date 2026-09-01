import { describe, it, expect, vi } from 'vitest';
import { IMPORT_SCHEMAS, COLUMN_ALIASES, downloadImportTemplate, validateImportFile } from '../importSchemas';
import XLSX from 'xlsx-js-style';

describe('Import Schemas & Template Downloads', () => {
  const schemaKeys = [
    'stocks',
    'mutualFunds',
    'fixedDeposits',
    'savings',
    'bonds',
    'commodities',
    'pmsAlternatives',
    'property',
    'loans',
    'insurance',
    'retirals'
  ];

  it('contains schema definitions for all 11 core asset classes', () => {
    schemaKeys.forEach(key => {
      expect(IMPORT_SCHEMAS[key]).toBeDefined();
      expect(IMPORT_SCHEMAS[key].label).toBeTruthy();
      expect(Array.isArray(IMPORT_SCHEMAS[key].requiredColumns)).toBe(true);
      expect(IMPORT_SCHEMAS[key].requiredColumns.length).toBeGreaterThan(0);
    });
  });

  it('generates properly formatted Excel workbook via downloadImportTemplate without errors', () => {
    const writeFileSpy = vi.spyOn(XLSX, 'writeFile').mockImplementation(() => {});

    schemaKeys.forEach(key => {
      downloadImportTemplate(key);
      expect(writeFileSpy).toHaveBeenCalled();
      const lastCallArgs = writeFileSpy.mock.calls[writeFileSpy.mock.calls.length - 1];
      const [wb, filename] = lastCallArgs;
      expect(filename).toMatch(/MyCFO_.*_Template\.xlsx/);
      expect(wb.SheetNames.length).toBe(1);
      const ws = wb.Sheets[wb.SheetNames[0]];
      expect(ws['!cols']).toBeDefined();
      expect(ws['!cols'].length).toBe(
        IMPORT_SCHEMAS[key].requiredColumns.length + (IMPORT_SCHEMAS[key].optionalColumns || []).length
      );
    });

    writeFileSpy.mockRestore();
  });

  it('validates rows generated using standard template headers correctly', () => {
    schemaKeys.forEach(key => {
      const schema = IMPORT_SCHEMAS[key];
      const headers = [...schema.requiredColumns, ...(schema.optionalColumns || [])];
      const dummyRow = {};
      headers.forEach(h => {
        dummyRow[h] = 'Sample Value';
      });

      const validation = validateImportFile([dummyRow], key);
      expect(validation.valid).toBe(true);
      expect(validation.error).toBeNull();
    });
  });

  it('applies color coding in templates with deep emerald and slate blue headers', async () => {
    const { downloadStyledTemplate } = await import('../excelStyler');
    const writeFileSpy = vi.spyOn(XLSX, 'writeFile').mockImplementation(() => {});

    downloadStyledTemplate('stocks');
    expect(writeFileSpy).toHaveBeenCalled();
    const [wb] = writeFileSpy.mock.calls[0];
    const ws = wb.Sheets[wb.SheetNames[0]];

    // A1 is 'Ticker Symbol' (required) -> deep emerald '004532'
    expect(ws['A1'].s.fill.fgColor.rgb).toBe('004532');
    expect(ws['A1'].s.font.bold).toBe(true);

    // Verify row 2 is the placeholder / hint row
    expect(ws['A2'].s.font.italic).toBe(true);

    writeFileSpy.mockRestore();
  });

  it('generates rich color-coded reports with exportStyledReport', async () => {
    const { exportStyledReport } = await import('../excelStyler');
    const writeFileSpy = vi.spyOn(XLSX, 'writeFile').mockImplementation(() => {});

    exportStyledReport({
      filename: 'Test_Report.xlsx',
      sheetName: 'Test Sheet',
      title: 'MyCFO Test Report',
      headers: ['Asset', 'Invested', 'Current', 'P&L', 'Status'],
      rows: [
        ['Stock Alpha', 1000, 1500, 500, 'ACTIVE OUTPERFORMING'],
        ['Stock Beta', 2000, 1200, -800, 'UNDERPERFORMING']
      ],
      summaryRow: ['TOTAL', 3000, 2700, -300, 'NET LOSS'],
      columnMeta: {
        3: { type: 'gainLoss' },
        4: { type: 'status' }
      }
    });

    expect(writeFileSpy).toHaveBeenCalled();
    const [wb, filename] = writeFileSpy.mock.calls[0];
    expect(filename).toBe('Test_Report.xlsx');
    const ws = wb.Sheets['Test Sheet'];

    // Header at row index 3 (Row 4) -> '004532'
    expect(ws['A4'].s.fill.fgColor.rgb).toBe('004532');
    expect(ws['A4'].s.font.color.rgb).toBe('FFFFFF');

    // Row 5 has Gain -> 'E6F4EA' (Profit)
    expect(ws['D5'].s.fill.fgColor.rgb).toBe('E6F4EA');
    expect(ws['D5'].s.font.color.rgb).toBe('137333');

    // Row 6 has Loss -> 'FCE8E6' (Loss)
    expect(ws['D6'].s.fill.fgColor.rgb).toBe('FCE8E6');
    expect(ws['D6'].s.font.color.rgb).toBe('C5221F');

    writeFileSpy.mockRestore();
  });

  it('generates multi-sheet color-coded workbooks without errors with exportMultiSheetWorkbook', async () => {
    const { exportMultiSheetWorkbook } = await import('../excelStyler');
    const writeFileSpy = vi.spyOn(XLSX, 'writeFile').mockImplementation(() => {});

    exportMultiSheetWorkbook({
      filename: 'Master_Multi_Sheet.xlsx',
      sheets: [
        {
          sheetName: '1. Executive Summary',
          title: 'Executive Financial Audit',
          headers: ['Metric', 'Value', 'Status'],
          rows: [['Net Worth', 15000000, 'ACTIVE']],
          summaryRow: ['TOTAL', 15000000, 'AUDITED']
        },
        {
          sheetName: '2. Snapshot Evolution & Comparisons [Long Name]',
          title: 'Snapshot Comparison',
          headers: ['Date', 'Net Worth', 'Delta', 'Growth %'],
          rows: [['2026-08-01', 14000000, 1000000, '+7.14%']]
        }
      ]
    });

    expect(writeFileSpy).toHaveBeenCalled();
    const [wb, filename] = writeFileSpy.mock.calls[0];
    expect(filename).toBe('Master_Multi_Sheet.xlsx');
    expect(wb.SheetNames.length).toBe(2);
    expect(wb.SheetNames[0]).toBe('1. Executive Summary');
    // Ensure long sheet name with brackets was sanitized to under 31 chars without brackets
    expect(wb.SheetNames[1].length).toBeLessThanOrEqual(31);
    expect(wb.SheetNames[1]).not.toContain('[');
    expect(wb.SheetNames[1]).not.toContain(']');

    writeFileSpy.mockRestore();
  });
});

