const Database = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/better-sqlite3');
const path = require('path');

const dbPath = 'C:\\Users\\CHINMAYA M\\AppData\\Roaming\\mycfo\\registry.db';
console.log('Querying registry at:', dbPath);
const db = new Database(dbPath);

const users = db.prepare('SELECT * FROM users').all();
console.log('Users:', users);
