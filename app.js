/**
 * Revenue Tracker — Playerok & Ggsel
 * Pure JavaScript Implementation (Zero Dependencies)
 */

// ========================================================
// 1. STORAGE & STATE MANAGEMENT
// ========================================================
const DEFAULT_GGSEL_PERCENTS = [5, 9, 10, 12, 15, 20];

const state = {
  transactions: [],
  ggselPercents: [...DEFAULT_GGSEL_PERCENTS],
  activeFilterTab: 'day', // 'day' | 'month' | 'period'
  dayMode: 'today',       // 'today' | 'yesterday' | 'specific'
  specificDayVal: '',     // YYYY-MM-DD
  monthMode: 'current',   // 'current' | 'specific'
  specificMonthVal: '',   // YYYY-MM
  periodDays: 7,          // 7 | 14 | 30 | 90 | 'custom'
  periodStart: '',
  periodEnd: '',
  historyMpFilter: 'all', // 'all' | 'playerok' | 'ggsel'
  searchQuery: ''
};

const StorageManager = {
  async load() {
    return new Promise((resolve) => {
      // 1. Попытка загрузки из официального облака Telegram (Telegram CloudStorage)
      if (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.CloudStorage && window.Telegram.WebApp.initData) {
        window.Telegram.WebApp.CloudStorage.getItems(['revenueTransactions', 'ggselPercents'], (err, res) => {
          if (!err && res) {
            try {
              const transactions = res.revenueTransactions ? JSON.parse(res.revenueTransactions) : null;
              const ggselPercents = res.ggselPercents ? JSON.parse(res.ggselPercents) : null;
              if (transactions || ggselPercents) {
                resolve({
                  transactions: transactions || [],
                  ggselPercents: ggselPercents || [...DEFAULT_GGSEL_PERCENTS]
                });
                return;
              }
            } catch (e) {
              console.error('Error parsing Telegram CloudStorage data', e);
            }
          }
          this.loadFromLocalStorage(resolve);
        });
      }
      // 2. Попытка загрузки из chrome.storage.local
      else if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['revenueTransactions', 'ggselPercents'], (res) => {
          if (chrome.runtime.lastError) {
            console.error(chrome.runtime.lastError);
            this.loadFromLocalStorage(resolve);
          } else {
            const transactions = res.revenueTransactions || [];
            const ggselPercents = res.ggselPercents || [...DEFAULT_GGSEL_PERCENTS];
            resolve({ transactions, ggselPercents });
          }
        });
      } else {
        this.loadFromLocalStorage(resolve);
      }
    });
  },

  loadFromLocalStorage(resolve) {
    try {
      const txStr = localStorage.getItem('revenueTransactions');
      const pcStr = localStorage.getItem('ggselPercents');
      const transactions = txStr ? JSON.parse(txStr) : [];
      const ggselPercents = pcStr ? JSON.parse(pcStr) : [...DEFAULT_GGSEL_PERCENTS];
      resolve({ transactions, ggselPercents });
    } catch (e) {
      console.error('LocalStorage load error', e);
      resolve({ transactions: [], ggselPercents: [...DEFAULT_GGSEL_PERCENTS] });
    }
  },

  async save(transactions, ggselPercents) {
    return new Promise((resolve) => {
      // 1. Сохранение в облако Telegram (Telegram CloudStorage)
      if (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.CloudStorage && window.Telegram.WebApp.initData) {
        const txJson = JSON.stringify(transactions);
        const pcJson = JSON.stringify(ggselPercents);
        window.Telegram.WebApp.CloudStorage.setItem('revenueTransactions', txJson);
        window.Telegram.WebApp.CloudStorage.setItem('ggselPercents', pcJson);
      }

      // 2. Сохранение в chrome.storage (если есть)
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          revenueTransactions: transactions,
          ggselPercents: ggselPercents
        }, () => {
          this.saveToLocalStorage(transactions, ggselPercents);
          resolve();
        });
      } else {
        this.saveToLocalStorage(transactions, ggselPercents);
        resolve();
      }
    });
  },

  saveToLocalStorage(transactions, ggselPercents) {
    try {
      localStorage.setItem('revenueTransactions', JSON.stringify(transactions));
      localStorage.setItem('ggselPercents', JSON.stringify(ggselPercents));
    } catch (e) {
      console.error('LocalStorage save error', e);
    }
  }
};

// ========================================================
// 2. FORMATTING HELPERS
// ========================================================
function formatRub(num) {
  if (isNaN(num) || num === null || num === undefined) return '0 ₽';
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0
  }).format(num);
}

function formatPercent(num) {
  if (isNaN(num)) return '0%';
  return Number(num).toFixed(1).replace(/\.0$/, '') + '%';
}

function getLocalISODateTime(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = dateObj.getFullYear();
  const m = pad(dateObj.getMonth() + 1);
  const d = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const mm = pad(dateObj.getMinutes());
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function getDateString(dateStr) {
  return dateStr.split('T')[0];
}

function getMonthString(dateStr) {
  return dateStr.substring(0, 7);
}

function formatHumanDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetDate = new Date(y, m - 1, d);
  
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

  const monthsGenitive = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  const humanBase = `${d} ${monthsGenitive[m - 1]} ${y}`;
  if (dateStr === todayStr) {
    return `${humanBase} (Сегодня)`;
  } else if (dateStr === yesterdayStr) {
    return `${humanBase} (Вчера)`;
  }
  return humanBase;
}

function formatTime(dateTimeStr) {
  const parts = dateTimeStr.split('T');
  if (parts.length > 1) {
    return parts[1].substring(0, 5);
  }
  return '12:00';
}

// ========================================================
// 3. INITIALIZATION & EVENTS
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  const data = await StorageManager.load();
  state.transactions = data.transactions;
  state.ggselPercents = data.ggselPercents.sort((a, b) => a - b);

  initFormDefaults();
  initPlayerokForm();
  initGgselForm();
  initAnalyticsControls();
  initHistoryControls();
  initHeaderButtons();
  initModalControls();
  initTelegramWebApp();

  renderAll();
});

function initTelegramWebApp() {
  if (typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp) {
    const tg = window.Telegram.WebApp;
    tg.ready();
    tg.expand();
    try {
      if (tg.setHeaderColor) {
        tg.setHeaderColor('#0b0c10');
      }
      if (tg.setBackgroundColor) {
        tg.setBackgroundColor('#0b0c10');
      }
    } catch (e) {}

    if (tg.initData) {
      showToast('Синхронизация с Telegram Cloud ☁️ включена', 'info');
    }
  }
}

function initFormDefaults() {
  const nowStr = getLocalISODateTime();
  document.getElementById('playerokDate').value = nowStr;
  document.getElementById('ggselDate').value = nowStr;

  const todayIso = nowStr.split('T')[0];
  document.getElementById('filterSpecificDay').value = todayIso;
  state.specificDayVal = todayIso;

  const currentMonthIso = nowStr.substring(0, 7);
  document.getElementById('filterMonthPicker').value = currentMonthIso;
  state.specificMonthVal = currentMonthIso;

  // Set default period date range
  const todayDate = new Date();
  const pastDate = new Date();
  pastDate.setDate(todayDate.getDate() - 6);
  document.getElementById('filterEndDate').value = todayIso;
  document.getElementById('filterStartDate').value = getLocalISODateTime(pastDate).split('T')[0];
  state.periodEnd = todayIso;
  state.periodStart = getLocalISODateTime(pastDate).split('T')[0];
}

// ========================================================
// 4. PLAYEROK FORM LOGIC (AUTO -10%)
// ========================================================
function initPlayerokForm() {
  const amountInput = document.getElementById('playerokAmount');
  const feePreview = document.getElementById('playerokFeePreview');
  const netPreview = document.getElementById('playerokNetPreview');
  const form = document.getElementById('formPlayerok');

  function updatePreview() {
    const gross = parseFloat(amountInput.value) || 0;
    const fee = gross * 0.10;
    const net = gross - fee;
    feePreview.textContent = '-' + formatRub(fee);
    netPreview.textContent = formatRub(net);
  }

  amountInput.addEventListener('input', updatePreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const gross = parseFloat(amountInput.value);
    if (!gross || gross <= 0) {
      showToast('Введите корректную сумму продажи', 'error');
      return;
    }

    const comment = document.getElementById('playerokComment').value.trim();
    const dateTime = document.getElementById('playerokDate').value || getLocalISODateTime();

    const percent = 10;
    const fee = gross * (percent / 100);
    const net = gross - fee;

    const newTx = {
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      mp: 'playerok',
      gross,
      percent,
      fee,
      net,
      comment: comment || 'Продажа на Playerok',
      date: dateTime,
      timestamp: new Date(dateTime).getTime()
    };

    state.transactions.unshift(newTx);
    await StorageManager.save(state.transactions, state.ggselPercents);

    // Reset fields
    amountInput.value = '';
    document.getElementById('playerokComment').value = '';
    document.getElementById('playerokDate').value = getLocalISODateTime();
    updatePreview();

    renderAll();
    showToast(`Добавлено в Playerok: +${formatRub(net)} (Комиссия 10%)`, 'success');
  });
}

// ========================================================
// 5. GGSEL FORM LOGIC (CUSTOM OR SAVED % MEMORY)
// ========================================================
function initGgselForm() {
  const amountInput = document.getElementById('ggselAmount');
  const percentInput = document.getElementById('ggselPercent');
  const feePreview = document.getElementById('ggselFeePreview');
  const netPreview = document.getElementById('ggselNetPreview');
  const percentLabel = document.getElementById('ggselPercentLabel');
  const form = document.getElementById('formGgsel');

  function updatePreview() {
    const gross = parseFloat(amountInput.value) || 0;
    const percent = parseFloat(percentInput.value) || 0;
    const fee = gross * (percent / 100);
    const net = gross - fee;

    percentLabel.textContent = Number(percent).toFixed(1).replace(/\.0$/, '');
    feePreview.textContent = '-' + formatRub(fee);
    netPreview.textContent = formatRub(net);

    // Highlight chip if matches
    document.querySelectorAll('#ggselSavedChips .percent-chip').forEach(chip => {
      const chipVal = parseFloat(chip.dataset.percent);
      if (Math.abs(chipVal - percent) < 0.001 && percentInput.value !== '') {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
    });
  }

  amountInput.addEventListener('input', updatePreview);
  percentInput.addEventListener('input', updatePreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const gross = parseFloat(amountInput.value);
    const percent = parseFloat(percentInput.value);

    if (!gross || gross <= 0) {
      showToast('Введите корректную сумму продажи', 'error');
      return;
    }
    if (isNaN(percent) || percent < 0 || percent >= 100) {
      showToast('Введите корректный процент комиссии (от 0 до 99%)', 'error');
      return;
    }

    const comment = document.getElementById('ggselComment').value.trim();
    const dateTime = document.getElementById('ggselDate').value || getLocalISODateTime();

    const fee = gross * (percent / 100);
    const net = gross - fee;

    // Save percent to memory if unique
    const normalizedPercent = Number(percent.toFixed(2));
    if (!state.ggselPercents.includes(normalizedPercent)) {
      state.ggselPercents.push(normalizedPercent);
      state.ggselPercents.sort((a, b) => a - b);
    }

    const newTx = {
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      mp: 'ggsel',
      gross,
      percent: normalizedPercent,
      fee,
      net,
      comment: comment || 'Продажа на Ggsel',
      date: dateTime,
      timestamp: new Date(dateTime).getTime()
    };

    state.transactions.unshift(newTx);
    await StorageManager.save(state.transactions, state.ggselPercents);

    // Reset fields
    amountInput.value = '';
    document.getElementById('ggselComment').value = '';
    document.getElementById('ggselDate').value = getLocalISODateTime();
    updatePreview();

    renderAll();
    showToast(`Добавлено в Ggsel: +${formatRub(net)} (Комиссия ${normalizedPercent}%)`, 'info');
  });

  renderGgselSavedChips();
}

function renderGgselSavedChips() {
  const container = document.getElementById('ggselSavedChips');
  const datalist = document.getElementById('ggselDatalist');
  if (!container || !datalist) return;

  container.innerHTML = '';
  datalist.innerHTML = '';

  state.ggselPercents.forEach(pc => {
    // 1. Datalist entry
    const opt = document.createElement('option');
    opt.value = pc;
    datalist.appendChild(opt);

    // 2. Clickable chip
    const chip = document.createElement('div');
    chip.className = 'percent-chip';
    chip.dataset.percent = pc;
    chip.innerHTML = `
      <span>${pc}%</span>
      <span class="chip-delete" title="Удалить процент из памяти" data-delete="${pc}">×</span>
    `;

    chip.addEventListener('click', (e) => {
      if (e.target.classList.contains('chip-delete')) {
        e.stopPropagation();
        deleteSavedGgselPercent(pc);
        return;
      }
      document.getElementById('ggselPercent').value = pc;
      const evt = new Event('input', { bubbles: true });
      document.getElementById('ggselPercent').dispatchEvent(evt);
    });

    container.appendChild(chip);
  });
}

async function deleteSavedGgselPercent(pc) {
  state.ggselPercents = state.ggselPercents.filter(p => p !== pc);
  if (state.ggselPercents.length === 0) {
    state.ggselPercents = [10];
  }
  await StorageManager.save(state.transactions, state.ggselPercents);
  renderGgselSavedChips();
  showToast(`Процент ${pc}% удален из списка быстрого выбора`, 'info');
}

// ========================================================
// 6. ANALYTICS & FILTERING LOGIC
// ========================================================
function initAnalyticsControls() {
  // Tabs: Day | Month | Period
  const tabButtons = document.querySelectorAll('.filter-tab');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeFilterTab = btn.dataset.filter;

      document.getElementById('dayControls').classList.toggle('hidden', state.activeFilterTab !== 'day');
      document.getElementById('monthControls').classList.toggle('hidden', state.activeFilterTab !== 'month');
      document.getElementById('periodControls').classList.toggle('hidden', state.activeFilterTab !== 'period');

      renderAnalyticsSummary();
    });
  });

  // Day Controls
  document.getElementById('btnToday').addEventListener('click', (e) => {
    state.dayMode = 'today';
    document.getElementById('btnToday').classList.add('active');
    document.getElementById('btnYesterday').classList.remove('active');
    renderAnalyticsSummary();
  });

  document.getElementById('btnYesterday').addEventListener('click', (e) => {
    state.dayMode = 'yesterday';
    document.getElementById('btnYesterday').classList.add('active');
    document.getElementById('btnToday').classList.remove('active');
    renderAnalyticsSummary();
  });

  document.getElementById('filterSpecificDay').addEventListener('change', (e) => {
    state.dayMode = 'specific';
    state.specificDayVal = e.target.value;
    document.getElementById('btnToday').classList.remove('active');
    document.getElementById('btnYesterday').classList.remove('active');
    renderAnalyticsSummary();
  });

  // Month Controls
  document.getElementById('btnCurrentMonth').addEventListener('click', () => {
    state.monthMode = 'current';
    document.getElementById('btnCurrentMonth').classList.add('active');
    renderAnalyticsSummary();
  });

  document.getElementById('filterMonthPicker').addEventListener('change', (e) => {
    state.monthMode = 'specific';
    state.specificMonthVal = e.target.value;
    document.getElementById('btnCurrentMonth').classList.remove('active');
    renderAnalyticsSummary();
  });

  // Period Controls
  const presetBtns = document.querySelectorAll('#periodControls .btn-preset');
  presetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      presetBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.periodDays = parseInt(btn.dataset.days, 10);

      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - (state.periodDays - 1));
      
      state.periodEnd = getLocalISODateTime(end).split('T')[0];
      state.periodStart = getLocalISODateTime(start).split('T')[0];
      document.getElementById('filterStartDate').value = state.periodStart;
      document.getElementById('filterEndDate').value = state.periodEnd;

      renderAnalyticsSummary();
    });
  });

  document.getElementById('filterStartDate').addEventListener('change', (e) => {
    state.periodDays = 'custom';
    state.periodStart = e.target.value;
    presetBtns.forEach(b => b.classList.remove('active'));
    renderAnalyticsSummary();
  });

  document.getElementById('filterEndDate').addEventListener('change', (e) => {
    state.periodDays = 'custom';
    state.periodEnd = e.target.value;
    presetBtns.forEach(b => b.classList.remove('active'));
    renderAnalyticsSummary();
  });
}

function renderAllTimeSummary() {
  const txs = state.transactions;
  let totalNet = 0;
  let totalGross = 0;
  let playerokNet = 0;
  let ggselNet = 0;

  txs.forEach(tx => {
    totalNet += tx.net;
    totalGross += tx.gross;
    if (tx.mp === 'playerok') playerokNet += tx.net;
    if (tx.mp === 'ggsel') ggselNet += tx.net;
  });

  document.getElementById('allTimeTotalNet').textContent = formatRub(totalNet);
  document.getElementById('allTimeTotalGross').textContent = `Оборот: ${formatRub(totalGross)}`;
  document.getElementById('allTimePlayerokNet').textContent = formatRub(playerokNet);
  document.getElementById('allTimeGgselNet').textContent = formatRub(ggselNet);
  document.getElementById('allTimeCount').textContent = `${txs.length} сделок`;

  const avgNet = txs.length > 0 ? totalNet / txs.length : 0;
  document.getElementById('allTimeAvg').textContent = `Средний чистый доход: ${formatRub(avgNet)}`;

  // Progress bar share
  const shareP = totalNet > 0 ? Math.round((playerokNet / totalNet) * 100) : 50;
  const shareG = totalNet > 0 ? 100 - shareP : 50;
  document.getElementById('allTimePlayerokBar').style.width = shareP + '%';
  document.getElementById('allTimeGgselBar').style.width = shareG + '%';
}

function renderAnalyticsSummary() {
  const filteredTxs = getFilteredTransactionsForAnalytics();
  
  let totalNet = 0, totalGross = 0, totalFee = 0;
  let pNet = 0, pGross = 0, pFee = 0, pCount = 0;
  let gNet = 0, gGross = 0, gFee = 0, gCount = 0;
  let gPercentSum = 0;

  filteredTxs.forEach(tx => {
    totalNet += tx.net;
    totalGross += tx.gross;
    totalFee += tx.fee;

    if (tx.mp === 'playerok') {
      pNet += tx.net;
      pGross += tx.gross;
      pFee += tx.fee;
      pCount++;
    } else if (tx.mp === 'ggsel') {
      gNet += tx.net;
      gGross += tx.gross;
      gFee += tx.fee;
      gCount++;
      gPercentSum += tx.percent;
    }
  });

  // Active label
  document.getElementById('activePeriodLabel').textContent = getActivePeriodLabelText();

  // Combined
  document.getElementById('periodTotalNet').textContent = formatRub(totalNet);
  document.getElementById('periodTotalGross').textContent = formatRub(totalGross);
  document.getElementById('periodTotalFee').textContent = '-' + formatRub(totalFee);
  document.getElementById('periodTotalCount').textContent = String(filteredTxs.length);

  // Playerok
  const pShare = totalNet > 0 ? Math.round((pNet / totalNet) * 100) : 0;
  document.getElementById('periodPlayerokNet').textContent = formatRub(pNet);
  document.getElementById('periodPlayerokGross').textContent = formatRub(pGross);
  document.getElementById('periodPlayerokFee').textContent = '-' + formatRub(pFee);
  document.getElementById('periodPlayerokCount').textContent = String(pCount);
  document.getElementById('periodPlayerokShare').textContent = `${pShare}% от общего`;

  // Ggsel
  const gShare = totalNet > 0 ? Math.round((gNet / totalNet) * 100) : 0;
  const gAvgPerc = gCount > 0 ? (gPercentSum / gCount).toFixed(1) : '0';
  document.getElementById('periodGgselNet').textContent = formatRub(gNet);
  document.getElementById('periodGgselGross').textContent = formatRub(gGross);
  document.getElementById('periodGgselFee').textContent = '-' + formatRub(gFee);
  document.getElementById('periodGgselCount').textContent = String(gCount);
  document.getElementById('periodGgselShare').textContent = `${gShare}% от общего`;
  document.getElementById('periodGgselAvgPercent').textContent = gAvgPerc.replace(/\.0$/, '');
}

function getActivePeriodLabelText() {
  if (state.activeFilterTab === 'day') {
    if (state.dayMode === 'today') return 'Сегодня';
    if (state.dayMode === 'yesterday') return 'Вчера';
    if (state.dayMode === 'specific') return formatHumanDate(state.specificDayVal);
  } else if (state.activeFilterTab === 'month') {
    if (state.monthMode === 'current') {
      const now = new Date();
      const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
      return `${months[now.getMonth()]} ${now.getFullYear()}`;
    } else {
      const [y, m] = state.specificMonthVal.split('-').map(Number);
      const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
      return `${months[m - 1]} ${y}`;
    }
  } else if (state.activeFilterTab === 'period') {
    if (typeof state.periodDays === 'number') {
      return `Последние ${state.periodDays} дней`;
    }
    return `С ${state.periodStart} по ${state.periodEnd}`;
  }
  return 'Период';
}

function getFilteredTransactionsForAnalytics() {
  const txs = state.transactions;
  const now = new Date();
  const todayStr = getLocalISODateTime(now).split('T')[0];

  if (state.activeFilterTab === 'day') {
    let targetDay = todayStr;
    if (state.dayMode === 'yesterday') {
      const yDate = new Date(now);
      yDate.setDate(yDate.getDate() - 1);
      targetDay = getLocalISODateTime(yDate).split('T')[0];
    } else if (state.dayMode === 'specific' && state.specificDayVal) {
      targetDay = state.specificDayVal;
    }
    return txs.filter(tx => getDateString(tx.date) === targetDay);
  }

  if (state.activeFilterTab === 'month') {
    let targetMonth = todayStr.substring(0, 7);
    if (state.monthMode === 'specific' && state.specificMonthVal) {
      targetMonth = state.specificMonthVal;
    }
    return txs.filter(tx => getMonthString(tx.date) === targetMonth);
  }

  if (state.activeFilterTab === 'period') {
    const startStr = state.periodStart;
    const endStr = state.periodEnd;
    return txs.filter(tx => {
      const d = getDateString(tx.date);
      return (!startStr || d >= startStr) && (!endStr || d <= endStr);
    });
  }

  return txs;
}

// ========================================================
// 7. HISTORY LIST (DIVIDED BY DATES / ЧИСЛАМ)
// ========================================================
function initHistoryControls() {
  // Search
  document.getElementById('searchHistory').addEventListener('input', (e) => {
    state.searchQuery = e.target.value.toLowerCase().trim();
    renderHistory();
  });

  // MP Filter
  const mpBtns = document.querySelectorAll('.mp-filter-buttons .btn-filter-mp');
  mpBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      mpBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.historyMpFilter = btn.dataset.mp;
      renderHistory();
    });
  });
}

function renderHistory() {
  const container = document.getElementById('historyListContainer');
  const countBadge = document.getElementById('historyTotalBadge');
  if (!container) return;

  // 1. Filter
  let filtered = state.transactions.filter(tx => {
    if (state.historyMpFilter !== 'all' && tx.mp !== state.historyMpFilter) return false;
    if (state.searchQuery) {
      const textMatch = (tx.comment || '').toLowerCase().includes(state.searchQuery);
      const amountMatch = String(tx.gross).includes(state.searchQuery) || String(tx.net).includes(state.searchQuery);
      if (!textMatch && !amountMatch) return false;
    }
    return true;
  });

  countBadge.textContent = `${filtered.length} записей`;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M9 17h6M9 13h6M9 9h6M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/>
        </svg>
        <p>Операций не найдено</p>
        <span>Добавьте новые продажи или измените параметры фильтра</span>
      </div>
    `;
    return;
  }

  // 2. Group by date string (YYYY-MM-DD)
  const groups = {};
  filtered.forEach(tx => {
    const dStr = getDateString(tx.date);
    if (!groups[dStr]) groups[dStr] = [];
    groups[dStr].push(tx);
  });

  // 3. Sort date keys descending
  const sortedDateKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

  container.innerHTML = '';

  sortedDateKeys.forEach(dStr => {
    const txsInDate = groups[dStr];
    // Calculate total net for this day
    const dayTotalNet = txsInDate.reduce((sum, tx) => sum + tx.net, 0);

    const groupDiv = document.createElement('div');
    groupDiv.className = 'history-date-group';

    // Group Header
    const headerDiv = document.createElement('div');
    headerDiv.className = 'date-group-header';
    headerDiv.innerHTML = `
      <span class="date-group-title">${formatHumanDate(dStr)}</span>
      <span class="date-group-total">+ ${formatRub(dayTotalNet)}</span>
    `;
    groupDiv.appendChild(headerDiv);

    // Render items in this day
    txsInDate.sort((a, b) => b.timestamp - a.timestamp).forEach(tx => {
      const card = document.createElement('div');
      card.className = 'history-item-card';

      const mpBadgeClass = tx.mp === 'playerok' ? 'badge-playerok' : 'badge-ggsel';
      const mpName = tx.mp === 'playerok' ? 'Playerok' : 'Ggsel';
      const timeStr = formatTime(tx.date);

      card.innerHTML = `
        <div class="history-item-left">
          <div class="history-item-info">
            <div class="history-item-title">${tx.comment || ('Продажа ' + mpName)}</div>
            <div class="history-item-meta">
              <span class="badge ${mpBadgeClass}">${mpName}</span>
              <span>${timeStr}</span>
              <span>•</span>
              <span>Комиссия ${tx.percent}%</span>
            </div>
          </div>
        </div>
        <div class="history-item-right">
          <div class="history-item-amounts">
            <span class="history-net-amount ${tx.mp}">+ ${formatRub(tx.net)}</span>
            <span class="history-fee-amount">${formatRub(tx.gross)} - ${formatRub(tx.fee)}</span>
          </div>
          <button class="btn-delete-item" title="Удалить операцию" data-delete-id="${tx.id}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      `;

      card.querySelector('.btn-delete-item').addEventListener('click', async () => {
        await deleteTransaction(tx.id);
      });

      groupDiv.appendChild(card);
    });

    container.appendChild(groupDiv);
  });
}

async function deleteTransaction(txId) {
  state.transactions = state.transactions.filter(tx => tx.id !== txId);
  await StorageManager.save(state.transactions, state.ggselPercents);
  renderAll();
  showToast('Операция удалена', 'info');
}

// ========================================================
// 8. RENDER ALL
// ========================================================
function renderAll() {
  renderAllTimeSummary();
  renderAnalyticsSummary();
  renderHistory();
  renderGgselSavedChips();
}

// ========================================================
// 9. HEADER & BACKUP MODALS
// ========================================================
function initHeaderButtons() {
  document.getElementById('btnBackupModal').addEventListener('click', () => {
    document.getElementById('modalBackup').classList.remove('hidden');
  });
}

function initModalControls() {
  const modal = document.getElementById('modalBackup');
  document.getElementById('btnCloseModal').addEventListener('click', () => {
    modal.classList.add('hidden');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  // Export JSON
  document.getElementById('btnExportJson').addEventListener('click', () => {
    const dataObj = {
      version: '1.0.0',
      exportDate: new Date().toISOString(),
      transactions: state.transactions,
      ggselPercents: state.ggselPercents
    };
    const jsonStr = JSON.stringify(dataObj, null, 2);
    downloadFile(jsonStr, `revenue_backup_${getDateString(getLocalISODateTime())}.json`, 'application/json');
    showToast('Резервная копия (JSON) скачана', 'success');
  });

  // Export CSV
  document.getElementById('btnExportCsv').addEventListener('click', () => {
    let csv = 'ID;Маркетплейс;Дата;Время;Сумма продажи (руб);Комиссия %;Комиссия руб;Чистый доход (руб);Комментарий\n';
    state.transactions.forEach(tx => {
      const mpName = tx.mp === 'playerok' ? 'Playerok' : 'Ggsel';
      const [d, t] = tx.date.split('T');
      csv += `"${tx.id}";"${mpName}";"${d}";"${t || ''}";"${tx.gross}";"${tx.percent}";"${tx.fee}";"${tx.net}";"${(tx.comment || '').replace(/"/g, '""')}"\n`;
    });
    // Add UTF-8 BOM so Excel opens correctly with Cyrillic
    const bom = '\uFEFF';
    downloadFile(bom + csv, `revenue_export_${getDateString(getLocalISODateTime())}.csv`, 'text/csv;charset=utf-8;');
    showToast('Таблица (CSV) экспортирована', 'success');
  });

  // Import JSON
  document.getElementById('fileImportJson').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const imported = JSON.parse(event.target.result);
        if (imported && Array.isArray(imported.transactions)) {
          state.transactions = imported.transactions;
          if (Array.isArray(imported.ggselPercents)) {
            state.ggselPercents = imported.ggselPercents;
          }
          await StorageManager.save(state.transactions, state.ggselPercents);
          renderAll();
          modal.classList.add('hidden');
          showToast('Данные успешно восстановлены из файла', 'success');
        } else {
          showToast('Неверный формат файла резервной копии', 'error');
        }
      } catch (err) {
        showToast('Ошибка чтения файла', 'error');
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Load Demo Data
  document.getElementById('btnLoadDemo').addEventListener('click', async () => {
    const now = new Date();
    const todayStr = getLocalISODateTime(now).split('T')[0];
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalISODateTime(yesterday).split('T')[0];

    const demoTxs = [
      {
        id: 'demo_1',
        mp: 'playerok',
        gross: 1200,
        percent: 10,
        fee: 120,
        net: 1080,
        comment: 'Игровой аккаунт #104',
        date: `${todayStr}T14:30`,
        timestamp: new Date(`${todayStr}T14:30`).getTime()
      },
      {
        id: 'demo_2',
        mp: 'ggsel',
        gross: 2500,
        percent: 12,
        fee: 300,
        net: 2200,
        comment: 'Лицензионный ключ Steam',
        date: `${todayStr}T12:15`,
        timestamp: new Date(`${todayStr}T12:15`).getTime()
      },
      {
        id: 'demo_3',
        mp: 'playerok',
        gross: 800,
        percent: 10,
        fee: 80,
        net: 720,
        comment: 'Внутриигровая валюта (1000 шт)',
        date: `${todayStr}T10:05`,
        timestamp: new Date(`${todayStr}T10:05`).getTime()
      },
      {
        id: 'demo_4',
        mp: 'ggsel',
        gross: 4000,
        percent: 15,
        fee: 600,
        net: 3400,
        comment: 'Пакет подписки на 1 год',
        date: `${yesterdayStr}T19:45`,
        timestamp: new Date(`${yesterdayStr}T19:45`).getTime()
      },
      {
        id: 'demo_5',
        mp: 'playerok',
        gross: 1500,
        percent: 10,
        fee: 150,
        net: 1350,
        comment: 'Скин Legendary оружия',
        date: `${yesterdayStr}T15:20`,
        timestamp: new Date(`${yesterdayStr}T15:20`).getTime()
      },
      {
        id: 'demo_6',
        mp: 'ggsel',
        gross: 1800,
        percent: 9,
        fee: 162,
        net: 1638,
        comment: 'Подарочная карта $20',
        date: `${yesterdayStr}T11:10`,
        timestamp: new Date(`${yesterdayStr}T11:10`).getTime()
      }
    ];

    state.transactions = demoTxs;
    state.ggselPercents = [5, 9, 10, 12, 15, 20];
    await StorageManager.save(state.transactions, state.ggselPercents);
    renderAll();
    modal.classList.add('hidden');
    showToast('Тестовые демо-данные загружены!', 'success');
  });

  // Clear All
  document.getElementById('btnClearAllData').addEventListener('click', async () => {
    if (confirm('Вы уверены? Вся история операций и сохраненные проценты будут удалены безвозвратно.')) {
      state.transactions = [];
      state.ggselPercents = [...DEFAULT_GGSEL_PERCENTS];
      await StorageManager.save(state.transactions, state.ggselPercents);
      renderAll();
      modal.classList.add('hidden');
      showToast('Вся история очищена', 'info');
    }
  });
}

function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ========================================================
// 10. TOAST NOTIFICATION
// ========================================================
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${message}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}
