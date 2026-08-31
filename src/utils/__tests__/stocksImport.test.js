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
});
