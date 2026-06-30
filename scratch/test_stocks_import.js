const XLSX = require('xlsx');
const path = require('path');

const filePath = 'c:/Users/CHINMAYA M/Downloads/MyCFO/Sample stocks page.xlsx';
const workbook = XLSX.readFile(filePath);
const sheetName = workbook.SheetNames[0];
const worksheet = workbook.Sheets[sheetName];
const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

const headers = json[0].map(h => String(h || '').trim().toLowerCase());
const getColIdx = (queries, fallback) => {
    const idx = headers.findIndex(h => queries.some(q => h.includes(q)));
    return idx !== -1 ? idx : fallback
};
const colMap = {
    symbol: getColIdx(["ticker symbol", "ticker", "symbol"], 2),
    companyName: getColIdx(["company name", "company", "name"], 4),
    exchange: getColIdx(["exchange"], 3),
    qty: getColIdx(["quantity", "qty", "units"], 5),
    avgCost: getColIdx(["avg purchase price", "purchase price", "average cost", "avg cost", "cost"], 6),
    cmp: getColIdx(["current market price", "cmp", "current price"], 7),
    purchaseDate: getColIdx(["date of purchase", "purchase date", "date"], 8),
    category: getColIdx(["portfolio category", "category", "sector"], 9),
    owner_id: getColIdx(["account owner", "owner"], 1)
};

const mockOwners = [{ id: 'user_702f71307e32bc9620287fec', name: 'CM' }];

const findOwnerId = (raw) => {
    if (!raw) return mockOwners[0].id;
    const cleanRaw = String(raw).trim().toLowerCase();
    const found = mockOwners.find(o => {
        const name = o.name.toLowerCase();
        const initials = name.split(/\s+/).map(w => w[0]).join("");
        return name.includes(cleanRaw) || initials === cleanRaw || cleanRaw === o.id.toLowerCase();
    });
    return found ? found.id : mockOwners[0].id;
};

const parseExcelDate = (val) => {
    if (!val) return '2026-06-28';
    const num = Number(val);
    if (!isNaN(num) && num > 25569) {
        const dateObj = new Date((num - 25569) * 86400 * 1000);
        const tzOffset = dateObj.getTimezoneOffset() * 60 * 1000;
        const localDate = new Date(dateObj.getTime() + tzOffset);
        const year = localDate.getFullYear();
        const month = String(localDate.getMonth() + 1).padStart(2, '0');
        const day = String(localDate.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`
    }
    const str = String(val).trim();
    const parsed = Date.parse(str);
    if (!isNaN(parsed)) {
        const d = new Date(parsed);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`
    }
    return str || '2026-06-28';
};

const importedItems = [];
for (let idx = 1; idx < json.length; idx++) {
    const row = json[idx];
    if (!row || row.length === 0) continue;
    const getVal = (field) => {
        const colIdx = colMap[field];
        return row[colIdx] !== undefined ? row[colIdx] : ''
    };
    const symbol = String(getVal('symbol')).trim();
    if (!symbol) continue;
    importedItems.push({
        id: `imported-${idx}`,
        symbol: symbol,
        companyName: String(getVal('companyName')).trim() || symbol,
        isin: `US-MOCK-${idx}`,
        qty: Number(String(getVal('qty')).replace(/[^0-9.]/g, '')) || 0,
        avgCost: Number(String(getVal('avgCost')).replace(/[^0-9.]/g, '')) || 0,
        cmp: Number(String(getVal('cmp')).replace(/[^0-9.]/g, '')) || 0,
        exchange: String(getVal('exchange')).trim() || "NSE",
        purchaseDate: parseExcelDate(getVal('purchaseDate')),
        category: String(getVal('category')).trim() || "Large Cap",
        owner_id: findOwnerId(getVal('owner_id'))
    });
}

console.log('Imported items from Excel:', importedItems.length);

// Initial state containing existing positions before import:
const existingStocks = [
  {"id": "stock-1", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "RELIANCE", "companyName": "Reliance Industries Limited", "isin": "INE002A01018", "qty": 283, "avgCost": 2200, "cmp": 2850, "exchange": "NSE", "purchaseDate": "2023-01-15", "category": "Large Cap"},
  {"id": "stock-2", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "HDFCBANK", "companyName": "HDFC Bank Limited", "isin": "INE040A01034", "qty": 2, "avgCost": 1400, "cmp": 1720, "exchange": "NSE", "purchaseDate": "2022-06-20", "category": "Large Cap"},
  {"id": "stock-3", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "INFY", "companyName": "Infosys Limited", "isin": "INE009A01021", "qty": 9, "avgCost": 1350, "cmp": 1890, "exchange": "NSE", "purchaseDate": "2023-03-10", "category": "Large Cap"},
  {"id": "stock-4", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "TCS", "companyName": "Tata Consultancy Services Limited", "isin": "INE467B01029", "qty": 1, "avgCost": 3100, "cmp": 4050, "exchange": "NSE", "purchaseDate": "2021-11-05", "category": "Large Cap"},
  {"id": "stock-5", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "WIPRO", "companyName": "Wipro Limited", "isin": "INE075A01022", "qty": 5, "avgCost": 420, "cmp": 540, "exchange": "NSE", "purchaseDate": "2022-09-12", "category": "Large Cap"},
  {"id": "stock-6", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "ASIANPAINT", "companyName": "Asian Paints Limited", "isin": "INE021A01026", "qty": 0, "avgCost": 2800, "cmp": 2950, "exchange": "NSE", "purchaseDate": "2023-05-18", "category": "Large Cap"},
  {"id": "stock-7", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "BAJFINANCE", "companyName": "Bajaj Finance Limited", "isin": "INE296A01024", "qty": 0, "avgCost": 5500, "cmp": 7200, "exchange": "NSE", "purchaseDate": "2022-02-28", "category": "Large Cap"},
  {"id": "stock-8", "owner_id": "user_702f71307e32bc9620287fec", "symbol": "ITC", "companyName": "ITC Limited", "isin": "INE154A01025", "qty": 200, "avgCost": 220, "cmp": 440, "exchange": "NSE", "purchaseDate": "2020-08-14", "category": "Large Cap"}
];

const updated = [...existingStocks];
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

console.log('Merged output:');
updated.forEach(s => {
    console.log(`${s.symbol}: Qty=${s.qty}, AvgCost=${s.avgCost}, CMP=${s.cmp}, Date=${s.purchaseDate}`);
});
