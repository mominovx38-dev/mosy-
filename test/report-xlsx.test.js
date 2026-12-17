const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const XLSX = require('xlsx');

const root = path.join(__dirname, '..');
let directory, server, base, adminToken, workerToken;

async function request(method, url, token, body) {
  return fetch(base + url, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

async function json(method, url, token, body) {
  const response = await request(method, url, token, body);
  assert.equal(response.status, 200, url);
  return response.json();
}

async function workbook(url, token) {
  const response = await request('GET', url, token);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /spreadsheetml/);
  assert.match(response.headers.get('content-disposition'), /\.xlsx/);
  return XLSX.read(Buffer.from(await response.arrayBuffer()), { type: 'buffer', cellNF: true });
}

before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xatlov-report-test-'));
  fs.mkdirSync(path.join(directory, 'public'));
  fs.copyFileSync(path.join(root, 'server-admin.js'), path.join(directory, 'server-admin.js'));
  fs.copyFileSync(path.join(root, 'public', 'geography.js'), path.join(directory, 'public', 'geography.js'));
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [path.join(directory, 'server-admin.js')], {
    env: { ...process.env, PORT: String(port), NODE_PATH: path.join(root, 'node_modules') },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let errors = '';
  server.stderr.on('data', chunk => { errors += chunk; });
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Server exited ${code}: ${errors}`)));
  });
  adminToken = (await json('POST', '/api/register', null, { login: 'testadmin', password: 'TestPass123' })).token;
  await json('POST', '/api/users', adminToken, { login: 'testworker', password: 'TestPass123', role: 'operator' });
  workerToken = (await json('POST', '/api/login', null, { login: 'testworker', password: 'TestPass123' })).token;
  const forms = [
    { fullName: 'ADMIN_ONE', birthDate: '2005-01-01', gender: 'Erkak', mahalla: 'Yangiqo‘rg‘on', educationType: 'Oliy ta’lim', higherEducationLevel: 'Magistratura', graduate2027: true, registryMember: 'false' },
    { fullName: 'ADMIN_TWO', birthDate: '2004-01-01', gender: 'Ayol', mahalla: 'Янгиқўрғон', graduate2027: false, registryMember: true },
    { fullName: 'ADMIN_OTHER', birthDate: '2003-01-01', gender: 'Ayol', mahalla: 'Sinov MFY', graduate2027: 'false' },
    { fullName: 'OTHER_DISTRICT', birthDate: '2005-01-01', gender: 'Erkak', mahalla: 'Yangiqo‘rg‘on', district: 'Boshqa tuman', region: 'Boshqa viloyat' }
  ];
  for (const form of forms) await json('POST', '/api/forms', adminToken, form);
  await json('POST', '/api/forms', workerToken, { fullName: 'WORKER_ONLY', birthDate: '2005-01-01', gender: 'Ayol', mahalla: 'Test', graduate2027: 'false' });
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  if (directory) fs.rmSync(directory, { recursive: true, force: true });
});

test('XLSX mahalla totals match Latin, Cyrillic and additional names', async () => {
  const book = await workbook('/api/report/xlsx?mode=all', adminToken);
  assert.equal(book.SheetNames.length, 4);
  const overview = book.Sheets[book.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(book.Sheets['Маҳаллалар кесимида'], { header: 1, defval: '' });
  assert.equal(overview.A5.v, 5);
  assert.match(overview.A2.v, /Барча вилоятлар/);
  assert.equal(rows.slice(4).reduce((sum, row) => sum + (Number(row[2]) || 0), 0), 5);
  assert.equal(rows.find(row => row[1] === 'Янгиқўрғон')[2], 2);
  assert.equal(rows.find(row => row[1] === 'Sinov MFY')[2], 1);
  assert.equal(rows.find(row => row[1] === 'Yangiqo‘rg‘on (Boshqa tuman, Boshqa viloyat)')[2], 1);
  assert.equal(overview.D10.z, '0.00%');
  assert.match(overview.D10.w, /%/);
  assert.match(JSON.stringify(overview), /Magistratura/);
  const youthRows = XLSX.utils.sheet_to_json(book.Sheets['Ёшлар рўйхати (Анкета)'], { header: 1, defval: '' });
  assert.equal(youthRows.find(row => row[1] === 'ADMIN_ONE')[25], 'Йўқ');
});

test('filtered exports apply graduation and gender filters', async () => {
  const nonGraduates = await json('GET', '/api/report/stats?graduate2027=no', adminToken);
  assert.equal(nonGraduates.total, 4);
  assert(!nonGraduates.forms.some(form => form.fullName === 'ADMIN_ONE'));
  const graduates = await workbook('/api/report/xlsx?mode=filtered&graduate2027=yes', adminToken);
  assert.equal(graduates.Sheets[graduates.SheetNames[0]].A5.v, 1);
  const women = await workbook('/api/report/xlsx?mode=filtered&gender=Ayol', adminToken);
  assert.equal(women.Sheets[women.SheetNames[0]].A5.v, 3);
  assert(!JSON.stringify(women.Sheets).includes('ADMIN_ONE'));
});

test('employee export does not contain another employee’s forms', async () => {
  const book = await workbook('/api/report/xlsx?mode=all', workerToken);
  const content = JSON.stringify(book.Sheets);
  assert(content.includes('WORKER_ONLY'));
  assert(!content.includes('ADMIN_ONE'));
  assert.equal((await request('GET', '/api/report/xlsx?mode=all')).status, 401);
});

test('area analysis downloads as XLSX', async () => {
  const book = await workbook('/api/report/areas.xlsx', adminToken);
  assert.deepEqual(book.SheetNames, ['Tuman va MFY']);
  assert.equal((await request('GET', '/api/report/areas.xlsx', workerToken)).status, 403);
});

test('empty reports remain valid XLSX files', async () => {
  await json('POST', '/api/users', adminToken, { login: 'emptyworker', password: 'TestPass123', role: 'operator' });
  const token = (await json('POST', '/api/login', null, { login: 'emptyworker', password: 'TestPass123' })).token;
  const book = await workbook('/api/report/xlsx?mode=all', token);
  assert.equal(book.SheetNames.length, 4);
  assert.equal(book.Sheets[book.SheetNames[0]].A5.v, 0);
  const area = await workbook('/api/report/areas.xlsx?region=Missing', adminToken);
  assert.deepEqual(area.SheetNames, ['Tuman va MFY']);
});