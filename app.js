(() => {
  const STORAGE_KEY = 'lifeos_data_v1';

  const getMonthISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const getTodayISO = (d = new Date()) => `${getMonthISO(d)}-${String(d.getDate()).padStart(2, '0')}`;

  const DEFAULT_DATA = {
    tasks: [
      { id: 't-1', text: 'Revisar gastos y suscripciones del mes', priority: 'media', done: false }
    ],
    transactions: [],
    futures: [
      { id: 'f-1', name: 'Viaje / Escapada', target: 300, saved: 50 },
      { id: 'f-2', name: 'Seguro / Fondo imprevistos', target: 250, saved: 100 }
    ],
    quickShop: [
      { id: 'q-1', name: 'Agua', done: false },
      { id: 'q-2', name: 'Huevos', done: false }
    ],
    wishlist: [
      { id: 'w-1', name: 'Auriculares nuevos', price: 65 }
    ],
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

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function fmtMoney(n) {
    return `${Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getMonthStats(monthStr) {
    const txs = state.transactions.filter((t) => (t.date || '').startsWith(monthStr));
    const income = txs.filter((t) => t.type === 'ingreso').reduce((a, b) => a + Number(b.amount), 0);
    const expense = txs.filter((t) => t.type === 'gasto').reduce((a, b) => a + Number(b.amount), 0);
    return { txs, income, expense, balance: income - expense };
  }

  // --- Navegación ---
  const views = {
    today: document.getElementById('view-today'),
    money: document.getElementById('view-money'),
    shop: document.getElementById('view-shop'),
    notes: document.getElementById('view-notes')
  };
  const navBtns = document.querySelectorAll('.nav-item');

  function switchView(name) {
    Object.values(views).forEach((v) => v.classList.remove('active'));
    views[name].classList.add('active');
    navBtns.forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    renderAll();
    window.scrollTo(0, 0);
  }

  navBtns.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  document.querySelectorAll('[data-jump]').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.jump)));

  // Filtro de mes global
  const monthInput = document.getElementById('global-month-filter');
  monthInput.value = selectedMonth;
  monthInput.addEventListener('change', (e) => {
    selectedMonth = e.target.value || getMonthISO();
    renderAll();
  });

  function renderAll() {
    renderToday();
    renderMoney();
    renderShop();
    updateSimCalc();
  }

  // --- 1. VISTA HOY ---
  function renderToday() {
    const stats = getMonthStats(selectedMonth);
    document.getElementById('today-balance').textContent = fmtMoney(stats.balance);
    document.getElementById('today-income').textContent = `+${fmtMoney(stats.income)}`;
    document.getElementById('today-expense').textContent = `-${fmtMoney(stats.expense)}`;

    // Próximos gastos / objetivos
    const upList = document.getElementById('today-upcoming-list');
    if (!state.futures.length) {
      upList.innerHTML = `<div class="empty-msg">Sin próximos gastos configurados.</div>`;
    } else {
      upList.innerHTML = state.futures.slice(0, 3).map((f) => {
        const left = Math.max(0, Number(f.target) - Number(f.saved));
        const pct = Math.min(100, Math.round((Number(f.saved) / Math.max(1, Number(f.target))) * 100));
        return `
          <div class="upcoming-mini">
            <div class="um-top">
              <span>${esc(f.name)}</span>
              <span class="mono-num">${pct}%</span>
            </div>
            <span class="um-sub">Faltan <strong class="mono-num">${fmtMoney(left)}</strong></span>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      }).join('');
    }

    // Tareas
    const list = document.getElementById('tasks-list');
    const doneCount = state.tasks.filter((t) => t.done).length;
    document.getElementById('tasks-summary').textContent = `${doneCount} / ${state.tasks.length}`;

    if (!state.tasks.length) {
      list.innerHTML = `<div class="empty-msg">Todo limpio por hoy. Añade una tarea arriba.</div>`;
      return;
    }

    const order = { alta: 0, media: 1, baja: 2 };
    const sorted = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done) || order[a.priority] - order[b.priority]);

    list.innerHTML = '';
    sorted.forEach((t) => {
      const card = document.createElement('div');
      card.className = `list-card ${t.done ? 'done' : ''}`;
      card.innerHTML = `
        <button type="button" class="check-btn" aria-label="Completar">${t.done ? '✓' : ''}</button>
        <div class="item-body">
          <span class="item-title">${esc(t.text)}</span>
          <div class="item-meta">
            <span class="prio-tag prio-${t.priority}">${t.priority}</span>
          </div>
        </div>
        <button type="button" class="del-btn" title="Eliminar">✕</button>
      `;
      card.querySelector('.check-btn').addEventListener('click', () => {
        t.done = !t.done;
        saveState();
        renderToday();
      });
      card.querySelector('.del-btn').addEventListener('click', () => {
        state.tasks = state.tasks.filter((x) => x.id !== t.id);
        saveState();
        renderToday();
      });
      list.appendChild(card);
    });
  }

  document.getElementById('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = document.getElementById('inp-task-text').value.trim();
    const priority = document.getElementById('inp-task-priority').value;
    if (!text) return;
    state.tasks.unshift({ id: `t-${Date.now()}`, text, priority, done: false });
    saveState();
    e.target.reset();
    renderToday();
  });

  // --- 2. VISTA DINERO ---
  document.querySelectorAll('.type-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      txType = btn.dataset.type;
      document.querySelectorAll('.type-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('tx-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('inp-tx-amount').value);
    const category = document.getElementById('inp-tx-category').value;
    const desc = document.getElementById('inp-tx-desc').value.trim();
    if (!amount || amount <= 0 || !desc) return;

    const date = selectedMonth === getMonthISO() ? getTodayISO() : `${selectedMonth}-01`;
    state.transactions.unshift({
      id: `tx-${Date.now()}`,
      type: txType,
      amount,
      category,
      desc,
      date
    });
    saveState();
    document.getElementById('inp-tx-amount').value = '';
    document.getElementById('inp-tx-desc').value = '';
    renderAll();
  });

  document.getElementById('btn-toggle-goal-form').addEventListener('click', () => {
    document.getElementById('future-form').classList.toggle('hidden');
  });

  document.getElementById('future-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-future-name').value.trim();
    const target = parseFloat(document.getElementById('inp-future-target').value) || 0;
    const saved = parseFloat(document.getElementById('inp-future-saved').value) || 0;
    if (!name || target <= 0) return;

    state.futures.push({ id: `f-${Date.now()}`, name, target, saved });
    saveState();
    e.target.reset();
    e.target.classList.add('hidden');
    renderAll();
  });

  function renderMoney() {
    const stats = getMonthStats(selectedMonth);
    document.getElementById('money-month-balance').textContent = fmtMoney(stats.balance);
    document.getElementById('tx-count').textContent = `${stats.txs.length} mov${stats.txs.length === 1 ? '' : 's'}`;

    // Objetivos futuros
    const fList = document.getElementById('future-list');
    if (!state.futures.length) {
      fList.innerHTML = `<div class="empty-msg">Añade un objetivo de ahorro o gasto futuro.</div>`;
    } else {
      fList.innerHTML = '';
      state.futures.forEach((f) => {
        const left = Math.max(0, Number(f.target) - Number(f.saved));
        const pct = Math.min(100, Math.round((Number(f.saved) / Math.max(1, Number(f.target))) * 100));
        const card = document.createElement('div');
        card.className = 'future-card';
        card.innerHTML = `
          <div class="future-head">
            <div>
              <strong>${esc(f.name)}</strong>
              <div class="um-sub">Ahorrado: <span class="mono-num">${fmtMoney(f.saved)}</span> / ${fmtMoney(f.target)} · Faltan <strong class="mono-num">${fmtMoney(left)}</strong></div>
            </div>
            <div class="future-actions">
              <button type="button" class="mini-action-btn">+10€</button>
              <button type="button" class="del-btn" title="Eliminar">✕</button>
            </div>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        `;
        card.querySelector('.mini-action-btn').addEventListener('click', () => {
          f.saved = Math.min(Number(f.target), Number(f.saved) + 10);
          saveState();
          renderAll();
        });
        card.querySelector('.del-btn').addEventListener('click', () => {
          state.futures = state.futures.filter((x) => x.id !== f.id);
          saveState();
          renderAll();
        });
        fList.appendChild(card);
      });
    }

    // Historial de transacciones
    const txList = document.getElementById('tx-list');
    if (!stats.txs.length) {
      txList.innerHTML = `<div class="empty-msg">Sin movimientos en ${selectedMonth}.</div>`;
      return;
    }

    txList.innerHTML = '';
    stats.txs.forEach((tx) => {
      const card = document.createElement('div');
      card.className = 'list-card';
      const isIn = tx.type === 'ingreso';
      card.innerHTML = `
        <div class="item-body">
          <span class="item-title">${esc(tx.desc)}</span>
          <div class="item-meta">
            <span>${esc(tx.category)}</span> · <span>${tx.date}</span>
          </div>
        </div>
        <span class="amount-badge ${isIn ? 'in' : 'out'}">${isIn ? '+' : '-'}${fmtMoney(tx.amount)}</span>
        <button type="button" class="del-btn" title="Eliminar">✕</button>
      `;
      card.querySelector('.del-btn').addEventListener('click', () => {
        state.transactions = state.transactions.filter((x) => x.id !== tx.id);
        saveState();
        renderAll();
      });
      txList.appendChild(card);
    });
  }

  // Calculadora rápida
  document.querySelectorAll('.calc-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.calc-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.calc-panel').forEach((p) => p.classList.toggle('active', p.id === `calc-${tab.dataset.calc}`));
    });
  });

  function updatePctCalc() {
    const val = parseFloat(document.getElementById('c-pct-val').value) || 0;
    const rate = parseFloat(document.getElementById('c-pct-rate').value) || 0;
    document.getElementById('res-pct').textContent = `Resultado: ${fmtMoney((val * rate) / 100)}`;
  }

  function updateSplitCalc() {
    const total = parseFloat(document.getElementById('c-split-total').value) || 0;
    const people = Math.max(1, parseInt(document.getElementById('c-split-people').value, 10) || 1);
    document.getElementById('res-split').textContent = `Por persona: ${fmtMoney(total / people)}`;
  }

  function updateSimCalc() {
    const cost = parseFloat(document.getElementById('c-sim-cost').value) || 0;
    const left = getMonthStats(selectedMonth).balance - cost;
    const el = document.getElementById('res-sim');
    el.textContent = `Te quedarían: ${fmtMoney(left)} este mes`;
    el.style.color = left >= 0 ? 'var(--green)' : 'var(--red)';
  }

  document.getElementById('c-pct-val').addEventListener('input', updatePctCalc);
  document.getElementById('c-pct-rate').addEventListener('input', updatePctCalc);
  document.getElementById('c-split-total').addEventListener('input', updateSplitCalc);
  document.getElementById('c-split-people').addEventListener('input', updateSplitCalc);
  document.getElementById('c-sim-cost').addEventListener('input', updateSimCalc);

  // --- 3. VISTA COMPRAS ---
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
    saveState();
    e.target.reset();
    renderShop();
  });

  document.getElementById('wish-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-wish-name').value.trim();
    const price = parseFloat(document.getElementById('inp-wish-price').value) || 0;
    if (!name) return;
    state.wishlist.unshift({ id: `w-${Date.now()}`, name, price });
    saveState();
    e.target.reset();
    renderShop();
  });

  function renderShop() {
    // Lista rápida
    const qList = document.getElementById('quick-shop-list');
    if (!state.quickShop.length) {
      qList.innerHTML = `<div class="empty-msg">Tu lista rápida está vacía.</div>`;
    } else {
      qList.innerHTML = '';
      const sorted = [...state.quickShop].sort((a, b) => Number(a.done) - Number(b.done));
      sorted.forEach((item) => {
        const card = document.createElement('div');
        card.className = `list-card ${item.done ? 'done' : ''}`;
        card.innerHTML = `
          <button type="button" class="check-btn" aria-label="En el carrito">${item.done ? '✓' : ''}</button>
          <span class="item-title" style="flex:1">${esc(item.name)}</span>
          <button type="button" class="del-btn" title="Eliminar">✕</button>
        `;
        card.querySelector('.check-btn').addEventListener('click', () => {
          item.done = !item.done;
          saveState();
          renderShop();
        });
        card.querySelector('.del-btn').addEventListener('click', () => {
          state.quickShop = state.quickShop.filter((x) => x.id !== item.id);
          saveState();
          renderShop();
        });
        qList.appendChild(card);
      });
    }

    // Wishlist
    const wList = document.getElementById('wish-list');
    if (!state.wishlist.length) {
      wList.innerHTML = `<div class="empty-msg">No tienes deseos pendientes por comprar.</div>`;
    } else {
      wList.innerHTML = '';
      state.wishlist.forEach((w) => {
        const card = document.createElement('div');
        card.className = 'list-card';
        card.innerHTML = `
          <div class="item-body">
            <span class="item-title">${esc(w.name)}</span>
            <span class="item-meta mono-num">Estimado: ${fmtMoney(w.price)}</span>
          </div>
          <button type="button" class="convert-btn">Convertir en gasto</button>
          <button type="button" class="del-btn" title="Eliminar">✕</button>
        `;
        card.querySelector('.convert-btn').addEventListener('click', () => {
          state.transactions.unshift({
            id: `tx-${Date.now()}`,
            type: 'gasto',
            amount: Number(w.price) || 0,
            category: 'Otros',
            desc: w.name,
            date: getTodayISO()
          });
          state.wishlist = state.wishlist.filter((x) => x.id !== w.id);
          saveState();
          renderAll();
        });
        card.querySelector('.del-btn').addEventListener('click', () => {
          state.wishlist = state.wishlist.filter((x) => x.id !== w.id);
          saveState();
          renderShop();
        });
        wList.appendChild(card);
      });
    }
  }

  // --- 4. VISTA NOTAS Y UTILIDADES ---
  const notepad = document.getElementById('quick-notepad');
  const noteStatus = document.getElementById('note-status');
  notepad.value = state.note || '';

  notepad.addEventListener('input', () => {
    state.note = notepad.value;
    saveState();
    noteStatus.textContent = 'Guardado';
  });

  document.getElementById('btn-clear-note').addEventListener('click', () => {
    if (confirm('¿Limpiar el bloc de notas?')) {
      notepad.value = '';
      state.note = '';
      saveState();
      noteStatus.textContent = 'Nota vaciada';
    }
  });

  const utilFeedback = document.getElementById('util-feedback');
  function showUtilFeedback(msg) {
    utilFeedback.textContent = msg;
    utilFeedback.classList.remove('hidden');
    setTimeout(() => utilFeedback.classList.add('hidden'), 2600);
  }

  document.getElementById('btn-copy-summary').addEventListener('click', async () => {
    const stats = getMonthStats(selectedMonth);
    const pendingTasks = state.tasks.filter((t) => !t.done).map((t) => `- ${t.text} [${t.priority}]`).join('\n');
    const summary = `LifeOS (${getTodayISO()})\nSaldo mes (${selectedMonth}): ${fmtMoney(stats.balance)}\n\nTareas pendientes:\n${pendingTasks || 'Ninguna pendiente'}`;
    try {
      await navigator.clipboard.writeText(summary);
      showUtilFeedback('Resumen copiado al portapapeles.');
    } catch (_) {
      showUtilFeedback('No se pudo copiar automáticamente.');
    }
  });

  document.getElementById('btn-copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showUtilFeedback('Enlace directo copiado.');
    } catch (_) {
      showUtilFeedback('No se pudo copiar el enlace.');
    }
  });

  // --- Ajustes y Backup JSON ---
  const settingsDialog = document.getElementById('settings-dialog');
  const settingsFeedback = document.getElementById('settings-feedback');

  document.getElementById('btn-open-settings').addEventListener('click', () => {
    settingsFeedback.classList.add('hidden');
    settingsDialog.showModal();
  });

  document.getElementById('btn-close-settings').addEventListener('click', () => settingsDialog.close());

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) throw new Error();
        state = parsed;
        saveState();
        notepad.value = state.note || '';
        renderAll();
        settingsFeedback.textContent = 'Datos importados correctamente.';
        settingsFeedback.classList.remove('hidden');
      } catch (_) {
        settingsFeedback.textContent = 'El archivo JSON no es válido.';
        settingsFeedback.classList.remove('hidden');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    if (confirm('¿Restablecer todos los datos de LifeOS?')) {
      state = JSON.parse(JSON.stringify(DEFAULT_DATA));
      saveState();
      notepad.value = state.note || '';
      renderAll();
      settingsDialog.close();
    }
  });

  // Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  renderAll();
})();