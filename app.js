/* =========================================================
   مصحف و روزگار — دفتر شخصی قاری قرآن
  تمام اطلاعات فقط در مرورگر همین دستگاه (localStorage) ذخیره می‌شود
   ========================================================= */
(() => {
  'use strict';

  const STORE_KEY = 'mashhaf_va_rozgar_v1';
  const TOTAL_PAGES = 604;
  const PAGES_PER_JUZ = 20;
  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const JALALI_WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

  const CATEGORIES = {
    income: ['هدیه و کمک', 'حق التلاوه', 'تلاوت و مجالس', 'بازگشت وام', 'سایر درآمدها'],
    expense: ['خوراک', 'مسکن و اجاره', 'حمل و نقل', 'پوشاک', 'سلامت و دارو', 'کمک و صدقه', 'آموزش و کتاب', 'سایر هزینه‌ها']
  };

  /* -------------------- Utilities -------------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function normalizeDigits(value) {
    return String(value ?? '')
      .replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[,،\s]/g, '');
  }
  function toFa(value) {
    return String(value).replace(/\d/g, d => FA_DIGITS[Number(d)]);
  }
  function fmtNum(value) {
    const n = Number(value) || 0;
    return toFa(Math.round(n).toLocaleString('en-US'));
  }
  function fmtMoney(value, withUnit = true) {
    return fmtNum(value) + (withUnit ? ' ' + state.settings.currency : '');
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function isoToDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function dateToISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function todayISO() { return dateToISO(new Date()); }

  /* -------------------- Jalali Calendar -------------------- */
  // تبدیل بر اساس شماره روز جولیایی (JDN) و متناظر با تقویم رسمی شمسی
  const JALALI_EPOCH_OFFSET = 1721060;
  function gregorianToJDN(gy, gm, gd) {
    const a = Math.floor((14 - gm) / 12);
    const y = gy + 4800 - a;
    const m = gm + 12 * a - 3;
    return gd + Math.floor((153 * m + 2) / 5) + 365 * y +
      Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }
  function jdnToGregorian(jdn) {
    const a = jdn + 32044;
    const b = Math.floor((4 * a + 3) / 146097);
    const c = a - Math.floor(146097 * b / 4);
    const d = Math.floor((4 * c + 3) / 1461);
    const e = c - Math.floor(1461 * d / 4);
    const m = Math.floor((5 * e + 2) / 153);
    return {
      gy: 100 * b + d - 4800 + Math.floor(m / 10),
      gm: m + 3 - 12 * Math.floor(m / 10),
      gd: e - Math.floor((153 * m + 2) / 5) + 1
    };
  }
  function jalaliYearStartD(jy) {
    const y = jy + 1595;
    return -355668 + 365 * y + 8 * Math.floor(y / 33) + Math.floor(((y % 33) + 3) / 4) + 1;
  }
  function g2j(gy, gm, gd) {
    const D = gregorianToJDN(gy, gm, gd) - JALALI_EPOCH_OFFSET;
    let jy = Math.floor((D + 355668) / 365.24219) - 1595;
    while (jalaliYearStartD(jy) > D) jy--;
    while (jalaliYearStartD(jy + 1) <= D) jy++;
    const r = D - jalaliYearStartD(jy);
    const jm = r < 186 ? 1 + Math.floor(r / 31) : 7 + Math.floor((r - 186) / 30);
    const jd = r < 186 ? 1 + (r % 31) : 1 + ((r - 186) % 30);
    return { jy, jm, jd };
  }
  function j2g(jy, jm, jd) {
    const D = jalaliYearStartD(jy) - 1 + jd + (jm < 7 ? (jm - 1) * 31 : 186 + (jm - 7) * 30);
    return jdnToGregorian(D + JALALI_EPOCH_OFFSET);
  }
  function isoToJalali(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return g2j(y, m, d);
  }
  function jalaliToISO(jy, jm, jd) {
    const g = j2g(jy, jm, jd);
    return `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
  }
  function jalaliMonthDays(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    const a = j2g(jy, 1, 1), b = j2g(jy + 1, 1, 1);
    const diff = Math.round((Date.UTC(b.gy, b.gm - 1, b.gd) - Date.UTC(a.gy, a.gm - 1, a.gd)) / 86400000);
    return diff === 366 ? 30 : 29;
  }
  function weekdayIndex(iso) { return (isoToDate(iso).getDay() + 1) % 7; } // Saturday = 0
  function formatJalali(iso, full = false) {
    const j = isoToJalali(iso);
    return `${toFa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}${full ? ' ' + toFa(j.jy) : ''}`;
  }
  function formatJalaliWithWeekday(iso) {
    return `${JALALI_WEEKDAYS[weekdayIndex(iso)]}، ${toFa(isoToJalali(iso).jd)} ${JALALI_MONTHS[isoToJalali(iso).jm - 1]} ${toFa(isoToJalali(iso).jy)}`;
  }
  function monthBounds(jy, jm) {
    return {
      start: jalaliToISO(jy, jm, 1),
      end: jalaliToISO(jy, jm, jalaliMonthDays(jy, jm))
    };
  }
  function nextMonth(jy, jm) { return jm === 12 ? { jy: jy + 1, jm: 1 } : { jy, jm: jm + 1 }; }
  function prevMonth(jy, jm) { return jm === 1 ? { jy: jy - 1, jm: 12 } : { jy, jm: jm - 1 }; }

  /* -------------------- State -------------------- */
  function defaultState() {
    return {
      settings: { ownerName: '', dailyGoal: 4, currency: 'تومان' },
      reading: { entries: [], archive: [] },
      finance: { entries: [] }
    };
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        settings: { ...base.settings, ...(parsed.settings || {}) },
        reading: {
          entries: Array.isArray(parsed.reading?.entries) ? parsed.reading.entries : [],
          archive: Array.isArray(parsed.reading?.archive) ? parsed.reading.archive : []
        },
        finance: { entries: Array.isArray(parsed.finance?.entries) ? parsed.finance.entries : [] }
      };
    } catch {
      return defaultState();
    }
  }
  let state = loadState();
  let saveTimer = null;
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      const el = $('#save-indicator');
      if (el) {
        el.style.opacity = '.45';
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { el.style.opacity = '1'; }, 400);
      }
    } catch {
      toast('ذخیره‌سازی ممکن نشد؛ از پشتیبان‌گیری JSON استفاده کنید.', 'error');
    }
  }

  const ui = {
    view: 'today',
    calMonth: (() => { const j = isoToJalali(todayISO()); return { jy: j.jy, jm: j.jm }; })(),
    finMonth: (() => { const j = isoToJalali(todayISO()); return { jy: j.jy, jm: j.jm }; })(),
    selectedDay: todayISO(),
    quickFinanceType: 'expense',
    financeFormType: 'expense',
    readingFilter: 'all',
    financeFilter: 'all',
    financeSearch: ''
  };

  /* -------------------- Derived Data -------------------- */
  function allReadingEntries() {
    return [...state.reading.archive.flatMap(c => c.entries || []), ...state.reading.entries];
  }
  function readPagesSet() {
    const set = new Set();
    for (const e of state.reading.entries) {
      for (let p = e.from; p <= e.to; p++) set.add(p);
    }
    return set;
  }
  function lastReadPage() {
    return state.reading.entries.reduce((max, e) => Math.max(max, e.to), 0);
  }
  function nextPage() {
    const n = lastReadPage() + 1;
    return n > TOTAL_PAGES ? TOTAL_PAGES : n;
  }
  function pagesByDate() {
    const map = {};
    for (const e of allReadingEntries()) {
      map[e.date] = (map[e.date] || 0) + (e.to - e.from + 1);
    }
    return map;
  }
  function readingStreak() {
    const map = pagesByDate();
    let cursor = todayISO();
    if (!map[cursor]) {
      const d = isoToDate(cursor);
      d.setDate(d.getDate() - 1);
      cursor = dateToISO(d);
      if (!map[cursor]) return 0;
    }
    let streak = 0;
    while (map[cursor]) {
      streak++;
      const d = isoToDate(cursor);
      d.setDate(d.getDate() - 1);
      cursor = dateToISO(d);
    }
    return streak;
  }
  function financeRange(start, end) {
    let income = 0, expense = 0;
    for (const e of state.finance.entries) {
      if (e.date >= start && e.date <= end) {
        if (e.type === 'income') income += e.amount;
        else expense += e.amount;
      }
    }
    return { income, expense, net: income - expense };
  }
  function totalBalance() {
    return state.finance.entries.reduce((sum, e) => sum + (e.type === 'income' ? e.amount : -e.amount), 0);
  }
  function sortByDateDesc(arr) {
    return [...arr].sort((a, b) => (b.date.localeCompare(a.date)) || (String(b.createdAt || '').localeCompare(String(a.createdAt || ''))));
  }

  /* -------------------- Toast -------------------- */
  function toast(message, type = 'success', action = null) {
    const box = $('#toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const span = document.createElement('span');
    span.textContent = message;
    el.appendChild(span);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = action.label;
      btn.onclick = () => { action.run(); el.remove(); };
      el.appendChild(btn);
    }
    box.appendChild(el);
    setTimeout(() => el.remove(), action ? 6500 : 4000);
  }

  /* -------------------- Category Selects -------------------- */
  function fillCategorySelect(selectEl, type, includeAll = false) {
    const items = includeAll ? ['همه دسته‌ها', ...CATEGORIES[type]] : CATEGORIES[type];
    selectEl.innerHTML = items.map((c, i) =>
      `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }

  /* -------------------- Rendering: Today -------------------- */
  function renderToday() {
    const today = todayISO();
    const j = isoToJalali(today);
    const owner = state.settings.ownerName.trim();
    $('#greeting').textContent = owner ? `سلام، ${owner} عزیز` : 'سلام، قاری گرامی';
    $('#today-jalali').textContent = formatJalaliWithWeekday(today);

    const goal = Math.max(1, Number(state.settings.dailyGoal) || 4);
    const byDate = pagesByDate();
    const todayPages = byDate[today] || 0;
    const pct = Math.min(100, (todayPages / goal) * 100);
    const circumference = 2 * Math.PI * 66;
    $('#hero-ring').style.strokeDasharray = circumference;
    $('#hero-ring').style.strokeDashoffset = circumference * (1 - pct / 100);
    $('#hero-pages').textContent = fmtNum(todayPages);
    $('#hero-goal').textContent = `از ${fmtNum(goal)} صفحه`;

    const readSet = readPagesSet();
    const cycleCount = readSet.size;
    const last = lastReadPage();
    const next = nextPage();
    const completed = last >= TOTAL_PAGES;

    $('#hero-title').textContent = todayPages >= goal ? 'الحمدلله، هدف امروز برآورده شد' : 'به نام خدا، آغاز کنیم';
    $('#hero-sub').textContent = todayPages >= goal
      ? 'امروز تلاوتتان به حد نصاب رسید؛ بارک الله.'
      : `امروز ${fmtNum(Math.max(0, goal - todayPages))} صفحه تا رسیدن به هدف باقی مانده است.`;
    $('#hero-next').textContent = completed
      ? 'دوره به صفحه ۶۰۴ رسید — از بخش تلاوت، دوره جدید آغاز کنید.'
      : `صفحه بعدی برای تلاوت: صفحه ${fmtNum(next)} (جزء ${fmtNum(Math.ceil(next / PAGES_PER_JUZ))})`;

    $$('[data-quick]').forEach(btn => { btn.disabled = completed; btn.style.opacity = completed ? '.45' : '1'; });

    const todayFin = financeRange(today, today);
    const balance = totalBalance();
    $('#today-stats').innerHTML = `
      <div class="stat-card">
        <div class="stat-label"><span class="stat-icon">📖</span>صفحات امروز</div>
        <div class="stat-value">${fmtNum(todayPages)}<span class="stat-unit">صفحه</span></div>
        <div class="stat-foot">هدف روزانه: ${fmtNum(goal)} صفحه</div>
      </div>
      <div class="stat-card gold">
        <div class="stat-label"><span class="stat-icon">🕌</span>پیشرفت دوره</div>
        <div class="stat-value">${fmtNum(cycleCount)}<span class="stat-unit">از ${fmtNum(TOTAL_PAGES)}</span></div>
        <div class="stat-foot">${fmtNum(Math.max(0, TOTAL_PAGES - cycleCount))} صفحه تا ختم قرآن</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><span class="stat-icon">🔥</span>رشته تلاوت</div>
        <div class="stat-value">${fmtNum(readingStreak())}<span class="stat-unit">روز</span></div>
        <div class="stat-foot">روزهای متوالی با تلاوت</div>
      </div>
      <div class="stat-card ${balance >= 0 ? 'income' : 'expense'}">
        <div class="stat-label"><span class="stat-icon">⚖️</span>موجودی کل</div>
        <div class="stat-value">${fmtMoney(balance)}</div>
        <div class="stat-foot">خالص ${fmtNum(state.finance.entries.length)} تراکنش ثبت‌شده</div>
      </div>`;

    // Quick reading form
    $('#qr-from').value = completed ? '' : toFa(next);
    $('#qr-to').value = completed ? '' : toFa(Math.min(next + goal - 1, TOTAL_PAGES));
    const todayReading = sortByDateDesc(state.reading.entries.filter(e => e.date === today));
    $('#today-reading-sub').textContent = todayReading.length
      ? `${fmtNum(todayPages)} صفحه در ${fmtNum(todayReading.length)} نوبت ثبت شده`
      : 'هنوز تلاوتی برای امروز ثبت نشده';
    $('#today-reading-list').innerHTML = todayReading.length
      ? todayReading.map(e => readingRow(e)).join('')
      : emptyHtml('📖', 'با دکمه‌های بالا یا فرم زیر، صفحات امروز را ثبت کنید.');

    // Quick finance form
    $('#qf-category').innerHTML = CATEGORIES[ui.quickFinanceType].map(c => `<option>${escapeHtml(c)}</option>`).join('');
    $$('#quick-finance-type .type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === ui.quickFinanceType));
    $('#today-finance-summary').innerHTML = `
      <div class="mini-box income"><span>درآمد امروز</span><strong>${fmtMoney(todayFin.income)}</strong></div>
      <div class="mini-box expense"><span>هزینه امروز</span><strong>${fmtMoney(todayFin.expense)}</strong></div>
      <div class="mini-box"><span>خالص امروز</span><strong>${todayFin.net >= 0 ? '+' : ''}${fmtMoney(todayFin.net)}</strong></div>`;
    const todayFinEntries = sortByDateDesc(state.finance.entries.filter(e => e.date === today));
    $('#today-finance-list').innerHTML = todayFinEntries.length
      ? todayFinEntries.map(e => financeRow(e, false)).join('')
      : emptyHtml('🧾', 'امروز هنوز تراکنشی ثبت نشده است.');

    // Timeline
    const activities = [
      ...state.reading.entries.map(e => ({ kind: 'reading', date: e.date, createdAt: e.createdAt, data: e })),
      ...state.finance.entries.map(e => ({ kind: 'finance', date: e.date, createdAt: e.createdAt, data: e }))
    ].sort((a, b) => (b.date.localeCompare(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 10);
    $('#recent-activity').innerHTML = activities.length
      ? activities.map(a => a.kind === 'reading'
        ? `<div class="timeline-item">
            <span class="timeline-time">${formatJalali(a.date)}</span>
            <span class="entry-icon">📖</span>
            <div class="entry-main"><div class="entry-title">تلاوت صفحه ${fmtNum(a.data.from)}${a.data.to !== a.data.from ? ' تا ' + fmtNum(a.data.to) : ''}</div>
            <div class="entry-meta">${fmtNum(a.data.to - a.data.from + 1)} صفحه${a.data.note ? ' · ' + escapeHtml(a.data.note) : ''}</div></div>
          </div>`
        : `<div class="timeline-item">
            <span class="timeline-time">${formatJalali(a.date)}</span>
            <span class="entry-icon ${a.data.type}">${a.data.type === 'income' ? '↙' : '↗'}</span>
            <div class="entry-main"><div class="entry-title">${escapeHtml(a.data.category)}${a.data.note ? ' · ' + escapeHtml(a.data.note) : ''}</div></div>
            <span class="entry-amount ${a.data.type}">${a.data.type === 'income' ? '+' : '−'}${fmtMoney(a.data.amount)}</span>
          </div>`).join('')
      : emptyHtml('✨', 'هنوز هیچ تلاوت یا تراکنشی ثبت نشده است.');
  }

  function emptyHtml(icon, text) {
    return `<div class="empty"><span class="empty-icon">${icon}</span>${escapeHtml(text)}</div>`;
  }
  function readingRow(e) {
    const count = e.to - e.from + 1;
    return `<div class="entry-row">
      <span class="entry-icon">📖</span>
      <div class="entry-main">
        <div class="entry-title">صفحه ${fmtNum(e.from)}${e.to !== e.from ? ' تا ' + fmtNum(e.to) : ''} <span class="tag">${fmtNum(count)} صفحه</span></div>
        <div class="entry-meta">${formatJalali(e.date)}${e.note ? ' · ' + escapeHtml(e.note) : ''}</div>
      </div>
      <button class="del-btn" type="button" data-del="reading" data-id="${e.id}" title="حذف این رکورد">×</button>
    </div>`;
  }
  function financeRow(e, showDate = true) {
    return `<div class="entry-row">
      <span class="entry-icon ${e.type}">${e.type === 'income' ? '↙' : '↗'}</span>
      <div class="entry-main">
        <div class="entry-title">${escapeHtml(e.category)}</div>
        <div class="entry-meta">${showDate ? formatJalali(e.date) + (e.note ? ' · ' : '') : ''}${e.note ? escapeHtml(e.note) : ''}</div>
      </div>
      <span class="entry-amount ${e.type}">${e.type === 'income' ? '+' : '−'}${fmtMoney(e.amount)}</span>
      <button class="del-btn" type="button" data-del="finance" data-id="${e.id}" title="حذف این رکورد">×</button>
    </div>`;
  }

  /* -------------------- Rendering: Quran -------------------- */
  function renderQuran() {
    const set = readPagesSet();
    const count = set.size;
    const last = lastReadPage();
    const next = nextPage();
    const pct = Math.min(100, (count / TOTAL_PAGES) * 100);
    const juz = Math.min(30, Math.ceil((last || 1) / PAGES_PER_JUZ));

    $('#cycle-title').textContent = `پیشرفت دوره جاری`;
    $('#cycle-sub').textContent = last
      ? `آخرین صفحه خوانده‌شده: ${fmtNum(last)} · صفحه بعدی: ${fmtNum(Math.min(last + 1, TOTAL_PAGES))}`
      : 'هنوز صفحه‌ای ثبت نشده؛ از صفحه ۱ شروع کنید.';
    $('#cycle-progress-fill').style.width = pct + '%';
    $('#cycle-progress-text').textContent = `${fmtNum(count)} از ${fmtNum(TOTAL_PAGES)} صفحه (${fmtNum(Math.round(pct))}٪)`;
    $('#cycle-juz').textContent = last >= TOTAL_PAGES ? 'الحمدلله، ختم شد' : `جزء جاری: ${fmtNum(juz)} از ۳۰`;
    $('#khatm-count').textContent = `ختم‌های ثبت‌شده: ${fmtNum(state.reading.archive.length)}`;
    $('#khatm-banner').classList.toggle('hidden', last < TOTAL_PAGES);

    $('#read-from').value = toFa(next);
    $('#read-to').value = '';
    $('#read-date').value = todayISO();
    $('#reading-hint').textContent = last >= TOTAL_PAGES
      ? 'برای ادامه، دوره جدید آغاز کنید.'
      : `صفحات خوانده‌شدهٔ دوره قبل: تا صفحه ${fmtNum(last)} · صفحه شروع: ${fmtNum(next)}`;

    renderCalendar();
    renderReadingLog();
  }

  function renderCalendar() {
    const { jy, jm } = ui.calMonth;
    const bounds = monthBounds(jy, jm);
    $('#calendar-month-label').textContent = `${JALALI_MONTHS[jm - 1]} ${toFa(jy)}`;
    const byDate = pagesByDate();
    const goal = Math.max(1, Number(state.settings.dailyGoal) || 4);
    const daysInMonth = jalaliMonthDays(jy, jm);
    const firstWeekday = weekdayIndex(bounds.start);
    let cells = '<div class="cal-cell empty-cell"></div>'.repeat(firstWeekday);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = jalaliToISO(jy, jm, d);
      const pages = byDate[iso] || 0;
      const level = pages === 0 ? 'zero' : pages >= goal ? 'l2' : 'l1';
      const cls = [
        'cal-cell', level,
        iso === ui.selectedDay ? 'selected' : '',
        iso === todayISO() ? 'today' : ''
      ].filter(Boolean).join(' ');
      const fin = financeRange(iso, iso);
      cells += `<button type="button" class="${cls}" data-cal-day="${iso}" title="${formatJalaliWithWeekday(iso)}">
        <span class="cal-day">${toFa(d)}</span>
        ${pages ? `<span class="cal-pages">${fmtNum(pages)}ص</span>` : ''}
        ${fin.income || fin.expense ? '<span class="cal-dot"></span>' : ''}
      </button>`;
    }
    $('#calendar-grid').innerHTML = cells;
    renderDayDetail(ui.selectedDay);
  }

  function renderDayDetail(iso) {
    const byDate = pagesByDate();
    const pages = byDate[iso] || 0;
    const fin = financeRange(iso, iso);
    const readEntries = allReadingEntries().filter(e => e.date === iso);
    const pagesText = readEntries.length
      ? readEntries.map(e => `صفحه ${fmtNum(e.from)}${e.to !== e.from ? '–' + fmtNum(e.to) : ''}`).join('، ')
      : 'تلاوتی ثبت نشده';
    $('#day-detail').innerHTML = `
      <strong>${formatJalaliWithWeekday(iso)}</strong><br>
      تلاوت: ${fmtNum(pages)} صفحه (${pagesText})<br>
      دخل: ${fmtMoney(fin.income)} · خرج: ${fmtMoney(fin.expense)} · خالص: ${fin.net >= 0 ? '+' : ''}${fmtMoney(fin.net)}`;
  }

  function renderReadingLog() {
    const entries = sortByDateDesc(state.reading.entries);
    const filtered = ui.readingFilter === 'month'
      ? entries.filter(e => e.date >= monthBounds(ui.calMonth.jy, ui.calMonth.jm).start && e.date <= monthBounds(ui.calMonth.jy, ui.calMonth.jm).end)
      : entries;
    const total = filtered.reduce((s, e) => s + (e.to - e.from + 1), 0);
    $('#reading-log-sub').textContent = `${fmtNum(filtered.length)} نوبت تلاوت · مجموعاً ${fmtNum(total)} صفحه`;
    $('#reading-log-list').innerHTML = filtered.length
      ? filtered.map(e => readingRow(e)).join('')
      : emptyHtml('📖', 'در این بازه تلاوتی ثبت نشده است.');
  }

  /* -------------------- Rendering: Finance -------------------- */
  function renderFinance() {
    const { jy, jm } = ui.finMonth;
    const bounds = monthBounds(jy, jm);
    $('#finance-month-title').textContent = `${JALALI_MONTHS[jm - 1]} ${toFa(jy)}`;
    const totals = financeRange(bounds.start, bounds.end);
    const balance = totalBalance();
    $('#finance-stats').innerHTML = `
      <div class="stat-card income">
        <div class="stat-label"><span class="stat-icon">↙</span>دخل این ماه</div>
        <div class="stat-value">${fmtMoney(totals.income)}</div>
        <div class="stat-foot">مجموع درآمدها</div>
      </div>
      <div class="stat-card expense">
        <div class="stat-label"><span class="stat-icon">↗</span>خرج این ماه</div>
        <div class="stat-value">${fmtMoney(totals.expense)}</div>
        <div class="stat-foot">مجموع هزینه‌ها</div>
      </div>
      <div class="stat-card ${totals.net >= 0 ? 'gold' : 'expense'}">
        <div class="stat-label"><span class="stat-icon">⚖️</span>خالص این ماه</div>
        <div class="stat-value">${totals.net >= 0 ? '+' : ''}${fmtMoney(totals.net)}</div>
        <div class="stat-foot">دخل منهای خرج</div>
      </div>
      <div class="stat-card ${balance >= 0 ? 'income' : 'expense'}">
        <div class="stat-label"><span class="stat-icon">🏦</span>موجودی کل</div>
        <div class="stat-value">${fmtMoney(balance)}</div>
        <div class="stat-foot">از ابتدای ثبت تا امروز</div>
      </div>`;

    $('#fin-category').innerHTML = CATEGORIES[ui.financeFormType].map(c => `<option>${escapeHtml(c)}</option>`).join('');
    $$('#finance-type .type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === ui.financeFormType));
    $('#fin-date').value = todayISO();
    $('#fin-currency-hint').textContent = `واحد: ${state.settings.currency}`;

    // Expense breakdown
    const monthExpenses = state.finance.entries.filter(e => e.type === 'expense' && e.date >= bounds.start && e.date <= bounds.end);
    const byCat = {};
    for (const e of monthExpenses) byCat[e.category] = (byCat[e.category] || 0) + e.amount;
    const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    $('#breakdown-sub').textContent = monthExpenses.length ? `${fmtNum(monthExpenses.length)} هزینه در ${JALALI_MONTHS[jm - 1]}` : 'هزینه‌ای در این ماه ثبت نشده';
    $('#expense-breakdown').innerHTML = sorted.length
      ? sorted.map(([cat, amount]) => {
        const pct = totals.expense ? (amount / totals.expense) * 100 : 0;
        return `<div class="breakdown-row">
          <div class="breakdown-label"><span>${escapeHtml(cat)}</span><span>${fmtMoney(amount)} (${fmtNum(Math.round(pct))}٪)</span></div>
          <div class="breakdown-track"><div class="breakdown-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('')
      : emptyHtml('📊', 'با ثبت هزینه‌ها، نمودار دسته‌ها در اینجا نمایش داده می‌شود.');

    renderFinanceList();
  }

  function renderFinanceList() {
    const { jy, jm } = ui.finMonth;
    const bounds = monthBounds(jy, jm);
    let entries = state.finance.entries.filter(e => e.date >= bounds.start && e.date <= bounds.end);
    if (ui.financeFilter !== 'all') entries = entries.filter(e => e.type === ui.financeFilter);
    const q = ui.financeSearch.trim();
    if (q) entries = entries.filter(e => (e.category + ' ' + (e.note || '')).toLowerCase().includes(q.toLowerCase()));
    entries = sortByDateDesc(entries);
    $('#finance-list-sub').textContent = `${fmtNum(entries.length)} تراکنش نمایش داده می‌شود`;
    if (!entries.length) {
      $('#finance-list').innerHTML = emptyHtml('🧾', 'تراکنشی با این مشخصات یافت نشد.');
      return;
    }
    const groups = new Map();
    for (const e of entries) {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    }
    $('#finance-list').innerHTML = Array.from(groups.entries()).map(([date, list]) => `
      <div class="group-header">${formatJalaliWithWeekday(date)}</div>
      ${list.map(e => financeRow(e, false)).join('')}
    `).join('');
  }

  function updateDateHints() {
    const readDate = $('#read-date').value || todayISO();
    const finDate = $('#fin-date').value || todayISO();
    $('#read-date-jalali').textContent = `(${formatJalali(readDate, true)})`;
    $('#fin-date-jalali').textContent = `(${formatJalali(finDate, true)})`;
  }

  function renderAll() {
    renderToday();
    renderQuran();
    renderFinance();
    updateDateHints();
  }

  /* -------------------- Mutations -------------------- */
  function addReading(from, to, date, note = '') {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > TOTAL_PAGES || from > to) {
      toast('بازه صفحه معتبر نیست؛ صفحات باید بین ۱ و ۶۰۴ باشند.', 'error');
      return false;
    }
    const existing = readPagesSet();
    const overlap = [];
    for (let p = from; p <= to; p++) if (existing.has(p)) overlap.push(p);
    if (overlap.length) {
      toast(`صفحه ${fmtNum(overlap[0])} و ${fmtNum(overlap.length)} صفحهٔ دیگر قبلاً در دوره جاری ثبت شده‌اند. صفحه بعدی: ${fmtNum(nextPage())}`, 'error');
      return false;
    }
    state.reading.entries.push({ id: uid(), date, from, to, note: note.trim(), createdAt: Date.now() });
    save();
    renderAll();
    toast(`تلاوت ${fmtNum(to - from + 1)} صفحه ثبت شد${to === TOTAL_PAGES ? ' — الحمدلله ختم قرآن!' : ''}.`);
    return true;
  }

  function deleteRecord(kind, id) {
    const list = kind === 'reading' ? state.reading.entries : state.finance.entries;
    const index = list.findIndex(e => e.id === id);
    if (index === -1) return;
    const [removed] = list.splice(index, 1);
    save();
    renderAll();
    toast('رکورد حذف شد.', 'success', {
      label: 'بازگردانی',
      run: () => { list.splice(Math.min(index, list.length), 0, removed); save(); renderAll(); toast('رکورد بازگردانده شد.'); }
    });
  }

  function startNewCycle() {
    if (!state.reading.entries.length) {
      toast('دوره جاری هنوز تلاوتی ندارد.', 'error');
      return;
    }
    const last = lastReadPage();
    state.reading.archive.push({ completedAt: todayISO(), lastPage: last, entries: state.reading.entries });
    state.reading.entries = [];
    save();
    renderAll();
    toast(`دوره جدید آغاز شد؛ ${fmtNum(state.reading.archive.length)} ختم/دوره در آرشیو ثبت است.`);
  }

  /* -------------------- Export / Import -------------------- */
  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportJSON() {
    const payload = { app: 'mashhaf-va-rozgar', version: 1, exportedAt: new Date().toISOString(), data: state };
    downloadFile(JSON.stringify(payload, null, 2), `پشتیبان-مصحف-و-روزگار-${todayISO()}.json`, 'application/json;charset=utf-8');
    toast('فایل پشتیبان دانلود شد.');
  }
  function exportCSV() {
    const rows = [['تاریخ (میلادی)', 'تاریخ (شمسی)', 'نوع', 'دسته', 'مبلغ', 'واحد', 'توضیح']];
    for (const e of sortByDateDesc(state.finance.entries)) {
      rows.push([e.date, formatJalali(e.date, true), e.type === 'income' ? 'درآمد' : 'هزینه', e.category, e.amount, state.settings.currency, e.note || '']);
    }
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    downloadFile(csv, `دخل-و-خرج-${todayISO()}.csv`, 'text/csv;charset=utf-8');
    toast('گزارش مالی CSV دانلود شد.');
  }
  function importJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const data = parsed.data || parsed;
        if (!data || !data.reading || !data.finance) throw new Error('invalid');
        state = {
          settings: { ...defaultState().settings, ...(data.settings || {}) },
          reading: { entries: data.reading.entries || [], archive: data.reading.archive || [] },
          finance: { entries: data.finance.entries || [] }
        };
        save();
        renderAll();
        closeModal();
        toast('پشتیبان با موفقیت بارگذاری شد.');
      } catch {
        toast('فایل پشتیبان معتبر نیست.', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  /* -------------------- Modal -------------------- */
  function openModal(html) {
    $('#modal-root').innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    $('.modal-backdrop').addEventListener('click', e => { if (e.target.classList.contains('modal-backdrop')) closeModal(); });
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }
  function openSettings() {
    const s = state.settings;
    openModal(`
      <div class="modal-head">
        <h2>تنظیمات و پشتیبان‌گیری</h2>
        <button class="icon-btn" type="button" data-close-modal aria-label="بستن">×</button>
      </div>
      <form id="settings-form" class="stack-form">
        <label class="field"><span>نام (برای سلام روزانه، اختیاری)</span>
          <input type="text" id="set-name" value="${escapeHtml(s.ownerName)}" placeholder="مثلاً حاج آقا …"></label>
        <div class="field-row">
          <label class="field"><span>هدف تلاوت روزانه (صفحه)</span>
            <input type="text" inputmode="numeric" id="set-goal" value="${toFa(s.dailyGoal)}"></label>
          <label class="field"><span>واحد پول</span>
            <input type="text" id="set-currency" value="${escapeHtml(s.currency)}" placeholder="تومان / ریال"></label>
        </div>
        <div class="form-foot"><span class="hint">تغییرات بلافاصله ذخیره می‌شود.</span>
          <button class="btn btn-primary" type="button" data-submit>ذخیره تنظیمات</button></div>
      </form>
      <div class="modal-section">
        <h3>پشتیبان‌گیری</h3>
        <div class="modal-actions">
          <button class="btn btn-outline btn-sm" type="button" id="export-json-btn">دانلود پشتیبان JSON</button>
          <label class="import-label">بارگذاری پشتیبان JSON<input type="file" id="import-json-input" accept=".json,application/json"></label>
          <button class="btn btn-outline btn-sm" type="button" id="export-csv-btn">دانلود گزارش مالی CSV</button>
        </div>
        <p class="modal-note">تمام اطلاعات فقط در مرورگر همین دستگاه نگهداری می‌شود. برای جابه‌جایی به دستگاه دیگر یا جلوگیری از پاک شدن کش مرورگر، به‌طور مرتب پشتیبان JSON بگیرید.</p>
      </div>
      <div class="modal-section">
        <h3>آرشیو دوره‌ها</h3>
        <p class="modal-note">تعداد دوره‌های تلاوت ثبت‌شده: ${fmtNum(state.reading.archive.length)} · تعداد کل تراکنش‌ها: ${fmtNum(state.finance.entries.length)}</p>
        <button class="btn btn-danger btn-sm" type="button" id="reset-all-btn">پاک کردن تمام اطلاعات</button>
      </div>
    `);
    bindSubmit('#settings-form', () => {
      const goal = parseInt(normalizeDigits($('#set-goal').value), 10);
      state.settings.ownerName = $('#set-name').value.trim();
      state.settings.dailyGoal = goal > 0 ? Math.min(604, goal) : 4;
      state.settings.currency = $('#set-currency').value.trim() || 'تومان';
      save(); renderAll(); closeModal(); toast('تنظیمات ذخیره شد.');
    });
    $('#export-json-btn').onclick = exportJSON;
    $('#export-csv-btn').onclick = exportCSV;
    $('#import-json-input').onchange = e => { if (e.target.files[0]) importJSON(e.target.files[0]); };
    $('#reset-all-btn').onclick = () => {
      openModal(`
        <div class="modal-head"><h2>تأیید پاک‌سازی</h2></div>
        <p>آیا مطمئن هستید که تمام تلاوت‌ها و تراکنش‌ها پاک شوند؟ این کار بازگشت‌ناپذیر است. پیشنهاد می‌شود ابتدا پشتیبان بگیرید.</p>
        <div class="modal-actions" style="margin-top:20px">
          <button class="btn btn-danger" type="button" id="confirm-reset">بله، پاک کن</button>
          <button class="btn btn-outline" type="button" data-close-modal>انصراف</button>
        </div>`);
      $('#confirm-reset').onclick = () => {
        state = defaultState(); save(); renderAll(); closeModal(); toast('اطلاعات پاک شد.');
      };
    };
    $$('[data-close-modal]').forEach(b => b.onclick = closeModal);
  }
  function confirmNewCycle() {
    const last = lastReadPage();
    openModal(`
      <div class="modal-head"><h2>آغاز دوره جدید</h2></div>
      <p>دوره جاری (تا صفحه ${fmtNum(last)}، ${fmtNum(state.reading.entries.length)} نوبت تلاوت) در آرشیو ذخیره شده و شمارش صفحات از صفحه ۱ آغاز می‌شود. ادامه می‌دهید؟</p>
      <div class="modal-actions" style="margin-top:20px">
        <button class="btn btn-primary" type="button" id="confirm-cycle">بله، دوره جدید</button>
        <button class="btn btn-outline" type="button" data-close-modal>انصراف</button>
      </div>`);
    $('#confirm-cycle').onclick = () => { startNewCycle(); closeModal(); };
    $$('[data-close-modal]').forEach(b => b.onclick = closeModal);
  }

  /* -------------------- Navigation -------------------- */
  function switchView(view) {
    ui.view = view;
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    $$('.nav-item, .bottom-nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* -------------------- Events -------------------- */
  function bindSubmit(formSelector, handler) {
    const form = $(formSelector);
    const btn = $('[data-submit]', form);
    const run = () => {
      if (!form.reportValidity()) return;
      handler();
    };
    btn.addEventListener('click', e => { e.preventDefault(); run(); });
    form.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); run(); }
    });
    form.addEventListener('submit', e => e.preventDefault());
  }

  function bindEvents() {
    $$('[data-view]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
    $$('[data-goto]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.goto)));
    $('#open-settings').addEventListener('click', openSettings);
    $('#open-settings-mobile').addEventListener('click', openSettings);

    // Quick page buttons
    $$('[data-quick]').forEach(btn => btn.addEventListener('click', () => {
      const n = Number(btn.dataset.quick);
      const from = nextPage();
      const to = Math.min(from + n - 1, TOTAL_PAGES);
      addReading(from, to, todayISO());
    }));

    // Quick reading form
    bindSubmit('#quick-reading-form', () => {
      const from = parseInt(normalizeDigits($('#qr-from').value), 10);
      const to = parseInt(normalizeDigits($('#qr-to').value), 10);
      if (addReading(from, to, todayISO())) {
        $('#qr-from').value = toFa(nextPage());
        $('#qr-to').value = toFa(Math.min(nextPage() + (Number(state.settings.dailyGoal) || 4) - 1, TOTAL_PAGES));
      }
    });

    // Full reading form
    bindSubmit('#reading-form', () => {
      const from = parseInt(normalizeDigits($('#read-from').value), 10);
      const to = parseInt(normalizeDigits($('#read-to').value), 10);
      const date = $('#read-date').value || todayISO();
      if (addReading(from, to, date, $('#read-note').value)) $('#read-note').value = '';
    });

    // Finance type toggles
    $$('#quick-finance-type .type-btn').forEach(b => b.addEventListener('click', () => {
      ui.quickFinanceType = b.dataset.type;
      fillCategorySelect($('#qf-category'), ui.quickFinanceType);
      $$('#quick-finance-type .type-btn').forEach(x => x.classList.toggle('active', x === b));
    }));
    $$('#finance-type .type-btn').forEach(b => b.addEventListener('click', () => {
      ui.financeFormType = b.dataset.type;
      fillCategorySelect($('#fin-category'), ui.financeFormType);
      $$('#finance-type .type-btn').forEach(x => x.classList.toggle('active', x === b));
    }));

    // Quick finance
    bindSubmit('#quick-finance-form', () => {
      const amount = Number(normalizeDigits($('#qf-amount').value));
      if (!amount || amount <= 0) return toast('مبلغ معتبر وارد کنید.', 'error');
      state.finance.entries.push({
        id: uid(), date: todayISO(), type: ui.quickFinanceType, amount,
        category: $('#qf-category').value, note: $('#qf-note').value.trim(), createdAt: Date.now()
      });
      save(); renderAll();
      $('#qf-amount').value = ''; $('#qf-note').value = '';
      toast(`${ui.quickFinanceType === 'income' ? 'درآمد' : 'هزینه'} ${fmtMoney(amount)} ثبت شد.`);
    });

    // Finance form
    bindSubmit('#finance-form', () => {
      const amount = Number(normalizeDigits($('#fin-amount').value));
      if (!amount || amount <= 0) return toast('مبلغ معتبر وارد کنید.', 'error');
      state.finance.entries.push({
        id: uid(), date: $('#fin-date').value || todayISO(), type: ui.financeFormType, amount,
        category: $('#fin-category').value, note: $('#fin-note').value.trim(), createdAt: Date.now()
      });
      save(); renderAll();
      $('#fin-amount').value = ''; $('#fin-note').value = '';
      toast('تراکنش ثبت شد.');
    });

    ['#read-date', '#fin-date'].forEach(sel => {
      $(sel).addEventListener('change', updateDateHints);
      $(sel).addEventListener('input', updateDateHints);
    });

    // Delete buttons (delegated)
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-del]');
      if (btn) deleteRecord(btn.dataset.del, btn.dataset.id);
    });

    // Calendar month nav & selection
    $('#cal-prev').onclick = () => { ui.calMonth = prevMonth(ui.calMonth.jy, ui.calMonth.jm); renderCalendar(); renderReadingLog(); };
    $('#cal-next').onclick = () => { ui.calMonth = nextMonth(ui.calMonth.jy, ui.calMonth.jm); renderCalendar(); renderReadingLog(); };
    $('#calendar-grid').addEventListener('click', e => {
      const cell = e.target.closest('[data-cal-day]');
      if (!cell) return;
      ui.selectedDay = cell.dataset.calDay;
      renderCalendar();
    });

    // Finance month nav
    $('#fin-prev').onclick = () => { ui.finMonth = prevMonth(ui.finMonth.jy, ui.finMonth.jm); renderFinance(); };
    $('#fin-next').onclick = () => { ui.finMonth = nextMonth(ui.finMonth.jy, ui.finMonth.jm); renderFinance(); };
    $('#export-csv').onclick = exportCSV;

    // Filters
    $$('#reading-filter .seg-btn').forEach(b => b.onclick = () => {
      ui.readingFilter = b.dataset.filter;
      $$('#reading-filter .seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderReadingLog();
    });
    $$('#finance-type-filter .seg-btn').forEach(b => b.onclick = () => {
      ui.financeFilter = b.dataset.filter;
      $$('#finance-type-filter .seg-btn').forEach(x => x.classList.toggle('active', x === b));
      renderFinanceList();
    });
    $('#finance-search').addEventListener('input', e => { ui.financeSearch = e.target.value; renderFinanceList(); });

    // New cycle
    $('#new-cycle-btn').onclick = confirmNewCycle;
    $('#khatm-start-btn').onclick = confirmNewCycle;

    // Escape closes modal
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  }

  /* -------------------- Init -------------------- */
  fillCategorySelect($('#qf-category'), ui.quickFinanceType);
  fillCategorySelect($('#fin-category'), ui.financeFormType);
  bindEvents();
  renderAll();
})();
