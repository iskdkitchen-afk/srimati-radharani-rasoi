// =========================================================================
// AUTOMATED DAILY GOOGLE SHEETS ARCHIVE BACKUP ENGINE (HISTORY & ACCOUNTS)
// =========================================================================
function buildGoogleSheetArchivePayload(triggerLabel = 'Manual / Daily Auto Backup') {
  const nowStr = new Date().toISOString();
  const historyRows = [];
  const historyDates = Object.keys(state.history || {}).sort();

  historyDates.forEach(dateStr => {
    const rec = state.history[dateStr];
    if (!rec || !rec.mealsSnapshot) return;
    const mealKeys = ['breakfast', 'lunch', 'dinner', 'order', 'journey'];
    mealKeys.forEach(mKey => {
      const mPlan = rec.mealsSnapshot[mKey];
      if (!mPlan || !mPlan.enabled) return;
      if (mPlan.fasting) {
        historyRows.push([
          `${dateStr}__${mKey}__FASTING`,
          dateStr,
          rec.updatedAt || nowStr,
          mKey.toUpperCase(),
          'FASTING OBSERVED (NO COOKING)',
          '-',
          0,
          'All Departments Fasting',
          0,
          0,
          Number(rec.kitchenMultiplierSnapshot || 1.2),
          0,
          0
        ]);
        return;
      }
      const deptCols = mPlan.deptCols || [];
      (mPlan.rows || []).forEach(row => {
        const rSnap = (rec.recipeSnapshots && rec.recipeSnapshots[row.recipeId]) || getRecipeById(row.recipeId);
        const dishName = rSnap ? rSnap.name : row.recipeId;
        const yieldUnit = rSnap ? rSnap.yieldUnit : 'L';
        const servingStr = `${row.servingQty} ${rSnap ? rSnap.servingUnit : 'ml'}`;
        const deptBreakdowns = deptCols.map(c => {
          const q = (row.frozenDeptQtys && row.frozenDeptQtys[c.colId] !== undefined)
            ? row.frozenDeptQtys[c.colId]
            : computeDeptDishQty(rSnap, row.servingQty, c.count);
          return `${c.customLabel || c.deptId}: ${formatNum(q, 2)}${yieldUnit}`;
        }).join(' | ');

        historyRows.push([
          `${dateStr}__${mKey}__${row.recipeId}`,
          dateStr,
          rec.updatedAt || nowStr,
          mKey.toUpperCase(),
          dishName,
          yieldUnit,
          servingStr,
          deptBreakdowns,
          Number((row.frozenCalcTotal ?? 0).toFixed(2)),
          Number((row.frozenCookQty ?? row.adjustedQty ?? 0).toFixed(2)),
          Number(rec.kitchenMultiplierSnapshot || 1.2),
          Number((row.frozenRowCalcCost ?? 0).toFixed(2)),
          Number((row.frozenRowAdjCost ?? 0).toFixed(2))
        ]);
      });
    });
  });

  const expenseRows = ((state.accounts && state.accounts.expenses) || [])
    .slice()
    .sort((a, b) => (a.date > b.date ? 1 : -1))
    .map(e => [
      e.id,
      e.date,
      e.type,
      e.particulars,
      Number(e.debit) || 0,
      nowStr
    ]);

  const claimRows = Object.values((state.accounts && state.accounts.claims) || {})
    .slice()
    .sort((a, b) => (a.date > b.date ? 1 : -1))
    .map(c => {
      const finalCost = Number(c.finalChargeableCost) || 0;
      const paidAmt = c.status === 'paid' ? finalCost : (c.status === 'partial' ? (Number(c.paidAmount) || 0) : 0);
      const pendingBal = Math.max(0, finalCost - paidAmt);
      return [
        c.id,
        c.date,
        c.deptName,
        Number(c.profitMultiplierSnapshot || 1.2),
        c.menuText || '',
        Number((c.adjustedCostBase || 0).toFixed(2)),
        Number((c.calculatedChargeableCost || 0).toFixed(2)),
        finalCost,
        (c.status || 'pending').toUpperCase(),
        paidAmt,
        pendingBal,
        nowStr
      ];
    });

  const revenueRows = [];
  Object.values((state.accounts && state.accounts.claims) || {}).forEach(c => {
    if (c.status === 'paid' || c.status === 'partial') {
      const amt = c.status === 'paid' ? (Number(c.finalChargeableCost) || 0) : (Number(c.paidAmount) || 0);
      if (amt > 0) {
        revenueRows.push([
          `claimrev_${c.id}`,
          c.date,
          c.deptName,
          'CLAIM',
          c.status.toUpperCase(),
          c.menuText || '',
          amt,
          nowStr
        ]);
      }
    }
  });
  ((state.accounts && state.accounts.manualRevenue) || []).forEach(m => {
    revenueRows.push([
      m.id,
      m.date,
      m.deptName || 'Department',
      'MANUAL',
      'PAID',
      m.menu,
      Number(m.amount) || 0,
      nowStr
    ]);
  });
  revenueRows.sort((a, b) => (a[1] > b[1] ? 1 : -1));

  return {
    trigger: triggerLabel,
    historyRows,
    expenseRows,
    claimRows,
    revenueRows
  };
}

function openGoogleSheetModal() {
  const modal = document.getElementById('googleSheetModal');
  if (!state.googleSheetConfig) state.googleSheetConfig = getDefaultState().googleSheetConfig;
  const urlInp = document.getElementById('gsWebhookUrlInput');
  const dailyChk = document.getElementById('gsAutoDailyToggle');
  const histChk = document.getElementById('gsAutoOnHistoryToggle');
  const scriptPre = document.getElementById('gsAppsScriptPreview');

  if (urlInp) urlInp.value = state.googleSheetConfig.webhookUrl || '';
  if (dailyChk) dailyChk.checked = state.googleSheetConfig.autoDaily !== false;
  if (histChk) histChk.checked = state.googleSheetConfig.autoOnHistoryUpdate !== false;
  if (scriptPre) scriptPre.textContent = GOOGLE_APPS_SCRIPT_CODE;

  updateDatabaseAndBackupStatusUI();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeGoogleSheetModal() {
  const modal = document.getElementById('googleSheetModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function copyGoogleAppsScriptCode() {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE).then(() => {
      showToast('Copied Google Apps Script! Paste it in your Google Sheet -> Extensions -> Apps Script.');
    });
  }
}

function saveGoogleSheetConfig() {
  if (!state.googleSheetConfig) state.googleSheetConfig = {};
  const urlVal = (document.getElementById('gsWebhookUrlInput')?.value || '').trim();
  const autoDaily = Boolean(document.getElementById('gsAutoDailyToggle')?.checked);
  const autoOnHistory = Boolean(document.getElementById('gsAutoOnHistoryToggle')?.checked);

  state.googleSheetConfig.webhookUrl = urlVal;
  state.googleSheetConfig.autoDaily = autoDaily;
  state.googleSheetConfig.autoOnHistoryUpdate = autoOnHistory;
  saveState();
  updateDatabaseAndBackupStatusUI();
  closeGoogleSheetModal();
  showToast(urlVal ? 'Saved Google Sheet Auto-Backup Settings!' : 'Saved settings (Add Webhook URL anytime to enable sync)');
}

function triggerGoogleSheetBackupOrModal() {
  const url = state.googleSheetConfig?.webhookUrl?.trim();
  if (!url) {
    openGoogleSheetModal();
  } else {
    backupToGoogleSheetNow(true);
  }
}

async function backupToGoogleSheetNow(notify = true, triggerReason = 'Manual Backup') {
  if (!state.googleSheetConfig) state.googleSheetConfig = {};
  const modalUrlInput = document.getElementById('gsWebhookUrlInput');
  if (modalUrlInput && modalUrlInput.value.trim()) {
    state.googleSheetConfig.webhookUrl = modalUrlInput.value.trim();
    state.googleSheetConfig.autoDaily = Boolean(document.getElementById('gsAutoDailyToggle')?.checked);
    state.googleSheetConfig.autoOnHistoryUpdate = Boolean(document.getElementById('gsAutoOnHistoryToggle')?.checked);
  }

  const webhookUrl = (state.googleSheetConfig.webhookUrl || '').trim();
  if (!webhookUrl) {
    if (notify) {
      openGoogleSheetModal();
      showToast('Please paste your Google Apps Script Web App URL (.../exec) first', 'error');
    }
    return false;
  }

  const payload = buildGoogleSheetArchivePayload(triggerReason);
  const totalRows = payload.historyRows.length + payload.expenseRows.length + payload.claimRows.length + payload.revenueRows.length;


  try {
    // Send as text/plain so browsers do not trigger CORS OPTIONS preflight against script.google.com
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    state.googleSheetConfig.lastBackupDate = todayIso;
    state.googleSheetConfig.lastBackupTimestamp = new Date().toISOString();
    state.googleSheetConfig.totalRowsArchived = totalRows;
    state.googleSheetConfig.lastBackedUpSignature = JSON.stringify([
      payload.historyRows.length,
      payload.expenseRows.length,
      payload.claimRows.length,
      payload.revenueRows.length
    ]);
    saveState();
    updateDatabaseAndBackupStatusUI();
    if (notify) {
      showToast(`Backed up ${totalRows} History & Accounts records to Google Sheet Archive!`);
    }
    return true;
  } catch (err) {
            if (notify) showToast('Could not reach Google Sheet Webhook URL: ' + err.message, 'error');
    return false;
  }
}

function checkAndRunDailyGoogleSheetAutoBackup() {
  const cfg = state.googleSheetConfig;
  if (!cfg || !cfg.webhookUrl || !cfg.webhookUrl.trim() || cfg.autoDaily === false) {
    updateDatabaseAndBackupStatusUI();
    return;
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  if (cfg.lastBackupDate !== todayIso) {
    backupToGoogleSheetNow(false, 'Scheduled Daily Auto-Backup (' + todayIso + ')');
  } else {
    updateDatabaseAndBackupStatusUI();
  }
}

function exportHistoryAndAccountsCSV() {
  const payload = buildGoogleSheetArchivePayload('Local CSV Export');
  const lines = [];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  lines.push('=== 1. HISTORY ARCHIVE ===');
  lines.push(['Record Key', 'Date', 'Archived At', 'Meal', 'Dish Name', 'Yield Unit', 'Std Serving', 'Department Allocations', 'Total Qty', 'Cooked Qty', 'Kitchen Multiplier', 'Frozen Calculated Cost (INR)', 'Frozen Adjusted Cost (INR)'].map(esc).join(','));
  payload.historyRows.forEach(r => lines.push(r.map(esc).join(',')));

  lines.push('');
  lines.push('=== 2. EXPENSES ARCHIVE ===');
  lines.push(['Expense ID', 'Date', 'Expense Type', 'Particulars', 'Debit Amount (INR)', 'Exported At'].map(esc).join(','));
  payload.expenseRows.forEach(r => lines.push(r.map(esc).join(',')));

  lines.push('');
  lines.push('=== 3. CLAIMS ARCHIVE ===');
  lines.push(['Claim ID', 'Date', 'Department Name', 'Profit Multiplier', 'Menu & Quantities Provided', 'Base Adjusted Cost (INR)', 'Calculated Chargeable Cost (INR)', 'Final Chargeable Cost (INR)', 'Payment Status', 'Paid Amount (INR)', 'Pending Balance (INR)', 'Exported At'].map(esc).join(','));
  payload.claimRows.forEach(r => lines.push(r.map(esc).join(',')));

  lines.push('');
  lines.push('=== 4. REVENUE ARCHIVE ===');
  lines.push(['Revenue ID', 'Date', 'Department Name', 'Source', 'Payment Status', 'Menu / Particulars', 'Realized Amount (INR)', 'Exported At'].map(esc).join(','));
  payload.revenueRows.forEach(r => lines.push(r.map(esc).join(',')));

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Srimati_Radharani_Ki_Rasoi_History_Accounts_Archive_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Downloaded complete History & Accounts CSV Archive!');
}

function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const bg = type === 'error' ? 'bg-red-600' : 'bg-slate-900';
  el.className = `${bg} text-white px-4 py-2.5 rounded-2xl shadow-lg text-xs sm:text-sm font-semibold flex items-center gap-2 animate-popover transition-all duration-200`;
  el.innerHTML = `<span>${type === 'error' ? '⚠️' : '✅'}</span><span>${escapeHtml(msg)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 250);
  }, 2800);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatNum(n, maxDec = 2) {
  const val = Number(n);
  if (!isFinite(val)) return '0';
  if (Math.abs(val - Math.round(val)) < 0.0001) return String(Math.round(val));
  return Number(val.toFixed(maxDec)).toString();
}

function formatCurrency(n) {
  const val = Number(n) || 0;
  return '₹' + val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Format 24h string "13:05" to "01:05 PM"
function formatTime12h(time24) {
  if (!time24 || !time24.includes(':')) return '07:15 AM';
  const [hStr, mStr] = time24.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10) || 0;
  if (isNaN(h)) h = 7;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

// =========================================================================
// CUSTOM BEAUTIFIED TIME PICKER POPOVER FUNCTIONS
// =========================================================================
function openCustomTimePicker(evt, inputIdOrCurVal, titleText, customCallback = null) {
  if (evt) evt.stopPropagation();
  const modal = document.getElementById('customTimePopover');
  const titleEl = document.getElementById('tpModalTitle');
  if (titleEl) titleEl.textContent = titleText || 'Select Time';

  let curVal = '07:15';
  if (customCallback) {
    curVal = inputIdOrCurVal || '07:15';
    tpTargetCallback = customCallback;
  } else {
    const inp = document.getElementById(inputIdOrCurVal);
    curVal = inp ? inp.value : '07:15';
    tpTargetCallback = (new24) => {
      if (inp) inp.value = new24;
      const disp = document.getElementById('display-' + inputIdOrCurVal);
      if (disp) disp.textContent = formatTime12h(new24);
    };
  }

  const [hStr, mStr] = (curVal || '07:15').split(':');
  let h24 = parseInt(hStr, 10);
  if (isNaN(h24)) h24 = 7;
  tpMinute = parseInt(mStr, 10) || 0;
  tpPeriod = h24 >= 12 ? 'PM' : 'AM';
  tpHour = h24 % 12 === 0 ? 12 : h24 % 12;

  renderCustomTimePickerUI();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function renderCustomTimePickerUI() {
  const preview = document.getElementById('tpBigPreview');
  if (preview) {
    preview.textContent = `${String(tpHour).padStart(2, '0')}:${String(tpMinute).padStart(2, '0')} ${tpPeriod}`;
  }

  const hoursGrid = document.getElementById('tpHoursGrid');
  if (hoursGrid) {
    let hHtml = '';
    for (let h = 1; h <= 12; h++) {
      const active = h === tpHour;
      hHtml += `
        <button type="button" onclick="setTpHour(${h})" class="py-2 rounded-xl text-xs font-bold border transition ${
          active
            ? 'bg-orange-600 text-white border-orange-600 shadow-xs scale-105'
            : 'bg-slate-50 hover:bg-orange-50 text-slate-700 border-slate-200'
        }">${String(h).padStart(2, '0')}</button>
      `;
    }
    hoursGrid.innerHTML = hHtml;
  }

  const minsGrid = document.getElementById('tpMinutesGrid');
  if (minsGrid) {
    const mins = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    minsGrid.innerHTML = mins.map(m => {
      const active = m === tpMinute;
      return `
        <button type="button" onclick="setTpMinute(${m})" class="py-1.5 rounded-xl text-xs font-bold border transition ${
          active
            ? 'bg-orange-600 text-white border-orange-600 shadow-xs scale-105'
            : 'bg-slate-50 hover:bg-orange-50 text-slate-700 border-slate-200'
        }">${String(m).padStart(2, '0')}</button>
      `;
    }).join('');
  }

  const btnAM = document.getElementById('tpBtnAM');
  const btnPM = document.getElementById('tpBtnPM');
  if (btnAM && btnPM) {
    btnAM.className = `py-2.5 rounded-xl text-xs font-extrabold border transition ${
      tpPeriod === 'AM'
        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }`;
    btnPM.className = `py-2.5 rounded-xl text-xs font-extrabold border transition ${
      tpPeriod === 'PM'
        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }`;
  }
}

function setTpHour(h) { tpHour = h; renderCustomTimePickerUI(); }
function setTpMinute(m) { tpMinute = m; renderCustomTimePickerUI(); }
function setTpPeriod(p) { tpPeriod = p; renderCustomTimePickerUI(); }
function setTpPreset(h, m, p) {
  tpHour = h;
  tpMinute = m;
  tpPeriod = p;
  renderCustomTimePickerUI();
}

function closeCustomTimePicker() {
  const modal = document.getElementById('customTimePopover');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  tpTargetCallback = null;
}

function applyCustomTimePicker() {
  let h24 = tpHour % 12;
  if (tpPeriod === 'PM') h24 += 12;
  const formatted24 = `${String(h24).padStart(2, '0')}:${String(tpMinute).padStart(2, '0')}`;
  if (typeof tpTargetCallback === 'function') {
    tpTargetCallback(formatted24);
  }
  closeCustomTimePicker();
}

// =========================================================================
// CUSTOM BEAUTIFIED DATE PICKER POPOVER FUNCTIONS
// =========================================================================
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

let dpTargetMode = 'daily';

function openCustomDatePicker(evt, mode = 'daily') {
  if (evt) evt.stopPropagation();
  dpTargetMode = mode === 'history' ? 'history' : 'daily';
  const fallbackHistDate = Object.keys(state.history || {}).sort().reverse()[0] || getTodayDateISO();
  const cur = dpTargetMode === 'history'
    ? (state.selectedHistoryDate || fallbackHistDate)
    : (state.selectedDailyDate || getTomorrowDateISO());
  const [y, m] = cur.split('-').map(Number);
  dpYear = y || new Date().getFullYear();
  dpMonth = (m ? m - 1 : new Date().getMonth());
  renderCustomDatePickerUI();
  const modal = document.getElementById('customDatePopover');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function jumpDatePickerToToday() {
  selectCustomDateAndClose(getTodayDateISO());
}

function jumpDatePickerToTomorrow() {
  selectCustomDateAndClose(getTomorrowDateISO());
}

function closeCustomDatePicker() {
  const modal = document.getElementById('customDatePopover');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function changeDpMonth(delta) {
  dpMonth += delta;
  if (dpMonth < 0) { dpMonth = 11; dpYear--; }
  if (dpMonth > 11) { dpMonth = 0; dpYear++; }
  renderCustomDatePickerUI();
}

function renderCustomDatePickerUI() {
  const fallbackHistDate = Object.keys(state.history || {}).sort().reverse()[0] || getTodayDateISO();
  const cur = dpTargetMode === 'history'
    ? (state.selectedHistoryDate || fallbackHistDate)
    : (state.selectedDailyDate || getTomorrowDateISO());
  const curObj = new Date(cur + 'T00:00:00');
  const sub = document.getElementById('dpHeaderSubtitle');
  if (sub) {
    sub.textContent = dpTargetMode === 'history' ? 'Archived History Date' : 'Kitchen Production Date';
  }
  const hdr = document.getElementById('dpHeaderSelectedText');
  if (hdr) {
    hdr.textContent = curObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  const lbl = document.getElementById('dpMonthYearLabel');
  if (lbl) {
    lbl.textContent = `${MONTH_NAMES[dpMonth]} ${dpYear}`;
  }

  const firstDay = new Date(dpYear, dpMonth, 1).getDay();
  const daysInMonth = new Date(dpYear, dpMonth + 1, 0).getDate();
  const grid = document.getElementById('dpDaysGrid');
  if (!grid) return;

  let html = '';
  for (let i = 0; i < firstDay; i++) {
    html += `<div class="h-9"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${dpYear}-${String(dpMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isSel = dStr === cur;
    const hasIndicator = dpTargetMode === 'history'
      ? Boolean(state.history && state.history[dStr])
      : Boolean(state.dailyPlans[dStr] || state.calendarDays[dStr]);
    const dotColor = isSel
      ? 'bg-white'
      : (dpTargetMode === 'history' ? 'bg-emerald-500' : 'bg-orange-400');
    html += `
      <button type="button" onclick="selectCustomDateAndClose('${dStr}')" class="h-9 rounded-xl text-xs font-bold flex flex-col items-center justify-center relative transition ${
        isSel
          ? 'bg-orange-600 text-white shadow-sm scale-105'
          : 'hover:bg-orange-50 text-slate-700'
      }">
        <span>${d}</span>
        ${hasIndicator ? `<span class="w-1.5 h-1.5 rounded-full ${dotColor} mt-0.5"></span>` : ''}
      </button>
    `;
  }
  grid.innerHTML = html;
}

function selectCustomDateAndClose(dateStr) {
  closeCustomDatePicker();
  if (dpTargetMode === 'history') {
    onHistoryDateSelect(dateStr);
  } else {
    onDailyDateChange(dateStr);
  }
}

// =========================================================================
// UNIT CONVERSION ENGINE (Kg, g, mg, ml, L)
// =========================================================================
function getUnitConversionFactor(recUnit, ingUnit) {
  const normalize = (u) => {
    if (!u) return 'Kg';
    const s = u.trim().toLowerCase();
    if (s === 'kg' || s === 'kgs') return 'Kg';
    if (s === 'g' || s === 'gm' || s === 'gms' || s === 'gram') return 'g';
    if (s === 'mg') return 'mg';
    if (s === 'l' || s === 'ltr' || s === 'liter') return 'L';
    if (s === 'ml') return 'ml';
    if (s === 'piece' || s === 'pieces' || s === 'pc' || s === 'pcs') return 'piece';
    return u;
  };
  const rU = normalize(recUnit);
  const iU = normalize(ingUnit);
  if (rU === iU) return 1;

  const toBaseGramsOrMl = {
    'Kg': 1000,
    'L':  1000,
    'g':  1,
    'ml': 1,
    'mg': 0.001,
    'piece': 1
  };
  const rFactor = toBaseGramsOrMl[rU] ?? 1;
  const iFactor = toBaseGramsOrMl[iU] ?? 1;
  return rFactor / iFactor;
}

function calculateIngredientCost(qty, recUnit, ingredient) {
  if (!ingredient) return 0;
  const factor = getUnitConversionFactor(recUnit, ingredient.unit);
  return (Number(qty) || 0) * factor * (Number(ingredient.price) || 0);
}

function getIngredientById(ingId) {
  return state.ingredients.find(i => i.id === ingId) || null;
}

function getRecipeItemDisplayName(item, ing) {
  if (item && item.isCustom && String(item.customName || '').trim()) {
    return String(item.customName).trim();
  }
  return ing ? ing.name : 'Unknown Ingredient';
}

function getRecipeById(recId) {
  return state.recipes.find(r => r.id === recId) || null;
}

function getDepartmentById(deptId) {
  return state.departments.find(d => d.id === deptId) || null;
}

// =========================================================================
// TAB NAVIGATION (Crossfades Srimati Radharani Darshan Backgrounds!)
// =========================================================================
function switchTab(tabId) {
  if (tabId === 'multiplier' || tabId === 'departments') {
    tabId = 'settings';
  }
  // Enforce Manager Role Restriction: Manager cannot access Menu Calendar ('calendar') or Daily Kitchen ('daily')
  if (isCurrentUserManager() && (tabId === 'daily' || tabId === 'calendar')) {
    tabId = 'history';
  }
  state.activeTab = tabId;
  const tabs = ['ingredients', 'recipes', 'calendar', 'daily', 'history', 'accounts', 'settings'];
  tabs.forEach(t => {
    const panel = document.getElementById(`tab-${t}`);
    const btn = document.getElementById(`tabBtn-${t}`);
    if (panel) {
      if (t === tabId) {
        panel.classList.remove('hidden', 'animate-tab-in');
        void panel.offsetWidth; // trigger reflow for smooth animation
        panel.classList.add('animate-tab-in');
      } else {
        panel.classList.add('hidden');
      }
    }
    if (btn) {
      if (t === tabId) {
        btn.className = 'tab-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-200 flex items-center gap-1.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-sm shadow-orange-500/20 scale-[1.02]';
      } else {
        btn.className = 'tab-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 flex items-center gap-1.5 text-slate-600 hover:bg-orange-50/80 hover:text-orange-900';
      }
    }
  });

  // Switch between the 2 uploaded Srimati Radharani images smoothly across tabs
  const bg1 = document.getElementById('bgSlide-1');
  const bg2 = document.getElementById('bgSlide-2');
  if (bg1 && bg2) {
    const useDeityPhoto = (tabId === 'recipes' || tabId === 'daily' || tabId === 'history');
    bg1.style.opacity = useDeityPhoto ? '0' : '1';
    bg2.style.opacity = useDeityPhoto ? '1' : '0';
  }

  if (tabId === 'ingredients') renderIngredientsTab();
  if (tabId === 'recipes') renderRecipesTab();
  if (tabId === 'calendar') renderCalendarTab();
  if (tabId === 'daily') renderDailyKitchenTab();
  if (tabId === 'history') renderHistoryTab();
  if (tabId === 'accounts') renderAccountsTab();
  if (tabId === 'settings') renderSettingsTab();
  saveState();
}

function updateNavCounts() {
  const claimBadgeEl = document.getElementById('navBadge-pendingClaims');
  if (claimBadgeEl && state.accounts && state.accounts.claims) {
    const pendingCount = Object.values(state.accounts.claims).filter(c => c.status !== 'paid').length;
    claimBadgeEl.textContent = pendingCount;
  }

  const multText = `${Number(state.multiplier).toFixed(2)}x active`;
  const pill = document.getElementById('multiplierActivePill');
  if (pill) pill.textContent = multText;
}

