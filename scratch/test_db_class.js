// Unit test for Database class logic and legacy migration

const mockStorage = new Map();
global.localStorage = {
  getItem: (key) => mockStorage.get(key) || null,
  setItem: (key, val) => mockStorage.set(key, String(val)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear()
};

async function testDatabaseClass() {
  console.log('--- Testing DB Class Legacy Migration ---');

  // Seed legacy unpartitioned data from an "older version of the app"
  const legacyStocks = [
    { id: 's1', symbol: 'TCS', qty: 10, cmp: 3800 },
    { id: 's2', symbol: 'INFY', qty: 20, cmp: 1500 }
  ];
  const legacySavings = [
    { id: 'sav1', bankName: 'HDFC Bank', balance: 500000 }
  ];

  localStorage.setItem('mycfo_stocks', JSON.stringify(legacyStocks));
  localStorage.setItem('mycfo_savings', JSON.stringify(legacySavings));

  console.log('Seeded legacy unpartitioned storage: mycfo_stocks and mycfo_savings');

  const { DB } = await import('../src/utils/db.js');

  // User installs new app and logs in as "Vikram"
  await DB.loadAll('Vikram');

  console.log('Loaded all for user Vikram.');
  console.log('Vikram stocks:', DB.get('stocks'));
  console.log('Vikram savings:', DB.get('savings'));

  if (DB.get('stocks').length !== 2) throw new Error('Legacy stocks were not migrated!');
  if (DB.get('savings').length !== 1) throw new Error('Legacy savings were not migrated!');

  console.log('✅ ALL LEGACY DATA RESTORED SEAMLESSLY INTO NEW USER ACCOUNT!');
}

testDatabaseClass().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
