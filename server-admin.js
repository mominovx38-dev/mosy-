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
const DATA = path.join(__dirname, 'data');
const USERS = path.join(DATA, 'users.json');
const FORMS = path.join(DATA, 'forms.json');
const PEOPLE = path.join(DATA, 'people.json');
const SETTINGS = path.join(DATA, 'settings.json');
const REFERRALS = path.join(DATA, 'referrals.json');
fs.mkdirSync(DATA, { recursive: true });

const read = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
const sessions = new Map();
const hash = password => { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex')}`; };
const verify = (password, stored) => { if (!stored?.includes(':')) return false; const [salt, expected] = stored.split(':'); const actual = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'); return expected.length === actual.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual)); };

if (!fs.existsSync(USERS)) write(USERS, []);
app.use(express.json({ limit: '10mb' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use('/assets', express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'public')));

function auth(req, res, next) { const token = req.headers.authorization?.replace(/^Bearer /, '') || req.query.token; const user = token && sessions.get(token); if (!user) return res.status(401).json({ error: 'Tizimga kirish kerak' }); req.user = user; next(); }
function admin(req, res, next) { if (!['superadmin', 'admin'].includes(req.user.role)) return res.status(403).json({ error: 'Administrator huquqi kerak' }); next(); }

app.post('/api/register', (req, res) => {
  const users = read(USERS, []);
  const login = String(req.body.login || '').trim().toLowerCase();
  if (!login || !req.body.password) return res.status(400).json({ error: 'Login va parol majburiy' });
  if (users.some(user => user.login.toLowerCase() === login)) return res.status(409).json({ error: 'Bu login band' });
  const first = users.length === 0;
  const user = { id: Date.now(), login, password: hash(String(req.body.password)), name: String(req.body.name || '').trim(), role: first ? 'superadmin' : 'operator', active: first, pending: !first, region: req.body.region || '', district: req.body.district || '', mahalla: req.body.mahalla || '', editLimit: Number(req.body.editLimit ?? 3), faceDescriptor: Array.isArray(req.body.faceDescriptor) ? req.body.faceDescriptor : null, faceImage: req.body.faceImage || '', faceRegisteredAt: req.body.faceRegisteredAt || null, createdAt: new Date().toISOString() };
  users.push(user); write(USERS, users);
  if (first) {
    const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { id: user.id, login: user.login, name: user.name, role: user.role, editLimit: 999, mahalla: user.mahalla });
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
  const token = crypto.randomBytes(32).toString('hex');
  const session = { id: user.id, login: user.login, name: user.name, role: user.role, editLimit: user.editLimit ?? 3, mahalla: user.mahalla || '' };
  sessions.set(token, session); res.json({ token, user: session });
});
app.post('/api/users/:id/face', auth, admin, (req, res) => { const users=read(USERS,[]); const index=users.findIndex(user=>String(user.id)===req.params.id); if(index<0)return res.status(404).json({error:'Foydalanuvchi topilmadi'}); users[index].faceDescriptor=Array.isArray(req.body.descriptor)?req.body.descriptor:null; users[index].faceImage=req.body.image||''; users[index].faceRegisteredAt=req.body.registeredAt||new Date().toISOString(); write(USERS,users); res.json({ok:true,faceRegisteredAt:users[index].faceRegisteredAt}); });
app.delete('/api/users/:id/face', auth, admin, (req, res) => { const users=read(USERS,[]); const index=users.findIndex(user=>String(user.id)===req.params.id); if(index<0)return res.status(404).json({error:'Foydalanuvchi topilmadi'}); users[index].faceDescriptor=null; users[index].faceImage=''; users[index].faceRegisteredAt=null; write(USERS,users); res.json({ok:true}); });

function euclidean(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return Infinity;let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;return Math.sqrt(sum)}
app.post('/api/face-login', (req, res) => { const descriptor=req.body.descriptor; if(!Array.isArray(descriptor)||descriptor.length<128)return res.status(400).json({error:'Yuz namunasini o‘qing'}); const users=read(USERS,[]).filter(user=>user.active&&Array.isArray(user.faceDescriptor)); let best=null,distance=Infinity; for(const user of users){const d=euclidean(descriptor,user.faceDescriptor);if(d<distance){distance=d;best=user}} if(!best||distance>0.48)return res.status(401).json({error:'Yuz tanilmadi',distance}); const token=crypto.randomBytes(32).toString('hex'); const session={id:best.id,login:best.login,name:best.name,role:best.role,editLimit:best.editLimit??3,mahalla:best.mahalla||''};sessions.set(token,session);res.json({token,user:session,distance}); });

app.post('/api/logout', auth, (req, res) => { for (const [token, user] of sessions) if (user.id === req.user.id) sessions.delete(token); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json(req.user));

app.get('/api/users', auth, admin, (req, res) => res.json(read(USERS, []).map(({ password, ...user }) => user)));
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
app.delete('/api/users/:id', auth, admin, (req, res) => { if (req.params.id === '1') return res.status(400).json({ error: 'Bosh administratorni o‘chirish mumkin emas' }); write(USERS, read(USERS, []).filter(user => String(user.id) !== req.params.id)); res.json({ ok: true }); });

app.get('/api/settings', auth, (req, res) => res.json(read(SETTINGS, { streets: [], interests: [], socialCategories: [], telegramBotToken: '', telegramChatId: '', gmailUser: '', gmailPassword: '', gmailTo: '' })));
app.post('/api/settings', auth, admin, (req, res) => { write(SETTINGS, req.body); res.json({ ok: true }); });

app.get('/api/people', auth, (req, res) => res.json(read(PEOPLE, [])));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
app.post('/api/import', auth, admin, upload.single('file'), (req, res) => {
  try { if (!req.file) return res.status(400).json({ error: 'Fayl tanlanmagan' }); const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true }); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' }); const get = (row, keys) => { for (const key of keys) { const found = Object.keys(row).find(k => normalize(k) === normalize(key)); if (found) return String(row[found] ?? '').trim(); } return ''; }; const people = read(PEOPLE, []); const keys = new Set(people.map(p => normalize(p.pinfl || p.passport)).filter(Boolean)); let imported = 0; for (const row of rows) { const person = { fullName:get(row,['F.I.Sh','FISH','Ф.И.О']), pinfl:get(row,['JSHSHIR','PINFL','ЖШШИР']), passport:get(row,['Passport','Pasport','ID karta','Паспорт']), birthDate:get(row,['Tugilgan sana','Дата рождения']), gender:get(row,['Jinsi','Пол']), region:get(row,['Hudud','Viloyat']), district:get(row,['Tuman','Tuman shahar','Район']), mahalla:get(row,['MFY','Mahalla']), street:get(row,['Kocha','Улица']), house:get(row,['Uy']), apartment:get(row,['Xona']), phone:get(row,['Telefon','Telefon raqami']) }; const key = normalize(person.pinfl || person.passport); if (key && !keys.has(key)) { keys.add(key); people.push(person); imported++; } } write(PEOPLE, people); res.json({ imported, total: people.length }); } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/forms', auth, (req, res) => res.json(read(FORMS, [])));
app.get('/api/stats', auth, (req, res) => {
  const forms = read(FORMS, []); const people = read(PEOPLE, []); const today = new Date().toISOString().slice(0, 10);
  const count = key => Object.entries(forms.reduce((map, form) => { const value = form[key] || 'Ko‘rsatilmagan'; map[value] = (map[value] || 0) + 1; return map; }, {})).sort((a,b) => b[1] - a[1]);
  res.json({ people:people.length, forms:forms.length, today:forms.filter(form => String(form.createdAt || '').startsWith(today)).length, gender:count('gender'), educationType:count('educationType'), educationStatus:count('educationStatus'), employmentStatus:count('employmentStatus'), socialCategory:count('socialCategory'), disabilityGroup:count('disabilityGroup'), interests:count('interests'), region:count('region'), district:count('district'), mahalla:count('mahalla'), street:count('street') });
});

app.post('/api/forms', auth, (req, res) => {
  const forms = read(FORMS, []); const identity = normalize(req.body.pinfl || req.body.passport);
  if (identity && forms.some(form => normalize(form.pinfl || form.passport) === identity)) return res.status(409).json({ error: 'Bu shaxsning anketasi allaqachon mavjud' });
  const saved = { id:Date.now(), createdAt:new Date().toISOString(), editCount:0, createdBy:req.user.login, status:'Qabul qilinmagan', ...req.body }; forms.push(saved); write(FORMS, forms);
  res.json(saved);
});
app.put('/api/forms/:id', auth, (req, res) => { const forms = read(FORMS, []); const index = forms.findIndex(form => String(form.id) === req.params.id); if (index < 0) return res.status(404).json({ error: 'Anketa topilmadi' }); const limit = req.user.role === 'superadmin' ? 999 : req.user.editLimit ?? 3; if ((forms[index].editCount || 0) >= limit) return res.status(403).json({ error: `Tahrirlash limiti tugadi: ${limit} marta` }); forms[index] = { ...forms[index], ...req.body, editCount:(forms[index].editCount || 0)+1, updatedAt:new Date().toISOString(), updatedBy:req.user.login }; write(FORMS, forms); res.json(forms[index]); });
app.delete('/api/forms/:id', auth, admin, (req, res) => { write(FORMS, read(FORMS, []).filter(form => String(form.id) !== req.params.id)); res.json({ ok:true }); });

app.post('/api/referrals/:id/send', auth, (req, res) => { const forms = read(FORMS, []); const form = forms.find(item => String(item.id) === req.params.id); if (!form) return res.status(404).json({ error:'Anketa topilmadi' }); const referrals = read(REFERRALS, []); const referral={ id:Date.now(), formId:form.id, mahalla:req.body.mahalla || form.mahalla, note:req.body.note || '', sentBy:req.user.login, status:'Yuborildi', createdAt:new Date().toISOString() }; referrals.push(referral); write(REFERRALS, referrals); form.status='Mahallaga yuborildi'; write(FORMS, forms); res.json(referral); });
app.get('/api/referrals', auth, (req, res) => res.json(read(REFERRALS, [])));
app.put('/api/referrals/:id/accept', auth, (req, res) => { const referrals=read(REFERRALS, []); const referral=referrals.find(item=>String(item.id)===req.params.id); if(!referral)return res.status(404).json({error:'Yuborish topilmadi'}); referral.status='Qabul qilindi'; referral.acceptedBy=req.user.login; referral.acceptedAt=new Date().toISOString(); write(REFERRALS, referrals); const forms=read(FORMS, []); const form=forms.find(item=>String(item.id)===String(referral.formId)); if(form){form.status='Mahalladan qabul qilindi';write(FORMS,forms);} res.json(referral); });

function createPdf(form) {
  return new Promise((resolve,reject)=>{
    const doc=new PDFDocument({size:'A4',margin:36,bufferPages:true});
    const chunks=[];
    doc.on('data',chunk=>chunks.push(chunk));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);
    const fonts=['C:\\Windows\\Fonts\\arial.ttf','C:\\Windows\\Fonts\\arialuni.ttf','C:\\Windows\\Fonts\\segoeui.ttf'];
    const font=fonts.find(file=>fs.existsSync(file));
    if(font){doc.registerFont('Blank',font);doc.registerFont('BlankBold',font);doc.font('Blank');}
    const section=title=>{doc.moveDown(0.18);doc.rect(36,doc.y,523,18).fill('#dfeaf4').fillColor('#111827');doc.fontSize(9).font(font?'BlankBold':'Helvetica-Bold').text(title,42,doc.y-14,{width:510})};
    const pair=(leftLabel,leftValue,rightLabel,rightValue)=>{const y=doc.y;const h=32;doc.rect(36,y,523,h).stroke();doc.moveTo(297.5,y).lineTo(297.5,y+h).stroke();doc.fontSize(8).font(font?'BlankBold':'Helvetica-Bold').text(leftLabel,42,y+5,{width:248,continued:false});doc.font(font?'Blank':'Helvetica').text(leftValue||'—',42,y+17,{width:248,ellipsis:true});doc.font(font?'BlankBold':'Helvetica-Bold').text(rightLabel,304,y+5,{width:248,continued:false});doc.font(font?'Blank':'Helvetica').text(rightValue||'—',304,y+17,{width:248,ellipsis:true});doc.moveDown(0.7)};
    const full=(label,value)=>{const y=doc.y,h=32;doc.rect(36,y,523,h).stroke();doc.fontSize(8).font(font?'BlankBold':'Helvetica-Bold').text(label,42,y+5,{width:510});doc.font(font?'Blank':'Helvetica').text(value||'—',42,y+17,{width:510,ellipsis:true});doc.moveDown(0.7)};

    doc.fontSize(16).font(font?'BlankBold':'Helvetica-Bold').text('“ЁШлар БАЛАНСИ”ни шакллантириш бўйича АНКЕТА (14-30 ёш)',{align:'center'});
    doc.moveDown(0.18).fontSize(9).font(font?'Blank':'Helvetica').text(`MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${form.id}`,{align:'right'});
    section('I. УМУМИЙ МАЪЛУМОТЛАР');full('1. Ф.И.Ш.',form.fullName);pair('1.1. Жинси',`${form.gender||'—'} (${form.gender==='Erkak'?'☒ Эркак  ☐ Аёл':'☐ Эркак  ☒ Аёл'})`,'3. Туғилган санаси',form.birthDate);pair('4. Телефон',form.phone,'5. Паспорт / ID-карта',form.passport);full('5.1. ЖШШИР',form.pinfl);pair('Ҳудуд',form.region,'Туман / шаҳар',form.district);pair('МФЙ',form.mahalla,'Кўча / уй / хонадон',[form.street,form.house,form.apartment].filter(Boolean).join(' / '));full('2. Яшаш манзили ҳоли',form.residenceStatus||'—');
    section('II. БАНДЛИК ҲОЛАТИ');pair('Бандлик холати',form.employmentStatus,'Ишлаш истаги',form.workWish);pair('Миграция',form.migrationStatus,'Қайси чет давлат',form.migrationCountry);
    section('III. ТАЪЛИМ МАЪЛУМОТИ');pair('Таълим ҳолати',form.educationStatus,'Таълим тури',form.educationType);pair('Муассаса',form.educationInstitution,'Мутахассислик',form.speciality);pair('Босқич',form.course,'2027-йил битирувчиси',form.graduate2027?'☒ Ха':'☐ Ха');
    section('IV. ҚИЗИҚИШЛАРИ БЎЙИЧА');full('19. Йўналиш',form.interests);full('Изоҳ',form.interestOther);
    section('V. ИЖТИМОИЙ ҲОЛАТИ');pair('Ижтимоий тоифа',form.socialCategory,'Ногиронлик гуруҳи',form.disabilityGroup);
    section('VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ');pair('Ижтимоий реестрда',form.registryMember?'☒ Ха  ☐ Йўқ':'☐ Ха  ☒ Йўқ','Ёрдам тури',form.assistanceType);full('Мос ижтимоий тоифа',form.socialCategoryRegister);
    doc.end();
  });
}

app.get('/api/forms/:id/view', auth, (req,res)=>{
  const form=read(FORMS,[]).find(item=>String(item.id)===req.params.id);
  if(!form)return res.status(404).send('Anketa topilmadi');
  const escape=value=>String(value||'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const check=(a,b)=>a===b?'☒':'☐';
  const html=`<!doctype html><html lang="uz-Cyrl"><head><meta charset="utf-8"><title>Anketa ${escape(form.fullName)}</title><style>@page{size:A4;margin:10mm}@media print{button{display:none}.page{box-shadow:none}}body{margin:0;background:#e8edf2;font-family:"Segoe UI",Arial,sans-serif;color:#111}.toolbar{position:sticky;top:0;background:#102a43;color:#fff;padding:10px 20px;text-align:right}.toolbar button{border:0;border-radius:5px;background:#176ea5;color:#fff;padding:9px 13px;margin-left:6px}.page{width:210mm;min-height:297mm;margin:10mm auto;background:#fff;padding:12mm 13mm;box-sizing:border-box;box-shadow:0 8px 30px #8e9aa5}.title{text-align:center;font-size:16px;font-weight:800;margin:0}.sub{text-align:right;font-size:10px;margin:8px 0}.section{background:#e8edf5;text-align:center;font-weight:800;padding:7px;margin:10px 0 4px}.row{display:grid;grid-template-columns:1fr 1fr;border:1px solid #aeb7c1;border-bottom:0}.row:last-child{border-bottom:1px solid #aeb7c1}.cell{border-right:1px solid #aeb7c1;padding:6px 8px;font-size:11px;min-height:28px}.cell:last-child{border-right:0}.wide{grid-column:1/-1}.label{font-weight:800}.value{border-bottom:1px solid #777;display:inline-block;min-width:140px;padding:1px 4px}.list{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;padding:6px 8px;border:1px solid #aeb7c1;border-bottom:0;font-size:11px}.list:last-child{border-bottom:1px solid #aeb7c1}</style></head><body><div class="toolbar"><button onclick="window.print()">Chop etish / PDF</button><button onclick="window.close()">Yopish</button></div><div class="page"><p class="title">“ЁШлар БАЛАНСИ”ни шакллантириш бўйича АНКЕТА (14-30 ёш)</p><p class="sub">MOS YOSHlar agentligi | 2027 raqamli hatlov | № ${escape(form.id)}</p><div class="section">I. УМУМИЙ МАЪЛУМОТЛАР</div><div class="row"><div class="cell wide"><span class="label">1. Ф.И.Ш.</span> <span class="value">${escape(form.fullName)}</span></div></div><div class="row"><div class="cell"><span class="label">1.1. Жинси:</span> Эркак ${check(form.gender,'Erkak')}  Аёл ${check(form.gender,'Ayol')}</div><div class="cell"><span class="label">3. Туғилган санаси:</span> <span class="value">${escape(form.birthDate)}</span></div></div><div class="row"><div class="cell"><span class="label">4. Телефон:</span> <span class="value">${escape(form.phone)}</span></div><div class="cell"><span class="label">5. Паспорт / ID-карта:</span> <span class="value">${escape(form.passport)}</span></div></div><div class="row"><div class="cell wide"><span class="label">5.1. ЖШШИР:</span> <span class="value">${escape(form.pinfl)}</span></div></div><div class="row"><div class="cell"><span class="label">Ҳудуд:</span> <span class="value">${escape(form.region)}</span></div><div class="cell"><span class="label">Туман / шаҳар:</span> <span class="value">${escape(form.district)}</span></div></div><div class="row"><div class="cell"><span class="label">МФЙ:</span> <span class="value">${escape(form.mahalla)}</span></div><div class="cell"><span class="label">Кўча / уй / хонадон:</span> <span class="value">${escape([form.street,form.house,form.apartment].filter(Boolean).join(' / '))}</span></div></div><div class="row"><div class="cell wide"><span class="label">Ro‘yxat holati:</span> Доимий ${check(form.residenceStatus,'Doimiy')}  Вақтинча ${check(form.residenceStatus,'Vaqtincha')}  Рўйхатдан ўтмаган ${check(form.residenceStatus,'Ro‘yxatdan o‘tmagan')}</div></div><div class="section">II. БАНДЛИК ҲОЛАТИ</div><div class="list"><div><b>7-17. Бандлик:</b> ${escape(form.employmentStatus)}</div><div><b>Ишлаш истаги:</b> ${escape(form.workWish)}</div><div><b>Миграция:</b> ${escape(form.migrationStatus)}</div><div><b>Қайси чет давлат:</b> ${escape(form.migrationCountry)}</div></div><div class="section">III. ТАЪЛИМ МАЪЛУМОТИ</div><div class="row"><div class="cell"><span class="label">18. Таълим ҳолати:</span> <span class="value">${escape(form.educationStatus)}</span></div><div class="cell"><span class="label">Таълим тури:</span> <span class="value">${escape(form.educationType)}</span></div></div><div class="row"><div class="cell"><span class="label">Муассаса:</span> <span class="value">${escape(form.educationInstitution)}</span></div><div class="cell"><span class="label">Мутахассислик:</span> <span class="value">${escape(form.speciality)}</span></div></div><div class="row"><div class="cell"><span class="label">Босқич:</span> <span class="value">${escape(form.course)}</span></div><div class="cell"><span class="label">2027-йил битирувчиси:</span> ${form.graduate2027?'☒':'☐'} Ha / ${form.graduate2027?'☐':'☒'} Yo‘q</div></div><div class="section">IV. ҚИЗИҚИШЛАРИ БЎЙИЧА</div><div class="row"><div class="cell wide"><span class="label">19. Йўналиш:</span> <span class="value">${escape(form.interests)}</span><br><span class="label">Изоҳ:</span> <span class="value">${escape(form.interestOther)}</span></div></div><div class="section">V. ИЖТИМОИЙ ҲОЛАТИ</div><div class="row"><div class="cell"><span class="label">20. Ижтимоий тоифа:</span> <span class="value">${escape(form.socialCategory)}</span></div><div class="cell"><span class="label">Ногиронлик гуруҳи:</span> <span class="value">${escape(form.disabilityGroup)}</span></div></div><div class="section">VI. ИЖТИМОИЙ РЕЕСТРДАГИ ОИЛА ФАРЗАНДИ</div><div class="row"><div class="cell"><span class="label">Реестрда:</span> Ха ${form.registryMember?'☒':'☐'}  Йўқ ${form.registryMember?'☐':'☒'}</div><div class="cell"><span class="label">Ёрдам тури:</span> <span class="value">${escape(form.assistanceType)}</span></div></div><div class="row"><div class="cell wide"><span class="label">Мос ижтимоий тоифа:</span> <span class="value">${escape(form.socialCategoryRegister)}</span></div></div></div></body></html>`;
  res.setHeader('Content-Type','text/html; charset=utf-8');res.send(html);
});

app.get('/api/forms/:id/pdf', auth, async (req,res)=>{ const form=read(FORMS,[]).find(item=>String(item.id)===req.params.id); if(!form)return res.status(404).send('Topilmadi'); const pdf=await createPdf(form); res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',req.query.preview==='1'?`inline; filename="anketa-${form.id}.pdf"`:`attachment; filename="anketa-${form.id}.pdf"`);res.send(pdf); });
app.post('/api/forms/:id/send-all', auth, async (req,res)=>{ const form=read(FORMS,[]).find(item=>String(item.id)==req.params.id); if(!form)return res.status(404).json({error:'Anketa topilmadi'}); const settings=read(SETTINGS,{}); const pdf=await createPdf(form); const sent=[]; const errors=[]; if(settings.gmailUser&&settings.gmailPassword&&settings.gmailTo){try{const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:settings.gmailUser,pass:settings.gmailPassword}});await transport.sendMail({from:`MOS Yoshlar 2027 <${settings.gmailUser}>`,to:settings.gmailTo,subject:`Raqamli hatlov — ${form.fullName}`,text:`F.I.Sh.: ${form.fullName}\nJSHSHIR: ${form.pinfl||'-'}\nTelefon: ${form.phone||'-'}`,attachments:[{filename:`anketa-${form.fullName}-${form.id}.pdf`,content:pdf,contentType:'application/pdf'}]});sent.push('Gmail');}catch(error){errors.push(`Gmail: ${error.message}`)}} if(settings.telegramBotToken&&settings.telegramChatId){try{const formData=new FormData();formData.append('chat_id',settings.telegramChatId);formData.append('caption',`MOS Yoshlar 2027\n${form.fullName}\nJSHSHIR: ${form.pinfl||'-'}\nTelefon: ${form.phone||'-'}`);formData.append('document',new Blob([pdf],{type:'application/pdf'}),`anketa-${form.fullName}-${form.id}.pdf`);const response=await fetch(`https://api.telegram.org/bot${settings.telegramBotToken}/sendDocument`,{method:'POST',body:formData});if(!response.ok)throw new Error('Telegram xatosi yoki bot tokeni noto‘g‘ri');sent.push('Telegram');}catch(error){errors.push(`Telegram: ${error.message}`)}} res.json({ok:sent.length>0,sent,errors}); });

function getReportForms(req) {
  const source = read(FORMS, []);
  const { mahalla, ageGroup, educationType, employmentStatus, gender, socialCategory, dateFrom, dateTo, interest } = req.query;
  return source.filter(form => {
    if (mahalla && form.mahalla !== mahalla) return false;
    if (gender && form.gender !== gender) return false;
    if (educationType && form.educationType !== educationType) return false;
    if (employmentStatus && form.employmentStatus !== employmentStatus) return false;
    if (socialCategory && form.socialCategory !== socialCategory) return false;
    if (interest && form.interests !== interest) return false;
    if (dateFrom && String(form.createdAt || '').slice(0, 10) < dateFrom) return false;
    if (dateTo && String(form.createdAt || '').slice(0, 10) > dateTo) return false;
    if (ageGroup) {
      const birth = new Date(form.birthDate);
      if (Number.isNaN(birth.getTime())) return false;
      const age = new Date().getFullYear() - birth.getFullYear();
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
  let graduated2027 = 0;
  let studying = 0;
  for (const form of forms) {
    const birth = new Date(form.birthDate);
    if (!Number.isNaN(birth.getTime())) {
      const age = new Date().getFullYear() - birth.getFullYear();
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
    if (form.graduate2027) graduated2027++;
    if (String(form.educationStatus || '').toLowerCase().includes('o‘qimoqda') || form.educationStatus === 'Tugallanmagan') studying++;

    const job = form.employmentStatus || 'Ko‘rsatilmagan';
    employment[job] = (employment[job] || 0) + 1;
  }
  return {
    total: forms.length,
    gender: Object.fromEntries(countForms(forms, 'gender')),
    ageGroups,
    education: { ...education, 'Tugallangan': countForms(forms, 'educationStatus').find(([name]) => name === 'Tugallangan')?.[1] || 0, 'O‘qiyotgan': studying, '2027-yil bitiruvchilari': graduated2027 },
    employment,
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

app.get('/api/report/xlsx', auth, (req, res) => {
  const mode = String(req.query.mode || 'all');
  const forms = mode === 'filtered' ? getReportForms(req) : read(FORMS, []);
  const report = buildReport(forms);
  const workbook = XLSX.utils.book_new();
  const addSheet = (name, rows, widths) => { const ws=XLSX.utils.aoa_to_sheet(rows); if(widths)ws['!cols']=widths.map(w=>({wch:w})); XLSX.utils.book_append_sheet(workbook,ws,name); return ws; };

  const overviewRows=[
    ['«ЁШЛАР БАЛАНСИ» — УМУМИЙ ВА КЕСИМЛАР БЎЙИЧА СТАТИСТИК ҲИСОБОТ','','','','','','',''],
    [`Ҳудуд: Тошкент вилояти, Бўка тумани | Филтр: ${mode==='filtered'?'Tanlangan filtr':'Барча'} | Ҳисобот санаси: ${new Date().toISOString().slice(0,10)}`,'','','','','','',''],
    ['','','','','','','',''],
    ['ЖАМИ СЎРОВНОМАДАН ЎТГАНЛАР','','ЭРКАКЛАР СОНИ','','АЁЛЛАР СОНИ','','ИЖТИМОИЙ РЕЕСТРДАГИЛАР',''],
    [report.total,'',report.gender?.Erkak||0,'',report.gender?.Ayol||0,'',report.registry?.['Ijtimoiy reestrda']||0,''],
    ['','','','','','','',''],
    ['1. ЁШ ГУРУҲЛАРИ КЕСИМИДА (14–30 ЁШ)','','','', '4. БАНДЛИК ҲОЛАТИ КЕСИМИДА','','',''],
    ['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)'],
  ];
  const ageRows=[['14–17 ёш гуруҳи',report.ageGroups['14-17']||0],['18–25 ёш гуруҳи',report.ageGroups['18-25']||0],['26–30 ёш гуруҳи',report.ageGroups['26-30']||0]];
  const jobs=Object.entries(report.employment||{});
  const max=Math.max(ageRows.length,jobs.length,10);
  for(let i=0;i<max;i++){const age=ageRows[i],job=jobs[i];if(i===3)overviewRows.push(['','ЖАМИ',report.total,report.total?1:'',job?i+1:'',job?.[0]||'',job?.[1]||0,report.total&&job?job[1]/report.total:'']);else if(age||job)overviewRows.push([age?i+1:'',age?.[0]||'',age?.[1]||0,report.total&&age?age[1]/report.total:'',job?i+1:'',job?.[0]||'',job?.[1]||0,report.total&&job?job[1]/report.total:''])}
  overviewRows.push(['','','','','','','',''],['2. ТАЪЛИМ МАЪЛУМОТИ КЕСИМИДА','','','','5. ИЖТИМОИЙ ҲОЛАТИ КЕСИМИДА','','',''],['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)']);
  const educationRows=[['Умумий ўрта таълим (Мактаб)',report.education?.['Maktab / umumiy o‘rta ta’lim']||0],['Профессионал таълим (Техникум/Коллеж/Лицей)',report.education?.['Professional ta’lim']||0],['Олий таълим (Бакалавр/Магистратура)',report.education?.['Oliy ta’lim']||0]];
  const socialRows=Object.entries(report.socialCategory||{});
  const max2=Math.max(educationRows.length,socialRows.length);
  for(let i=0;i<max2;i++){const e=educationRows[i],s=socialRows[i];overviewRows.push([e?i+1:'',e?.[0]||'',e?.[1]||0,report.total&&e?e[1]/report.total:'',s?i+1:'',s?.[0]||'',s?.[1]||0,report.total&&s?s[1]/report.total:''])}
  overviewRows.push(['','ЖАМИ',report.total,report.total?1:'','','ЖАМИ',report.total,report.total?1:''],['','','','','','','',''],['3. ҚИЗИҚИШЛАРИ ЙЎНАЛИШИ КЕСИМИДА','','','','6. ИЖТИМОИЙ РЕЕСТР ҲОЛАТИ','','',''],['№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)','№','Кесим / Тоифа номи','Сони (нафар)','Улуши (%)']);
  const interestRows=Object.entries(report.interests||{});const registryRows=Object.entries(report.registry||{});const max3=Math.max(interestRows.length,registryRows.length);
  for(let i=0;i<max3;i++){const k=interestRows[i],r=registryRows[i];overviewRows.push([k?i+1:'',k?.[0]||'',k?.[1]||0,report.total&&k?k[1]/report.total:'',r?i+1:'',r?.[0]||'',r?.[1]||0,report.total&&r?r[1]/report.total:''])}
  const overviewSheet=addSheet('Умумий статистик ҳисобот',overviewRows,[7,38,14,14,7,38,14,14]);overviewSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:7}}];overviewSheet['!autofilter']={ref:`A1:H${overviewRows.length}`};

  const mahallaNames=['Самарқанд','Ўзбек','Катта-равот','Ачамайли','Наврўз','Маданият','Жўробод','Чавлисой','Бунёдкор','Бешкапа','Қўлдоштепа','Дўстлик','Бўка','Қўчқорсўйган','Қулдироқ','Янгиқўрғон','Паркент','Кийикчи','Истиқлол','Мой-тепа','Жағалбайли','Янги-обод','Чўлобод','Бўстон','Новобод','Қорақўйли','Олтиш','Ўрта-тепа','Қорақудуқ','Хўжақўрғон','Тошлоқ','Даштобод','Кўкорол','Мирзабек','Ровот','Бахмал','Янги-ҳаёт','Рамадон'];
  const mahallaRows=[['БЎКА ТУМАНИ МАҲАЛЛАЛАРИ (38 ТА МФЙ) КЕСИМИДА ЙИҒМА ЖАДВАЛ','','','','','','','','','','','','','',''],['Ҳар бир маҳалла бўйича кўрсаткичлар тўғридан-тўғри анкеталар базасидан ҳисобланади','','','','','','','','','','','','','',''],['','','','','','','','','','','','','','',''],['№','Маҳалла (МФЙ) номи','Жами ёшлар','Эркак','Аёл','14–17 ёш','18–25 ёш','26–30 ёш','Мактаб','Профессионал таълим','Олий таълим','Ишсиз','Норасмий банд','Ижтимоий реестр','Ногирон']];
  mahallaNames.forEach((name,i)=>{const rows=forms.filter(f=>(f.mahalla||'')===name||f.mahalla?.toLowerCase()===name.toLowerCase());const age=(range)=>rows.filter(f=>{const b=new Date(f.birthDate);if(Number.isNaN(b.getTime()))return false;const age=new Date().getFullYear()-b.getFullYear();return range==='14-17'?age>=14&&age<=17:range==='18-25'?age>=18&&age<=25:age>=26&&age<=30}).length;mahallaRows.push([i+1,name,rows.length,rows.filter(f=>f.gender==='Erkak').length,rows.filter(f=>f.gender==='Ayol').length,age('14-17'),age('18-25'),age('26-30'),rows.filter(f=>f.educationType==='Umumiy o‘rта таълим'||f.educationType==='Umumiy o‘rta ta’lim').length,rows.filter(f=>f.educationType==='Professional ta’lim').length,rows.filter(f=>f.educationType==='Oлий ta’лим'||f.educationType==='Oliy ta’lim'||f.educationType==='Oliy ta’limdan keyingi').length,rows.filter(f=>f.employmentStatus==='Ishsiz').length,rows.filter(f=>f.employmentStatus==='Norasmi band'||f.employmentStatus==='Норасмий банд').length,rows.filter(f=>f.registryMember===true||f.registryMember==='true').length,rows.filter(f=>!!f.disabilityGroup).length])});
  const mahallaSheet=addSheet('Маҳаллалар кесимида',mahallaRows,[7,24,12,10,10,12,12,12,10,16,12,10,14,16,10]);mahallaSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:14}},{s:{r:1,c:0},e:{r:1,c:14}}];mahallaSheet['!autofilter']={ref:`A4:O${mahallaRows.length}`};

  const youthHeaders=['№','Ф.И.Ш.','Жинси','МФЙ номи','Кўча ва уй манзили','Рўйхат тури','Туғилган санаси','Ёши','Ёш тоифаси','Телефон рақами','Паспорт / ID-карта ва ЖШШИР','Ҳарбий хизмат ҳолати','Бандлик асосий тоифаси','Бандлик батафсил тури','Чет давлат / Ташкилот','Тадбиркорлик / Ўзини банд қилиш','Таълим ҳолати','Муассаса тури','Таълим даражаси','Ўқув муассасаси ва босқичи','2027-йил битирувчиси','Қизиқиш йўналиши','Қизиқиш тури (батафсил)','Ижтимоий тоифаси (устувор)','Ижтимоий реестрда','Тавсия этиладиган ёрдам (ВМ-78)'];
  const youthRows=[['ТОШКЕНТ ВИЛОЯТИ БЎКА ТУМАНИ — «ЁШЛАР БАЛАНСИ» АНКЕТА МАЪЛУМОТЛАРИ','','','','','','','','','','','','','','','','','','','','','','','','',''],['Ҳисобот санаси: '+new Date().toISOString().slice(0,10)+' | Фильтр ҳолати: '+(mode==='filtered'?'Танланган филтр':'Барча МФЙ, Барча ёшлар, Барча таълим, Барча бандлик, Барча жинслар'),'','','','','','','','','','','','','','','','','','','','','','','',''],['I. УМУМИЙ МАЪЛУМОТЛАР','','','','','','','','','','II. БАНДЛИК ҲОЛАТИ','','','','III. ТАЪЛИМ МАЪЛУМОТИ','','','','IV. ҚИЗИҚИШЛАРИ','V. ИЖТИМОИЙ ҲОЛАТИ','VI. ИЖТИМОИЙ РЕЕСТР'],youthHeaders];
  forms.forEach((form,i)=>{const birth=new Date(form.birthDate);const age=Number.isNaN(birth.getTime())?'':new Date().getFullYear()-birth.getFullYear();const group=age>=14&&age<=17?'14-17':age>=18&&age<=25?'18-25':age>=26&&age<=30?'26-30':'Бошқа';youthRows.push([i+1,form.fullName||'',form.gender||'',form.mahalla||'',`${form.street||''}${form.house?', '+form.house+'-уй':''}` ,form.residenceStatus||'',form.birthDate||'',age,group,form.phone||'',`${form.passport||''} / ${form.pinfl||''}`,'',form.employmentStatus||'',form.workWish||'',form.migrationCountry||'',form.employmentStatus==='Yosh tadbirkor'||form.employmentStatus==='Yosh fermer'?'Ёш тадбиркор / Фермер':'',form.educationStatus||'',form.educationInstitution?'Муассаса':'',form.educationType||'',`${form.educationInstitution||''}${form.course?', '+form.course:''}`,form.graduate2027?'Ҳа':'Йўқ',form.interests||'',form.interestOther||'',form.socialCategory||'',form.registryMember?'Ҳа':'Йўқ',form.assistanceType||form.socialCategoryRegister||'']);});
  youthRows.push(['ЖАМИ',`${forms.length} нафар ёш`,'','','','','','','','','','','','','','','','','','','','','','','','']);
  const youthSheet=addSheet('Ёшлар рўйхати (Анкета)',youthRows,[7,28,12,18,24,14,14,8,12,20,26,18,22,20,20,20,18,18,18,26,14,24,24,26,18,26]);youthSheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:25}},{s:{r:1,c:0},e:{r:1,c:25}}];youthSheet['!autofilter']={ref:`A4:Z${youthRows.length}`};

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="yoshlar-hisoboti-${mode === 'filtered' ? 'filtrlangan' : 'toliq'}-${new Date().toISOString().slice(0,10)}.xlsx"`);
  res.send(buffer);
});

app.get('/api/report/csv', auth, (req,res)=>{ const forms=getReportForms(req); const fields=['id','fullName','gender','birthDate','pinfl','passport','phone','region','district','mahalla','street','employmentStatus','educationStatus','educationType','educationInstitution','interests','socialCategory','disabilityGroup','registryMember','status','createdAt']; const rows=forms.map(form=>fields.map(field=>`"${String(form[field]??'').replace(/"/g,'""')}"`).join(',')); res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="yoshlar-hisoboti.csv"');res.send('\ufeff'+fields.join(',')+'\n'+rows.join('\n')); });

app.listen(PORT,()=>console.log(`MOS Yoshlar platformasi: http://localhost:${PORT}`));
