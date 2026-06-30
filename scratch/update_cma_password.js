const { app } = require('electron');
const Database = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/better-sqlite3');
const bcrypt = require('c:/Users/CHINMAYA M/Downloads/MyCFO/node_modules/bcryptjs');

app.whenReady().then(async () => {
  const dbPath = 'C:\\Users\\CHINMAYA M\\AppData\\Roaming\\mycfo\\registry.db';
  console.log('Opening registry at:', dbPath);
  const db = new Database(dbPath);

  const hash = await bcrypt.hash('password123', 12);
  console.log('Generated hash for password123:', hash);

  const result = db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hash, 'CMA');
  console.log('Update result:', result);

  app.quit();
});
