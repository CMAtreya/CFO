const { app } = require('electron');
const Database = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/better-sqlite3');
const path = require('path');

app.whenReady().then(() => {
  const dbPath = 'C:\\Users\\CHINMAYA M\\AppData\\Roaming\\mycfo\\users\\user_702f71307e32bc9620287fec\\mycfo.db';
  console.log('Inserting target stocks into:', dbPath);
  const db = new Database(dbPath);

  // Apply ALTER TABLE commands just in case
  try { db.prepare("ALTER TABLE stocks ADD COLUMN exchange TEXT DEFAULT 'NSE'").run(); } catch(e){}
  try { db.prepare("ALTER TABLE stocks ADD COLUMN purchaseDate TEXT").run(); } catch(e){}
  try { db.prepare("ALTER TABLE stocks ADD COLUMN category TEXT DEFAULT 'Large Cap'").run(); } catch(e){}

  // Clear existing stocks
  db.prepare('DELETE FROM stocks').run();

  const targetStocks = [
    {
      id: 'target_reliance',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'RELIANCE',
      companyName: 'Reliance Industries',
      isin: 'USRELIANCE',
      qty: 333,
      avgCost: 2200,
      cmp: 2850,
      exchange: 'NSE',
      purchaseDate: '2021-01-16',
      category: 'Large Cap'
    },
    {
      id: 'target_hdfc',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'HDFCBANK',
      companyName: 'HDFC Bank',
      isin: 'USHDFCBANK',
      qty: 102,
      avgCost: 1400,
      cmp: 1720,
      exchange: 'NSE',
      purchaseDate: '2021-03-21',
      category: 'Large Cap'
    },
    {
      id: 'target_infy',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'INFY',
      companyName: 'Infosys',
      isin: 'USINFYSYS',
      qty: 84,
      avgCost: 1350,
      cmp: 1890,
      exchange: 'NSE',
      purchaseDate: '2020-06-10',
      category: 'Large Cap'
    },
    {
      id: 'target_tcs',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'TCS',
      companyName: 'Tata Consultancy Services',
      isin: 'USTATACONS',
      qty: 31,
      avgCost: 3100,
      cmp: 4050,
      exchange: 'NSE',
      purchaseDate: '2021-02-06',
      category: 'Large Cap'
    },
    {
      id: 'target_wipro',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'WIPRO',
      companyName: 'Wipro',
      isin: 'USWIPROLTD',
      qty: 205,
      avgCost: 420,
      cmp: 540,
      exchange: 'NSE',
      purchaseDate: '2022-07-31',
      category: 'Large Cap'
    },
    {
      id: 'target_asianpaint',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'ASIANPAINT',
      companyName: 'Asian Paints',
      isin: 'USASIANPAINT',
      qty: 40,
      avgCost: 2800,
      cmp: 2950,
      exchange: 'NSE',
      purchaseDate: '2021-09-12',
      category: 'Large Cap'
    },
    {
      id: 'target_bajfinance',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'BAJFINANCE',
      companyName: 'Bajaj Finance',
      isin: 'USBAJFINANCE',
      qty: 20,
      avgCost: 5500,
      cmp: 7200,
      exchange: 'NSE',
      purchaseDate: '2020-10-19',
      category: 'Large Cap'
    },
    {
      id: 'target_itc',
      owner_id: 'mqwnoe1r854y7uep45',
      symbol: 'ITC',
      companyName: 'ITC',
      isin: 'USITCLIMITED',
      qty: 700,
      avgCost: 220,
      cmp: 440,
      exchange: 'NSE',
      purchaseDate: '2021-01-02',
      category: 'Large Cap'
    }
  ];

  const stmt = db.prepare(`
    INSERT INTO stocks (
      id, owner_id, symbol, companyName, isin, qty, avgCost, cmp, realizedPL,
      exchange, purchaseDate, category, stock_name, quantity, purchase_price, purchase_date, current_price, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  for (const stock of targetStocks) {
    stmt.run(
      stock.id,
      stock.owner_id,
      stock.symbol,
      stock.companyName,
      stock.isin,
      stock.qty,
      stock.avgCost,
      stock.cmp,
      stock.exchange,
      stock.purchaseDate,
      stock.category,
      stock.companyName, // stock_name
      stock.qty,         // quantity
      stock.avgCost,     // purchase_price
      stock.purchaseDate,// purchase_date
      stock.cmp          // current_price
    );
  }

  console.log('Inserted all 8 target stocks successfully.');
  app.quit();
});
