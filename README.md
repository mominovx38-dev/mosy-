# MOS Yoshlar — Raqamli Hatlov 2027

Yoshlar bilan ishlash va 14-30 yoshli fuqarolar uchun raqamli anketa tizimi.

## Imkoniyatlar

- Administrator login/parol tizimi
- Foydalanuvchilar va rol boshqaruvi
- JSHSHIR/Pasport bo‘yicha takroriy anketa nazorati
- Viloyat, tuman/shahar, MFY va ko‘cha bo‘yicha filtrlar
- Anketa yaratish, tahrirlash (bir foydalanuvchi uchun 3 martagacha), o‘chirish
- Mahallaga yuborish va qabul qilish jarayoni
- Ta’lim/Ijtimoiy toifa kesimidagi diagrammalar
- PDF A4, CSV eksport
- Telegram va Gmail SMTP avtomatik yuborish

## Lokal ishga tushirish

```bash
npm install
npm start
```

Brauzer: `http://localhost:3000`

Birinchi administrator:


## VPS uchun

- Node.js 20 yoki undan yangi LTS versiyasini o‘rnating.
- Repozitoriyni klonlab, `npm ci --omit=dev` va `npm start` buyruqlarini ishga tushiring. Portni `PORT` orqali o‘zgartirish mumkin.
- Ilovani internetga to‘g‘ridan-to‘g‘ri HTTP orqali ochmang. HTTPS sertifikatli reverse proxy va xavfsizlik devoridan foydalaning. Telefonda Face ID uchun HTTPS kerak.
- Bo‘sh ma’lumotlar bazasida birinchi ro‘yxatdan o‘tgan foydalanuvchi bosh administrator bo‘ladi. Dastlabki hisobni yaratguncha xizmatni ommaga ochmang.
- `data/` jildini doimiy diskda saqlang va muntazam zaxiralang. Bu jildda anketalar, hisoblar, sessiyalar va integratsiya sirlari mavjud; uni GitHubga joylamang. Fayllar shifrlanmagan, VPS fayl ruxsatlarini va zaxiralarni himoyalang.
- JSON fayllari va xotiradagi sessiyalar sababli bitta server jarayonidan foydalaning; ko‘p jarayonli yoki ko‘p serverli ishga tushirish qo‘llab-quvvatlanmaydi.
- Ochiq VPSga joylashdan oldin `npm audit --omit=dev` natijalarini va autentifikatsiya xavfsizligini tekshiring. Hozirgi `xlsx` va `nodemailer` bog‘liqliklari yuqori xavfli ogohlantirishlarga ega.
