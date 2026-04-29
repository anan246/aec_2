const initSqlJs = require('sql.js');
const fs        = require('fs');
const path      = require('path');
const bcrypt    = require('bcryptjs');

const DB_PATH   = path.join(__dirname, 'mediremind.db');
const IS_VERCEL = process.env.VERCEL === '1';

let db;

async function initDB() {
  const SQL = await initSqlJs();

  if (!IS_VERCEL && fs.existsSync(DB_PATH)) {
    // Local: load from file
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    // Vercel / first run: start fresh in-memory
    db = new SQL.Database();
  }

  // Save helper — only writes to disk locally
  db.save = () => {
    if (!IS_VERCEL) {
      fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
    }
  };

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, firstName TEXT NOT NULL, lastName TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, age INTEGER,
      role TEXT DEFAULT 'Patient', phone TEXT, emergName TEXT, emergPhone TEXT,
      medCond TEXT, allergies TEXT, createdAt TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY, userId TEXT NOT NULL, name TEXT NOT NULL,
      dosage TEXT NOT NULL, type TEXT DEFAULT 'Tablet', times TEXT NOT NULL,
      frequency TEXT DEFAULT 'Daily', food TEXT DEFAULT 'Any time',
      startDate TEXT, endDate TEXT, stock INTEGER, refill INTEGER,
      doctor TEXT, notes TEXT, status TEXT DEFAULT 'active',
      createdAt TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS dose_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, userId TEXT NOT NULL,
      medicineId TEXT NOT NULL, scheduledTime TEXT NOT NULL,
      date TEXT NOT NULL, status TEXT NOT NULL,
      recordedAt TEXT DEFAULT (datetime('now')),
      UNIQUE(userId, medicineId, scheduledTime, date)
    );
    CREATE TABLE IF NOT EXISTS caregivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, userId TEXT NOT NULL,
      caregiverEmail TEXT NOT NULL, addedAt TEXT DEFAULT (datetime('now')),
      UNIQUE(userId, caregiverEmail)
    );
    CREATE TABLE IF NOT EXISTS notif_prefs (
      userId TEXT PRIMARY KEY, sound INTEGER DEFAULT 1,
      browser INTEGER DEFAULT 1, repeat INTEGER DEFAULT 1, repeatInterval INTEGER DEFAULT 5
    );
  `);
  db.save();

  // Seed demo user
  const existing = dbGet('SELECT id FROM users WHERE email = ?', ['demo@medi.com']);
  if (!existing) {
    const hash = bcrypt.hashSync('demo123', 10);
    dbRun(`INSERT INTO users (id,firstName,lastName,email,password,age,role,phone) VALUES (?,?,?,?,?,?,?,?)`,
      ['user_demo','Demo','User','demo@medi.com', hash, 45,'Patient','+1 555 000 0000']);
    db.save();
    console.log('✅ Demo user seeded: demo@medi.com / demo123');
  }

  return db;
}

// ── Query helpers ─────────────────────────────────────────────
function dbAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function dbGet(sql, params = []) {
  const rows = dbAll(sql, params);
  return rows[0] || null;
}

function dbRun(sql, params = []) {
  db.run(sql, params);
  db.save();
}

module.exports = { initDB, dbAll, dbGet, dbRun };
