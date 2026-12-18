(() => {
  const STORAGE_KEY = 'lifeos_organic_v1';
  const THEME_KEY = 'lifeos_theme';

  const getMonthISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const getTodayISO = (d = new Date()) => `${getMonthISO(d)}-${String(d.getDate()).padStart(2, '0')}`;

  const DEFAULT_DATA = {
    tasks: [
      { id: 't-1', text: 'Revisar pagos fijos del mes', priority: 'media', done: false },
      { id: 't-2', text: 'Organizar lista de la compra', priority: 'baja', done: false }
    ],
    transactions: [],
    fixedExpenses: [
      { id: 'fx-1', name: 'Gimnasio', amount: 35, category: 'Deporte', paidMonths: [] },
      { id: 'fx-2', name: 'Suscripciones', amount: 15, category: 'Suscripciones', paidMonths: [] }
    ],
    installments: [
      {
        id: 'ins-1',
        name: 'Matrícula Universidad',
        parts: [
          { num: 1, amount: 120, paid: true },
          { num: 2, amount: 95, paid: true },
          { num: 3, amount: 95, paid: false },
          { num: 4, amount: 95, paid: false },
          { num: 5, amount: 95, paid: false },
          { num: 6, amount: 95, paid: false },
          { num: 7, amount: 95, paid: false },
          { num: 8, amount: 95, paid: false }
        ]
      }
    ],
    savings: [{ id: 'sav-1', name: 'Escapada / Viaje', target: 350, saved: 90 }],
    quickShop: [{ id: 'q-1', name: 'Aguacates', done: false }, { id: 'q-2', name: 'Té de limón Zero', done: false }],
    wishlist: [{ id: 'w-1', name: 'Sudadera boxy fit', price: 55 }],
    note: ''
  };

  let state = loadState();
  let selectedMonth = getMonthISO();
  let txType = 'gasto';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_DATA));
        return JSON.parse(JSON.stringify(DEFAULT_DATA));
      }
      return JSON.parse(raw);
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_DATA));
    }
  }

  function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  function fmtMoney(n) { return `${Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`; }
  function esc(str) { return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function getMonthStats(monthStr) {
    const txs = state.transactions.filter((t) => (t.date || '').startsWith(monthStr));
    const income = txs.filter((t) => t.type === 'ingreso').reduce((a, b) => a + Number(b.amount), 0);
    const expense = txs.filter((t) => t.type === 'gasto').reduce((a, b) => a + Number(b.amount), 0);
    return { txs, income, expense, balance: income - expense };
  }

  const rootEl = document.documentElement;
  const metaTheme = document.getElementById('meta-theme-color');
  function applyTheme(theme) {
    rootEl.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    metaTheme.setAttribute('content', theme === 'dark' ? '#181816' : '#F6F5F1');
  }
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');
  document.getElementById('btn-toggle-theme').addEventListener('click', () => {
    applyTheme(rootEl.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  function updateGreeting() {
    const h = new Date().getHours();
    document.getElementById('greeting-title').textContent = h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    document.getElementById('greeting-date').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  const views = {
    today: document.getElementById('view-today'),
    money: document.getElementById('view-money'),
    shop: document.getElementById('view-shop'),
    notes: document.getElementById('view-notes')
  };
  const navBtns = document.querySelectorAll('.nav-pill');

  function switchView(name) {
    Object.values(views).forEach((v) => v.classList.remove('active'));
    views[name].classList.add('active');
    navBtns.forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    renderAll();
    window.scrollTo(0, 0);
  }

  navBtns.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  document.querySelectorAll('[data-jump]').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.jump)));

  const monthInput = document.getElementById('global-month-filter');
  monthInput.value = selectedMonth;
  monthInput.addEventListener('change', (e) => { selectedMonth = e.target.value || getMonthISO(); renderAll(); });

  function renderAll() { renderToday(); renderMoney(); renderShop(); updateSimCalc(); }

  function renderToday() {
    const stats = getMonthStats(selectedMonth);
    document.getElementById('today-balance').textContent = fmtMoney(stats.balance);
    document.getElementById('today-income').textContent = `+${fmtMoney(stats.income)}`;
    document.getElementById('today-expense').textContent = `−${fmtMoney(stats.expense)}`;

    const upWrap = document.getElementById('today-upcoming-list');
    const pendingItems = [];
    state.fixedExpenses.forEach((fx) => {
      if (!(fx.paidMonths || []).includes(selectedMonth)) pendingItems.push({ title: fx.name, sub: 'Gasto fijo mensual', amount: fx.amount });
    });
    state.installments.forEach((ins) => {
      const nextPart = ins.parts.find((p) => !p.paid);
      if (nextPart) pendingItems.push({ title: `${ins.name} (Plazo ${nextPart.num}/${ins.parts.length})`, sub: 'Pago a plazos', amount: nextPart.amount });
    });

    upWrap.innerHTML = !pendingItems.length
      ? `<div class="empty-msg">Sin pagos pendientes este mes.</div>`
      : pendingItems.slice(0, 4).map((p) => `<div class="upcoming-card"><div class="uc-top"><span>${esc(p.title)}</span><span class="mono-num" style="color:var(--coral)">${fmtMoney(p.amount)}</span></div><span class="uc-sub">${esc(p.sub)}</span></div>`).join('');

    const list = document.getElementById('tasks-list');
    document.getElementById('tasks-summary').textContent = `${state.tasks.filter((t) => t.done).length} / ${state.tasks.length}`;
    if (!state.tasks.length) { list.innerHTML = `<div class="empty-msg">No tienes tareas pendientes.</div>`; return; }

    const order = { alta: 0, media: 1, baja: 2 };
    const sorted = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done) || order[a.priority] - order[b.priority]);
    list.innerHTML = '';
    sorted.forEach((t) => {
      const card = document.createElement('div');
      card.className = `item-card ${t.done ? 'done' : ''}`;
      card.innerHTML = `<button type="button" class="circle-check">${t.done ? '✓' : ''}</button><div class="item-body"><span class="item-title">${esc(t.text)}</span><div class="item-meta"><span class="prio-pill prio-${t.priority}">${t.priority}</span></div></div><button type="button" class="del-icon-btn">✕</button>`;
      card.querySelector('.circle-check').addEventListener('click', () => { t.done = !t.done; saveState(); renderToday(); });
      card.querySelector('.del-icon-btn').addEventListener('click', () => { state.tasks = state.tasks.filter((x) => x.id !== t.id); saveState(); renderToday(); });
      list.appendChild(card);
    });
  }

  document.getElementById('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = document.getElementById('inp-task-text').value.trim();
    if (!text) return;
    state.tasks.unshift({ id: `t-${Date.now()}`, text, priority: document.getElementById('inp-task-priority').value, done: false });
    saveState(); e.target.reset(); renderToday();
  });

  document.querySelectorAll('.pill-toggle[data-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      txType = btn.dataset.type;
      document.querySelectorAll('.pill-toggle[data-type]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('tx-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('inp-tx-amount').value);
    const desc = document.getElementById('inp-tx-desc').value.trim();
    if (!amount || amount <= 0 || !desc) return;
    state.transactions.unshift({
      id: `tx-${Date.now()}`, type: txType, amount,
      category: document.getElementById('inp-tx-category').value, desc,
      date: selectedMonth === getMonthISO() ? getTodayISO() : `${selectedMonth}-01`
    });
    saveState(); document.getElementById('inp-tx-amount').value = ''; document.getElementById('inp-tx-desc').value = ''; renderAll();
  });

  document.getElementById('btn-toggle-fixed').addEventListener('click', () => document.getElementById('fixed-form').classList.toggle('hidden'));
  document.getElementById('btn-toggle-installment').addEventListener('click', () => document.getElementById('installment-form').classList.toggle('hidden'));
  document.getElementById('btn-toggle-savings').addEventListener('click', () => document.getElementById('savings-form').classList.toggle('hidden'));

  document.getElementById('fixed-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-fixed-name').value.trim();
    const amount = parseFloat(document.getElementById('inp-fixed-amount').value) || 0;
    if (!name || amount <= 0) return;
    state.fixedExpenses.push({ id: `fx-${Date.now()}`, name, amount, category: document.getElementById('inp-fixed-cat').value, paidMonths: [] });
    saveState(); e.target.reset(); e.target.classList.add('hidden'); renderAll();
  });

  document.getElementById('installment-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-inst-name').value.trim();
    const count = Math.max(2, Math.min(36, parseInt(document.getElementById('inp-inst-count').value, 10) || 2));
    const defaultAmt = parseFloat(document.getElementById('inp-inst-default').value) || 0;
    if (!name || defaultAmt <= 0) return;
    state.installments.push({ id: `ins-${Date.now()}`, name, parts: Array.from({ length: count }, (_, i) => ({ num: i + 1, amount: defaultAmt, paid: false })) });
    saveState(); e.target.reset(); e.target.classList.add('hidden'); renderAll();
  });

  document.getElementById('savings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-sav-name').value.trim();
    const target = parseFloat(document.getElementById('inp-sav-target').value) || 0;
    const saved = parseFloat(document.getElementById('inp-sav-saved').value) || 0;
    if (!name || target <= 0) return;
    state.savings.push({ id: `sav-${Date.now()}`, name, target, saved });
    saveState(); e.target.reset(); e.target.classList.add('hidden'); renderAll();
  });

  function renderMoney() {
    const stats = getMonthStats(selectedMonth);
    document.getElementById('money-month-balance').textContent = fmtMoney(stats.balance);
    document.getElementById('tx-count').textContent = `${stats.txs.length} mov${stats.txs.length === 1 ? '' : 's'}`;

    const fixedWrap = document.getElementById('fixed-list');
    fixedWrap.innerHTML = '';
    state.fixedExpenses.forEach((fx) => {
      const isPaid = (fx.paidMonths || []).includes(selectedMonth);
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `<div class="item-body"><span class="item-title">${esc(fx.name)}</span><div class="item-meta"><span>Fijo mensual</span> · <span>${esc(fx.category)}</span> · <span class="mono-num">${fmtMoney(fx.amount)}</span></div></div><button type="button" class="status-action-btn ${isPaid ? 'paid' : 'pay'}">${isPaid ? 'Pagado ✓' : 'Pagado este mes'}</button><button type="button" class="del-icon-btn">✕</button>`;
      card.querySelector('.status-action-btn').addEventListener('click', () => {
        if (!fx.paidMonths) fx.paidMonths = [];
        if (!isPaid) {
          fx.paidMonths.push(selectedMonth);
          state.transactions.unshift({ id: `tx-fx-${Date.now()}`, type: 'gasto', amount: fx.amount, category: fx.category, desc: `${fx.name} (Fijo ${selectedMonth})`, date: selectedMonth === getMonthISO() ? getTodayISO() : `${selectedMonth}-01` });
        } else {
          fx.paidMonths = fx.paidMonths.filter((m) => m !== selectedMonth);
        }
        saveState(); renderAll();
      });
      card.querySelector('.del-icon-btn').addEventListener('click', () => { state.fixedExpenses = state.fixedExpenses.filter((x) => x.id !== fx.id); saveState(); renderAll(); });
      fixedWrap.appendChild(card);
    });

    const instWrap = document.getElementById('installment-list');
    instWrap.innerHTML = '';
    state.installments.forEach((ins) => {
      const paidCount = ins.parts.filter((p) => p.paid).length;
      const totalCount = ins.parts.length;
      const remainingAmount = ins.parts.filter((p) => !p.paid).reduce((a, b) => a + Number(b.amount), 0);
      const pct = Math.round((paidCount / Math.max(1, totalCount)) * 100);
      const card = document.createElement('div');
      card.className = 'installment-card';
      card.innerHTML = `<div class="inst-header"><div><div class="inst-title">${esc(ins.name)}</div><div class="inst-sub">${paidCount} de ${totalCount} plazos pagados — restan <strong class="mono-num">${fmtMoney(remainingAmount)}</strong></div></div><button type="button" class="del-icon-btn">✕</button></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><details class="inst-details"><summary>Ver / editar los ${totalCount} plazos</summary><div class="plazo-grid"></div></details>`;
      const plazoGrid = card.querySelector('.plazo-grid');
      ins.parts.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'plazo-row';
        row.innerHTML = `<span class="plazo-label">Plazo ${p.num}</span><input type="number" class="plazo-input mono-num" step="0.01" min="0" value="${Number(p.amount).toFixed(2)}" /><button type="button" class="status-action-btn ${p.paid ? 'paid' : 'pay'}">${p.paid ? 'Pagado ✓' : 'Pagar'}</button>`;
        row.querySelector('.plazo-input').addEventListener('change', (e) => { p.amount = parseFloat(e.target.value) || 0; saveState(); renderAll(); });
        row.querySelector('.status-action-btn').addEventListener('click', () => {
          p.paid = !p.paid;
          if (p.paid) state.transactions.unshift({ id: `tx-ins-${Date.now()}`, type: 'gasto', amount: Number(p.amount), category: 'Estudios', desc: `${ins.name} (Plazo ${p.num}/${totalCount})`, date: selectedMonth === getMonthISO() ? getTodayISO() : `${selectedMonth}-01` });
          saveState(); renderAll();
        });
        plazoGrid.appendChild(row);
      });
      card.querySelector('.del-icon-btn').addEventListener('click', () => { state.installments = state.installments.filter((x) => x.id !== ins.id); saveState(); renderAll(); });
      instWrap.appendChild(card);
    });

    const savWrap = document.getElementById('savings-list');
    savWrap.innerHTML = '';
    if (!state.savings.length) savWrap.innerHTML = `<div class="empty-msg">Añade una meta de ahorro.</div>`;
    else state.savings.forEach((s) => {
      const left = Math.max(0, Number(s.target) - Number(s.saved));
      const pct = Math.min(100, Math.round((Number(s.saved) / Math.max(1, Number(s.target))) * 100));
      const card = document.createElement('div');
      card.className = 'installment-card';
      card.innerHTML = `<div class="inst-header"><div><div class="inst-title">${esc(s.name)}</div><div class="inst-sub"><span class="mono-num">${fmtMoney(s.saved)}</span> / ${fmtMoney(s.target)} · Faltan <strong class="mono-num">${fmtMoney(left)}</strong></div></div><div style="display:flex;gap:6px;align-items:center;"><button type="button" class="soft-chip">+10€</button><button type="button" class="del-icon-btn">✕</button></div></div><div class="progress-track"><div class="progress-fill sage" style="width:${pct}%"></div></div>`;
      card.querySelector('.soft-chip').addEventListener('click', () => { s.saved = Math.min(Number(s.target), Number(s.saved) + 10); saveState(); renderMoney(); });
      card.querySelector('.del-icon-btn').addEventListener('click', () => { state.savings = state.savings.filter((x) => x.id !== s.id); saveState(); renderMoney(); });
      savWrap.appendChild(card);
    });

    const txWrap = document.getElementById('tx-list');
    if (!stats.txs.length) { txWrap.innerHTML = `<div class="empty-msg">Sin movimientos en ${selectedMonth}.</div>`; return; }
    txWrap.innerHTML = '';
    stats.txs.forEach((tx) => {
      const isIn = tx.type === 'ingreso';
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `<div class="item-body"><span class="item-title">${esc(tx.desc)}</span><div class="item-meta"><span>${esc(tx.category)}</span> · <span>${tx.date}</span></div></div><span class="amount-text mono-num ${isIn ? 'in' : 'out'}">${isIn ? '+' : '−'}${fmtMoney(tx.amount)}</span><button type="button" class="del-icon-btn">✕</button>`;
      card.querySelector('.del-icon-btn').addEventListener('click', () => { state.transactions = state.transactions.filter((x) => x.id !== tx.id); saveState(); renderAll(); });
      txWrap.appendChild(card);
    });
  }

  document.querySelectorAll('.calc-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.calc-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.calc-panel').forEach((p) => p.classList.toggle('active', p.id === `calc-${tab.dataset.calc}`));
    });
  });

  function updateSimCalc() {
    const cost = parseFloat(document.getElementById('c-sim-cost').value) || 0;
    const left = getMonthStats(selectedMonth).balance - cost;
    const el = document.getElementById('res-sim');
    el.textContent = `Te quedarían: ${fmtMoney(left)} este mes`;
    el.style.color = left >= 0 ? 'var(--sage)' : 'var(--coral)';
  }
  document.getElementById('c-pct-val').addEventListener('input', () => {
    document.getElementById('res-pct').textContent = `Resultado: ${fmtMoney(((parseFloat(document.getElementById('c-pct-val').value) || 0) * (parseFloat(document.getElementById('c-pct-rate').value) || 0)) / 100)}`;
  });
  document.getElementById('c-pct-rate').addEventListener('input', () => {
    document.getElementById('res-pct').textContent = `Resultado: ${fmtMoney(((parseFloat(document.getElementById('c-pct-val').value) || 0) * (parseFloat(document.getElementById('c-pct-rate').value) || 0)) / 100)}`;
  });
  document.getElementById('c-split-total').addEventListener('input', () => {
    document.getElementById('res-split').textContent = `Por persona: ${fmtMoney((parseFloat(document.getElementById('c-split-total').value) || 0) / Math.max(1, parseInt(document.getElementById('c-split-people').value, 10) || 1))}`;
  });
  document.getElementById('c-split-people').addEventListener('input', () => {
    document.getElementById('res-split').textContent = `Por persona: ${fmtMoney((parseFloat(document.getElementById('c-split-total').value) || 0) / Math.max(1, parseInt(document.getElementById('c-split-people').value, 10) || 1))}`;
  });
  document.getElementById('c-sim-cost').addEventListener('input', updateSimCalc);

  document.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.subtab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.shop-panel').forEach((p) => p.classList.toggle('active', p.id === `shop-panel-${btn.dataset.shoptab}`));
    });
  });

  document.getElementById('shop-quick-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-quick-item').value.trim();
    if (!name) return;
    state.quickShop.unshift({ id: `q-${Date.now()}`, name, done: false });
    saveState(); e.target.reset(); renderShop();
  });

  document.getElementById('wish-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-wish-name').value.trim();
    if (!name) return;
    state.wishlist.unshift({ id: `w-${Date.now()}`, name, price: parseFloat(document.getElementById('inp-wish-price').value) || 0 });
    saveState(); e.target.reset(); renderShop();
  });

  function renderShop() {
    const qList = document.getElementById('quick-shop-list');
    if (!state.quickShop.length) qList.innerHTML = `<div class="empty-msg">Tu lista rápida está vacía.</div>`;
    else {
      qList.innerHTML = '';
      [...state.quickShop].sort((a, b) => Number(a.done) - Number(b.done)).forEach((item) => {
        const card = document.createElement('div');
        card.className = `item-card ${item.done ? 'done' : ''}`;
        card.innerHTML = `<button type="button" class="circle-check">${item.done ? '✓' : ''}</button><span class="item-title" style="flex:1">${esc(item.name)}</span><button type="button" class="del-icon-btn">✕</button>`;
        card.querySelector('.circle-check').addEventListener('click', () => { item.done = !item.done; saveState(); renderShop(); });
        card.querySelector('.del-icon-btn').addEventListener('click', () => { state.quickShop = state.quickShop.filter((x) => x.id !== item.id); saveState(); renderShop(); });
        qList.appendChild(card);
      });
    }

    const wList = document.getElementById('wish-list');
    if (!state.wishlist.length) wList.innerHTML = `<div class="empty-msg">No tienes deseos en tu wishlist.</div>`;
    else {
      wList.innerHTML = '';
      state.wishlist.forEach((w) => {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `<div class="item-body"><span class="item-title">${esc(w.name)}</span><span class="item-meta mono-num">Estimado: ${fmtMoney(w.price)}</span></div><button type="button" class="status-action-btn convert">Convertir en gasto</button><button type="button" class="del-icon-btn">✕</button>`;
        card.querySelector('.status-action-btn').addEventListener('click', () => {
          state.transactions.unshift({ id: `tx-w-${Date.now()}`, type: 'gasto', amount: Number(w.price) || 0, category: 'Otros', desc: w.name, date: getTodayISO() });
          state.wishlist = state.wishlist.filter((x) => x.id !== w.id);
          saveState(); renderAll();
        });
        card.querySelector('.del-icon-btn').addEventListener('click', () => { state.wishlist = state.wishlist.filter((x) => x.id !== w.id); saveState(); renderShop(); });
        wList.appendChild(card);
      });
    }
  }

  const notepad = document.getElementById('quick-notepad');
  notepad.value = state.note || '';
  notepad.addEventListener('input', () => { state.note = notepad.value; saveState(); document.getElementById('note-status').textContent = 'Guardado automáticamente'; });
  document.getElementById('btn-clear-note').addEventListener('click', () => {
    if (confirm('¿Limpiar el bloc de notas?')) { notepad.value = ''; state.note = ''; saveState(); }
  });

  const utilFeedback = document.getElementById('util-feedback');
  const showUtil = (msg) => { utilFeedback.textContent = msg; utilFeedback.classList.remove('hidden'); setTimeout(() => utilFeedback.classList.add('hidden'), 2400); };

  document.getElementById('btn-copy-summary').addEventListener('click', async () => {
    const stats = getMonthStats(selectedMonth);
    const pending = state.tasks.filter((t) => !t.done).map((t) => `- ${t.text} [${t.priority}]`).join('\n');
    try { await navigator.clipboard.writeText(`LifeOS (${getTodayISO()})\nSaldo real (${selectedMonth}): ${fmtMoney(stats.balance)}\n\nTareas:\n${pending || 'Ninguna pendiente'}`); showUtil('Resumen copiado.'); }
    catch (_) { showUtil('No se pudo copiar.'); }
  });

  document.getElementById('btn-copy-link').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(window.location.href); showUtil('Enlace copiado.'); }
    catch (_) { showUtil('No se pudo copiar.'); }
  });

  const settingsDialog = document.getElementById('settings-dialog');
  const settingsFeedback = document.getElementById('settings-feedback');
  document.getElementById('btn-open-settings').addEventListener('click', () => { settingsFeedback.classList.add('hidden'); settingsDialog.showModal(); });
  document.getElementById('btn-close-settings').addEventListener('click', () => settingsDialog.close());

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lifeos-backup-${getTodayISO()}.json`;
    a.click();
    settingsFeedback.textContent = 'Copia JSON descargada.';
    settingsFeedback.classList.remove('hidden');
  });

  document.getElementById('inp-import-json').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.transactions)) throw new Error();
        state = parsed; saveState(); notepad.value = state.note || ''; renderAll();
        settingsFeedback.textContent = 'Datos importados correctamente.';
        settingsFeedback.classList.remove('hidden');
      } catch (_) {
        settingsFeedback.textContent = 'Archivo JSON no válido.';
        settingsFeedback.classList.remove('hidden');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    if (confirm('¿Restablecer todos los datos?')) {
      state = JSON.parse(JSON.stringify(DEFAULT_DATA)); saveState(); notepad.value = ''; renderAll(); settingsDialog.close();
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }

  updateGreeting();
  renderAll();
})();