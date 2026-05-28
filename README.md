# BekMedia Platform — O'rnatish Qo'llanmasi

## Tizim talablari
- Node.js 18+
- VPS yoki Hosting (DigitalOcean, Hetzner, Beget.uz)

## O'rnatish

```bash
# 1. Papkaga kiring
cd bekmedia

# 2. Paketlarni o'rnating
npm install

# 3. .env faylini to'ldiring
BOT_TOKEN=8972409490:AAHM7p0_INWh6lkIuETK9Y1srvNs1swwt2s
ADMIN_CHAT_ID=7943361979

# 4. Ishga tushiring
npm start
```

## Ishga tushgandan keyin

| URL | Tavsif |
|-----|--------|
| http://localhost:3000 | Asosiy sayt |
| http://localhost:3000 | Login / Kabinet |
| Admin: telefon raqam + parol | Mijoz kabineti |
| Admin parol: bekmedia2024 | Admin panel |

## Lead yuborish (Facebook Webhook)

```bash
POST /api/lead
{
  "user_token": "ABC123",    # foydalanuvchi tokeni
  "full_name": "Sardor",
  "phone": "+998901234567",
  "phone2": "+998901234567",
  "region": "Toshkent",
  "comment": "Bugun ko'rmoqchi",
  "source": "Instagram"
}
```

## PM2 bilan server restart

```bash
npm install -g pm2
pm2 start server.js --name bekmedia
pm2 startup
pm2 save
```
