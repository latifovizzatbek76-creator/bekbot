require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ══════════════════════════════════════
// TELEGRAM BOT SETUP
// ══════════════════════════════════════
const BOT_TOKEN = process.env.BOT_TOKEN || '8972409490:AAHM7p0_INWh6lkIuETK9Y1srvNs1swwt2s';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '7943361979';

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// /start komandasi — foydalanuvchi botga ulanadi
bot.onText(/\/start(.*)/, (msg, match) => {
  const chatId = msg.chat.id;
  const param = match[1].trim();

  if (param) {
    // Token bilan keldi — kabinetni ulaydi
    const user = db.prepare('SELECT * FROM users WHERE token = ?').get(param);
    if (user) {
      db.prepare('UPDATE users SET dest_chat_id = ? WHERE token = ?').run(String(chatId), param);
      bot.sendMessage(chatId,
        `✅ *BekMedia — Ulandi!*\n\n` +
        `Salom, *${user.name}*! 👋\n\n` +
        `Sizning kabinetingiz Telegram bilan muvaffaqiyatli ulandi.\n\n` +
        `Endi barcha yangi lidlar shu yerga keladi! 🔥`,
        { parse_mode: 'Markdown' }
      );
      // Adminga ham xabar
      bot.sendMessage(ADMIN_CHAT_ID, `🔗 Yangi ulash: *${user.name}* (${user.business}) Telegram botini uladi.`, { parse_mode: 'Markdown' });
      return;
    }
  }

  // Oddiy /start
  bot.sendMessage(chatId,
    `🚀 *BekMedia Leads Botiga Xush Kelibsiz!*\n\n` +
    `Men sizga Facebook/Instagram reklamalaridan kelgan lidlarni real vaqtda yetkazib beraman.\n\n` +
    `📱 *Ulash uchun:*\n` +
    `Kabinetingizga kiring va "Botni ulash" tugmasini bosing.\n\n` +
    `🌐 *Ro'yxatdan o'tish:*\n` +
    `bekmedia.uz/register`,
    { parse_mode: 'Markdown' }
  );
});

// ══════════════════════════════════════
// LEAD YETKAZISH FUNKSIYASI
// ══════════════════════════════════════
async function deliverLead(lead, user) {
  const now = new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' });
  const sourceIcon = lead.source === 'Instagram' ? '📸' : '📘';

  // Xabar formati — huddi yuboraman.uz kabi
  const msg =
    `🧾 *Nomi:* Yangi заявка\n` +
    `📝 *Ma'lumotlar:*\n` +
    (lead.region    ? `   1. Sizning yashash hududingiz?: ${lead.region}\n` : '') +
    (lead.full_name ? `   2. Ismingizni kiriting: ${lead.full_name}\n` : '') +
    (lead.phone     ? `   3. Telefon raqamingizni qoldiring: ${lead.phone}\n` : '') +
    (lead.comment   ? `   4. Izoh: ${lead.comment}\n` : '') +
    (lead.phone2    ? `   5. Telefon raqamingizni qoldiring 2: ${lead.phone2}\n` : '') +
    `${sourceIcon} *Manba:* ${lead.source}\n` +
    `🗓️ *Sana:* ${now}`;

  let delivered = false;

  try {
    if (user.dest_type === 'telegram' && user.dest_chat_id) {
      // Shaxsiy Telegram
      await bot.sendMessage(user.dest_chat_id, msg, { parse_mode: 'Markdown' });
      await bot.sendMessage(user.dest_chat_id, '✅ *Telegram uchun tayyor*', { parse_mode: 'Markdown' });
      delivered = true;

    } else if (user.dest_type === 'group' && user.dest_group_id) {
      // Telegram guruh
      await bot.sendMessage(user.dest_group_id, msg, { parse_mode: 'Markdown' });
      await bot.sendMessage(user.dest_group_id, '✅ *Telegram uchun tayyor*', { parse_mode: 'Markdown' });
      delivered = true;

    } else if (user.dest_type === 'sheets' && user.dest_sheets_url) {
      // Google Sheets (Apps Script Webhook)
      await axios.post(user.dest_sheets_url, {
        timestamp: now,
        name: lead.full_name,
        phone: lead.phone,
        phone2: lead.phone2,
        region: lead.region,
        comment: lead.comment,
        source: lead.source
      });
      delivered = true;
    }
  } catch (e) {
    console.error('Yetkazish xatosi:', e.message);
  }

  // Bazaga yozish
  db.prepare(`
    UPDATE leads SET delivered=?, delivered_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(delivered ? 1 : 0, lead.id);

  // Statistika yangilash
  db.prepare('UPDATE users SET leads_count=leads_count+1, leads_month=leads_month+1 WHERE id=?').run(user.id);

  return delivered;
}

// ══════════════════════════════════════
// API ROUTES
// ══════════════════════════════════════

// --- AUTH ---
app.post('/api/register', async (req, res) => {
  const { name, phone, business, email, password } = req.body;
  if (!name || !phone) return res.json({ ok: false, error: 'Ism va telefon kerak' });

  const token = uuidv4().replace(/-/g, '').slice(0, 16);

  try {
    const hashed = password ? await bcrypt.hash(password, 10) : null;
    const stmt = db.prepare(`
      INSERT INTO users (name, phone, business, email, password, token)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(name, phone, business || '', email || '', hashed, token);

    // Adminga xabar
    bot.sendMessage(ADMIN_CHAT_ID,
      `🔥 *Yangi ro'yxatdan o'tish!*\n\n` +
      `👤 Ism: ${name}\n📞 Tel: ${phone}\n💼 Biznes: ${business || '-'}`,
      { parse_mode: 'Markdown' }
    ).catch(() => {});

    res.json({ ok: true, token, userId: result.lastInsertRowid });
  } catch (e) {
    res.json({ ok: false, error: 'Bu email allaqachon mavjud' });
  }
});

app.post('/api/login', async (req, res) => {
  const { phone, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE phone=?').get(phone);
  if (!user) return res.json({ ok: false, error: 'Foydalanuvchi topilmadi' });

  if (user.password) {
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.json({ ok: false, error: 'Noto\'g\'ri parol' });
  }

  const jwtToken = jwt.sign({ userId: user.id }, 'bekmedia_secret', { expiresIn: '30d' });
  res.json({ ok: true, token: jwtToken, user: sanitize(user) });
});

// --- USER CABINET ---
const auth = (req, res, next) => {
  const t = req.headers.authorization?.split(' ')[1];
  if (!t) return res.json({ ok: false, error: 'Token kerak' });
  try {
    req.user = jwt.verify(t, 'bekmedia_secret');
    next();
  } catch { res.json({ ok: false, error: 'Token yaroqsiz' }); }
};

app.get('/api/me', auth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.userId);
  if (!user) return res.json({ ok: false });
  res.json({ ok: true, user: sanitize(user) });
});

// Yetkazish sozlamasini o'zgartirish
app.post('/api/settings/dest', auth, (req, res) => {
  const { dest_type, dest_chat_id, dest_group_id, dest_sheets_url } = req.body;
  db.prepare(`
    UPDATE users SET dest_type=?, dest_chat_id=?, dest_group_id=?, dest_sheets_url=? WHERE id=?
  `).run(dest_type, dest_chat_id || null, dest_group_id || null, dest_sheets_url || null, req.user.userId);
  res.json({ ok: true });
});

// Bot ulash linki
app.get('/api/bot-link', auth, (req, res) => {
  const user = db.prepare('SELECT token FROM users WHERE id=?').get(req.user.userId);
  const link = `https://t.me/bekmediauzbot?start=${user.token}`;
  res.json({ ok: true, link });
});

// Mijozning lidlari
app.get('/api/leads', auth, (req, res) => {
  const leads = db.prepare('SELECT * FROM leads WHERE user_id=? ORDER BY created_at DESC LIMIT 50').all(req.user.userId);
  res.json({ ok: true, leads });
});

// ══════════════════════════════════════
// LEAD QABUL QILISH (Facebook Webhook / Manual)
// ══════════════════════════════════════
app.post('/api/lead', async (req, res) => {
  const { user_token, full_name, phone, phone2, region, comment, source } = req.body;

  // user_token orqali topamiz
  const user = db.prepare('SELECT * FROM users WHERE token=?').get(user_token);
  if (!user) return res.json({ ok: false, error: 'Token topilmadi' });

  // Saqlash
  const result = db.prepare(`
    INSERT INTO leads (user_id, full_name, phone, phone2, region, comment, source, dest_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, full_name || '', phone || '', phone2 || '', region || '', comment || '', source || 'Facebook', user.dest_type);

  const lead = db.prepare('SELECT * FROM leads WHERE id=?').get(result.lastInsertRowid);

  // Yetkazish
  const delivered = await deliverLead(lead, user);

  res.json({ ok: true, delivered, leadId: result.lastInsertRowid });
});

// ══════════════════════════════════════
// ADMIN API
// ══════════════════════════════════════
const adminAuth = (req, res, next) => {
  const t = req.headers.authorization?.split(' ')[1];
  if (t === 'admin_' + ADMIN_CHAT_ID) return next();
  res.json({ ok: false, error: 'Admin emas' });
};

app.get('/api/admin/users', adminAuth, (req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
  res.json({ ok: true, users: users.map(sanitize) });
});

app.get('/api/admin/leads', adminAuth, (req, res) => {
  const leads = db.prepare(`
    SELECT l.*, u.name as user_name, u.business
    FROM leads l LEFT JOIN users u ON l.user_id = u.id
    ORDER BY l.created_at DESC LIMIT 200
  `).all();
  res.json({ ok: true, leads });
});

app.get('/api/admin/stats', adminAuth, (req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const totalLeads = db.prepare('SELECT COUNT(*) as c FROM leads').get().c;
  const todayLeads = db.prepare("SELECT COUNT(*) as c FROM leads WHERE DATE(created_at)=DATE('now')").get().c;
  const delivered = db.prepare('SELECT COUNT(*) as c FROM leads WHERE delivered=1').get().c;
  res.json({ ok: true, totalUsers, totalLeads, todayLeads, delivered });
});

// Barcha foydalanuvchilarga xabar
app.post('/api/admin/broadcast', adminAuth, async (req, res) => {
  const { message } = req.body;
  const users = db.prepare("SELECT dest_chat_id FROM users WHERE dest_chat_id IS NOT NULL AND status='active'").all();
  let sent = 0;
  for (const u of users) {
    try {
      await bot.sendMessage(u.dest_chat_id, message, { parse_mode: 'Markdown' });
      sent++;
    } catch (e) {}
  }
  res.json({ ok: true, sent });
});

// ══════════════════════════════════════
// SPA ROUTING
// ══════════════════════════════════════
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function sanitize(user) {
  const { password, ...safe } = user;
  return safe;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ BekMedia Platform: http://localhost:${PORT}`));
