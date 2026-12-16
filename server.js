const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const PEOPLE_FILE = path.join(DATA_DIR, 'people.json');
const FORMS_FILE = path.join(DATA_DIR, 'forms.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
const readJson = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

app.get('/api/stats', (req, res) => {
  const people = readJson(PEOPLE_FILE, []);
  const forms = readJson(FORMS_FILE, []);
  res.json({ people: people.length, forms: forms.length });
});

app.get('/api/people', (req, res) => {
  res.json(readJson(PEOPLE_FILE, []));
});

app.post('/api/import', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Fayl tanlanmagan' });
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    const people = [];
    for (const row of rows) {
      const get = (...keys) => {
        for (const key of keys) {
          const found = Object.keys(row).find(k => normalize(k) === normalize(key));
          if (found) return String(row[found] ?? '').trim();
        }
        return '';
      };
      people.push({
        fullName: get('F.I.Sh', 'FISH', 'Ism familiya sharif', 'Ф.И.О'),
        pinfl: get('JSHSHIR', 'PINFL', 'ЖШШИР'),
        passport: get('Passport', 'Pasport seriya', 'ID karta', 'Паспорт'),
        birthDate: get('Tugilgan sana', 'Tug‘ilgan sana', 'Дата рождения'),
        region: get('Hudud', 'Viloyat', 'Область'),
        district: get('Tuman', 'Tuman shahar', 'Район'),
        mahalla: get('MFY', 'Mahalla'),
        street: get('Kocha', 'Улица'),
        house: get('Uy'),
        apartment: get('Xona'),
        phone: get('Telefon', 'Telefon raqami'),
        gender: get('Jinsi', 'Пол')
      });
    }
    const existing = readJson(PEOPLE_FILE, []);
    const keySet = new Set(existing.map(p => normalize(p.pinfl || p.passport)).filter(Boolean));
    const imported = people.filter(p => {
      const key = normalize(p.pinfl || p.passport);
      if (!key) return true;
      if (keySet.has(key)) return false;
      keySet.add(key);
      existing.push(p);
      return true;
    });
    writeJson(PEOPLE_FILE, existing);
    res.json({ imported: imported.length, total: existing.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/forms', (req, res) => {
  const form = req.body;
  const people = readJson(PEOPLE_FILE, []);
  const forms = readJson(FORMS_FILE, []);
  const identity = normalize(form.pinfl || form.passport);
  const duplicate = forms.find(f => normalize(f.pinfl || f.passport) === identity && identity);
  if (duplicate) return res.status(409).json({ error: 'Bu shaxs allaqachon anketadan o‘tgan', formId: duplicate.id });

  const existingPerson = people.find(p => normalize(p.pinfl || p.passport) === identity && identity);
  if (!existingPerson && identity) {
    people.push({
      fullName: form.fullName,
      pinfl: form.pinfl,
      passport: form.passport,
      birthDate: form.birthDate,
      region: form.region,
      district: form.district,
      mahalla: form.mahalla,
      street: form.street,
      house: form.house,
      apartment: form.apartment,
      phone: form.phone,
      gender: form.gender
    });
    writeJson(PEOPLE_FILE, people);
  }

  const saved = { id: Date.now(), createdAt: new Date().toISOString(), ...form };
  forms.push(saved);
  writeJson(FORMS_FILE, forms);

  res.json({ ok: true, id: saved.id });
});

app.get('/api/forms', (req, res) => res.json(readJson(FORMS_FILE, [])));

app.get('/api/forms/:id/pdf', (req, res) => {
  const forms = readJson(FORMS_FILE, []);
  const form = forms.find(f => String(f.id) === req.params.id);
  if (!form) return res.status(404).send('Anketa topilmadi');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="anketa-${form.id}.pdf"`);
  const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });
  doc.pipe(res);

  doc.fontSize(16).text('“YOSHlar BALANSI”ni shakllantirish bo‘yicha ANKETA (14-30 yosh)', { align: 'center' });
  doc.moveDown(0.5).fontSize(9).text(`MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${form.id}`, { align: 'right' });
  doc.moveDown();

  const section = title => {
    doc.moveDown(0.35);
    doc.rect(36, doc.y, 523, 22).fill('#e9f0f7').fillColor('#111827');
    doc.text(title, 46, doc.y - 16, { width: 503, align: 'left' });
  };
  const line = (label, value) => {
    doc.moveDown(0.25).fontSize(9).fillColor('#111827').text(`${label}: ${value || '—'}`, { continued: false });
  };
  const check = value => value ? '☒' : '☐';

  section('I. UMUMIY MA’LUMOTLAR');
  line('F.I.Sh.', form.fullName); line('Jinsi', form.gender); line('Tug‘ilgan sana', form.birthDate);
  line('Pasport / ID karta', form.passport); line('JSHSHIR', form.pinfl); line('Telefon', form.phone);
  line('Hudud', form.region); line('Tuman (shahar)', form.district); line('MFY', form.mahalla);
  line('Ko‘cha / uy / xonadon', [form.street, form.house, form.apartment].filter(Boolean).join(' / '));
  line('Yashash holati', form.residenceStatus);

  section('II. BANDLIK HOLATI');
  line('Bandlik holati', form.employmentStatus);
  line('Ishlash istagi', form.workWish);
  line('Migratsiya', form.migrationStatus);
  line('Qaysi davlat', form.migrationCountry);

  section('III. TA’LIM MA’LUMOTI');
  line('Ta’lim holati', form.educationStatus); line('Ta’lim turi', form.educationType);
  line('Muassasa', form.educationInstitution); line('Mutaxassislik', form.speciality); line('Bosqich', form.course);
  line('2027-yil bitiruvchisi', form.graduate2027 ? 'Ha' : 'Yo‘q');

  section('IV. QIZIQISHLAR');
  line('Yo‘nalish', form.interests); line('Boshqa', form.interestOther);

  section('V. IJTIMOIY HOLATI');
  line('Ijtimoiy toifa', form.socialCategory);
  line('Nogironlik guruhi', form.disabilityGroup);

  section('VI. IJTIMOIY REESTRDAGI OILA FARZANDI');
  line('Reestrda', check(form.registryMember) + ' Ha / ' + check(!form.registryMember) + ' Yo‘q');
  line('Yordam turi', form.assistanceType); line('Mos toifa', form.socialCategoryRegister);

  doc.end();
});

app.get('/api/settings', (req, res) => res.json(readJson(SETTINGS_FILE, { telegramBotToken: '', telegramChatId: '' })));
app.post('/api/settings', (req, res) => {
  writeJson(SETTINGS_FILE, req.body);
  res.json({ ok: true });
});

app.post('/api/forms/:id/send', async (req, res) => {
  const settings = readJson(SETTINGS_FILE, {});
  if (!settings.telegramBotToken || !settings.telegramChatId) return res.status(400).json({ error: 'Telegram bot tokeni va chat ID sozlanmagan' });
  const forms = readJson(FORMS_FILE, []);
  const form = forms.find(f => String(f.id) === req.params.id);
  if (!form) return res.status(404).json({ error: 'Anketa topilmadi' });

  const text = `MOS YOSHlar agentligi — 2027 raqamli hatlov\n${form.fullName}\nJSHSHIR/PINFL: ${form.pinfl || '-'}\nTelefon: ${form.phone || '-'}`;
  const response = await fetch(`https://api.telegram.org/bot${settings.telegramBotToken}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: settings.telegramChatId, text })
  });
  if (!response.ok) return res.status(502).json({ error: 'Telegram xabari yuborilmadi' });
  res.json({ ok: true });
});

function createPdfBuffer(form) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).text('“YOSHlar BALANSI”ni shakllantirish bo‘yicha ANKETA (14-30 yosh)', { align: 'center' });
    doc.moveDown(0.5).fontSize(9).text(`MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${form.id}`, { align: 'right' });
    const section = title => { doc.moveDown(0.35); doc.rect(36, doc.y, 523, 22).fill('#e9f0f7').fillColor('#111827'); doc.text(title, 46, doc.y - 16, { width: 503 }); };
    const line = (label, value) => doc.moveDown(0.25).fontSize(9).fillColor('#111827').text(`${label}: ${value || '—'}`);

    section('I. UMUMIY MA’LUMOTLAR');
    line('F.I.Sh.', form.fullName); line('Jinsi', form.gender); line('Tug‘ilgan sana', form.birthDate);
    line('Pasport / ID karta', form.passport); line('JSHSHIR', form.pinfl); line('Telefon', form.phone);
    line('Hudud', form.region); line('Tuman (shahar)', form.district); line('MFY', form.mahalla);
    line('Ko‘cha / uy / xonadon', [form.street, form.house, form.apartment].filter(Boolean).join(' / '));
    section('II. BANDLIK HOLATI'); line('Bandlik holati', form.employmentStatus); line('Ishlash istagi', form.workWish);
    section('III. TA’LIM MA’LUMOTI'); line('Ta’lim holati', form.educationStatus); line('Ta’lim turi', form.educationType);
    section('IV. QIZIQISHLAR'); line('Yo‘nalish', form.interests); line('Boshqa', form.interestOther);
    section('V. IJTIMOIY HOLATI'); line('Ijtimoiy toifa', form.socialCategory);
    section('VI. IJTIMOIY REESTR'); line('Reestrda', form.registryMember ? 'Ha' : 'Yo‘q'); line('Yordam turi', form.assistanceType); line('Mos toifa', form.socialCategoryRegister);
    doc.end();
  });
}

app.post('/api/forms/:id/send-all', async (req, res) => {
  const settings = readJson(SETTINGS_FILE, {});
  const forms = readJson(FORMS_FILE, []);
  const form = forms.find(f => String(f.id) === req.params.id);
  if (!form) return res.status(404).json({ error: 'Anketa topilmadi' });

  const pdf = await createPdfBuffer(form);
  const sent = [];
  const errors = [];

  if (settings.gmailUser && settings.gmailPassword && settings.gmailTo) {
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com', port: 465, secure: true,
        auth: { user: settings.gmailUser, pass: settings.gmailPassword }
      });
      await transporter.sendMail({
        from: `MOS Yoshlar 2027 <${settings.gmailUser}>`,
        to: settings.gmailTo,
        subject: `Raqamli hatlov: ${form.fullName} — ${form.pinfl || form.passport || form.id}`,
        text: `F.I.Sh.: ${form.fullName}\nJSHSHIR: ${form.pinfl || '-'}\nTelefon: ${form.phone || '-'}`,
        attachments: [{ filename: `anketa-${form.fullName}-${form.id}.pdf`, content: pdf, contentType: 'application/pdf' }]
      });
      sent.push('Gmail');
    } catch (error) { errors.push(`Gmail: ${error.message}`); }
  }

  if (settings.telegramBotToken && settings.telegramChatId) {
    try {
      const text = `MOS YOSHlar agentligi — 2027 raqamli hatlov\n${form.fullName}\nJSHSHIR/PINFL: ${form.pinfl || '-'}\nTelefon: ${form.phone || '-'}`;
      const response = await fetch(`https://api.telegram.org/bot${settings.telegramBotToken}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: settings.telegramChatId, text })
      });
      if (!response.ok) throw new Error('Telegram javobi muvaffaqiyatsiz');
      sent.push('Telegram');
    } catch (error) { errors.push(`Telegram: ${error.message}`); }
  }

  if (!settings.gmailUser && !settings.telegramBotToken) {
    return res.json({ ok: true, sent: [], warning: 'Avtomatik yuborish sozlanmagan. PDF kompyuterga saqlandi.' });
  }
  res.json({ ok: sent.length > 0, sent, errors });
});

app.listen(PORT, () => console.log(`MOS Yoshlar 2027 ishga tushdi: http://localhost:${PORT}`));
