(() => {
  const entries = [
    ['Kirish','Вход','Sign in'],['Ro‘yxatdan o‘tish','Регистрация','Register'],['Tizimga kirish','Войти','Sign in'],['Tizimdan chiqish','Выйти','Sign out'],
    ['Face ID bilan kirish','Войти через Face ID','Sign in with Face ID'],['Yuzni skanerlash','Сканировать лицо','Scan face'],['Yuz tekshirilmoqda…','Проверка лица…','Checking face…'],['Face ID ulanmagan','Face ID не подключён','Face ID not linked'],
    ['Login','Логин','Username'],['Parol','Пароль','Password'],['F.I.Sh.','Ф.И.О.','Full name'],['Umumiy statistika','Общая статистика','Overview'],['Yangi anketa','Новая анкета','New questionnaire'],
    ['Anketalar reestri','Реестр анкет','Questionnaire registry'],['Umumiy hisobot','Общий отчёт','Overall report'],['Mening hisobotlarim','Мои отчёты','My reports'],['Jami yoshlar','Всего молодёжи','Total youth'],
    ['Mahalla yuborish','Передача в махаллю','Mahalla referrals'],['Foydalanuvchilar','Пользователи','Users'],['Sozlamalar','Настройки','Settings'],['Tuman / MFY tahlili','Анализ района / МФЙ','District / MFY analysis'],
    ['Profil va parol','Профиль и пароль','Profile and password'],['Boshqaruv paneli','Панель управления','Dashboard'],['Hisobot yuklash','Скачать отчёт','Download report'],
    ['Jami anketa','Всего анкет','Total questionnaires'],['Bugungi anketa','Анкеты за сегодня','Today’s questionnaires'],['Mahallaga yuborilgan','Отправлено в махаллю','Sent to mahalla'],
    ['Ta’lim kesimi','По образованию','Education breakdown'],['Yoshlar ta’limi','Образование молодёжи','Youth education'],['Ijtimoiy kesim','По социальному статусу','Social breakdown'],
    ['Ijtimoiy toifalar','Социальные категории','Social categories'],['Hudud kesimi','По территориям','Area breakdown'],['Viloyatlar bo‘yicha jami','Всего по областям','Totals by region'],
    ['Shaxsiy ma’lumotlar','Личные данные','Personal information'],['Umumiy ma’lumotlar','Общие сведения','General information'],['Jinsi','Пол','Gender'],['Tanlang','Выберите','Select'],['Tanlamaslik','Не выбирать','None'],
    ['Erkak','Мужской','Male'],['Ayol','Женский','Female'],['Tug‘ilgan sanasi','Дата рождения','Date of birth'],['Telefon raqami','Номер телефона','Phone number'],
    ['Pasport / ID-karta','Паспорт / ID-карта','Passport / ID card'],['JSHSHIR / PINFL','ПИНФЛ','Personal ID / PINFL'],['Yashash manzili','Адрес проживания','Residential address'],
    ['Viloyat','Область','Region'],['Tuman / shahar','Район / город','District / city'],['Avval viloyat','Сначала область','Select region first'],['Avval tuman','Сначала район','Select district first'],
    ['Ko‘cha','Улица','Street'],['Ko‘chani tanlang','Выберите улицу','Select street'],['Uy','Дом','House'],['Xonadon','Квартира','Apartment'],['Ro‘yxat holati:','Статус регистрации:','Registration status:'],
    ['Doimiy','Постоянная','Permanent'],['Vaqtincha','Временная','Temporary'],['Ro‘yxatdan o‘tmagan','Не зарегистрирован','Not registered'],['Ish va harbiy xizmat','Работа и военная служба','Work and military service'],
    ['Bandlik holati','Статус занятости','Employment status'],['Harbiy xizmat (erkaklarga)','Военная служба (для мужчин)','Military service (men)'],['O‘tagan','Прошёл','Completed'],['O‘tamagan','Не прошёл','Not completed'],
    ['Borish istagi','Желание служить','Willingness to serve'],['Bor','Есть','Yes'],['Yo‘q','Нет','No'],['Ha','Да','Yes'],['Xizmat muddati','Срок службы','Service duration'],['Bir oylik','Один месяц','One month'],['Bir yillik','Один год','One year'],
    ['Asosiy bandlik holati','Основной статус занятости','Main employment status'],['Ishsiz','Безработный','Unemployed'],['Ishlash istagi yo‘q','Не желает работать','Not seeking work'],
    ['Norasmi band','Неформальная занятость','Informally employed'],['Davlat sektorida rasmiy band','Официально занят в госсекторе','Formally employed in public sector'],
    ['Xususiy sektorda rasmiy band','Официально занят в частном секторе','Formally employed in private sector'],['Ta’limda rasmiy band','Официально занят в образовании','Formally engaged in education'],
    ['Muddatli harbiy xizmatda','На срочной военной службе','In compulsory military service'],['JIEMda','В учреждении исполнения наказания','In a correctional institution'],['Mehnatga layoqatsiz','Нетрудоспособный','Unable to work'],
    ['Migratsiyaga ketgan','В миграции','Living abroad'],['Boshqa rasmiy tarmoqda','В другом официальном секторе','In another formal sector'],['Ishlash istagi yo‘q sababi','Причина нежелания работать','Reason for not seeking work'],
    ['Bola tarbiyasida','Уход за ребёнком','Caring for a child'],['Uy bekasi','Домохозяйка','Homemaker'],['Moliyaviy barqaror oila','Финансово обеспеченная семья','Financially stable family'],
    ['Abituriyent','Абитуриент','Applicant'],['Ishlashni istamaydi','Не желает работать','Does not want to work'],['Ishlash istagi bor','Желает работать','Wants to work'],
    ['Migratsiya turi','Тип миграции','Migration type'],['Rasmiy','Официальная','Official'],['Norasmi','Неофициальная','Unofficial'],['Migratsiya maqsadi','Цель миграции','Purpose of migration'],
    ['Ta’lim uchun','Для учёбы','Education'],['Ishlash uchun','Для работы','Work'],['Boshqa','Другое','Other'],['Qaysi chet davlat','Зарубежная страна','Foreign country'],
    ['Boshqa rasmiy faoliyat','Другая официальная деятельность','Other formal activity'],['Yosh tadbirkor','Молодой предприниматель','Young entrepreneur'],['Yosh fermer','Молодой фермер','Young farmer'],
    ['O‘zini o‘zi band qilgan','Самозанятый','Self-employed'],['O‘zini-o‘zi band qilgan','Самозанятый','Self-employed'],['Ta’lim haqidagi ma’lumot','Сведения об образовании','Education information'],
    ['Ta’lim ma’lumoti','Образование','Education'],['Ta’lim holati','Статус образования','Education status'],['Tugallangan','Окончено','Completed'],['Tugallanmagan (o‘qimoqda)','Не окончено (обучается)','Incomplete (studying)'],
    ['Muassasa turi','Тип учреждения','Institution type'],['Davlat muassasasi','Государственное учреждение','Public institution'],['Xususiy muassasa','Частное учреждение','Private institution'],
    ['Xorijiy muassasa','Иностранное учреждение','Foreign institution'],['Ta’lim darajasi','Уровень образования','Education level'],['Umumiy o‘rta ta’lim','Общее среднее образование','General secondary education'],
    ['Professional ta’lim','Профессиональное образование','Vocational education'],['Oliy ta’lim','Высшее образование','Higher education'],['Oliy ta’limdan keyingi','Послевузовское образование','Postgraduate education'],
    ['Oliy ta’limdan keyingi ta’lim','Послевузовское образование','Postgraduate education'],['Ta’lim muassasasi nomi','Название учебного заведения','Institution name'],['Mutaxassislik','Специальность','Specialty'],
    ['Bosqich / sinf','Курс / класс','Year / grade'],['Umumiy o‘rta ta’lim turi','Вид общего среднего образования','Type of secondary education'],['Maktab','Школа','School'],['Uy ta’limi','Домашнее обучение','Home education'],
    ['Ta’limdan tashqari','Вне образования','Outside education'],['Professional ta’lim turi','Вид профессионального образования','Type of vocational education'],['Akademik litsey','Академический лицей','Academic lyceum'],
    ['Texnikum','Техникум','Technical college'],['Kollej','Колледж','College'],['Kasb-hunar maktabi','Профессиональная школа','Vocational school'],['Oliy ta’lim bosqichi','Ступень высшего образования','Higher education level'],
    ['Bakalavr','Бакалавриат','Bachelor’s'],['Magistratura','Магистратура','Master’s'],['Doktorantura mutaxassisligi','Специальность докторантуры','Doctoral specialty'],['2027-yil bitiruvchisi','Выпускник 2027 года','2027 graduate'],
    ['Bir asosiy yo‘nalish','Одно основное направление','One main interest'],['Qiziqishlar','Интересы','Interests'],['San’at va madaniyat','Искусство и культура','Arts and culture'],['Sport','Спорт','Sport'],
    ['Fan va ta’lim','Наука и образование','Science and education'],['IT va zamonaviy kasblar','ИТ и современные профессии','IT and modern professions'],['Kitobxonlik va intellektual o‘yinlar','Чтение и интеллектуальные игры','Reading and intellectual games'],
    ['Sport bo‘yicha qiziqish','Спортивный интерес','Sport interest'],['Armlifting','Армлифтинг','Armlifting'],['Stol tennis','Настольный теннис','Table tennis'],['Shaxmat va shashka','Шахматы и шашки','Chess and draughts'],
    ['Yengil atletika','Лёгкая атлетика','Athletics'],['Stritbol','Стритбол','Streetball'],['Boshqa yo‘nalishga izoh','Другое направление: примечание','Other interest details'],
    ['Ustuvorlik bo‘yicha bitta toifa','Одна приоритетная категория','One priority category'],['Ijtimoiy holati','Социальный статус','Social status'],
    ['Probatsiya nazoratidagi yosh','Молодой человек под надзором пробации','Youth under probation supervision'],['Profilaktik hisobdagi yosh','Молодой человек на профилактическом учёте','Youth under preventive supervision'],
    ['Muntazam dars qoldiruvchi','Регулярно пропускает занятия','Frequently absent from classes'],['Bezori, agressiv xulqli yosh','Молодёжь с агрессивным поведением','Youth with aggressive behavior'],['Bezori va agressiv yosh','Агрессивное поведение','Aggressive behavior'],
    ['Giyohvand/psixotrop modda iste’molchisi','Употребляет наркотические или психотропные вещества','Uses narcotic or psychotropic substances'],['Giyohvand va psixotrop moddalar iste’molchisi','Употребляет наркотические или психотропные вещества','Uses narcotic or psychotropic substances'],
    ['Giyohvandlikka moyil yosh','Склонность к наркозависимости','At risk of drug dependency'],['Surunkali spirtli ichimlik iste’molchisi','Хроническое употребление алкоголя','Chronic alcohol use'],['Spirtli ichimlik iste’molchisi','Употребление алкоголя','Alcohol use'],
    ['Qimor/tavakkal o‘yinlariga ruju qo‘ygan','Увлекается азартными играми','Engages in gambling'],['Qimor va tavakkal o‘yinlariga moyil','Склонность к азартным играм','At risk of gambling'],
    ['Xorijiy migratsiyadan qaytgan yosh','Вернулся из зарубежной миграции','Returned from migration abroad'],['Oilaviy ajrim yoqasidagi yosh oila','Молодая семья на грани развода','Young family at risk of divorce'],
    ['Oila ajrimiga moyil oila','Семья на грани развода','Family at risk of divorce'],['Notinch oila farzandi','Ребёнок из неблагополучной семьи','Child from a troubled family'],
    ['Nogironligi bo‘lgan yosh','Молодой человек с инвалидностью','Youth with a disability'],['Nogironligi bor yosh','Молодой человек с инвалидностью','Youth with a disability'],['Nogironlik guruhi','Группа инвалидности','Disability group'],
    ['I-guruh','I группа','Group I'],['II-guruh','II группа','Group II'],['III-guruh','III группа','Group III'],['Bolalikdan nogiron','Инвалидность с детства','Childhood disability'],
    ['Yakuniy ma’lumot','Итоговые сведения','Final information'],['Ijtimoiy reestr','Социальный реестр','Social registry'],['Ijtimoiy reestrda oila farzandimisiz?','Ваша семья в социальном реестре?','Is your family in the social registry?'],
    ['Tavsiya etiladigan yordam turi','Рекомендуемый вид помощи','Recommended assistance'],['Mos ijtimoiy toifa (VM-78 qaror)','Социальная категория (постановление КМ-78)','Social category (Resolution VM-78)'],
    ['Orqaga','Назад','Back'],['Keyingi bo‘lim','Следующий раздел','Next section'],['Saqlash','Сохранить','Save'],['Saqlash va yuborish','Сохранить и отправить','Save and send'],['Yopish','Закрыть','Close'],
    ['To‘ldirilgan blankalar','Заполненные анкеты','Completed questionnaires'],['Barcha viloyatlar','Все области','All regions'],['Barcha tuman/shahar','Все районы/города','All districts/cities'],
    ['Barcha tuman/shaharlar','Все районы/города','All districts/cities'],['Barcha MFY','Все МФЙ','All MFYs'],['Barcha MFYlar','Все МФЙ','All MFYs'],['Barcha ko‘chalar','Все улицы','All streets'],
    ['Barcha ta’lim','Все виды образования','All education'],['MFY / ko‘cha','МФЙ / улица','MFY / street'],['Ta’lim','Образование','Education'],['Holat','Статус','Status'],['Amallar','Действия','Actions'],['Amal','Действие','Action'],
    ['Yoshlar balansi va kesimlar','Баланс молодёжи и показатели','Youth balance and breakdowns'],['Umumiy statistikani yuklash (.xlsx)','Скачать общую статистику (.xlsx)','Download overall statistics (.xlsx)'],
    ['Filtrlab yuklash (.xlsx)','Скачать с фильтром (.xlsx)','Download filtered (.xlsx)'],['Hammasini yuklash (.xlsx)','Скачать всё (.xlsx)','Download all (.xlsx)'],['Barchasini yuklab olish','Скачать всё','Download all'],
    ['Barcha yoshlar','Вся молодёжь','All youth'],['14-17 yosh','14–17 лет','Ages 14–17'],['18-25 yosh','18–25 лет','Ages 18–25'],['26-30 yosh','26–30 лет','Ages 26–30'],
    ['Barcha bandlik holati','Все статусы занятости','All employment statuses'],['Barcha jinslar','Все полы','All genders'],['Barcha ijtimoiy holatlar','Все социальные статусы','All social statuses'],
    ['Jami so‘rovnoma','Всего анкет','Total questionnaires'],['Erkaklar','Мужчины','Men'],['Ayollar','Женщины','Women'],['2027-yil bitiruvchilari','Выпускники 2027 года','2027 graduates'],
    ['Yosh kesimi','По возрасту','Age breakdown'],['14-30 yosh guruhlari','Возрастные группы 14–30','Age groups 14–30'],['Ta’lim turi','Вид образования','Education type'],
    ['Bandlik kesimi','По занятости','Employment breakdown'],['Qiziqish kesimi','По интересам','Interest breakdown'],['Yo‘nalishlar','Направления','Interests'],['Reestr holati','Статус в реестре','Registry status'],
    ['Batafsil ro‘yxat','Подробный список','Detailed list'],['Jinsi / yoshi','Пол / возраст','Gender / age'],['Bandlik','Занятость','Employment'],['Ijtimoiy holat','Социальный статус','Social status'],
    ['Jami aholi kesimi','Сведения о населении','Population breakdown'],['Filtrni tozalash','Очистить фильтр','Clear filters'],['Filtrlar','Фильтры','Filters'],['Barcha ta’lim turi','Все виды образования','All education types'],
    ['Barcha ta’lim holati','Все статусы образования','All education statuses'],['Barcha yo‘nalishlar','Все направления','All interests'],['Jinoyat/hudud','Преступность / территория','Crime / area'],
    ['Barcha reestr holati','Все статусы реестра','All registry statuses'],['Ijtimoiy reestrda','В социальном реестре','In social registry'],['Ijtimoiy reestrda emas','Не в социальном реестре','Not in social registry'],
    ['Barcha nogironlik holati','Все статусы инвалидности','All disability statuses'],['Nogiron','Инвалидность','Disability'],['Yosh/ID','Возраст / ID','Age / ID'],['Viloyat / MFY / ko‘cha','Область / МФЙ / улица','Region / MFY / street'],
    ['Mahalla jarayonlari','Процессы махалли','Mahalla workflow'],['Yuborishlar va qabul qilish','Отправка и приём','Referrals and acceptance'],['Sana','Дата','Date'],['Yosh','Возраст','Age'],['Izoh','Примечание','Note'],
    ['Hududlar bo‘yicha jami ko‘rsatkichlar','Общие показатели по территориям','Totals by area'],['Tuman va mahalla kesimidagi tahlil','Анализ по районам и махаллям','District and mahalla analysis'],
    ['Tahlilni Excel (.xlsx) yuklash','Скачать анализ в Excel (.xlsx)','Download analysis (.xlsx)'],['Hududlar soni','Количество территорий','Number of areas'],['Mahalla (MFY)','Махалля (МФЙ)','Mahalla (MFY)'],
    ['Jami','Всего','Total'],['Professional','Профессиональное','Vocational'],['Reyestr','Реестр','Registry'],['Hisob xavfsizligi','Безопасность аккаунта','Account security'],
    ['Parolni almashtirish','Изменить пароль','Change password'],['Joriy parol','Текущий пароль','Current password'],['Yangi parol','Новый пароль','New password'],['Yangi parolni takrorlang','Повторите новый пароль','Confirm new password'],
    ['Foydalanuvchilarni tasdiqlash','Подтверждение пользователей','User approval'],['Hodimlar va administratorlar','Сотрудники и администраторы','Staff and administrators'],['Hodim qo‘shish','Добавить сотрудника','Add staff member'],
    ['Rol','Роль','Role'],['Qabul qiluvchi','Получатель','Recipient'],['Kriteriyalarni boshqarish','Управление критериями','Manage criteria'],['Qo‘shish','Добавить','Add'],['Yo‘nalish','Направление','Interest'],
    ['Ijtimoiy toifa','Социальная категория','Social category'],['Sozlamalarni saqlash','Сохранить настройки','Save settings'],['Bo‘limni yangilash','Обновить раздел','Refresh section'],
    ['Ma’lumotlar yangilandi','Данные обновлены','Data refreshed'],['Ma’lumot yo‘q','Нет данных','No data'],['Anketa topilmadi','Анкета не найдена','No questionnaires found'],
    ['Yosh topilmadi','Записи не найдены','No youth found'],['Filtr:','Фильтр:','Filter:'],['Familiyasi Ismi Sharifi','Фамилия Имя Отчество','Full name'],
    ['F.I.Sh., JSHSHIR, pasport...','Ф.И.О., ПИНФЛ, паспорт...','Name, PINFL, passport...'],['F.I.Sh., JSHSHIR yoki pasport','Ф.И.О., ПИНФЛ или паспорт','Name, PINFL or passport'],
    ['Viloyatni qo‘lda yozing','Введите область вручную','Enter region manually'],['Tuman yoki shaharni yozing','Введите район или город','Enter district or city'],['MFY nomini qo‘lda yozing','Введите название МФЙ','Enter MFY name'],
    ['Tuman / shaharni qo‘lda yozing','Введите район / город','Enter district / city'],['MFY nomini qo‘lda yozing','Введите название МФЙ','Enter MFY name'],
    ['Ro‘yxatdan o‘tgan sana, boshidan','Дата регистрации, с','Registration date, from'],['Ro‘yxatdan o‘tgan sana, oxirigacha','Дата регистрации, по','Registration date, to'],
    ['Barcha: viloyat','Все: область','All: region'],['Barcha: tuman / shahar','Все: район / город','All: district / city'],['Barcha: ko‘cha','Все: улица','All: street'],
    ['Barcha: ro‘yxat turi','Все: тип регистрации','All: registration type'],['Barcha: ta’lim holati','Все: статус образования','All: education status'],
    ['Barcha: muassasa turi','Все: тип учреждения','All: institution type'],['Barcha: ta’lim kichik turi','Все: подтип образования','All: education subtype'],
    ['Barcha: harbiy xizmat holati','Все: статус военной службы','All: military service status'],['Barcha: harbiy xizmat istagi','Все: желание служить','All: willingness to serve'],
    ['Barcha: xizmat muddati','Все: срок службы','All: service duration'],['Barcha: ishlamaslik sababi','Все: причина отсутствия работы','All: reason for not working'],
    ['Barcha: migratsiya turi','Все: тип миграции','All: migration type'],['Barcha: migratsiya maqsadi','Все: цель миграции','All: migration purpose'],
    ['Barcha: boshqa rasmiy faoliyat','Все: другая официальная деятельность','All: other formal activity'],['Barcha: sport yo‘nalishi','Все: вид спорта','All: sport'],
    ['Barcha: nogironlik guruhi','Все: группа инвалидности','All: disability group'],['Barchasi: ijtimoiy reestr','Все: социальный реестр','All: social registry'],
    ['Barchasi: 2027 bitiruvchisi','Все: выпускник 2027 года','All: 2027 graduate'],['Ta’limda band','Обучается','In education'],
    ['Bosh administrator','Главный администратор','Super administrator'],['Administrator','Администратор','Administrator'],['Operator','Оператор','Operator'],
    ['Tasdiqlash','Подтвердить','Approve'],['Bloklash','Заблокировать','Block'],['Faol','Активен','Active'],['Bloklangan','Заблокирован','Blocked'],
    ['Ko‘rish','Просмотр','View'],['Tahrirlash','Редактировать','Edit'],['Yuborish','Отправить','Send'],['O‘chirish','Удалить','Delete'],
    ['Blankani ko‘rish','Просмотреть анкету','View questionnaire'],['PDF yuklab olish','Скачать PDF','Download PDF'],['Mahallaga yuborish','Отправить в махаллю','Send to mahalla'],
    ['Dizayn mavzusi','Тема оформления','Appearance theme'],['Til / Language','Язык / Language','Language'],['Foydalanuvchi yo‘q','Нет пользователей','No users'],
    ['Yuborish yo‘q','Нет отправлений','No referrals'],['Tanlangan guruhda yosh topilmadi','В выбранной группе нет записей','No youth in the selected group'],
    ['Hududlar bo‘yicha anketa topilmadi','Анкеты по территориям не найдены','No questionnaires found by area'],
    ['Face ID uchun saytni HTTPS orqali oching. HTTP manzilda telefon kamerasi ishlamaydi.','Для Face ID откройте сайт через HTTPS. На HTTP камера телефона недоступна.','Open the site over HTTPS for Face ID. The phone camera is unavailable over HTTP.'],
    ['Boshqa yosh','Другой возраст','Other age'],['Ko‘rsatilmagan','Не указано','Not specified'],
    ['Saqlanmagan sozlamalar yo‘qoladi. Davom etasizmi?','Несохранённые настройки будут потеряны. Продолжить?','Unsaved settings will be lost. Continue?']
  ];
  const normalize = value => value.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  const dictionary = new Map(entries.map(([source, ru, en]) => [normalize(source), { ru, en }]));
  const originals = new WeakMap();
  const originalAttributes = new WeakMap();
  let language = ['uz', 'ru', 'en'].includes(localStorage.getItem('lang')) ? localStorage.getItem('lang') : 'uz';

  function translated(value) {
    if (language === 'uz') return value;
    const match = /^(\s*(?:(?:\d+(?:\.\d+)?|\d+–\d+)\.\s*)?)(.*?)(\s*)$/.exec(value);
    if (!match) return value;
    const translation = dictionary.get(normalize(match[2]));
    return translation ? match[1] + translation[language] + match[3] : value;
  }

  function applyTranslation(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,.tags')) continue;
      if (parent.closest('tbody') && !parent.closest('button,.empty')) continue;
      let state = originals.get(node);
      if (!state || node.nodeValue !== state.rendered) state = { original: node.nodeValue, rendered: node.nodeValue };
      if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.value = state.original.trim();
      const next = translated(state.original);
      state.rendered = next;
      originals.set(node, state);
      if (node.nodeValue !== next) node.nodeValue = next;
    }
    for (const element of root.querySelectorAll('[placeholder],[title],[aria-label]')) {
      let attributes = originalAttributes.get(element);
      if (!attributes) { attributes = {}; originalAttributes.set(element, attributes); }
      for (const name of ['placeholder', 'title', 'aria-label']) {
        if (!element.hasAttribute(name)) continue;
        if (!(name in attributes)) attributes[name] = element.getAttribute(name);
        const next = translated(attributes[name]);
        if (element.getAttribute(name) !== next) element.setAttribute(name, next);
      }
    }
  }

  window.interfaceText = value => translated(value);
  window.setInterfaceLanguage = next => {
    if (!['uz', 'ru', 'en'].includes(next)) return;
    language = next;
    localStorage.setItem('lang', language);
    document.documentElement.lang = language;
    for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === language));
    applyTranslation();
    const active = document.querySelector('.nav.active span');
    const title = document.querySelector('#topTitle');
    if (active && title) title.textContent = active.textContent;
  };
  window.setInterfaceLanguage(language);
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; applyTranslation(); });
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
})();