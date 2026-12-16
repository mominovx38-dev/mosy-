const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PEOPLE_FILE = path.join(DATA_DIR, 'people.json');
const FORMS_FILE = path.join(DATA_DIR, 'forms.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const REFERRALS_FILE = path.join(DATA_DIR, 'referrals.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

const readJson = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
const sessions = new Map();

const hashPassword = password => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `${salt}:${hash}`;
};
const verifyPassword = (password, stored) => {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(test, 'hex'));
};

if (!fs.existsSync(USERS_FILE)) {
  writeJson(USERS_FILE, [{ id: 1, login: 'admin', password: hashPassword(process.env.ADMIN_PASSWORD || 'admin2027'), role: 'superadmin', name: 'Bosh administrator', active: true, editLimit: 999 }]);
}

app.use(express.json({ limit: '10mb' }));
app.use('/assets', express.static(path.join(__dirname, 'public')));
app.use('/public', express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '') || req.query.token;
  const user = token && sessions.get(token);
  if (!user) return res.status(401).json({ error: 'Tizimga kirish talab qilinadi' });
  req.user = user;
  next();
}
function admin(req, res, next) {
  if (!req.user || !['superadmin', 'admin'].includes(req.user.role)) return res.status(403).json({ error: 'Bu amal uchun administrator huquqi kerak' });
  next();
}

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.post('/api/login', (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const users = readJson(USERS_FILE, []);
  const user = users.find(item => item.login.toLowerCase() === login && item.active);
  if (!user || !verifyPassword(password, user.password)) return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { id: user.id, login: user.login, role: user.role, name: user.name, editLimit: user.editLimit ?? 3 });
  res.json({ token, user: sessions.get(token) });
});
app.post('/api/logout', auth, (req, res) => { for (const [token, user] of sessions) if (user.id === req.user.id) sessions.delete(token); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json(req.user));

app.get('/api/users', auth, admin, (req, res) => res.json(readJson(USERS_FILE, []).map(({ password, ...u }) => u)));
app.post('/api/users', auth, admin, (req, res) => {
  const users = readJson(USERS_FILE, []);
  if (users.some(u => u.login.toLowerCase() === String(req.body.login || '').trim().toLowerCase())) return res.status(409).json({ error: 'Bunday login mavjud' });
  const user = { id: Date.now(), login: String(req.body.login || '').trim(), password: hashPassword(String(req.body.password || '')), role: req.body.role || 'operator', name: String(req.body.name || '').trim(), active: req.body.active !== false, editLimit: Number(req.body.editLimit ?? 3), mahalla: req.body.mahalla || '' };
  users.push(user); writeJson(USERS_FILE, users); const { password, ...safe } = user; res.json(safe);
});
app.put('/api/users/:id', auth, admin, (req, res) => {
  const users = readJson(USERS_FILE, []); const index = users.findIndex(u => String(u.id) === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
  if (req.body.password) users[index].password = hashPassword(req.body.password);
  for (const key of ['name', 'role', 'active', 'editLimit', 'mahalla']) if (req.body[key] !== undefined) users[index][key] = req.body[key];
  writeJson(USERS_FILE, users); const { password, ...safe } = users[index]; res.json(safe);
});
app.delete('/api/users/:id', auth, admin, (req, res) => {
  if (req.params.id === '1') return res.status(400).json({ error: 'Bosh administratorni o‘chirish mumkin emas' });
  const users = readJson(USERS_FILE, []).filter(u => String(u.id) !== req.params.id); writeJson(USERS_FILE, users); res.json({ ok: true });
});

app.get('/api/settings', auth, (req, res) => res.json(readJson(SETTINGS_FILE, { streets: [], criteria: {}, telegramBotToken: '', telegramChatId: '', gmailUser: '', gmailPassword: '', gmailTo: '' })));
app.post('/api/settings', auth, admin, (req, res) => { writeJson(SETTINGS_FILE, req.body); res.json({ ok: true }); });

app.get('/api/people', auth, (req, res) => res.json(readJson(PEOPLE_FILE, [])));
app.post('/api/import', auth, admin, upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Fayl tanlanmagan' });
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' });
    const get = (row, keys) => { for (const key of keys) { const found = Object.keys(row).find(k => normalize(k) === normalize(key)); if (found) return String(row[found] ?? '').trim(); } return ''; };
    const existing = readJson(PEOPLE_FILE, []); const keySet = new Set(existing.map(p => normalize(p.pinfl || p.passport)).filter(Boolean));
    let imported = 0;
    for (const row of rows) {
      const person = { fullName:get(row,['F.I.Sh','FISH','Ф.И.О']), pinfl:get(row,['JSHSHIR','PINFL','ЖШШИР']), passport:get(row,['Passport','Pasport','ID karta','Паспорт']), birthDate:get(row,['Tugilgan sana','Дата рождения']), region:get(row,['Hudud','Viloyat']), district:get(row,['Tuman','Tuman shahar','Район']), mahalla:get(row,['MFY','Mahalla']), street:get(row,['Kocha','Улица']), house:get(row,['Uy']), apartment:get(row,['Xona']), phone:get(row,['Telefon','Telefon raqami']), gender:get(row,['Jinsi','Пол']) };
      const key = normalize(person.pinfl || person.passport); if (!key || !keySet.has(key)) { if (key) keySet.add(key); existing.push(person); imported++; }
    }
    writeJson(PEOPLE_FILE, existing); res.json({ imported, total: existing.length });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/forms', auth, (req, res) => res.json(readJson(FORMS_FILE, [])));
app.get('/api/stats', auth, (req, res) => {
  const forms = readJson(FORMS_FILE, []); const people = readJson(PEOPLE_FILE, []);
  res.json({ people: people.length, forms: forms.length });
});

app.post('/api/forms', auth, (req, res) => {
  const forms = readJson(FORMS_FILE, []); const identity = normalize(req.body.pinfl || req.body.passport);
  const duplicate = forms.find(f => normalize(f.pinfl || f.passport) === identity && identity);
  if (duplicate) return res.status(409).json({ error: 'Bu shaxs allaqachon anketadan o‘tgan', formId: duplicate.id });
  const saved = { id: Date.now(), createdAt: new Date().toISOString(), editCount: 0, createdBy: req.user.login, status: 'Qabul qilinmagan', ...req.body };
  forms.push(saved); writeJson(FORMS_FILE, forms);
  res.json(saved);
});

app.put('/api/forms/:id', auth, (req, res) => {
  const forms = readJson(FORMS_FILE, []); const index = forms.findIndex(f => String(f.id) === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Anketa topilmadi' });
  const limit = req.user.role === 'superadmin' ? 999 : req.user.editLimit ?? 3;
  if (forms[index].editCount >= limit) return res.status(403).json({ error: `Bu anketani tahrirlash limiti tugadi (${limit} marta)` });
  forms[index] = { ...forms[index], ...req.body, editCount: (forms[index].editCount || 0) + 1, updatedAt: new Date().toISOString(), updatedBy: req.user.login }; writeJson(FORMS_FILE, forms); res.json(forms[index]);
});
app.delete('/api/forms/:id', auth, (req, res) => {
  if (!['superadmin','admin'].includes(req.user.role)) return res.status(403).json({ error: 'Faqat administrator o‘chira oladi' });
  const forms = readJson(FORMS_FILE, []).filter(f => String(f.id) !== req.params.id); writeJson(FORMS_FILE, forms); res.json({ ok: true });
});

app.post('/api/referrals/:id/send', auth, (req, res) => {
  const forms = readJson(FORMS_FILE, []); const form = forms.find(f => String(f.id) === req.params.id); if (!form) return res.status(404).json({ error: 'Anketa topilmadi' });
  const referrals = readJson(REFERRALS_FILE, []);
  const referral = { id: Date.now(), formId: form.id, mahalla: req.body.mahalla || form.mahalla, note: req.body.note || '', sentBy: req.user.login, status: 'Yuborildi', createdAt: new Date().toISOString() };
  referrals.push(referral); writeJson(REFERRALS_FILE, referrals); form.status = 'Mahallaga yuborildi'; writeJson(FORMS_FILE, forms); res.json(referral);
});
app.get('/api/referrals', auth, (req, res) => res.json(readJson(REFERRALS_FILE, [])));
app.put('/api/referrals/:id/accept', auth, (req, res) => { const referrals = readJson(REFERRALS_FILE, []); const r = referrals.find(x => String(x.id) === req.params.id); if (!r) return res.status(404).json({ error: 'Yuborish topilmadi' }); r.status = 'Qabul qilindi'; r.acceptedBy = req.user.login; r.acceptedAt = new Date().toISOString(); writeJson(REFERRALS_FILE, referrals); res.json(r); });

function createPdfBuffer(form) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, font: undefined }); const chunks=[];
    doc.on('data', c=>chunks.push(c)); doc.on('end',()=>resolve(Buffer.concat(chunks))); doc.on('error',reject);
    doc.fontSize(15).text('“YOSHlar BALANSI”ni shakllantirish bo‘yicha ANKETA (14-30 yosh)', {align:'center'});
    doc.moveDown(0.25).fontSize(9).text(`MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${form.id}`, {align:'right'});
    const section=t=>{doc.moveDown(0.25);doc.rect(36,doc.y,523,20).fill('#dfeaf4').fillColor('#111827');doc.text(t,46,doc.y-15,{width:503})};
    const line=(a,b)=>doc.moveDown(0.16).fontSize(8).text(`${a}: ${b || '—'}`);
    section('I. UMUMIY MA’LUMOTLAR'); line('F.I.Sh.',form.fullName);line('Jinsi',form.gender);line('Tug‘ilgan sana',form.birthDate);line('Pasport / ID-karta',form.passport);line('JSHSHIR',form.pinfl);line('Telefon',form.phone);line('Hudud',form.region);line('Tuman / shahar',form.district);line('MFY',form.mahalla);line('Ko‘cha / uy / xonadon',[form.street,form.house,form.apartment].filter(Boolean).join(' / '));line('Ro‘yxat holati',form.residenceStatus);
    section('II. BANDLIK HOLATI');line('Holat',form.employmentStatus);line('Ishlash istagi',form.workWish);line('Migratsiya',form.migrationStatus);line('Qaysi davlat',form.migrationCountry);
    section('III. TA’LIM MA’LUMOTI');line('Holat',form.educationStatus);line('Turi',form.educationType);line('Muassasa',form.educationInstitution);line('Mutaxassislik',form.speciality);line('Bosqich',form.course);
    section('IV. QIZIQISHLAR');line('Yo‘nalish',form.interests);line('Boshqa',form.interestOther);
    section('V. IJTIMOIY HOLATI');line('Ijtimoiy toifa',form.socialCategory);line('Nogironlik guruhi',form.disabilityGroup);
    section('VI. IJTIMOIY REESTR');line('Reestrda',form.registryMember?'Ha':'Yo‘q');line('Yordam turi',form.assistanceType);line('Mos toifa',form.socialCategoryRegister);
    doc.end();
  });
}

app.get('/api/forms/:id/pdf', auth, async (req,res)=>{ const form=readJson(FORMS_FILE,[]).find(f=>String(f.id)===req.params.id); if(!form)return res.status(404).send('Anketa topilmadi'); const pdf=await createPdfBuffer(form); res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="anketa-${form.id}.pdf"`);res.send(pdf); });
app.get('/api/report/csv', auth, (req,res)=>{ const forms=readJson(FORMS_FILE,[]); const fields=['id','fullName','pinfl','passport','phone','region','district','mahalla','street','educationType','employmentStatus','socialCategory','status']; const header=fields.join(','); const rows=forms.map(f=>fields.map(k=>`"${String(f[k]||'').replace(/"/g,'""')}"`).join(',')); res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="raqamli-hatlov.csv"');res.send('\ufeff'+[header,...rows].join('\n')); });

app.listen(PORT,()=>console.log(`MOS Yoshlar admin tizimi: http://localhost:${PORT}`));
