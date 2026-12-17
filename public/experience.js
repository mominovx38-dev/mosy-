(() => {
  const themes = ['sky-glass', 'midnight-glass', 'gold-3d', 'emerald-clean'];
  const labels = ['Sky Glassmorphism', 'Midnight Blue Glass', '3D Gold & Royal Blue', 'Emerald Minimal'];
  const savedTheme = localStorage.getItem('theme');
  document.documentElement.dataset.theme = themes.includes(savedTheme) ? savedTheme : 'midnight-glass';

  const controls = document.createElement('div');
  controls.className = 'experience-controls';
  const languages = document.createElement('div');
  languages.className = 'language-switch';
  languages.setAttribute('role', 'group');
  languages.setAttribute('aria-label', 'Til / Language');
  for (const language of ['uz', 'ru', 'en']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.language = language;
    button.textContent = language.toUpperCase();
    button.addEventListener('click', () => window.setInterfaceLanguage?.(language));
    languages.appendChild(button);
  }
  const theme = document.createElement('select');
  theme.className = 'theme-select';
  theme.setAttribute('aria-label', 'Dizayn mavzusi');
  themes.forEach((value, index) => theme.add(new Option(labels[index], value)));
  theme.value = document.documentElement.dataset.theme;
  theme.addEventListener('change', () => {
    document.documentElement.dataset.theme = theme.value;
    localStorage.setItem('theme', theme.value);
  });
  controls.append(languages, theme);
  document.querySelector('.topbar .top-actions').prepend(controls);

  for (const id of ['forms', 'balance', 'people', 'areas']) {
    const page = document.querySelector(`#page-${id}`);
    const filters = page?.querySelector('.filters');
    if (!filters) continue;
    const shelf = document.createElement('div');
    shelf.className = 'filter-shelf';
    const toolbar = document.createElement('div');
    toolbar.className = 'filter-toolbar';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary filter-toggle';
    button.textContent = 'Filtrlar';
    button.setAttribute('aria-expanded', 'false');
    const content = document.createElement('div');
    content.id = `filter-content-${id}`;
    content.className = 'filter-content';
    content.hidden = true;
    button.setAttribute('aria-controls', content.id);
    button.addEventListener('click', () => {
      content.hidden = !content.hidden;
      button.setAttribute('aria-expanded', String(!content.hidden));
    });
    toolbar.appendChild(button);
    const search = filters.querySelector(id === 'forms' ? '#filterSearch' : id === 'people' ? '#peopleSearch' : ':not(*)');
    if (search) {
      search.classList.add('quick-search');
      toolbar.appendChild(search);
    }
    filters.before(shelf);
    content.appendChild(filters);
    const extras = page.querySelector('#reportExtraFilters');
    if (extras) content.appendChild(extras);
    shelf.append(toolbar, content);
  }

  for (const page of document.querySelectorAll('.page')) {
    const bar = document.createElement('div');
    bar.className = 'page-refresh-bar';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-btn page-refresh';
    button.textContent = '↻';
    button.title = 'Bo‘limni yangilash';
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      const state = [...page.querySelectorAll('input, select, textarea')].map(element => ({ element, value: element.value, checked: element.checked }));
      button.disabled = true;
      try {
        if (page.id === 'page-dashboard') {
          const [stats, updatedReferrals] = await Promise.all([api('/api/stats'), api('/api/referrals')]);
          referrals = updatedReferrals;
          renderDashboard(stats);
        } else if (page.id === 'page-forms' || page.id === 'page-people' || page.id === 'page-areas') {
          forms = await api('/api/forms');
          if (page.id === 'page-forms') initFormFilters();
          if (page.id === 'page-people') initPeopleFilters();
        } else if (page.id === 'page-users') {
          users = await api('/api/users');
          renderUsers();
        } else if (page.id === 'page-referrals') {
          [forms, referrals] = await Promise.all([api('/api/forms'), api('/api/referrals')]);
          renderReferrals();
        } else if (page.id === 'page-settings') {
          const updated = await api('/api/settings');
          const fields = [['telegramToken', 'telegramBotToken'], ['telegramChat', 'telegramChatId']];
          if (['superadmin', 'admin'].includes(user.role)) fields.push(['gmailUser', 'gmailUser'], ['gmailPassword', 'gmailPassword'], ['gmailTo', 'gmailTo']);
          const changedFields = fields.some(([id, key]) => document.getElementById(id).value.trim() !== String(updated[key] || ''));
          const changedLists = ['streets', 'interests', 'socialCategories'].some(key => JSON.stringify(settings[key] || []) !== JSON.stringify(updated[key] || []));
          const message = 'Saqlanmagan sozlamalar yo‘qoladi. Davom etasizmi?';
          if ((changedFields || changedLists) && !confirm(window.interfaceText?.(message) || message)) return;
          settings = updated;
          renderSettings();
        } else if (page.id !== 'page-balance') {
          await api('/api/me');
        }
        for (const item of state) {
          if (page.id === 'page-settings') break;
          if (!item.element.isConnected) continue;
          item.element.value = item.value;
          if ('checked' in item.element) item.element.checked = item.checked;
        }
        if (page.id === 'page-forms') renderForms();
        if (page.id === 'page-people') renderPeople();
        if (page.id === 'page-balance') await loadReport();
        if (page.id === 'page-areas') await loadAreas();
        toast('Ma’lumotlar yangilandi');
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
      }
    });
    bar.appendChild(button);
    page.prepend(bar);
  }
})();