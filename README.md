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

- Login: `admin`
- Parol: `.env` ichidagi `ADMIN_PASSWORD`, default `admin2027`

## Cloud deploy

1. GitHub repozitoriyiga push qiling.
2. Render/Railway’da loyiha repozitoriyasini tanlang.
3. Build command: `npm install`
4. Start command: `npm start`
5. Environment: `ADMIN_PASSWORD=<yangi kuchli parol>`

Ma’lumotlarni GitHubga joylamang. Cloud hostingda Persistent Disk yoqib `data/` papkasini saqlang.
