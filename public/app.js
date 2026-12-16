const state = { step: 1, people: [], forms: [] };
const qs = (s, parent = document) => parent.querySelector(s);
const qsa = (s, parent = document) => [...parent.querySelectorAll(s)];

function initGeography() {
  const region = qs('#regionSelect');
  const district = qs('#districtSelect');
  const mahalla = qs('#mahallaSelect');
  window.GEOGRAPHY.regions.forEach(name => region.add(new Option(name, name)));

  region.addEventListener('change', () => {
    district.innerHTML = '<option value="">Tumanni tanlang</option>';
    mahalla.innerHTML = '<option value="">Avval tumanni tanlang</option>';
    (window.GEOGRAPHY.districts[region.value] || []).forEach(name => district.add(new Option(name, name)));
    if (region.value !== 'Toshkent viloyati') {
      district.innerHTML = '<option value="">Boshqa viloyatlar uchun qo‘lda kiriting</option><option value="Qo‘lda kiritish">Qo‘lda kiritish</option>';
    }
  });
  district.addEventListener('change', () => {
    mahalla.innerHTML = '<option value="">MFYni tanlang</option>';
    (window.GEOGRAPHY.mahallas[district.value] || []).forEach(name => mahalla.add(new Option(name, name)));
    if (!window.GEOGRAPHY.mahallas[district.value]) mahalla.add(new Option('Qo‘lda kiritish', 'Qo‘lda kiritish'));
  });
}

function toast(message) {
  const el = qs('#toast'); el.textContent = message; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}

async function refresh() {
  const [stats, people, forms] = await Promise.all([
    fetch('/api/stats').then(r => r.json()),
    fetch('/api/people').then(r => r.json()),
    fetch('/api/forms').then(r => r.json())
  ]);
  state.people = people; state.forms = forms;
  qs('#peopleCount').textContent = stats.people;
  qs('#formsCount').textContent = stats.forms;
  renderPeople(); renderForms();
}

function renderPeople() {
  const body = qs('#peopleTable');
  if (!state.people.length) { body.innerHTML = '<tr><td colspan="5" class="empty">Reyestr bo‘sh</td></tr>'; return; }
  body.innerHTML = state.people.map(p => `<tr><td>${p.fullName || '—'}</td><td>${p.pinfl || '—'}</td><td>${p.passport || '—'}</td><td>${p.phone || '—'}</td><td>${p.mahalla || '—'}</td></tr>`).join('');
}

function renderForms() {
  const body = qs('#formsTable');
  if (!state.forms.length) { body.innerHTML = '<tr><td colspan="5" class="empty">Hali anketa yo‘q</td></tr>'; return; }
  body.innerHTML = state.forms.slice().reverse().map((f, i) => `<tr><td>${state.forms.length - i}</td><td>${f.fullName || '—'}</td><td>${f.pinfl || '—'}</td><td>${f.phone || '—'}</td><td><button class="secondary pdf-btn" data-id="${f.id}">PDF</button> <button class="secondary telegram-btn" data-id="${f.id}">Telegram</button></td></tr>`).join('');
}

qsa('.nav-item').forEach(button => button.addEventListener('click', () => {
  qsa('.nav-item').forEach(b => b.classList.remove('active')); button.classList.add('active');
  qsa('.view').forEach(v => v.classList.remove('active')); qs(`#${button.dataset.view}View`).classList.add('active');
  qs('#pageTitle').textContent = button.textContent.replace(/^\d+\s*/, '').trim();
}));

function showStep(step) {
  state.step = step;
  qsa('.form-step').forEach(el => el.classList.toggle('active', Number(el.dataset.step) === step));
  qs('.progress-bar i').style.width = `${step * 16.666}%`;
  qs('.progress span').textContent = `${step} / 6`;
  qs('#prevBtn').disabled = step === 1;
  qs('#nextBtn').hidden = step === 6;
  qs('#saveBtn').hidden = step !== 6;
}

qs('#nextBtn').addEventListener('click', () => {
  const step = qs(`.form-step[data-step="${state.step}"]`);
  const fields = qsa('input,select,textarea', step);
  for (const field of fields) {
    if (field.required && (field.type === 'radio' ? !qs(`input[name="${field.name}"]:checked`, step) : !field.value)) {
      field.reportValidity(); return;
    }
  }
  showStep(state.step + 1);
});
qs('#prevBtn').addEventListener('click', () => showStep(state.step - 1));

function checkDuplicate() {
  const pinfl = qs('[name="pinfl"]').value.trim();
  const passport = qs('[name="passport"]').value.trim().toUpperCase();
  const identity = pinfl || passport;
  const duplicate = identity && state.forms.find(f => (f.pinfl || f.passport || '').toUpperCase() === identity.toUpperCase());
  qs('#duplicateAlert').textContent = duplicate ? 'Diqqat: bu shaxs anketasi bazada mavjud!' : '';
}
qs('[name="pinfl"]').addEventListener('blur', checkDuplicate);
qs('[name="passport"]').addEventListener('blur', checkDuplicate);

qs('#anketaForm').addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget).entries());
  data.registryMember = data.registryMember === 'true';
  data.graduate2027 = qsa('[name="graduate2027"]', event.currentTarget)[0].checked;
  try {
    const response = await fetch('/api/forms', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Xatolik');
    await refresh();
    window.open(`/api/forms/${result.id}/pdf`, '_blank');
    const delivery = await fetch(`/api/forms/${result.id}/send-all`, { method: 'POST' });
    const deliveryResult = await delivery.json();
    toast(delivery.ok ? 'Anketa saqlandi va PDF avtomatik yuborildi' : (deliveryResult.error || 'Anketa saqlandi, PDF yuborilmadi'));
    event.currentTarget.reset(); showStep(1);
  } catch (error) { toast(error.message); }
});

qs('#importFile').addEventListener('change', async event => {
  if (!event.target.files[0]) return;
  const body = new FormData(); body.append('file', event.target.files[0]);
  const response = await fetch('/api/import', { method: 'POST', body });
  const result = await response.json();
  if (!response.ok) toast(result.error); else { toast(`${result.imported} ta yangi shaxs import qilindi`); refresh(); }
  event.target.value = '';
});

qs('#formsTable').addEventListener('click', async event => {
  const pdf = event.target.closest('.pdf-btn');
  if (pdf) window.open(`/api/forms/${pdf.dataset.id}/pdf`, '_blank');
  const telegram = event.target.closest('.telegram-btn');
  if (telegram) {
    const response = await fetch(`/api/forms/${telegram.dataset.id}/send`, { method: 'POST' });
    const result = await response.json(); toast(response.ok ? 'Telegramga yuborildi' : result.error);
  }
});

let streets = [];
function renderStreets() {
  qs('#streetsList').innerHTML = streets.length ? streets.map((street, index) => `<span class="tag">${street}<button type="button" data-remove-street="${index}" title="O‘chirish">×</button></span>`).join('') : '<span class="empty">Ko‘chalar hali qo‘shilmagan</span>';
  const streetSelect = qs('#streetSelect');
  const selected = streetSelect.value;
  streetSelect.innerHTML = streets.length ? '<option value="">Ko‘chani tanlang</option>' : '<option value="">Sozlamalarda ko‘chani qo‘shing</option>';
  streets.forEach(street => streetSelect.add(new Option(street, street)));
  if (selected && streets.includes(selected)) streetSelect.value = selected;
}

(async () => {
  const settings = await fetch('/api/settings').then(r => r.json());
  qs('#botToken').value = settings.telegramBotToken || '';
  qs('#chatId').value = settings.telegramChatId || '';
  qs('#gmailUser').value = settings.gmailUser || '';
  qs('#gmailPassword').value = settings.gmailPassword || '';
  qs('#gmailTo').value = settings.gmailTo || '';
  streets = settings.streets || [];
  renderStreets();
})();

qs('#addStreet').addEventListener('click', () => {
  const street = qs('#newStreet').value.trim();
  if (!street) return;
  if (!streets.includes(street)) streets.push(street);
  qs('#newStreet').value = '';
  renderStreets();
});
qs('#streetsList').addEventListener('click', event => {
  const button = event.target.closest('[data-remove-street]');
  if (!button) return;
  streets.splice(Number(button.dataset.removeStreet), 1);
  renderStreets();
});
qs('#saveSettings').addEventListener('click', async () => {
  await fetch('/api/settings', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
    telegramBotToken: qs('#botToken').value.trim(), telegramChatId: qs('#chatId').value.trim(),
    gmailUser: qs('#gmailUser').value.trim(), gmailPassword: qs('#gmailPassword').value.trim(), gmailTo: qs('#gmailTo').value.trim(), streets
  }) });
  toast('Barcha sozlamalar saqlandi');
});

initGeography();
refresh();
