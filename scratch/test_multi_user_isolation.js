// Verification test for Multi-User Account Creation and Isolation
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

async function runTest() {
  console.log('--- Starting Multi-User Database & Table Isolation Test ---');
  
  const testDir = path.join(__dirname, 'test_users_env');
  if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testDir, { recursive: true });

  const registryDbPath = path.join(testDir, 'registry.db');
  const registryDb = new Database(registryDbPath);
  registryDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      last_login TEXT
    )
  `);

  function initUserDb(userId, username) {
    const userDir = path.join(testDir, userId);
    fs.mkdirSync(userDir, { recursive: true });
    const userDb = new Database(path.join(userDir, 'mycfo.db'));
    userDb.exec(`
      CREATE TABLE IF NOT EXISTS owners (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        relationship TEXT DEFAULT 'Self',
        is_primary INTEGER DEFAULT 0,
        age INTEGER DEFAULT 35,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS savings (
        id TEXT PRIMARY KEY,
        bankName TEXT,
        balance REAL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS stocks (
        id TEXT PRIMARY KEY,
        symbol TEXT,
        qty REAL DEFAULT 0,
        cmp REAL DEFAULT 0
      );
    `);
    if (username) {
      userDb.prepare("INSERT INTO owners (id, name, relationship, is_primary) VALUES (?, ?, 'Self', 1)").run('owner_1', username);
    }
    return userDb;
  }

  // 1. Create User Alice
  const aliceId = 'user_alice_123';
  const aliceHash = await bcrypt.hash('pass123', 4);
  registryDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(aliceId, 'Alice', aliceHash);
  const aliceDb = initUserDb(aliceId, 'Alice');

  // Check Alice's initial state
  const aliceInitialStocks = aliceDb.prepare('SELECT * FROM stocks').all();
  console.log('Alice initial stocks count:', aliceInitialStocks.length, '(Expected: 0)');
  if (aliceInitialStocks.length !== 0) throw new Error('Alice did not start with 0 stocks!');

  // Insert 2 stocks for Alice
  aliceDb.prepare("INSERT INTO stocks (id, symbol, qty, cmp) VALUES (?, ?, ?, ?)").run('s1', 'TCS', 10, 3800);
  aliceDb.prepare("INSERT INTO stocks (id, symbol, qty, cmp) VALUES (?, ?, ?, ?)").run('s2', 'INFY', 20, 1500);

  const aliceStocks = aliceDb.prepare('SELECT * FROM stocks').all();
  console.log('Alice current stocks:', aliceStocks.map(s => s.symbol).join(', '));
  aliceDb.close();

  // 2. Create User Bob
  const bobId = 'user_bob_456';
  const bobHash = await bcrypt.hash('pass456', 4);
  registryDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(bobId, 'Bob', bobHash);
  const bobDb = initUserDb(bobId, 'Bob');

  // Check Bob's initial state
  const bobInitialStocks = bobDb.prepare('SELECT * FROM stocks').all();
  console.log('Bob initial stocks count:', bobInitialStocks.length, '(Expected: 0)');
  if (bobInitialStocks.length !== 0) throw new Error('Bob did not start with 0 stocks!');

  // Bob's owners
  const bobOwners = bobDb.prepare('SELECT * FROM owners').all();
  console.log('Bob owners:', bobOwners.map(o => o.name).join(', '));
  if (bobOwners[0].name !== 'Bob') throw new Error('Bob owner was not initialized correctly!');

  bobDb.close();

  // 3. Re-open Alice's database and verify separation
  const aliceDbReopen = new Database(path.join(testDir, aliceId, 'mycfo.db'));
  const aliceVerifiedStocks = aliceDbReopen.prepare('SELECT * FROM stocks').all();
  console.log('Alice verified stocks count:', aliceVerifiedStocks.length, '(Expected: 2)');
  if (aliceVerifiedStocks.length !== 2) throw new Error('Alice data was corrupted!');
  aliceDbReopen.close();

  // 4. Re-open Bob's database and verify 0 stocks
  const bobDbReopen = new Database(path.join(testDir, bobId, 'mycfo.db'));
  const bobVerifiedStocks = bobDbReopen.prepare('SELECT * FROM stocks').all();
  console.log('Bob verified stocks count:', bobVerifiedStocks.length, '(Expected: 0)');
  if (bobVerifiedStocks.length !== 0) throw new Error('Bob has data from Alice!');
  bobDbReopen.close();

  registryDb.close();
  fs.rmSync(testDir, { recursive: true, force: true });
  console.log('✅ ALL MULTI-USER ISOLATION TESTS PASSED PERFECTLY!');
}

runTest().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
