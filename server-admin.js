const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const GEOGRAPHY = require('./public/geography');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data');
const USERS = path.join(DATA, 'users.json');
const FORMS = path.join(DATA, 'forms.json');
const PEOPLE = path.join(DATA, 'people.json');
const SETTINGS = path.join(DATA, 'settings.json');
const USER_SETTINGS = path.join(DATA, 'user-settings.json');
const REFERRALS = path.join(DATA, 'referrals.json');
const SESSIONS = path.join(DATA, 'sessions.json');
fs.mkdirSync(DATA, { recursive: true });

const read = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
const isTrue = value => value === true || value === 'true';
const parseBirthDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > new Date().getFullYear() || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
};
const calculateAge = (value, today = new Date()) => {
  const birth = parseBirthDate(value);
  if (!birth) return null;
  let age = today.getFullYear() - birth.getUTCFullYear();
  if (today.getMonth() < birth.getUTCMonth() || (today.getMonth() === birth.getUTCMonth() && today.getDate() < birth.getUTCDate())) age--;
  return age >= 0 ? age : null;
};

function repairLegacyBirthDates() {
  const forms = read(FORMS, []);
  let changed = false;
  for (const form of forms) {
    const match = /^(\d{5})-(\d{2})-(\d{2})$/.exec(String(form.birthDate || ''));
    if (!match) continue;
    const corrected = `${match[1].slice(0, 4)}-${match[2]}-${match[3]}`;
    const age = calculateAge(corrected);
    if (age !== null && age >= 14 && age <= 30) {
      form.birthDate = corrected;
      form.birthDateCorrectedAt = new Date().toISOString();
      changed = true;
    }
  }
  if (changed) write(FORMS, forms);
}
repairLegacyBirthDates();
const sessions = new Map();
const sessionExpiryMs = 12 * 60 * 60 * 1000;
for (const item of read(SESSIONS, [])) {
  if (item.expiresAt > Date.now()) sessions.set(item.token, { ...item.user, expiresAt: item.expiresAt });
}
function saveSessions() {
  write(SESSIONS, [...sessions.entries()].map(([token, session]) => { const { expiresAt, ...user }=session; return { token, user, expiresAt }; }));
}
const hash = password => { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex')}`; };
const verify = (password, stored) => { if (!stored?.includes(':')) return false; const [salt, expected] = stored.split(':'); const actual = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'); return expected.length === actual.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual)); };

if (!fs.existsSync(USERS)) write(USERS, []);
app.use(express.json({ limit: '10mb' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use('/assets', express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'public')));

function auth(req, res, next) { const token = req.headers.authorization?.replace(/^Bearer /, '') || req.query.token; const session = token && sessions.get(token); if (!session || session.expiresAt <= Date.now()) { if(token&&session)sessions.delete(token);saveSessions();return res.status(401).json({ error: 'Sessiya tugagan. Tizimga qayta kiring.' }); } const account=read(USERS,[]).find(item=>item.id===session.id);if(!account||!account.active){sessions.delete(token);saveSessions();return res.status(401).json({error:'Hisob faol emas. Administratorga murojaat qiling.'})}req.user = {id:account.id,login:account.login,name:account.name,role:account.role,editLimit:account.editLimit??3,mahalla:account.mahalla||''}; next(); }
function admin(req, res, next) { if (!['superadmin', 'admin'].includes(req.user.role)) return res.status(403).json({ error: 'Administrator huquqi kerak' }); next(); }
function isAdmin(user) { return ['superadmin','admin'].includes(user.role); }
function visibleForms(user, forms=read(FORMS,[])) { return isAdmin(user) ? forms : forms.filter(form=>form.createdBy===user.login); }
function findVisibleForm(user,id) { return visibleForms(user).find(form=>String(form.id)===String(id)); }
function createSession(user) { const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,{...user,expiresAt:Date.now()+sessionExpiryMs}); saveSessions(); return token; }

app.post('/api/register', (req, res) => {
  const users = read(USERS, []);
  const login = String(req.body.login || '').trim().toLowerCase();
  if (!login || !req.body.password) return res.status(400).json({ error: 'Login va parol majburiy' });
  if (users.some(user => user.login.toLowerCase() === login)) return res.status(409).json({ error: 'Bu login band' });
  const first = users.length === 0;
  const user = { id: Date.now(), login, password: hash(String(req.body.password)), name: String(req.body.name || '').trim(), role: first ? 'superadmin' : 'operator', active: first, pending: !first, region: req.body.region || '', district: req.body.district || '', mahalla: req.body.mahalla || '', editLimit: Number(req.body.editLimit ?? 3), faceDescriptor: Array.isArray(req.body.faceDescriptor) ? req.body.faceDescriptor : null, faceImage: req.body.faceImage || '', faceRegisteredAt: req.body.faceRegisteredAt || null, createdAt: new Date().toISOString() };
  users.push(user); write(USERS, users);
  if (first) {
    const session = { id: user.id, login: user.login, name: user.name, role: user.role, editLimit: 999, mahalla: user.mahalla };
    const token = createSession(session);
    return res.json({ token, approved: true, user: sessions.get(token) });
  }
  res.json({ approved: false, message: 'Ro‘yxatdan o‘tildi. Administrator tasdig‘i kutilmoqda.' });
});

app.post('/api/login', (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase();
  const users = read(USERS, []);
  const user = users.find(item => item.login.toLowerCase() === login);
  if (!user) return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
  if (!user.active) return res.status(403).json({ error: 'Hisob hali administrator tomonidan tasdiqlanmagan' });
  if (!verify(String(req.body.password || ''), user.password)) return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
  const session = { id: user.id, login: user.login, name: user.name, role: user.role, editLimit: user.editLimit ?? 3, mahalla: user.mahalla || '' };
  const token = createSession(session); res.json({ token, user: session });
});
app.post('/api/users/:id/face', auth, admin, (req, res) => { const users=read(USERS,[]); const index=users.findIndex(user=>String(user.id)===req.params.id); if(index<0)return res.status(404).json({error:'Foydalanuvchi topilmadi'}); users[index].faceDescriptor=Array.isArray(req.body.descriptor)?req.body.descriptor:null; users[index].faceImage=req.body.image||''; users[index].faceRegisteredAt=req.body.registeredAt||new Date().toISOString(); write(USERS,users); res.json({ok:true,faceRegisteredAt:users[index].faceRegisteredAt}); });
app.delete('/api/users/:id/face', auth, admin, (req, res) => { const users=read(USERS,[]); const index=users.findIndex(user=>String(user.id)===req.params.id); if(index<0)return res.status(404).json({error:'Foydalanuvchi topilmadi'}); users[index].faceDescriptor=null; users[index].faceImage=''; users[index].faceRegisteredAt=null; write(USERS,users); res.json({ok:true}); });

function euclidean(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return Infinity;let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;return Math.sqrt(sum)}
app.post('/api/face-login', (req, res) => { const descriptor=req.body.descriptor; if(!Array.isArray(descriptor)||descriptor.length<128)return res.status(400).json({error:'Yuz namunasini o‘qing'}); const users=read(USERS,[]).filter(user=>user.active&&Array.isArray(user.faceDescriptor)); let best=null,distance=Infinity; for(const user of users){const d=euclidean(descriptor,user.faceDescriptor);if(d<distance){distance=d;best=user}} if(!best||distance>0.48)return res.status(401).json({error:'Yuz tanilmadi',distance}); const session={id:best.id,login:best.login,name:best.name,role:best.role,editLimit:best.editLimit??3,mahalla:best.mahalla||''};const token=createSession(session);res.json({token,user:session,distance}); });

app.post('/api/logout', auth, (req, res) => { for (const [token, user] of sessions) if (user.id === req.user.id) sessions.delete(token); saveSessions(); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json(req.user));

app.get('/api/users', auth, admin, (req, res) => res.json(read(USERS, []).map(({ password, faceDescriptor, ...user }) => ({...user,faceLinked:Array.isArray(faceDescriptor)&&faceDescriptor.length>0}))));
app.post('/api/users', auth, admin, (req, res) => {
  const users = read(USERS, []); const login = String(req.body.login || '').trim().toLowerCase();
  if (users.some(user => user.login.toLowerCase() === login)) return res.status(409).json({ error: 'Bu login band' });
  const user = { id: Date.now(), login, password: hash(String(req.body.password || '')), name: String(req.body.name || '').trim(), role: req.body.role || 'operator', active: req.body.active !== false, pending: false, region: req.body.region || '', district: req.body.district || '', mahalla: req.body.mahalla || '', editLimit: Number(req.body.editLimit ?? 3), createdAt: new Date().toISOString() };
  users.push(user); write(USERS, users); const { password, ...safe } = user; res.json(safe);
});
app.put('/api/users/:id', auth, admin, (req, res) => {
  const users = read(USERS, []); const index = users.findIndex(user => String(user.id) === req.params.id); if (index < 0) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
  if (req.body.password) users[index].password = hash(req.body.password);
  for (const key of ['name','role','active','pending','region','district','mahalla','editLimit','faceDescriptor','faceImage','faceRegisteredAt']) if (req.body[key] !== undefined) users[index][key] = req.body[key];
  if (users[index].active) users[index].pending = false;
  write(USERS, users); const { password, ...safe } = users[index]; res.json(safe);
});
app.post('/api/users/:id/password', auth, (req,res)=>{
  const users=read(USERS,[]);const target=users.find(user=>String(user.id)===req.params.id);if(!target)return res.status(404).json({error:'Foydalanuvchi topilmadi'});
  const self=target.id===req.user.id;if(!self&&!isAdmin(req.user))return res.status(403).json({error:'Boshqa xodim parolini faqat administrator almashtira oladi'});
  const newPassword=String(req.body.newPassword||'');if(newPassword.length<8)return res.status(400).json({error:'Yangi parol kamida 8 ta belgidan iborat bo‘lsin'});
  if(self&&!verify(String(req.body.currentPassword||''),target.password))return res.status(403).json({error:'Joriy parol noto‘g‘ri'});
  target.password=hash(newPassword);write(USERS,users);const currentToken=req.headers.authorization?.replace(/^Bearer /,'');for(const [sessionToken,session] of sessions){if(session.id===target.id&&sessionToken!==currentToken)sessions.delete(sessionToken)}saveSessions();res.json({ok:true,message:'Parol yangilandi'});
});
app.delete('/api/users/:id', auth, admin, (req, res) => { if (req.params.id === '1') return res.status(400).json({ error: 'Bosh administratorni o‘chirish mumkin emas' }); write(USERS, read(USERS, []).filter(user => String(user.id) !== req.params.id)); res.json({ ok: true }); });

function legacySettingsOwner() { return read(USERS,[]).find(user=>user.role==='superadmin')?.id; }
function userSettings(user, all=read(USER_SETTINGS,{})) {
  const saved=all[String(user.id)];
  if(saved)return saved;
  return user.id===legacySettingsOwner()?read(SETTINGS,{}):{};
}
function telegramIdentity(value) {
  const chat=String(value||'').trim();
  return /^-?\d+$/.test(chat)?BigInt(chat).toString():chat.toLowerCase();
}
function botIdentity(value) {
  const token=String(value||'').trim();
  const match=/^(\d+):/.exec(token);
  return match?BigInt(match[1]).toString():token;
}
app.get('/api/settings', auth, (req, res) => {
  const settings=userSettings(req.user);
  const {streets=[],interests=[],socialCategories=[],telegramBotToken='',telegramChatId=''}=settings;
  const result={streets,interests,socialCategories,telegramBotToken,telegramChatId};
  if(isAdmin(req.user))for(const key of ['gmailUser','gmailPassword','gmailTo'])result[key]=settings[key]||'';
  res.json(result);
});
app.post('/api/settings', auth, (req, res) => {
  const all=read(USER_SETTINGS,{}),previous=userSettings(req.user,all);
  const token=String(req.body.telegramBotToken??previous.telegramBotToken??'').trim();
  const chat=String(req.body.telegramChatId??previous.telegramChatId??'').trim();
  if(Boolean(token)!==Boolean(chat))return res.status(400).json({error:'Telegram bot tokeni va chat ID birgalikda kiritilishi kerak'});
  for(const other of read(USERS,[])){
    if(other.id===req.user.id)continue;
    const saved=userSettings(other,all);
    if(token&&saved.telegramBotToken&&botIdentity(token)===botIdentity(saved.telegramBotToken))return res.status(409).json({error:'Bu Telegram bot boshqa xodimga ulangan'});
    if(chat&&saved.telegramChatId&&telegramIdentity(chat)===telegramIdentity(saved.telegramChatId))return res.status(409).json({error:'Bu Telegram chat ID boshqa xodimga ulangan'});
  }
  const next={...previous,telegramBotToken:token,telegramChatId:chat};
  for(const key of ['streets','interests','socialCategories'])if(req.body[key]!==undefined){if(!Array.isArray(req.body[key])||!req.body[key].every(value=>typeof value==='string'))return res.status(400).json({error:'Kriteriyalar ro‘yxati noto‘g‘ri'});next[key]=req.body[key];}
  if(isAdmin(req.user))for(const key of ['gmailUser','gmailPassword','gmailTo'])if(req.body[key]!==undefined)next[key]=String(req.body[key]||'').trim();
  all[String(req.user.id)]=next;write(USER_SETTINGS,all);res.json({ok:true});
});

function visiblePeople(user) { const people=read(PEOPLE,[]);return isAdmin(user)?people:people.filter(person=>person.createdBy===user.login); }
app.get('/api/people', auth, (req, res) => res.json(visiblePeople(req.user)));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
app.post('/api/import', auth, admin, upload.single('file'), (req, res) => {
  try { if (!req.file) return res.status(400).json({ error: 'Fayl tanlanmagan' }); const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true }); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' }); const get = (row, keys) => { for (const key of keys) { const found = Object.keys(row).find(k => normalize(k) === normalize(key)); if (found) return String(row[found] ?? '').trim(); } return ''; }; const people = read(PEOPLE, []); const keys = new Set(people.map(p => normalize(p.pinfl || p.passport)).filter(Boolean)); let imported = 0; for (const row of rows) { const person = { fullName:get(row,['F.I.Sh','FISH','Ф.И.О']), pinfl:get(row,['JSHSHIR','PINFL','ЖШШИР']), passport:get(row,['Passport','Pasport','ID karta','Паспорт']), birthDate:get(row,['Tugilgan sana','Дата рождения']), gender:get(row,['Jinsi','Пол']), region:get(row,['Hudud','Viloyat']), district:get(row,['Tuman','Tuman shahar','Район']), mahalla:get(row,['MFY','Mahalla']), street:get(row,['Kocha','Улица']), house:get(row,['Uy']), apartment:get(row,['Xona']), phone:get(row,['Telefon','Telefon raqami']) }; const key = normalize(person.pinfl || person.passport); if (key && !keys.has(key)) { keys.add(key); people.push(person); imported++; } } write(PEOPLE, people); res.json({ imported, total: people.length }); } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/forms', auth, (req, res) => res.json(visibleForms(req.user)));
app.get('/api/stats', auth, (req, res) => {
  const forms = visibleForms(req.user); const people=isAdmin(req.user)?visiblePeople(req.user):forms; const today = new Date().toISOString().slice(0, 10);
  const count = key => Object.entries(forms.reduce((map, form) => { const value = form[key] || 'Ko‘rsatilmagan'; map[value] = (map[value] || 0) + 1; return map; }, {})).sort((a,b) => b[1] - a[1]);
  res.json({ people:people.length, forms:forms.length, today:forms.filter(form => String(form.createdAt || '').startsWith(today)).length, gender:count('gender'), educationType:count('educationType'), educationStatus:count('educationStatus'), employmentStatus:count('employmentStatus'), socialCategory:count('socialCategory'), disabilityGroup:count('disabilityGroup'), interests:count('interests'), region:count('region'), district:count('district'), mahalla:count('mahalla'), street:count('street') });
});

app.post('/api/forms', auth, (req, res) => {
  const forms = read(FORMS, []); const identity = normalize(req.body.pinfl || req.body.passport);
  const age = calculateAge(req.body.birthDate);
  if (age === null || age < 14 || age > 30) return res.status(422).json({ error: 'Tug‘ilgan sana noto‘g‘ri. Yosh 14–30 oralig‘ida bo‘lishi kerak.' });
  if (identity && forms.some(form => normalize(form.pinfl || form.passport) === identity)) return res.status(409).json({ error: 'Bu shaxsning anketasi allaqachon mavjud' });
  const saved = { ...req.body, id:Date.now(), createdAt:new Date().toISOString(), editCount:0, createdBy:req.user.login, status:'Qabul qilinmagan' }; forms.push(saved); write(FORMS, forms);
  res.json(saved);
});
app.put('/api/forms/:id', auth, (req, res) => { const forms = read(FORMS, []); const index = forms.findIndex(form => String(form.id) === req.params.id); if (index < 0 || (!isAdmin(req.user)&&forms[index].createdBy!==req.user.login)) return res.status(404).json({ error: 'Anketa topilmadi' }); if(req.body.birthDate!==undefined){const age=calculateAge(req.body.birthDate);if(age===null||age<14||age>30)return res.status(422).json({error:'Tug‘ilgan sana noto‘g‘ri. Yosh 14–30 oralig‘ida bo‘lishi kerak.'})} const limit = req.user.role === 'superadmin' ? 999 : req.user.editLimit ?? 3; if ((forms[index].editCount || 0) >= limit) return res.status(403).json({ error: `Tahrirlash limiti tugadi: ${limit} marta` }); const updates={...req.body}; for(const key of ['id','createdBy','createdAt','editCount','updatedBy','updatedAt'])delete updates[key]; for(const key of ['registryMember','graduate2027'])if(updates[key]!==undefined)updates[key]=updates[key]===true||updates[key]==='true'; forms[index] = { ...forms[index], ...updates, editCount:(forms[index].editCount || 0)+1, updatedAt:new Date().toISOString(), updatedBy:req.user.login }; write(FORMS, forms); res.json(forms[index]); });
app.delete('/api/forms/:id', auth, admin, (req, res) => { write(FORMS, read(FORMS, []).filter(form => String(form.id) !== req.params.id)); res.json({ ok:true }); });

app.post('/api/referrals/:id/send', auth, (req, res) => { const forms = read(FORMS, []); const form = findVisibleForm(req.user,req.params.id); if (!form) return res.status(404).json({ error:'Anketa topilmadi' }); const referrals = read(REFERRALS, []); const referral={ id:Date.now(), formId:form.id, mahalla:req.body.mahalla || form.mahalla, note:req.body.note || '', sentBy:req.user.login, status:'Yuborildi', createdAt:new Date().toISOString() }; referrals.push(referral); write(REFERRALS, referrals); const stored=forms.find(item=>item.id===form.id);stored.status='Mahallaga yuborildi';write(FORMS, forms); res.json(referral); });
app.get('/api/referrals', auth, (req, res) => res.json(isAdmin(req.user)?read(REFERRALS,[]):read(REFERRALS,[]).filter(referral=>referral.sentBy===req.user.login)));
app.put('/api/referrals/:id/accept', auth, (req, res) => { const referrals=read(REFERRALS, []); const referral=referrals.find(item=>String(item.id)===req.params.id&&(isAdmin(req.user)||item.sentBy===req.user.login)); if(!referral)return res.status(404).json({error:'Yuborish topilmadi'}); referral.status='Qabul qilindi'; referral.acceptedBy=req.user.login; referral.acceptedAt=new Date().toISOString(); write(REFERRALS, referrals); const forms=read(FORMS, []); const form=forms.find(item=>String(item.id)===String(referral.formId)); if(form){form.status='Mahalladan qabul qilindi';write(FORMS,forms);} res.json(referral); });

function createPdf(form) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 18, bufferPages: true });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fontPath = ['C:\\Windows\\Fonts\\arial.ttf', 'C:\\Windows\\Fonts\\segoeui.ttf'].find(file => fs.existsSync(file));
    if (fontPath) doc.registerFont('Form', fontPath);
    const regular = fontPath ? 'Form' : 'Helvetica';
    const bold = fontPath ? 'Form' : 'Helvetica-Bold';
    const left = 18;
    const width = 559;
    const gap = 8;
    const colWidth = (width - gap) / 2;
    const bottom = 832;
    let y = 18;

    const fitPage = height => {
      if (y + height > bottom) {
        doc.addPage({ size: 'A4', margin: 18 });
        y = 18;
      }
    };
    const section = title => {
      fitPage(18);
      doc.rect(left, y, width, 15).fill('#e6ebf2');
      doc.fillColor('#111827').font(bold).fontSize(8).text(title, left + 6, y + 3, { width: width - 12, lineBreak: false });
      y += 17;
    };
    const field = (label, value, x, cellWidth) => {
      const labelFontSize = 6.8;
      const valueFontSize = 7.2;
      const pad = 3;
      const innerWidth = cellWidth - pad * 2;
      const labelHeight = doc.font(bold).fontSize(labelFontSize).heightOfString(label, { width: innerWidth });
      const valueText = String(value ?? '').trim() || '—';
      const valueHeight = doc.font(regular).fontSize(valueFontSize).heightOfString(valueText, { width: innerWidth });
      const cellHeight = Math.max(20, labelHeight + valueHeight + 3 * pad + 1);
      fitPage(cellHeight);
      doc.rect(x, y, cellWidth, cellHeight).strokeColor('#aeb7c1').lineWidth(0.5).stroke();
      doc.fillColor('#111827').font(bold).fontSize(labelFontSize).text(label, x + pad, y + pad, { width: innerWidth });
      doc.font(regular).fontSize(valueFontSize).text(valueText, x + pad, y + pad + labelHeight + 1, { width: innerWidth });
      return cellHeight;
    };
    const pair = (label1, value1, label2, value2) => {
      const startY = y;
      const h1 = field(label1, value1, left, colWidth);
      y = startY;
      const h2 = field(label2, value2, left + colWidth + gap, colWidth);
      y = startY + Math.max(h1, h2) + 1;
    };
    const full = (label, value) => { const h = field(label, value, left, width); y += h + 1; };
    const yesNo = (value, yes='Ha', no='Yo‘q') => value === true || value === 'true' ? `[X] ${yes}  [ ] ${no}` : `[ ] ${yes}  [X] ${no}`;

    doc.fillColor('#111827').font(bold).fontSize(12).text('“Ёшлар баланси”ни шакллантириш бўйича АНКЕТА (14–30 ёш)', { align: 'center', width });
    y = doc.y + 3;
    doc.font(regular).fontSize(7).text(`2027 йил | Анкета № ${form.id} | Сана: ${String(form.createdAt || '').slice(0, 10)}`, { align: 'right', width });
    y = doc.y + 3;

    section('I. УМУМИЙ МАЪЛУМОТЛАР');
    full('1. Ф.И.Ш.', form.fullName);
    pair('1.1. Жинси', form.gender === 'Erkak' ? '[X] Эркак  [ ] Аёл' : '[ ] Эркак  [X] Аёл', '3. Туғилган санаси (кун/ой/йил)', form.birthDate);
    full('2. Яшаш манзили', `${form.region || ''}, ${form.district || ''}, ${form.mahalla || ''}, ${form.street || ''}, уй ${form.house || ''}, хонадон ${form.apartment || ''}`);
    full('Рўйхат тури', form.residenceStatus);
    pair('4. Телефон рақами (+998)', form.phone, '5. Паспорт / ID-карта рақами', form.passport);
    full('5.1. ЖШШИР (ПИНФЛ)', form.pinfl);

    section('II. БАНДЛИК ҲОЛАТИ');
    pair('6. Ҳарбий хизмат ҳолати (эркакларга)', form.militaryStatus, '6.1. Ҳарбий хизматга бориш истаги', `${form.militaryWish || '—'}${form.militaryTerm ? `, ${form.militaryTerm}` : ''}`);
    pair('7–17. Асосий бандлик ҳолати', form.employmentStatus, '8. Ишлаш истаги йўқ сабаби', form.workWish);
    pair('16. Миграция тури ва мақсади', `${form.migrationStatus || '—'} / ${form.migrationPurpose || '—'}`, 'Қайси чет давлат', form.migrationCountry);
    full('17. Бошқа расмий тармоқ', form.otherOfficialType);

    section('III. ТАЪЛИМ МАЪЛУМОТИ');
    pair('18. Таълим ҳолати', form.educationStatus, 'Муассаса тури', form.institutionType);
    pair('18. Таълим даражаси', form.educationType, '18.1. Умумий ўрта таълим', form.generalEducationType);
    pair('18.2. Профессионал таълим', form.professionalEducationType, '18.3. Олий таълим босқичи', form.higherEducationLevel);
    pair('18.4. Докторантура муассасаси', form.postgraduateInstitution, 'Докторантура мутахассислиги', form.postgraduateSpeciality);
    pair('Муассаса номи', form.educationInstitution, 'Мутахассислик', form.speciality);
    pair('Босқичи (синфи)', form.course, '18.5. 2027 йил битирувчиси', form.graduate2027Type || yesNo(form.graduate2027));

    section('IV. ҚИЗИҚИШЛАРИ БЎЙИЧА');
    pair('19. Асосий йўналиш', form.interests, 'Спорт бўйича йўналиш', form.sportInterest);
    full('Бошқа йўналиш / изоҳ', form.interestOther);

    section('V. ИЖТИМОИЙ ҲОЛАТИ (устувор тоифа)');
    pair('20. Ижтимоий тоифа', form.socialCategory, 'Ногиронлик гуруҳи', form.disabilityGroup);

    section('VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ');
    pair('Ижтимоий реестрдаги оила фарзанди', yesNo(form.registryMember), 'Тавсия этиладиган ёрдам тури', form.assistanceType);
    full('Мос ижтимоий тоифа (ВМ-78-сон қарор)', form.socialCategoryRegister);
    doc.end();
  });
}

app.get('/api/forms/:id/view', auth, (req,res)=>{
  const form=findVisibleForm(req.user,req.params.id);
  if(!form)return res.status(404).send('Anketa topilmadi');
  return res.redirect(`/api/forms/${form.id}/print-full?token=${encodeURIComponent(req.query.token || '')}`);
  const escape=value=>String(value||'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const check=(a,b)=>a===b?'☒':'☐';
  const html=`<!doctype html><html lang="uz-Cyrl"><head><meta charset="utf-8"><title>Anketa ${escape(form.fullName)}</title><style>@page{size:A4;margin:10mm}@media print{button{display:none}.page{box-shadow:none}}body{margin:0;background:#e8edf2;font-family:"Segoe UI",Arial,sans-serif;color:#111}.toolbar{position:sticky;top:0;background:#102a43;color:#fff;padding:10px 20px;text-align:right}.toolbar button{border:0;border-radius:5px;background:#176ea5;color:#fff;padding:9px 13px;margin-left:6px}.page{width:210mm;min-height:297mm;margin:10mm auto;background:#fff;padding:12mm 13mm;box-sizing:border-box;box-shadow:0 8px 30px #8e9aa5}.title{text-align:center;font-size:16px;font-weight:800;margin:0}.sub{text-align:right;font-size:10px;margin:8px 0}.section{background:#e8edf5;text-align:center;font-weight:800;padding:7px;margin:10px 0 4px}.row{display:grid;grid-template-columns:1fr 1fr;border:1px solid #aeb7c1;border-bottom:0}.row:last-child{border-bottom:1px solid #aeb7c1}.cell{border-right:1px solid #aeb7c1;padding:6px 8px;font-size:11px;min-height:28px}.cell:last-child{border-right:0}.wide{grid-column:1/-1}.label{font-weight:800}.value{border-bottom:1px solid #777;display:inline-block;min-width:140px;padding:1px 4px}.list{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;padding:6px 8px;border:1px solid #aeb7c1;border-bottom:0;font-size:11px}.list:last-child{border-bottom:1px solid #aeb7c1}</style></head><body><div class="toolbar"><button onclick="window.print()">Chop etish / PDF</button><button onclick="window.close()">Yopish</button></div><div class="page"><p class="title">“ЁШлар БАЛАНСИ”ни шакллантириш бўйича АНКЕТА (14-30 ёш)</p><p class="sub">MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${escape(form.id)}</p><div class="section">I. УМУМИЙ МАЪЛУМОТЛАР</div><div class="row"><div class="cell wide"><span class="label">1. Ф.И.Ш.</span> <span class="value">${escape(form.fullName)}</span></div></div><div class="row"><div class="cell"><span class="label">1.1. Жинси:</span> Эркак ${check(form.gender,'Erkak')}  Аёл ${check(form.gender,'Ayol')}</div><div class="cell"><span class="label">3. Туғилган санаси:</span> <span class="value">${escape(form.birthDate)}</span></div></div><div class="row"><div class="cell"><span class="label">4. Телефон:</span> <span class="value">${escape(form.phone)}</span></div><div class="cell"><span class="label">5. Паспорт / ID-карта:</span> <span class="value">${escape(form.passport)}</span></div></div><div class="row"><div class="cell wide"><span class="label">5.1. ЖШШИР:</span> <span class="value">${escape(form.pinfl)}</span></div></div><div class="row"><div class="cell"><span class="label">Ҳудуд:</span> <span class="value">${escape(form.region)}</span></div><div class="cell"><span class="label">Туман / шаҳар:</span> <span class="value">${escape(form.district)}</span></div></div><div class="row"><div class="cell"><span class="label">МФЙ:</span> <span class="value">${escape(form.mahalla)}</span></div><div class="cell"><span class="label">Кўча / уй / хонадон:</span> <span class="value">${escape([form.street,form.house,form.apartment].filter(Boolean).join(' / '))}</span></div></div><div class="row"><div class="cell wide"><span class="label">Ro‘yxat holati:</span> Доимий ${check(form.residenceStatus,'Doimiy')}  Вақтинча ${check(form.residenceStatus,'Vaqtincha')}  Рўйхатдан ўтмаган ${check(form.residenceStatus,'Ro‘yxatdan o‘tmagan')}</div></div><div class="section">II. БАНДЛИК ҲОЛАТИ</div><div class="list"><div><b>7-17. Бандлик:</b> ${escape(form.employmentStatus)}</div><div><b>Ишлаш истаги:</b> ${escape(form.workWish)}</div><div><b>Миграция:</b> ${escape(form.migrationStatus)}</div><div><b>Қайси чет давлат:</b> ${escape(form.migrationCountry)}</div></div><div class="section">III. ТАЪЛИМ МАЪЛУМОТИ</div><div class="row"><div class="cell"><span class="label">18. Таълим ҳолати:</span> <span class="value">${escape(form.educationStatus)}</span></div><div class="cell"><span class="label">Таълим тури:</span> <span class="value">${escape(form.educationType)}</span></div></div><div class="row"><div class="cell"><span class="label">Муассаса:</span> <span class="value">${escape(form.educationInstitution)}</span></div><div class="cell"><span class="label">Мутахассислик:</span> <span class="value">${escape(form.speciality)}</span></div></div><div class="row"><div class="cell"><span class="label">Босқич:</span> <span class="value">${escape(form.course)}</span></div><div class="cell"><span class="label">2027-йил битирувчиси:</span> ${form.graduate2027?'☒':'☐'} Ha / ${form.graduate2027?'☐':'☒'} Yo‘q</div></div><div class="section">IV. ҚИЗИҚИШЛАРИ БЎЙИЧА</div><div class="row"><div class="cell wide"><span class="label">19. Йўналиш:</span> <span class="value">${escape(form.interests)}</span><br><span class="label">Изоҳ:</span> <span class="value">${escape(form.interestOther)}</span></div></div><div class="section">V. ИЖТИМОИЙ ҲОЛАТИ</div><div class="row"><div class="cell"><span class="label">20. Ижтимоий тоифа:</span> <span class="value">${escape(form.socialCategory)}</span></div><div class="cell"><span class="label">Ногиронлик гуруҳи:</span> <span class="value">${escape(form.disabilityGroup)}</span></div></div><div class="section">VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ</div><div class="row"><div class="cell"><span class="label">Реестрда:</span> Ха ${form.registryMember?'☒':'☐'}  Йўқ ${form.registryMember?'☐':'☒'}</div><div class="cell"><span class="label">Ёрдам тури:</span> <span class="value">${escape(form.assistanceType)}</span></div></div><div class="row"><div class="cell wide"><span class="label">Мос ижтимоий тоифа:</span> <span class="value">${escape(form.socialCategoryRegister)}</span></div></div></div></body></html>`;
  res.setHeader('Content-Type','text/html; charset=utf-8');res.send(html);
});

app.get('/api/forms/:id/print', auth, (req,res)=>{
  const form=findVisibleForm(req.user,req.params.id);
  if(!form)return res.status(404).send('Anketa topilmadi');
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fields=(pairs)=>pairs.map(([label,value])=>`<div class="field"><b>${esc(label)}</b><span>${esc(value||'—')}</span></div>`).join('');
  const section=(title,pairs)=>`<section><h2>${esc(title)}</h2><div class="grid">${fields(pairs)}</div></section>`;
  const yesNo=form.registryMember===true||form.registryMember==='true'?'[X] Ҳа    [ ] Йўқ':'[ ] Ҳа    [X] Йўқ';
  const html=`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Anketa — ${esc(form.fullName)}</title><style>@page{size:A4;margin:9mm}*{box-sizing:border-box}body{margin:0;background:#e8edf2;color:#111;font-family:Arial,"Segoe UI",sans-serif}.toolbar{position:sticky;top:0;background:#102a43;color:#fff;text-align:right;padding:9px 18px}.toolbar button{margin-left:7px;border:0;border-radius:4px;padding:8px 13px;background:#176ea5;color:#fff;font-weight:bold}.sheet{width:210mm;min-height:297mm;margin:10px auto;background:#fff;padding:9mm;box-shadow:0 3px 20px #aab4bf}.title{text-align:center;font-size:15px;font-weight:bold;margin:0 0 5px}.meta{text-align:right;font-size:9px;margin:0 0 6px}section{margin:5px 0 0;break-inside:avoid}h2{font-size:10px;text-align:center;background:#e6ebf2;padding:4px;margin:0;border:1px solid #aeb7c1}.grid{display:grid;grid-template-columns:1fr 1fr}.field{min-height:30px;border:1px solid #aeb7c1;border-top:0;padding:3px 5px;display:flex;flex-direction:column;justify-content:center;overflow-wrap:anywhere;break-inside:avoid}.field:nth-child(odd):last-child{grid-column:1/-1}.field b{font-size:8px}.field span{font-size:9px;white-space:pre-wrap;overflow-wrap:anywhere}.actions{display:flex;gap:8px;justify-content:flex-end;margin-bottom:8px}@media print{body{background:#fff}.toolbar{display:none}.sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}</style></head><body><div class="toolbar"><button onclick="window.print()">Chop etish / PDF</button><button onclick="window.close()">Yopish</button></div><main class="sheet"><p class="title">“Ёшлар баланси”ни шакллантириш бўйича АНКЕТА (14–30 ёш)</p><p class="meta">2027 рақамли хатлов | № ${esc(form.id)} | ${esc(String(form.createdAt||'').slice(0,10))}</p>${section('I. УМУМИЙ МАЪЛУМОТЛАР', [['1. Ф.И.Ш.',form.fullName],['1.1. Жинси',form.gender],['2. Ҳудуд',form.region],['Туман (шаҳар)',form.district],['МФЙ',form.mahalla],['Кўча',form.street],['Уй / хонадон',[form.house,form.apartment].filter(Boolean).join(' / ')],['Рўйхат тури',form.residenceStatus],['3. Туғилган сана',form.birthDate],['4. Телефон рақами',form.phone],['5. Паспорт / ID-карта рақами',form.passport],['5.1. ЖШШИР (ПИНФЛ)',form.pinfl]])}${section('II. БАНДЛИК ҲОЛАТИ', [['6. Ҳарбий хизмат ҳолати',form.militaryStatus],['6.1. Бориш истаги',form.militaryWish],['Хизмат муддати',form.militaryTerm],['7–17. Асосий бандлик',form.employmentStatus],['8. Ишламаслик сабаби',form.workWish],['16. Миграция ҳолати',form.migrationStatus],['Миграция мақсади',form.migrationPurpose],['Қайси чет давлат',form.migrationCountry],['17. Тадбиркор/фермер/ўзини банд',form.otherOfficialType]])}${section('III. ТАЪЛИМ МАЪЛУМОТИ', [['18. Таълим ҳолати',form.educationStatus],['Муассаса тури',form.institutionType],['Таълим даражаси',form.educationType],['18.1. Умумий ўрта таълим',form.generalEducationType],['18.2. Профессионал таълим',form.professionalEducationType],['18.3. Олий таълим босқичи',form.higherEducationLevel],['18.4. Докторантура муассасаси',form.postgraduateInstitution],['Докторантура мутахассислиги',form.postgraduateSpeciality],['Таълим муассасаси',form.educationInstitution],['Мутахассислиги',form.speciality],['Босқичи (синфи)',form.course],['18.5. 2027 йил битирувчиси',form.graduate2027Type||((form.graduate2027)?'Ҳа':'Йўқ')]])}${section('IV. ҚИЗИҚИШЛАРИ БЎЙИЧА', [['19. Асосий йўналиш',form.interests],['Спорт тури',form.sportInterest],['Бошқа йўналиш / изоҳ',form.interestOther]])}${section('V. ИЖТИМОИЙ ҲОЛАТИ (устувор тоифа)', [['20. Ижтимоий тоифа',form.socialCategory],['Ногиронлик гуруҳи',form.disabilityGroup]])}${section('VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ', [['Ижтимоий реестрда',yesNo],['Тавсия этиладиган ёрдам тури',form.assistanceType],['Мос ижтимоий тоифа (ВМ-78-сон қарор)',form.socialCategoryRegister]])}</main></body></html>`;
  res.type('html').send(html);
});

app.get('/api/forms/:id/print-full', auth, (req,res)=>{
  const form=findVisibleForm(req.user,req.params.id);
  if(!form)return res.status(404).send('Anketa topilmadi');
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const groups=[
    ['I. УМУМИЙ МАЪЛУМОТЛАР', [['1. Ф.И.Ш.',form.fullName],['1.1. Жинси',form.gender],['2. Ҳудуд',form.region],['Туман (шаҳар)',form.district],['МФЙ',form.mahalla],['Кўча',form.street],['Уй / хонадон',[form.house,form.apartment].filter(Boolean).join(' / ')],['Рўйхат тури',form.residenceStatus],['3. Туғилган сана',form.birthDate],['4. Телефон',form.phone],['5. Паспорт / ID-карта',form.passport],['5.1. ЖШШИР (ПИНФЛ)',form.pinfl]]],
    ['II. БАНДЛИК ҲОЛАТИ', [['6. Ҳарбий хизмат ҳолати',form.militaryStatus],['6.1. Бориш истаги',form.militaryWish],['Хизмат муддати',form.militaryTerm],['7–17. Асосий бандлик',form.employmentStatus],['8. Ишламаслик сабаби',form.workWish],['16. Миграция ҳолати',form.migrationStatus],['Миграция мақсади',form.migrationPurpose],['Қайси чет давлат',form.migrationCountry],['17. Бошқа расмий тармоқ',form.otherOfficialType]]],
    ['III. ТАЪЛИМ МАЪЛУМОТИ', [['18. Таълим ҳолати',form.educationStatus],['Муассаса тури',form.institutionType],['Таълим даражаси',form.educationType],['18.1. Умумий ўрта таълим',form.generalEducationType],['18.2. Профессионал таълим',form.professionalEducationType],['18.3. Олий таълим босқичи',form.higherEducationLevel],['18.4. Докторантура муассасаси',form.postgraduateInstitution],['Докторантура мутахассислиги',form.postgraduateSpeciality],['Муассаса номи',form.educationInstitution],['Мутахассислик',form.speciality],['Босқичи (синфи)',form.course],['18.5. 2027 йил битирувчиси',form.graduate2027Type||(form.graduate2027?'Ҳа':'Йўқ')]]],
    ['IV. ҚИЗИҚИШЛАРИ БЎЙИЧА', [['19. Асосий йўналиш',form.interests],['Спорт тури',form.sportInterest],['Бошқа йўналиш / изоҳ',form.interestOther]]],
    ['V. ИЖТИМОИЙ ҲОЛАТИ', [['20. Устувор ижтимоий тоифа',form.socialCategory],['Ногиронлик гуруҳи',form.disabilityGroup]]],
    ['VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ', [['Реестрда',form.registryMember?'Ҳа':'Йўқ'],['Тавсия этиладиган ёрдам тури',form.assistanceType],['Мос ижтимоий тоифа (ВМ-78)',form.socialCategoryRegister]]]
  ];
  const html=`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Анкета — ${esc(form.fullName)}</title><style>@page{size:A4;margin:8mm}*{box-sizing:border-box}body{margin:0;color:#111;font-family:Arial,"Segoe UI",sans-serif}.toolbar{position:sticky;top:0;padding:9px 16px;background:#102a43;text-align:right}.toolbar button{border:0;border-radius:4px;padding:8px 12px;margin-left:6px;color:#fff;background:#176ea5;font-weight:bold}.sheet{width:210mm;min-height:297mm;margin:0 auto;padding:7mm}.title{margin:0;text-align:center;font-size:15px}.meta{text-align:right;font-size:8px;margin:4px 0}.section{margin-top:5px;border:1px solid #aeb7c1;background:#e6ebf2;padding:3px;text-align:center;font-size:9px;font-weight:bold;break-after:avoid}.grid{display:grid;grid-template-columns:1fr 1fr}.field{min-height:22px;border:1px solid #aeb7c1;border-top:0;padding:3px 5px;break-inside:avoid;overflow-wrap:anywhere}.field.full{grid-column:1/-1}.field b{display:block;font-size:7px}.field span{display:block;font-size:8px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15}@media print{.toolbar{display:none}.sheet{width:auto;margin:0;padding:0}}</style></head><body><div class="toolbar"><button onclick="window.print()">Chop etish / PDF</button><button onclick="window.close()">Yopish</button></div><main class="sheet"><h1 class="title">“Ёшлар баланси”ни шакллантириш бўйича АНКЕТА (14–30 ёш)</h1><div class="meta">2027 рақамли хатлов | № ${esc(form.id)} | ${esc(String(form.createdAt||'').slice(0,10))}</div>${groups.map(([title,items])=>`<div class="section">${esc(title)}</div><div class="grid">${items.map(([label,value])=>`<div class="field"><b>${esc(label)}</b><span>${esc(value||'—')}</span></div>`).join('')}</div>`).join('')}</main></body></html>`;
  res.type('html').send(html);
});

app.get('/api/forms/:id/pdf', auth, async (req,res)=>{ const form=findVisibleForm(req.user,req.params.id); if(!form)return res.status(404).send('Topilmadi'); const pdf=await createPdf(form); res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',req.query.preview==='1'?`inline; filename="anketa-${form.id}.pdf"`:`attachment; filename="anketa-${form.id}.pdf"`);res.send(pdf); });
app.post('/api/forms/:id/send-all', auth, async (req,res)=>{ const form=findVisibleForm(req.user,req.params.id); if(!form)return res.status(404).json({error:'Anketa topilmadi'}); const settings=userSettings(req.user); const pdf=await createPdf(form); const sent=[]; const errors=[]; if(isAdmin(req.user)&&settings.gmailUser&&settings.gmailPassword&&settings.gmailTo){try{const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:settings.gmailUser,pass:settings.gmailPassword}});await transport.sendMail({from:`MOS Yoshlar 2027 <${settings.gmailUser}>`,to:settings.gmailTo,subject:`Raqamli hatlov — ${form.fullName}`,text:`F.I.Sh.: ${form.fullName}\nJSHSHIR: ${form.pinfl||'-'}\nTelefon: ${form.phone||'-'}`,attachments:[{filename:`anketa-${form.fullName}-${form.id}.pdf`,content:pdf,contentType:'application/pdf'}]});sent.push('Gmail');}catch(error){errors.push(`Gmail: ${error.message}`)}} if(settings.telegramBotToken&&settings.telegramChatId){try{const formData=new FormData();formData.append('chat_id',settings.telegramChatId);formData.append('caption',`MOS Yoshlar 2027\n${form.fullName}\nJSHSHIR: ${form.pinfl||'-'}\nTelefon: ${form.phone||'-'}`);formData.append('document',new Blob([pdf],{type:'application/pdf'}),`anketa-${form.fullName}-${form.id}.pdf`);const response=await fetch(`https://api.telegram.org/bot${settings.telegramBotToken}/sendDocument`,{method:'POST',body:formData});if(!response.ok)throw new Error('Telegram xatosi yoki bot tokeni noto‘g‘ri');sent.push('Telegram');}catch(error){errors.push(`Telegram: ${error.message}`)}} res.json({ok:sent.length>0,sent,errors}); });

function getReportForms(req) {
  const source = visibleForms(req.user);
  const { mahalla, ageGroup, educationType, employmentStatus, gender, socialCategory, dateFrom, dateTo, interest, region, district, street, residenceStatus, educationStatus, institutionType, educationSubtype, militaryStatus, militaryWish, militaryTerm, workWish, migrationStatus, migrationPurpose, otherOfficialType, sportInterest, disabilityGroup, registryMember, graduate2027 } = req.query;
  return source.filter(form => {
    if (region && form.region !== region) return false;
    if (district && form.district !== district) return false;
    if (mahalla && form.mahalla !== mahalla) return false;
    if (street && form.street !== street) return false;
    if (residenceStatus && form.residenceStatus !== residenceStatus) return false;
    if (gender && form.gender !== gender) return false;
    if (educationType && form.educationType !== educationType) return false;
    if (educationStatus && form.educationStatus !== educationStatus) return false;
    if (institutionType && form.institutionType !== institutionType) return false;
    if (educationSubtype && ![form.generalEducationType, form.professionalEducationType, form.higherEducationLevel, form.postgraduateSpeciality].includes(educationSubtype)) return false;
    if (employmentStatus && form.employmentStatus !== employmentStatus) return false;
    if (militaryStatus && form.militaryStatus !== militaryStatus) return false;
    if (militaryWish && form.militaryWish !== militaryWish) return false;
    if (militaryTerm && form.militaryTerm !== militaryTerm) return false;
    if (workWish && form.workWish !== workWish) return false;
    if (migrationStatus && form.migrationStatus !== migrationStatus) return false;
    if (migrationPurpose && form.migrationPurpose !== migrationPurpose) return false;
    if (otherOfficialType && form.otherOfficialType !== otherOfficialType) return false;
    if (sportInterest && form.sportInterest !== sportInterest) return false;
    if (socialCategory && form.socialCategory !== socialCategory) return false;
    if (disabilityGroup && form.disabilityGroup !== disabilityGroup) return false;
    if (registryMember === 'yes' && !(form.registryMember === true || form.registryMember === 'true')) return false;
    if (registryMember === 'no' && (form.registryMember === true || form.registryMember === 'true')) return false;
    if (graduate2027 === 'yes' && !isTrue(form.graduate2027)) return false;
    if (graduate2027 === 'no' && isTrue(form.graduate2027)) return false;
    if (interest && form.interests !== interest) return false;
    if (dateFrom && String(form.createdAt || '').slice(0, 10) < dateFrom) return false;
    if (dateTo && String(form.createdAt || '').slice(0, 10) > dateTo) return false;
    if (ageGroup) {
      const age = calculateAge(form.birthDate);
      if (age === null) return false;
      const inGroup = ageGroup === '14-17' ? age >= 14 && age <= 17 : ageGroup === '18-25' ? age >= 18 && age <= 25 : age >= 26 && age <= 30;
      if (!inGroup) return false;
    }
    return true;
  });
}

function countForms(forms, field) {
  const result = {};
  for (const form of forms) {
    const value = String(form[field] || '').trim() || 'Ko‘rsatilmagan';
    result[value] = (result[value] || 0) + 1;
  }
  return Object.entries(result).sort((a, b) => b[1] - a[1]);
}

function buildReport(forms) {
  const ageGroups = { '14-17': 0, '18-25': 0, '26-30': 0, 'Boshqa yosh': 0 };
  const education = { 'Oliy ta’lim': 0, 'Professional ta’lim': 0, 'Maktab / umumiy o‘rta ta’lim': 0, 'Boshqa': 0 };
  const employment = {};
  const employmentDetails = {};
  const educationDetails = {};
  const interestDetails = {};
  let graduated2027 = 0;
  let studying = 0;
  for (const form of forms) {
    const age = calculateAge(form.birthDate);
    if (age !== null) {
      if (age >= 14 && age <= 17) ageGroups['14-17']++;
      else if (age >= 18 && age <= 25) ageGroups['18-25']++;
      else if (age >= 26 && age <= 30) ageGroups['26-30']++;
      else ageGroups['Boshqa yosh']++;
    } else ageGroups['Boshqa yosh']++;

    const educationType = form.educationType || '';
    if (educationType === 'Oliy ta’lim' || educationType === 'Oliy ta’limdan keyingi') education['Oliy ta’lim']++;
    else if (educationType === 'Professional ta’lim') education['Professional ta’lim']++;
    else if (educationType === 'Umumiy o‘rta ta’lim') education['Maktab / umumiy o‘rta ta’lim']++;
    else education['Boshqa']++;
    if (isTrue(form.graduate2027)) graduated2027++;
    if (String(form.educationStatus || '').toLowerCase().includes('o‘qimoqda') || form.educationStatus === 'Tugallanmagan') studying++;
    for (const [field, map] of [['educationStatus', educationDetails], ['generalEducationType', educationDetails], ['professionalEducationType', educationDetails], ['higherEducationLevel', educationDetails], ['postgraduateSpeciality', educationDetails], ['sportInterest', interestDetails]]) {
      const value = String(form[field] || '').trim();
      if (value) map[value] = (map[value] || 0) + 1;
    }

    const job = form.employmentStatus || 'Ko‘rsatilmagan';
    employment[job] = (employment[job] || 0) + 1;
    for (const [field, prefix] of [['workWish', 'Ishlash istagi yo‘q sababi'], ['militaryStatus', 'Harbiy xizmat'], ['militaryWish', 'Harbiy xizmat istagi'], ['migrationStatus', 'Migratsiya turi'], ['migrationPurpose', 'Migratsiya maqsadi'], ['otherOfficialType', 'Boshqa rasmiy faoliyat']]) {
      const value = String(form[field] || '').trim();
      if (value) { const key = `${prefix}: ${value}`; employmentDetails[key] = (employmentDetails[key] || 0) + 1; }
    }
  }
  return {
    total: forms.length,
    gender: Object.fromEntries(countForms(forms, 'gender')),
    ageGroups,
    education: { ...education, 'Tugallangan': countForms(forms, 'educationStatus').find(([name]) => name === 'Tugallangan')?.[1] || 0, 'O‘qiyotgan': studying, '2027-yil bitiruvchilari': graduated2027 },
    employment,
    employmentDetails,
    educationBreakdown: { ...Object.fromEntries(countForms(forms, 'educationType')), ...educationDetails },
    interestDetails,
    interests: Object.fromEntries(countForms(forms, 'interests')),
    socialCategory: Object.fromEntries(countForms(forms, 'socialCategory')),
    registry: { 'Ijtimoiy reestrda': forms.filter(f => f.registryMember === true || f.registryMember === 'true').length, 'Ijtimoiy reestrda emas': forms.filter(f => f.registryMember !== true && f.registryMember !== 'true').length },
    disability: Object.fromEntries(countForms(forms, 'disabilityGroup')),
    mahalla: Object.fromEntries(countForms(forms, 'mahalla')),
    district: Object.fromEntries(countForms(forms, 'district')),
    street: Object.fromEntries(countForms(forms, 'street')),
    educationDetails: Object.fromEntries(countForms(forms, 'educationType')),
    forms
  };
}

app.get('/api/report/stats', auth, (req, res) => res.json(buildReport(getReportForms(req))));

function buildAreaRows(forms) {
  const grouped=new Map();
  for(const form of forms){
    const region=form.region||'Ko‘rsatilmagan',district=form.district||'Ko‘rsatilmagan',mahalla=form.mahalla||'Ko‘rsatilmagan';
    const key=JSON.stringify([region,district,mahalla]);
    if(!grouped.has(key))grouped.set(key,{region,district,mahalla,total:0,male:0,female:0,age14to17:0,age18to25:0,age26to30:0,school:0,professional:0,higher:0,unemployed:0,registry:0});
    const row=grouped.get(key),age=calculateAge(form.birthDate);row.total++;
    if(form.gender==='Erkak')row.male++;if(form.gender==='Ayol')row.female++;
    if(age>=14&&age<=17)row.age14to17++;else if(age>=18&&age<=25)row.age18to25++;else if(age>=26&&age<=30)row.age26to30++;
    if(form.educationType==='Umumiy o‘rta ta’lim')row.school++;
    if(form.educationType==='Professional ta’lim')row.professional++;
    if(form.educationType==='Oliy ta’lim'||form.educationType==='Oliy ta’limdan keyingi')row.higher++;
    if(String(form.employmentStatus||'').toLowerCase().includes('ishsiz'))row.unemployed++;
    if(form.registryMember===true||form.registryMember==='true')row.registry++;
  }
  return [...grouped.values()].sort((a,b)=>a.region.localeCompare(b.region,'uz')||a.district.localeCompare(b.district,'uz')||a.mahalla.localeCompare(b.mahalla,'uz'));
}
function filteredAreaRows(req){const filters=['region','district','mahalla'];return buildAreaRows(visibleForms(req.user)).filter(row=>filters.every(key=>!req.query[key]||row[key]===req.query[key]));}
app.get('/api/report/areas',auth,admin,(req,res)=>{const rows=filteredAreaRows(req);res.json({rows,summary:{areas:rows.length,total:rows.reduce((sum,row)=>sum+row.total,0),male:rows.reduce((sum,row)=>sum+row.male,0),female:rows.reduce((sum,row)=>sum+row.female,0),higher:rows.reduce((sum,row)=>sum+row.higher,0)}})});
app.get('/api/report/areas.xlsx',auth,admin,(req,res)=>{const rows=filteredAreaRows(req);const worksheet=XLSX.utils.json_to_sheet(rows.map(row=>({Viloyat:row.region,'Tuman / shahar':row.district,'Mahalla (MFY)':row.mahalla,'Jami yoshlar':row.total,Erkak:row.male,Ayol:row.female,'14–17':row.age14to17,'18–25':row.age18to25,'26–30':row.age26to30,Maktab:row.school,Professional:row.professional,'Oliy ta’lim':row.higher,Ishsiz:row.unemployed,Reyestr:row.registry})));worksheet['!cols']=[{wch:22},{wch:24},{wch:28},...Array(10).fill({wch:14})];const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,worksheet,'Tuman va MFY');res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename="tuman-mfy-tahlili.xlsx"');res.send(XLSX.write(workbook,{type:'buffer',bookType:'xlsx'}));});

app.get('/api/report/xlsx', auth, (req, res) => {
  const mode = String(req.query.mode || 'all');
  const forms = mode === 'filtered' ? getReportForms(req) : visibleForms(req.user);
  const report = buildReport(forms);
  const workbook = XLSX.utils.book_new();
  const addSheet = (name, rows, widths) => { const ws=XLSX.utils.aoa_to_sheet(rows); if(widths)ws['!cols']=widths.map(w=>({wch:w})); XLSX.utils.book_append_sheet(workbook,ws,name); return ws; };
  const regionNames=[...new Set(forms.map(form=>String(form.region||'').trim()).filter(Boolean))];
  const districtNames=[...new Set(forms.map(form=>String(form.district||'').trim()).filter(Boolean))];
  const reportRegion=(mode==='filtered'&&req.query.region)||(regionNames.length===1&&forms.every(form=>String(form.region||'').trim())?regionNames[0]:'Барча вилоятлар');
  const reportDistrict=(mode==='filtered'&&req.query.district)||(districtNames.length===1&&forms.every(form=>String(form.district||'').trim())?districtNames[0]:'Барча туманлар');

  const overviewRows=[
    ['«ЁШЛАР БАЛАНСИ» — УМУМИЙ ВА КЕСИМЛАР БЎЙИЧА СТАТИСТИК ҲИСОБОТ','','','','','','',''],
    [`Ҳудуд: ${reportRegion}, ${reportDistrict} | Филтр: ${mode==='filtered'?'Tanlangan filtr':'Барча'} | Ҳисобот санаси: ${new Date().toISOString().slice(0,10)}`,'','','','','','',''],
    ['','','','','','','',''],
    ['ЖАМИ СЎРОВНОМАДАН ЎТГАНЛАР','','ЭРКАКЛАР СОНИ','','АЁЛЛАР СОНИ','','ИЖТИМОИЙ РЕЕСТРДАГИЛАР',''],
    [report.total,'',report.gender?.Erkak||0,'',report.gender?.Ayol||0,'',report.registry?.['Ijtimoiy reestrda']||0,''],
    ['','','','','','','',''],
    ['1. ЁШ ГУРУҲЛАРИ КЕСИМИДА (14–30 ЁШ)','','','', '4. БАНДЛИК ҲОЛАТИ КЕСИМИДА','','',''],
    ['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)'],
  ];
  const ageRows=[['14–17 ёш гуруҳи',report.ageGroups['14-17']||0],['18–25 ёш гуруҳи',report.ageGroups['18-25']||0],['26–30 ёш гуруҳи',report.ageGroups['26-30']||0]];
  const jobs=[...Object.entries(report.employment||{}),...Object.entries(report.employmentDetails||{})];
  const max=Math.max(ageRows.length,jobs.length,10);
  for(let i=0;i<max;i++){const age=ageRows[i],job=jobs[i];if(i===3)overviewRows.push(['','ЖАМИ',report.total,report.total?1:'',job?i+1:'',job?.[0]||'',job?.[1]||0,report.total&&job?job[1]/report.total:'']);else if(age||job)overviewRows.push([age?i+1:'',age?.[0]||'',age?.[1]||0,report.total&&age?age[1]/report.total:'',job?i+1:'',job?.[0]||'',job?.[1]||0,report.total&&job?job[1]/report.total:''])}
  overviewRows.push(['','','','','','','',''],['2. ТАЪЛИМ МАЪЛУМОТИ КЕСИМИДА','','','','5. ИЖТИМОИЙ ҲОЛАТИ КЕСИМИДА','','',''],['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)']);
  const educationRows=[['Умумий ўрта таълим (Мактаб)',report.education?.['Maktab / umumiy o‘rta ta’lim']||0],['Профессионал таълим (Техникум/Коллеж/Лицей)',report.education?.['Professional ta’lim']||0],['Олий таълим (Бакалавр/Магистратура)',report.education?.['Oliy ta’lim']||0],...Object.entries(report.educationBreakdown||{}),['2027 йил битирувчилари',report.education?.['2027-yil bitiruvchilari']||0]];
  const socialRows=Object.entries(report.socialCategory||{});
  const max2=Math.max(educationRows.length,socialRows.length);
  for(let i=0;i<max2;i++){const e=educationRows[i],s=socialRows[i];overviewRows.push([e?i+1:'',e?.[0]||'',e?.[1]||0,report.total&&e?e[1]/report.total:'',s?i+1:'',s?.[0]||'',s?.[1]||0,report.total&&s?s[1]/report.total:''])}
  overviewRows.push(['','ЖАМИ',report.total,report.total?1:'','','ЖАМИ',report.total,report.total?1:''],['','','','','','','',''],['3. ҚИЗИҚИШЛАРИ ЙЎНАЛИШИ КЕСИМИДА','','','','6. ИЖТИМОИЙ РЕЕСТР ҲОЛАТИ','','',''],['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)']);
  const interestRows=[...Object.entries(report.interests||{}),...Object.entries(report.interestDetails||{})];const registryRows=Object.entries(report.registry||{});const max3=Math.max(interestRows.length,registryRows.length);
  for(let i=0;i<max3;i++){const k=interestRows[i],r=registryRows[i];overviewRows.push([k?i+1:'',k?.[0]||'',k?.[1]||0,report.total&&k?k[1]/report.total:'',r?i+1:'',r?.[0]||'',r?.[1]||0,report.total&&r?r[1]/report.total:''])}
  const overviewSheet=addSheet('Умумий статистик ҳисобот',overviewRows,[7,38,14,14,7,38,14,14]);overviewSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:7}}];overviewSheet['!autofilter']={ref:`A1:H${overviewRows.length}`};
  for(let row=8;row<overviewRows.length;row++)for(const column of [3,7]){const cell=overviewSheet[XLSX.utils.encode_cell({r:row,c:column})];if(cell?.t==='n')cell.z='0.00%';}

  const mahallaNames=['Самарқанд','Ўзбек','Катта-равот','Ачамайли','Наврўз','Маданият','Жўробод','Чавлисой','Бунёдкор','Бешкапа','Қўлдоштепа','Дўстлик','Бўка','Қўчқорсўйган','Қулдироқ','Янгиқўрғон','Паркент','Кийикчи','Истиқлол','Мой-тепа','Жағалбайли','Янги-обод','Чўлобод','Бўстон','Новобод','Қорақўйли','Олтиш','Ўрта-тепа','Қорақудуқ','Хўжақўрғон','Тошлоқ','Даштобод','Кўкорол','Мирзабек','Ровот','Бахмал','Янги-ҳаёт','Рамадон'];
  const mahallaRows=[['МАҲАЛЛАЛАР КЕСИМИДА ЙИҒМА ЖАДВАЛ','','','','','','','','','','','','','',''],['Ҳар бир маҳалла бўйича кўрсаткичлар тўғридан-тўғри анкеталар базасидан ҳисобланади','','','','','','','','','','','','','',''],['','','','','','','','','','','','','','',''],['№','Маҳалла (МФЙ) номи','Жами ёшлар','Эркак','Аёл','14–17 ёш','18–25 ёш','26–30 ёш','Мактаб','Профессионал таълим','Олий таълим','Ишсиз','Норасмий банд','Ижтимоий реестр','Ногирон']];
  const normalizeMahalla=value=>String(value||'').trim().toLowerCase().replace(/[‘’ʼ'`\s-]/g,'');
  const latinNames=GEOGRAPHY.mahallas['Bo‘ka tumani'];
  const groups=mahallaNames.map((name,index)=>({name,aliases:[normalizeMahalla(name),normalizeMahalla(latinNames[index])],forms:[]}));
  const bukaDistricts=new Set(['Bo‘ka','Bo‘ka tumani','Бўка','Бўка тумани'].map(normalizeMahalla));
  const extraGroups=new Map();
  for(const form of forms){const name=String(form.mahalla||'').trim()||'Ko‘rsatilmagan',key=normalizeMahalla(name),district=String(form.district||'').trim(),region=String(form.region||'').trim();let group=(!district||bukaDistricts.has(normalizeMahalla(district)))?groups.find(item=>item.aliases.includes(key)):null;if(!group){const location=JSON.stringify([normalizeMahalla(region),normalizeMahalla(district),key]);group=extraGroups.get(location);if(!group){group={name:district?`${name} (${district}${region?', '+region:''})`:name,aliases:[],forms:[]};extraGroups.set(location,group);groups.push(group)}}group.forms.push(form)}
  groups.forEach(({name,forms:rows},i)=>{const age=(range)=>rows.filter(f=>{const value=calculateAge(f.birthDate);return value!==null&&(range==='14-17'?value>=14&&value<=17:range==='18-25'?value>=18&&value<=25:value>=26&&value<=30)}).length;mahallaRows.push([i+1,name,rows.length,rows.filter(f=>f.gender==='Erkak').length,rows.filter(f=>f.gender==='Ayol').length,age('14-17'),age('18-25'),age('26-30'),rows.filter(f=>f.educationType==='Umumiy o‘rta ta’lim').length,rows.filter(f=>f.educationType==='Professional ta’lim').length,rows.filter(f=>f.educationType==='Oliy ta’lim'||f.educationType==='Oliy ta’limdan keyingi').length,rows.filter(f=>f.employmentStatus==='Ishsiz').length,rows.filter(f=>f.employmentStatus==='Norasmi band'||f.employmentStatus==='Норасмий банд').length,rows.filter(f=>f.registryMember===true||f.registryMember==='true').length,rows.filter(f=>!!f.disabilityGroup).length])});
  const mahallaSheet=addSheet('Маҳаллалар кесимида',mahallaRows,[7,24,12,10,10,12,12,12,10,16,12,10,14,16,10]);mahallaSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:14}},{s:{r:1,c:0},e:{r:1,c:14}}];mahallaSheet['!autofilter']={ref:`A4:O${mahallaRows.length}`};

  const youthHeaders=['№','Ф.И.Ш.','Жинси','МФЙ номи','Кўча ва уй манзили','Рўйхат тури','Туғилган санаси','Ёши','Ёш тоифаси','Телефон рақами','Паспорт / ID-карта ва ЖШШИР','Ҳарбий хизмат ҳолати','Бандлик асосий тоифаси','Бандлик батафсил тури','Чет давлат / Ташкилот','Тадбиркорлик / Ўзини банд қилиш','Таълим ҳолати','Муассаса тури','Таълим даражаси ва ички йўналиш','Ўқув муассасаси, мутахассислик ва босқич','2027-йил битирувчиси','Қизиқиш йўналиши','Қизиқиш тури (батафсил)','Ижтимоий тоифаси (устувор)','Ногиронлик гуруҳи','Ижтимоий реестрда','Тавсия этиладиган ёрдам','Мос тушувчи ижтимоий тоифа (ВМ-78)'];
  const youthRows=[['«ЁШЛАР БАЛАНСИ» — АНКЕТА МАЪЛУМОТЛАРИ','','','','','','','','','','','','','','','','','','','','','','','','',''],['Ҳисобот санаси: '+new Date().toISOString().slice(0,10)+' | Фильтр ҳолати: '+(mode==='filtered'?'Танланган филтр':'Барча МФЙ, Барча ёшлар, Барча таълим, Барча бандлик, Барча жинслар'),'','','','','','','','','','','','','','','','','','','','','','','',''],['I. УМУМИЙ МАЪЛУМОТЛАР','','','','','','','','','','II. БАНДЛИК ҲОЛАТИ','','','','III. ТАЪЛИМ МАЪЛУМОТИ','','','','IV. ҚИЗИҚИШЛАРИ','V. ИЖТИМОИЙ ҲОЛАТИ','VI. ИЖТИМОИЙ РЕЕСТР'],youthHeaders];
  forms.forEach((form,i)=>{
    const age=calculateAge(form.birthDate)??'';
    const group=age>=14&&age<=17?'14-17':age>=18&&age<=25?'18-25':age>=26&&age<=30?'26-30':'Бошқа';
    const employmentDetails=[form.workWish,form.migrationStatus,form.migrationPurpose].filter(Boolean).join(' / ');
    const businessDetails=form.otherOfficialType||'';
    const educationDetails=[form.educationType,form.generalEducationType,form.professionalEducationType,form.higherEducationLevel,form.postgraduateInstitution,form.postgraduateSpeciality].filter(Boolean).join(' / ');
    youthRows.push([i+1,form.fullName||'',form.gender||'',form.mahalla||'',`${form.street||''}${form.house?', '+form.house+'-уй':''}${form.apartment?', хонадон '+form.apartment:''}`,form.residenceStatus||'',form.birthDate||'',age,group,form.phone||'',`${form.passport||''} / ${form.pinfl||''}`,form.militaryStatus?`${form.militaryStatus}${form.militaryWish?` (${form.militaryWish})`:''}${form.militaryTerm?`, ${form.militaryTerm}`:''}`:'—',form.employmentStatus||'',employmentDetails||'—',form.migrationCountry||'—',businessDetails||'—',form.educationStatus||'',form.institutionType||'—',educationDetails||'—',`${form.educationInstitution||''}${form.course?', '+form.course:''}${form.speciality?', '+form.speciality:''}`,form.graduate2027Type||(isTrue(form.graduate2027)?'Ҳа':'Йўқ'),form.interests||'',[form.sportInterest,form.interestOther].filter(Boolean).join(' / ')||'—',form.socialCategory||'',form.disabilityGroup||'',isTrue(form.registryMember)?'Ҳа':'Йўқ',form.assistanceType||'—',form.socialCategoryRegister||'—']);
  });
  youthRows.push(['ЖАМИ',`${forms.length} нафар ёш`,'','','','','','','','','','','','','','','','','','','','','','','','']);
  const youthSheet=addSheet('Ёшлар рўйхати (Анкета)',youthRows,[7,28,12,18,24,14,14,8,12,20,26,18,22,25,20,24,18,18,28,32,14,24,24,28,18,18,28,34]);youthSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:27}},{s:{r:1,c:0},e:{r:1,c:27}}];youthSheet['!autofilter']={ref:`A4:AB${youthRows.length}`};

  const allFields=[...new Set(forms.flatMap(form=>Object.keys(form)))];
  const allRows=[allFields,...forms.map(form=>allFields.map(field=>{const value=form[field];return value===null||value===undefined?'':typeof value==='object'?JSON.stringify(value):value;}))];
  const allSheet=addSheet('Анкета барча майдонлар',allRows,allFields.map(()=>20));
  if(allFields.length)allSheet['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:allRows.length-1,c:allFields.length-1}})};

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="yoshlar-hisoboti-${mode === 'filtered' ? 'filtrlangan' : 'toliq'}-${new Date().toISOString().slice(0,10)}.xlsx"`);
  res.send(buffer);
});

app.get('/api/report/csv', auth, (req,res)=>{ const forms=getReportForms(req); const fields=['id','fullName','gender','birthDate','pinfl','passport','phone','region','district','mahalla','street','employmentStatus','educationStatus','educationType','educationInstitution','interests','socialCategory','disabilityGroup','registryMember','status','createdAt']; const rows=forms.map(form=>fields.map(field=>`"${String(form[field]??'').replace(/"/g,'""')}"`).join(',')); res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="yoshlar-hisoboti.csv"');res.send('\ufeff'+fields.join(',')+'\n'+rows.join('\n')); });

app.listen(PORT,()=>console.log(`MOS Yoshlar platformasi: http://localhost:${PORT}`));
