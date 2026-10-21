import { describe, test, expect } from 'vitest';

function mergeImportedStocks(existingList, importedItems) {
    const updated = [...existingList];
    for (const item of importedItems) {
        const existingIdx = updated.findIndex(
            stock => stock.symbol.toUpperCase() === item.symbol.toUpperCase() && 
                     stock.owner_id === item.owner_id
        );
        if (existingIdx !== -1) {
            const existing = updated[existingIdx];
            const newQty = existing.qty + item.qty;
            const newAvgCost = newQty > 0 
                ? (existing.qty * existing.avgCost + item.qty * item.avgCost) / newQty 
                : 0;
            
            updated[existingIdx] = {
                ...existing,
                qty: newQty,
                avgCost: Number(newAvgCost.toFixed(4)),
                cmp: item.cmp || existing.cmp,
                purchaseDate: existing.purchaseDate && existing.purchaseDate < item.purchaseDate 
                    ? existing.purchaseDate 
                    : item.purchaseDate
            };
        } else {
            updated.push(item);
        }
    }
    return updated;
}

describe('Stocks Excel/CSV Import Merging Logic', () => {
    test('Merging duplicates recomputes weighted average cost correctly', () => {
        const existing = [
            { id: "stock-1", symbol: "RELIANCE", owner_id: "user_1", qty: 283, avgCost: 2200, cmp: 2850, purchaseDate: "2023-01-15" }
        ];
        
        const imported = [
            { id: "imported-1", symbol: "RELIANCE", owner_id: "user_1", qty: 50, avgCost: 2200, cmp: 2850, purchaseDate: "2021-01-15" }
        ];
        
        const result = mergeImportedStocks(existing, imported);
        
        expect(result).toHaveLength(1);
        expect(result[0].qty).toBe(333);
        expect(result[0].avgCost).toBe(2200);
        expect(result[0].purchaseDate).toBe("2021-01-15"); // Keep earliest purchase date
    });

    test('Non-duplicate symbol is appended normally', () => {
        const existing = [
            { id: "stock-1", symbol: "RELIANCE", owner_id: "user_1", qty: 283, avgCost: 2200, cmp: 2850, purchaseDate: "2023-01-15" }
        ];
        
        const imported = [
            { id: "imported-1", symbol: "HDFCBANK", owner_id: "user_1", qty: 100, avgCost: 1400, cmp: 1720, purchaseDate: "2021-03-20" }
        ];
        
        const result = mergeImportedStocks(existing, imported);
        
        expect(result).toHaveLength(2);
        expect(result[0].symbol).toBe("RELIANCE");
        expect(result[1].symbol).toBe("HDFCBANK");
        expect(result[1].qty).toBe(100);
    });

    test('Stock row correctly extracts and parses Date of Purchase from Excel serial and string dates', async () => {
        const { getImportRowVal, parseExcelDate } = await import('../importSchemas');
        const sampleRow = {
            'Ticker Symbol': 'RELIANCE',
            'Company Name': 'Reliance Industries',
            'Quantity': 50,
            'Avg Purchase Price (₹)': 2200,
            'Current Market Price (₹)': 2850,
            'Date of Purchase': 44211, // Excel serial date for 2021-01-15
            'Portfolio Category': 'Large Cap'
        };

        const rawDate = getImportRowVal(sampleRow, 'Date of Purchase', 'stocks') || getImportRowVal(sampleRow, 'Purchase Date', 'stocks');
        const purchaseDate = parseExcelDate(rawDate);

        expect(purchaseDate).toBe('2021-01-15');
    });

    test('Sample stocks page.xlsx imports all 8 holdings cleanly without error', async () => {
        const XLSX = await import('xlsx');
        const { extractSheetRows, getImportRowVal, parseExcelDate } = await import('../importSchemas');
        const fs = await import('fs');
        const path = await import('path');

        const filePath = path.resolve(__dirname, '../../../Sample stocks page.xlsx');
        if (fs.existsSync(filePath)) {
            const buf = fs.readFileSync(filePath);
            const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
            const sheet = wb.Sheets[wb.SheetNames[0]];
            const parsedRows = extractSheetRows(sheet);

            expect(parsedRows.length).toBe(8);

            const imported = parsedRows.map((r, idx) => {
                const symbol = String(getImportRowVal(r, 'Ticker Symbol', 'stocks') || `STOCK_${idx}`).trim();
                const qty = Number(String(getImportRowVal(r, 'Quantity', 'stocks') || 0).replace(/[^0-9.]/g, '')) || 0;
                const avgCost = Number(String(getImportRowVal(r, 'Avg Purchase Price', 'stocks') || 0).replace(/[^0-9.]/g, '')) || 0;
                const rawDate = getImportRowVal(r, 'Date of Purchase', 'stocks');
                const purchaseDate = parseExcelDate(rawDate) || '2026-08-31';

                return { symbol, qty, avgCost, purchaseDate };
            });

            expect(imported.length).toBe(8);
            expect(imported[0].symbol).toBe('RELIANCE');
            expect(imported[0].qty).toBe(50);
            expect(imported[0].avgCost).toBe(2200);
            expect(imported[0].purchaseDate).toBeDefined();
            expect(imported[1].symbol).toBe('HDFCBANK');
            expect(imported[7].symbol).toBe('ITC');
            expect(imported[7].qty).toBe(500);
        }
    });

    test('ICICI Direct export rows are recognized and auto-resolved to official NSE tickers', async () => {
        const { detectBrokerFormat, remapBrokerRows } = await import('../importSchemas');
        const { guessStockFromRow } = await import('../stockTickerResolver');

        const iciciRawRows = [
            {
                'Stock Code': 'INFTEC',
                'Company Name': 'Infosys Limited',
                'ISIN': 'INE009A01021',
                'Quantity': 100,
                'Average Cost Price': 1450.5,
                'Current Market Price': 1850.0
            },
            {
                'Stock Code': 'HDFBAN',
                'Company Name': 'HDFC Bank Ltd',
                'ISIN': 'INE040A01034',
                'Quantity': 50,
                'Average Cost Price': 1520.0,
                'Current Market Price': 1680.0
            },
            {
                'Stock Code': 'RELIND',
                'Company Name': 'Reliance Industries Limited',
                'ISIN': 'INE002A01018',
                'Quantity': 40,
                'Average Cost Price': 2300.0,
                'Current Market Price': 2950.0
            },
            {
                'Stock Code': 'STABAN',
                'Company Name': 'State Bank of India',
                'Quantity': 200,
                'Average Cost Price': 550.0,
                'Current Market Price': 820.0
            },
            {
                'Stock Code': 'LARTOU',
                'Company Name': 'Larsen & Toubro Ltd',
                'Quantity': 25,
                'Average Cost Price': 3100.0,
                'Current Market Price': 3650.0
            }
        ];

        // Format detection
        const detected = detectBrokerFormat(Object.keys(iciciRawRows[0]));
        expect(detected).toBe('icicidirect_portfolio');

        // Remap broker rows
        const remapped = remapBrokerRows(iciciRawRows, detected, 'Primary');
        expect(remapped.length).toBe(5);

        // Auto-resolve each row to official NSE symbols
        const resolved = remapped.map(r => guessStockFromRow(r));
        expect(resolved[0].symbol).toBe('INFY');
        expect(resolved[0].wasAutoResolved).toBe(true);

        expect(resolved[1].symbol).toBe('HDFCBANK');
        expect(resolved[1].wasAutoResolved).toBe(true);

        expect(resolved[2].symbol).toBe('RELIANCE');
        expect(resolved[2].wasAutoResolved).toBe(true);

        expect(resolved[3].symbol).toBe('SBIN');
        expect(resolved[3].wasAutoResolved).toBe(true);

        expect(resolved[4].symbol).toBe('LT');
        expect(resolved[4].wasAutoResolved).toBe(true);
    });

    test('Spreadsheet with wrong or missing ticker symbol correctly guesses stock from other values', async () => {
        const { guessStockFromRow } = await import('../stockTickerResolver');

        // Row with missing symbol but valid company name
        const row1 = {
            'Ticker Symbol': '',
            'Company Name': 'Tata Consultancy Services Limited',
            'Quantity': 30,
            'Avg Purchase Price': 3200
        };
        const res1 = guessStockFromRow(row1);
        expect(res1.symbol).toBe('TCS');
        expect(res1.wasAutoResolved).toBe(true);

        // Row with arbitrary/wrong symbol but valid ISIN
        const row2 = {
            'Ticker Symbol': 'WRONG_CODE_99',
            'Company Name': 'Unknown Equity Security',
            'ISIN': 'INE155A01022', // Tata Motors ISIN
            'Quantity': 100,
            'Avg Purchase Price': 850
        };
        const res2 = guessStockFromRow(row2);
        expect(res2.symbol).toBe('TATAMOTORS');
        expect(res2.wasAutoResolved).toBe(true);

        // Row with informal abbreviations like 'M&M' or 'Asian Paints'
        const row3 = {
            'Ticker Symbol': 'M&M',
            'Company Name': 'Mahindra & Mahindra Ltd',
            'Quantity': 50,
            'Avg Purchase Price': 1900
        };
        const res3 = guessStockFromRow(row3);
        expect(res3.symbol).toBe('M&M');

        const row4 = {
            'Ticker Symbol': 'ASIAN PAINTS',
            'Company Name': 'Asian Paints Limited',
            'Quantity': 20,
            'Avg Purchase Price': 2800
        };
        const res4 = guessStockFromRow(row4);
        expect(res4.symbol).toBe('ASIANPAINT'); // Official NSE symbol without 'S'
    });
});

