const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '../bekmedia.db'));

// Jadvallarni yaratish
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    business TEXT,
    email TEXT UNIQUE,
    password TEXT,
    token TEXT UNIQUE,
    plan TEXT DEFAULT 'trial',
    status TEXT DEFAULT 'active',
    
    -- Yetkazish sozlamalari
    dest_type TEXT DEFAULT 'telegram',  -- telegram | group | sheets
    dest_chat_id TEXT,                  -- Telegram shaxsiy chat_id
    dest_group_id TEXT,                 -- Telegram guruh chat_id
    dest_sheets_url TEXT,               -- Google Sheets webhook URL
    
    -- Statistika
    leads_count INTEGER DEFAULT 0,
    leads_month INTEGER DEFAULT 0,
    
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    
    -- Lead ma'lumotlari
    full_name TEXT,
    phone TEXT,
    phone2 TEXT,
    region TEXT,
    comment TEXT,
    source TEXT DEFAULT 'Facebook',
    
    -- Yetkazish
    dest_type TEXT,
    delivered INTEGER DEFAULT 0,
    delivered_at DATETIME,
    
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS admin (
    id INTEGER PRIMARY KEY,
    username TEXT DEFAULT 'admin',
    password TEXT DEFAULT 'bekmedia2024',
    chat_id TEXT DEFAULT '7943361979'
  );

  -- Default admin
  INSERT OR IGNORE INTO admin(id) VALUES(1);
`);

module.exports = db;
