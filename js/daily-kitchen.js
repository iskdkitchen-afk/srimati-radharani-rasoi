// =========================================================================
// TAB 4: DAILY KITCHEN PLANNING & COLLAPSIBLE A4 RECIPE GENERATOR
// =========================================================================
function ensureDailyPlanForDate(dateStr, forceResync = false) {
  // 1. If History was already recorded for this date and forceResync is not requested, seed from archived History snapshot
  if (!forceResync && !state.dailyPlans[dateStr] && state.history && state.history[dateStr] && state.history[dateStr].mealsSnapshot) {
    state.dailyPlans[dateStr] = {
      meals: JSON.parse(JSON.stringify(state.history[dateStr].mealsSnapshot)),
      userModified: true
    };
    return state.dailyPlans[dateStr];
  }

  // 2. Otherwise fetch strictly from that day's confirmed Calendar block (state.calendarDays[dateStr]).
  //    If no menu has been set & updated in the Calendar block for this date, load empty tables (rows: [])!
  const calDay = getSavedCalendarDay(dateStr);
  const st = state.standardTimings || {
    breakfast: { bhoga: '07:15', serving: '08:00' },
    lunch:     { bhoga: '12:00', serving: '13:00' },
    dinner:    { bhoga: '19:30', serving: '20:15' }
  };

  if (!state.dailyPlans[dateStr] || forceResync) {
    const mealKeys = ['breakfast', 'lunch', 'dinner', 'order', 'journey'];
    const mealsObj = {};
    mealKeys.forEach(mKey => {
      const calMeal = calDay ? calDay[mKey] : null;
      // Fetch strictly from state.departments (if no departments exist, defaultDepts is [])
      const defaultDepts = (state.departments || []).map((d, idx) => ({
        colId: 'c_' + mKey + '_' + (idx + 1) + '_' + d.id,
        deptId: d.id,
        customLabel: d.name,
        count: Number(d.count) || 0
      }));

      const validDishes = (calMeal?.dishes || []).filter(rid => Boolean(rid && getRecipeById(rid)));
      const rows = validDishes.map(recId => {
        const rec = getRecipeById(recId);
        const sQty = rec ? Number(rec.servingQty) : 1;
        const totalHeadcount = defaultDepts.reduce((s, c) => s + (Number(c.count) || 0), 0);
        const autoTotal = computeDeptDishQty(rec, sQty, totalHeadcount);
        return {
          recipeId: recId,
          servingQty: sQty,
          overrides: {},
          calcOverride: null,
          adjustedQty: Math.ceil(autoTotal)
        };
      });

      const defaultBhoga = mKey === 'breakfast' ? st.breakfast.bhoga : (mKey === 'lunch' ? st.lunch.bhoga : (mKey === 'dinner' ? st.dinner.bhoga : (mKey === 'order' ? '11:00' : '06:00')));
      const defaultServing = mKey === 'breakfast' ? st.breakfast.serving : (mKey === 'lunch' ? st.lunch.serving : (mKey === 'dinner' ? st.dinner.serving : (mKey === 'order' ? '11:30' : '06:30')));
      const isFasting = calMeal ? Boolean(calMeal.fasting) : (mKey === 'breakfast' || mKey === 'lunch' || mKey === 'dinner' ? getDefaultFastingForDateMeal(dateStr, mKey) : false);

      mealsObj[mKey] = {
        enabled: mKey === 'breakfast' || mKey === 'lunch' || mKey === 'dinner' ? true : Boolean(calMeal?.enabled),
        fasting: isFasting,
        bhogaTime: calMeal?.bhogaTime || defaultBhoga,
        servingTime: calMeal?.servingTime || defaultServing,
        deptCols: defaultDepts,
        rows
      };
    });
    state.dailyPlans[dateStr] = { meals: mealsObj, userModified: false };
  } else {
    // Keep existing cached plan in sync if departments were removed
    const validDeptMap = new Map((state.departments || []).map(d => [d.id, d]));
    ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mKey => {
      const mp = state.dailyPlans[dateStr].meals?.[mKey];
      if (!mp) return;
      if (calDay && calDay[mKey] && (mKey === 'breakfast' || mKey === 'lunch' || mKey === 'dinner')) {
        mp.fasting = Boolean(calDay[mKey].fasting);
      }
      if (Array.isArray(mp.deptCols)) {
        mp.deptCols = mp.deptCols.filter(col => {
          if (!col) return false;
          if (col.deptId) return validDeptMap.has(col.deptId);
          if (col.customLabel === 'Temple' || col.customLabel === 'Abhay Hostel') return false;
          return true;
        });
      }
    });
  }
  return state.dailyPlans[dateStr];
}

function computeDeptDishQty(recipe, servingQty, headcount) {
  const s = Number(servingQty) || 0;
  const h = Number(headcount) || 0;
  if (recipe && recipe.yieldUnit === 'L') {
    return (s * h) / 1000;
  }
  return s * h;
}

function computeRowCalculatedTotal(mealPlan, row) {
  if (row.calcOverride !== null && row.calcOverride !== undefined && row.calcOverride !== '') {
    return Number(row.calcOverride) || 0;
  }
  const rec = getRecipeById(row.recipeId);
  let sum = 0;
  (mealPlan.deptCols || []).forEach(col => {
    const ov = row.overrides && row.overrides[col.colId];
    const val = (ov !== undefined && ov !== null && ov !== '')
      ? Number(ov)
      : computeDeptDishQty(rec, row.servingQty, col.count);
    sum += (Number(val) || 0);
  });
  return sum;
}

function onDailyDateChange(newDateStr) {
  if (!newDateStr) return;
  state.selectedDailyDate = newDateStr;
  const picker = document.getElementById('dailyDatePicker');
  if (picker && picker.value !== newDateStr) picker.value = newDateStr;
  ensureDailyPlanForDate(newDateStr, false);
  saveState();
  renderDailyKitchenTab();
}

function syncDailyFromCalendar(notify = false) {
  ensureDailyPlanForDate(state.selectedDailyDate, true);
  saveState();
  renderDailyKitchenTab();
  if (notify) showToast(`Synced ${state.selectedDailyDate} menu from Monthly Calendar!`);
}

function setDailyMealFilter(filterKey) {
  state.dailyMealFilter = filterKey;
  ['ALL', 'breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(k => {
    const btn = document.getElementById(`dailyMealFilter-${k}`);
    if (btn) {
      btn.classList.toggle('ring-2', k === filterKey);
      btn.classList.toggle('ring-offset-1', k === filterKey);
      btn.classList.toggle('ring-orange-500', k === filterKey);
    }
  });
  renderDailyKitchenTab();
}

// Track whether any Daily Kitchen changes have not yet been updated into History
let hasUnsavedDailyKitchenChanges = false;

function markDailyKitchenDirty(dateStr) {
  hasUnsavedDailyKitchenChanges = true;
  const d = dateStr || state.selectedDailyDate || getTomorrowDateISO();
  if (d && state.dailyPlans && state.dailyPlans[d]) {
    state.dailyPlans[d].userModified = true;
    state.dailyPlans[d].hasUnarchivedChanges = true;
  }
}

function hasAnyUnarchivedDailyKitchenChanges() {
  if (hasUnsavedDailyKitchenChanges) return true;
  if (state.dailyPlans && typeof state.dailyPlans === 'object') {
    return Object.values(state.dailyPlans).some(p => p && p.hasUnarchivedChanges === true);
  }
  return false;
}

window.addEventListener('beforeunload', function (e) {
  if (hasAnyUnarchivedDailyKitchenChanges()) {
    const msg = 'You have changes in the Daily Kitchen tab that are not updated into History yet. Are you sure you want to reload or close the browser?';
    e.preventDefault();
    e.returnValue = msg;
    return msg;
  }
});

function untickFastingInDaily(dateStr, mealKey) {
  if (state.dailyPlans[dateStr]?.meals?.[mealKey]) {
    state.dailyPlans[dateStr].meals[mealKey].fasting = false;
  }
  if (state.calendarDays[dateStr]?.[mealKey]) {
    state.calendarDays[dateStr][mealKey].fasting = false;
  }
  markDailyKitchenDirty(dateStr);
  saveState();
  renderDailyKitchenTab();
}

function enableExtraMealInDaily(mealKey) {
  const plan = ensureDailyPlanForDate(state.selectedDailyDate);
  plan.meals[mealKey].enabled = true;
  markDailyKitchenDirty(state.selectedDailyDate);
  saveState();
  renderDailyKitchenTab();
  showToast(`Enabled "${mealKey === 'order' ? 'Order' : 'Journey Prasad'}" meal table for ${state.selectedDailyDate}`);
}

function isDateAllowedForHistoryUpdate(dateStr) {
  if (!dateStr) return false;
  const todayIso = getTodayDateISO();
  const todayMs = new Date(todayIso + 'T00:00:00').getTime();
  const targetMs = new Date(dateStr + 'T00:00:00').getTime();
  const diffDaysBeforeToday = Math.round((todayMs - targetMs) / (1000 * 60 * 60 * 24));
  return diffDaysBeforeToday <= 7;
}

function renderDailyKitchenTab() {
  const container = document.getElementById('dailyPlanningTablesContainer');
  if (!container) return;

  const dateStr = state.selectedDailyDate || getTomorrowDateISO();
  const picker = document.getElementById('dailyDatePicker');
  if (picker && picker.value !== dateStr) picker.value = dateStr;

  const dateObj = new Date(dateStr + 'T00:00:00');
  const formattedDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const shortPrettyDate = dateObj.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

  const prettyLbl = document.getElementById('dailyDatePrettyLabel');
  if (prettyLbl) prettyLbl.textContent = shortPrettyDate;

  const histBtn = document.getElementById('updateHistoryBtn');
  if (histBtn) {
    const canUpdateHistory = isDateAllowedForHistoryUpdate(dateStr);
    histBtn.disabled = !canUpdateHistory;
    histBtn.classList.toggle('opacity-50', !canUpdateHistory);
    histBtn.classList.toggle('cursor-not-allowed', !canUpdateHistory);
    histBtn.classList.toggle('pointer-events-none', !canUpdateHistory);
    histBtn.title = canUpdateHistory
      ? "Record this day's cooking tables & frozen costs into the History and Claims tabs"
      : "Disabled: You can only update History for dates at most 7 days before today";
  }

  const printSub = document.getElementById('printA4DateSubtitle');
  if (printSub) {
    const vEv = getVaishnavaEvent(dateStr);
    printSub.textContent = `${formattedDate}${vEv ? ' • ' + vEv.events.join(', ') : ''}`;
  }



  const vBanner = document.getElementById('dailyVaishnavaBanner');
  if (vBanner) {
    const vEv = getVaishnavaEvent(dateStr);
    if (vEv && vEv.events && vEv.events.length > 0) {
      vBanner.className = 'glass-card rounded-2xl border border-orange-200/90 bg-gradient-to-r from-amber-50/90 via-orange-50/80 to-red-50/80 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs';
      vBanner.innerHTML = `
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center text-lg shadow-xs">🪷</span>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-orange-800">2026 Vaishnava Calendar Event</span>
              ${vEv.fastNote ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white">${escapeHtml(vEv.fastNote)}</span>` : ''}
            </div>
            <div class="text-sm font-extrabold text-slate-900 mt-0.5">${escapeHtml(vEv.events.join(' • '))}</div>
          </div>
        </div>
      `;
    } else {
      vBanner.className = 'hidden';
      vBanner.innerHTML = '';
    }
  }

  const plan = ensureDailyPlanForDate(dateStr, false);

  const mealMeta = [
    { key: 'breakfast', shortCode: 'BF', title: 'Breakfast (BF)', headerBg: 'from-amber-50/90 via-orange-50/50 to-amber-50/80', badgeBg: 'bg-amber-600' },
    { key: 'lunch',     shortCode: 'LUNCH', title: 'Lunch', headerBg: 'from-emerald-50/90 via-teal-50/50 to-emerald-50/80', badgeBg: 'bg-emerald-600' },
    { key: 'dinner',    shortCode: 'DINNER', title: 'Dinner', headerBg: 'from-purple-50/90 via-indigo-50/50 to-purple-50/80', badgeBg: 'bg-purple-600' },
    { key: 'order',     shortCode: 'ORDER', title: 'Order Meal (Special)', headerBg: 'from-blue-50/90 via-sky-50/50 to-blue-50/80', badgeBg: 'bg-blue-600' },
    { key: 'journey',   shortCode: 'JOURNEY', title: 'Journey Prasad', headerBg: 'from-rose-50/90 via-pink-50/50 to-rose-50/80', badgeBg: 'bg-rose-600' }
  ];

  let tablesHtml = '';

  mealMeta.forEach(meta => {
    const mPlan = plan.meals[meta.key];
    if (!mPlan || !mPlan.enabled) return;
    if (state.dailyMealFilter !== 'ALL' && state.dailyMealFilter !== meta.key) return;

    if (mPlan.fasting) {
      tablesHtml += `
        <div class="glass-card rounded-3xl border border-indigo-200/90 bg-indigo-50/55 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4 animate-row-in a4-avoid-break">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-2xl shadow-xs">🌙</div>
            <div>
              <div class="flex items-center gap-2">
                <span class="px-3 py-1 rounded-xl ${meta.badgeBg} text-white text-xs font-extrabold">${meta.title}</span>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-100 text-indigo-900 border border-indigo-300">Fasting Observed</span>
              </div>
              <h4 class="text-base font-extrabold text-indigo-950 mt-1">No Regular Cooking Table — ${meta.title} is Marked as Fasting</h4>
              <p class="text-xs text-indigo-800 mt-0.5">As marked in the Monthly Menu Calendar for ${escapeHtml(formattedDate)}, no regular meal table is generated for ${meta.title}.</p>
            </div>
          </div>
          <button onclick="untickFastingInDaily('${dateStr}', '${meta.key}')" class="px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold transition no-print cursor-pointer">
            Untick Fasting & Enable Table
          </button>
        </div>
      `;
      return;
    }

    const deptCols = mPlan.deptCols || [];
    const totalHeadcount = deptCols.reduce((acc, c) => acc + (Number(c.count) || 0), 0);

    // Soft Refined Department Column Headers (Row 1)
    const deptHeaderCells = deptCols.map((col, cIdx) => `
      <th class="bg-sky-50/60 text-slate-800 min-w-[165px] p-2.5">
        <div class="flex items-center justify-between gap-1.5 mb-1.5">
          <select onchange="onDailyDeptSelect('${dateStr}', '${meta.key}', ${cIdx}, this.value)" class="w-full px-2 py-1 text-xs font-bold bg-white border border-sky-200/90 rounded-lg text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-orange-400">
            <option value="">-- Select Dept --</option>
            ${state.departments.map(d => `
              <option value="${d.id}" ${d.id === col.deptId ? 'selected' : ''}>
                ${escapeHtml(d.name)} (${d.count})
              </option>
            `).join('')}
          </select>
          ${deptCols.length >= 1 ? `
            <button onclick="removeDailyDeptCol('${dateStr}', '${meta.key}', ${cIdx})" class="w-6 h-6 flex items-center justify-center text-xs font-bold text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition" title="Remove department column">✕</button>
          ` : ''}
        </div>
        <input type="text" value="${escapeHtml(col.customLabel || '')}" onchange="onDailyDeptLabelEdit('${dateStr}', '${meta.key}', ${cIdx}, this.value)" placeholder="Column label..." class="w-full px-2 py-1 text-center text-xs font-bold bg-white/80 border border-slate-200/80 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-400" title="Editable column header label (e.g., Temple+KH(10))" />
      </th>
    `).join('');

    // Soft Refined Department Headcount Cells (Row 2)
    const deptCountCells = deptCols.map((col, cIdx) => `
      <th class="bg-amber-50/50 text-center p-2">
        <div class="flex items-center justify-center gap-1">
          <input id="dailyDeptCountInput_${meta.key}_${cIdx}" type="number" step="1" min="0" value="${col.count}" oninput="onDailyDeptCountEdit('${dateStr}', '${meta.key}', ${cIdx}, this.value)" class="w-20 px-2.5 py-1 text-center text-sm font-extrabold bg-white border border-amber-300 rounded-xl text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-orange-400" title="Editable Department Headcount" />
        </div>
        <div class="text-[10px] font-semibold text-slate-400 mt-0.5">headcount</div>
      </th>
    `).join('');

    // Dish Rows
    const dishRowsHtml = (mPlan.rows || []).map((row, rIdx) => {
      const rec = getRecipeById(row.recipeId);
      const yieldUnit = rec ? rec.yieldUnit : 'L';
      const servingUnit = rec ? rec.servingUnit : 'ml';
      const calcTotal = computeRowCalculatedTotal(mPlan, row);
      const hasCalcOverride = row.calcOverride !== null && row.calcOverride !== undefined && row.calcOverride !== '';

      const deptCellsHtml = deptCols.map(col => {
        const ov = row.overrides && row.overrides[col.colId];
        const isOverridden = ov !== undefined && ov !== null && ov !== '';
        const autoVal = computeDeptDishQty(rec, row.servingQty, col.count);
        const displayVal = isOverridden ? ov : formatNum(autoVal, 2);

        return `
          <td id="dailyCellTd_${meta.key}_${rIdx}_${col.colId}" class="${isOverridden ? 'bg-orange-50/50' : ''} text-center p-2">
            <div class="flex items-center justify-center gap-1">
              <input id="dailyCellInput_${meta.key}_${rIdx}_${col.colId}" type="number" step="0.25" min="0" value="${displayVal}"
                oninput="onDailyCellOverride('${dateStr}', '${meta.key}', ${rIdx}, '${col.colId}', this.value)"
                class="w-20 px-2 py-1 text-center text-sm font-bold border ${isOverridden ? 'border-orange-400 bg-orange-50 text-orange-950' : 'border-slate-200/90 bg-white text-slate-800'} rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 transition"
                title="${isOverridden ? 'Manually overridden! Click ↺ to restore auto formula.' : `Auto: ${row.servingQty} ${servingUnit} × ${col.count} = ${formatNum(autoVal, 2)} ${yieldUnit}`}" />
              <span class="text-[11px] font-medium text-slate-400">${yieldUnit}</span>
              <button id="dailyCellReset_${meta.key}_${rIdx}_${col.colId}" onclick="clearDailyCellOverride('${dateStr}', '${meta.key}', ${rIdx}, '${col.colId}')" class="${isOverridden ? '' : 'hidden'} text-xs font-bold text-orange-600 hover:text-orange-800 px-1" title="Restore auto multiplication (${formatNum(autoVal, 2)} ${yieldUnit})">↺</button>
            </div>
          </td>
        `;
      }).join('');

      return `
        <tr class="animate-row-in">
          <!-- Col 1: Dish Selector (Editable) -->
          <td class="p-2">
            <div class="flex items-center gap-1.5">
              <select onchange="onDailyRowRecipeChange('${dateStr}', '${meta.key}', ${rIdx}, this.value)" class="flex-1 px-2.5 py-1.5 text-sm font-bold bg-white border border-slate-200/90 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400">
                ${state.recipes.map(r => `<option value="${r.id}" ${r.id === row.recipeId ? 'selected' : ''}>${escapeHtml(r.name)} (${r.yieldUnit})</option>`).join('')}
              </select>
              <button onclick="removeDailyDishRow('${dateStr}', '${meta.key}', ${rIdx})" class="w-6 h-6 flex items-center justify-center text-xs font-bold text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title="Remove dish from meal">✕</button>
            </div>
          </td>

          <!-- Col 2: Standard Serving Quantity (Editable) -->
          <td class="text-center p-2">
            <div class="flex items-center justify-center gap-1">
              <input id="dailyServingInput_${meta.key}_${rIdx}" type="number" step="1" min="0" value="${row.servingQty}"
                oninput="onDailyRowServingQtyChange('${dateStr}', '${meta.key}', ${rIdx}, this.value)"
                class="w-20 px-2 py-1 text-center text-sm font-bold bg-white border border-slate-200/90 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
                title="Editable Standard Serving Quantity per person (${servingUnit})" />
              <span class="text-xs font-medium text-slate-400">${servingUnit}</span>
            </div>
          </td>

          <!-- Dynamic Department Columns -->
          ${deptCellsHtml}

          <!-- Second-to-last Col: Total Qty -->
          <td class="bg-amber-50/45 text-center p-2">
            <div class="flex items-center justify-center gap-1">
              <input id="dailyCalcInput_${meta.key}_${rIdx}" type="number" step="0.25" min="0" value="${formatNum(calcTotal, 2)}"
                oninput="onDailyRowCalcOverride('${dateStr}', '${meta.key}', ${rIdx}, this.value)"
                class="w-20 px-2 py-1 text-center text-sm font-extrabold ${hasCalcOverride ? 'bg-orange-100 border-2 border-orange-500' : 'bg-white border border-amber-300'} rounded-xl text-amber-950 focus:outline-none focus:ring-2 focus:ring-orange-400"
                title="Total Qty across departments (Editable)" />
              <span class="text-xs font-bold text-amber-800">${yieldUnit}</span>
              <button id="dailyCalcReset_${meta.key}_${rIdx}" onclick="clearDailyRowCalcOverride('${dateStr}', '${meta.key}', ${rIdx})" class="${hasCalcOverride ? '' : 'hidden'} text-xs font-bold text-orange-700 px-1" title="Restore automatic sum">↺</button>
            </div>
          </td>

          <!-- Last Col: Cooked Qty -->
          <td class="bg-emerald-50/55 text-center p-2">
            <div class="flex items-center justify-center gap-1">
              <input id="dailyCookInput_${meta.key}_${rIdx}" type="number" step="0.5" min="0" value="${formatNum(row.adjustedQty, 2)}"
                oninput="onDailyRowAdjustedQtyChange('${dateStr}', '${meta.key}', ${rIdx}, this.value)"
                class="w-24 px-2.5 py-1 text-center text-sm font-extrabold bg-white border-2 border-emerald-400 rounded-xl text-emerald-950 shadow-2xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                title="Cooked Qty (Used to generate recipes)" />
              <span class="text-xs font-extrabold text-emerald-800">${yieldUnit}</span>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tablesHtml += `
      <div class="glass-card rounded-3xl border border-slate-200/85 shadow-xs overflow-hidden animate-row-in">
        <!-- Meal Top Bar: Beautified Time Pickers, Add Dept Column, Add Dish Row -->
        <div class="px-5 py-4 bg-gradient-to-r ${meta.headerBg} border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="px-3.5 py-1.5 rounded-xl ${meta.badgeBg} text-white text-xs sm:text-sm font-extrabold shadow-xs">
              ${meta.title}
            </span>

            <!-- Custom Time Picker Button for Bhoga Ready -->
            <button type="button" onclick="openDailyMealTimePicker(event, '${dateStr}', '${meta.key}', 'bhogaTime', '${mPlan.bhogaTime}', '${meta.title} — Bhoga Ready Time')" class="inline-flex items-center gap-2 bg-white/95 hover:bg-orange-50 px-3.5 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs transition cursor-pointer">
              <span class="text-xs font-semibold text-slate-500">🔔 Bhoga Ready:</span>
              <span class="text-xs font-extrabold text-slate-900">${formatTime12h(mPlan.bhogaTime)}</span>
              <span class="text-[10px] text-orange-600">▾</span>
            </button>

            <!-- Custom Time Picker Button for Serving Time -->
            <button type="button" onclick="openDailyMealTimePicker(event, '${dateStr}', '${meta.key}', 'servingTime', '${mPlan.servingTime}', '${meta.title} — Serving Time')" class="inline-flex items-center gap-2 bg-white/95 hover:bg-orange-50 px-3.5 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs transition cursor-pointer">
              <span class="text-xs font-semibold text-slate-500">🍛 Serving Time:</span>
              <span class="text-xs font-extrabold text-slate-900">${formatTime12h(mPlan.servingTime)}</span>
              <span class="text-[10px] text-orange-600">▾</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2 no-print">
            <button onclick="addDailyDeptCol('${dateStr}', '${meta.key}')" class="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-2xs hover-lift">
              + Add Dept Column
            </button>
            <button onclick="addDailyDishRow('${dateStr}', '${meta.key}')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-2xs hover-lift">
              + Add Dish Row
            </button>
          </div>
        </div>

        <!-- Beautified Curved Planning Table -->
        <div class="p-4 sm:p-5">
          <div class="modern-table-wrap">
            <div class="overflow-x-auto">
              <table class="sheet-table text-sm">
                <thead>
                  <tr class="bg-slate-50/90 text-slate-700">
                    <th class="text-left font-extrabold text-slate-800 min-w-[200px]">
                      <div class="text-[10px] font-bold uppercase tracking-wider text-orange-600">Meal Date</div>
                      <div class="text-sm font-extrabold text-slate-900 mt-0.5">${escapeHtml(formattedDate)}</div>
                    </th>
                    <th class="text-center font-bold text-xs uppercase tracking-wider text-slate-500 w-32">
                      Std Serving
                    </th>
                    ${deptHeaderCells}
                    <th class="bg-amber-50/70 text-center font-bold text-xs uppercase tracking-wider text-amber-900 w-36" title="Sum of all department quantities for each dish">
                      Total Qty
                    </th>
                    <th class="bg-emerald-50/75 text-center font-bold text-xs uppercase tracking-wider text-emerald-950 w-40" title="Manually rounded or adjusted final quantity to cook">
                      Cooked Qty
                    </th>
                  </tr>
                  <tr class="bg-slate-50/40">
                    <th class="text-left font-bold text-xs text-slate-500">
                      Dish / Recipe (${escapeHtml(meta.shortCode)})
                    </th>
                    <th class="text-center font-semibold text-slate-400 text-[11px]">
                      ml or pcs / person
                    </th>
                    ${deptCountCells}
                    <th id="dailyTotalHeadcount_${meta.key}" class="bg-amber-50/50 text-center font-extrabold text-amber-950 text-base">
                      ${totalHeadcount} <span class="text-[10px] font-semibold text-amber-700 block">total people</span>
                    </th>
                    <th class="bg-emerald-50/60 text-center font-bold text-emerald-800 text-xs">
                      Final Cook Yield
                    </th>
                  </tr>
                </thead>
                <tbody>
                  ${dishRowsHtml || `
                    <tr>
                      <td colspan="${deptCols.length + 4}" class="py-8 text-center text-slate-400">
                        No dishes in this meal yet. Click "+ Add Dish Row" to add a dish.
                      </td>
                    </tr>
                  `}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = tablesHtml;
  generateDailyRecipesSection(false);
}

function openDailyMealTimePicker(evt, dateStr, mealKey, field, curVal, label) {
  openCustomTimePicker(evt, curVal, label, (new24) => {
    onDailyMealTimeEdit(dateStr, mealKey, field, new24);
    renderDailyKitchenTab();
  });
}

// Daily Table Edit Handlers (persisted in local browser cache via saveState)
function onDailyMealTimeEdit(dateStr, mealKey, field, val) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  plan.meals[mealKey][field] = val;
  const calDay = getSavedCalendarDay(dateStr);
  if (calDay && calDay[mealKey]) calDay[mealKey][field] = val;
  saveState();
  generateDailyRecipesSection(false);
}

// Updates dependent cells in the active meal table in-place so typing multi-digit numbers NEVER loses focus!
function syncDailyMealTableDOMInPlace(dateStr, mealKey) {
  const plan = ensureDailyPlanForDate(dateStr);
  const mPlan = plan.meals && plan.meals[mealKey];
  if (!mPlan) return;

  const deptCols = mPlan.deptCols || [];
  const totalHeadcount = deptCols.reduce((acc, c) => acc + (Number(c.count) || 0), 0);
  const hcEl = document.getElementById(`dailyTotalHeadcount_${mealKey}`);
  if (hcEl) {
    hcEl.innerHTML = `${totalHeadcount} <span class="text-[10px] font-semibold text-amber-700 block">total people</span>`;
  }

  (mPlan.rows || []).forEach((row, rIdx) => {
    const rec = getRecipeById(row.recipeId);
    deptCols.forEach(col => {
      const ov = row.overrides && row.overrides[col.colId];
      const isOverridden = ov !== undefined && ov !== null && ov !== '';
      const autoVal = computeDeptDishQty(rec, row.servingQty, col.count);
      const displayVal = isOverridden ? ov : formatNum(autoVal, 2);

      const cellInp = document.getElementById(`dailyCellInput_${mealKey}_${rIdx}_${col.colId}`);
      if (cellInp) {
        if (document.activeElement !== cellInp) {
          cellInp.value = displayVal;
        }
        cellInp.className = `w-20 px-2 py-1 text-center text-sm font-bold border ${isOverridden ? 'border-orange-400 bg-orange-50 text-orange-950' : 'border-slate-200/90 bg-white text-slate-800'} rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 transition`;
      }
      const cellTd = document.getElementById(`dailyCellTd_${mealKey}_${rIdx}_${col.colId}`);
      if (cellTd) {
        cellTd.className = `${isOverridden ? 'bg-orange-50/50' : ''} text-center p-2`;
      }
      const cellReset = document.getElementById(`dailyCellReset_${mealKey}_${rIdx}_${col.colId}`);
      if (cellReset) {
        cellReset.classList.toggle('hidden', !isOverridden);
      }
    });

    const calcTotal = computeRowCalculatedTotal(mPlan, row);
    const hasCalcOverride = row.calcOverride !== null && row.calcOverride !== undefined && row.calcOverride !== '';
    const calcInp = document.getElementById(`dailyCalcInput_${mealKey}_${rIdx}`);
    if (calcInp) {
      if (document.activeElement !== calcInp) {
        calcInp.value = formatNum(calcTotal, 2);
      }
      calcInp.className = `w-20 px-2 py-1 text-center text-sm font-extrabold ${hasCalcOverride ? 'bg-orange-100 border-2 border-orange-500' : 'bg-white border border-amber-300'} rounded-xl text-amber-950 focus:outline-none focus:ring-2 focus:ring-orange-400`;
    }
    const calcReset = document.getElementById(`dailyCalcReset_${mealKey}_${rIdx}`);
    if (calcReset) {
      calcReset.classList.toggle('hidden', !hasCalcOverride);
    }

    const cookInp = document.getElementById(`dailyCookInput_${mealKey}_${rIdx}`);
    if (cookInp && document.activeElement !== cookInp) {
      cookInp.value = formatNum(row.adjustedQty, 2);
    }
  });

  saveState();
  generateDailyRecipesSection(false);
}

function onDailyDeptSelect(dateStr, mealKey, colIdx, newDeptId) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const col = plan.meals[mealKey].deptCols[colIdx];
  if (!col) return;
  col.deptId = newDeptId;
  const dept = getDepartmentById(newDeptId);
  if (dept) {
    col.customLabel = dept.name;
    col.count = dept.count;
  } else {
    col.customLabel = '';
    col.count = 0;
  }
  (plan.meals[mealKey].rows || []).forEach(r => {
    if (r.overrides) delete r.overrides[col.colId];
    r.calcOverride = null;
    r.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], r));
  });
  saveState();
  renderDailyKitchenTab();
}

function onDailyDeptLabelEdit(dateStr, mealKey, colIdx, newLabel) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const col = plan.meals[mealKey].deptCols[colIdx];
  if (!col) return;
  col.customLabel = newLabel;
  saveState();
  generateDailyRecipesSection(false);
}

function onDailyDeptCountEdit(dateStr, mealKey, colIdx, newCount) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const col = plan.meals[mealKey].deptCols[colIdx];
  if (!col) return;
  col.count = Math.max(0, parseFloat(newCount) || 0);
  (plan.meals[mealKey].rows || []).forEach(r => {
    if (r.overrides) delete r.overrides[col.colId];
    r.calcOverride = null;
    r.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], r));
  });
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function addDailyDeptCol(dateStr, mealKey) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const hasDepts = Array.isArray(state.departments) && state.departments.length > 0;
  const nextDept = hasDepts
    ? (state.departments[plan.meals[mealKey].deptCols.length % state.departments.length] || state.departments[0])
    : null;
  plan.meals[mealKey].deptCols.push({
    colId: 'col_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
    deptId: nextDept ? nextDept.id : '',
    customLabel: nextDept ? nextDept.name : '',
    count: nextDept ? nextDept.count : 0
  });
  (plan.meals[mealKey].rows || []).forEach(r => {
    r.calcOverride = null;
    r.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], r));
  });
  saveState();
  renderDailyKitchenTab();
}

function removeDailyDeptCol(dateStr, mealKey, colIdx) {
  const plan = ensureDailyPlanForDate(dateStr);
  const cols = plan.meals[mealKey]?.deptCols;
  if (!cols || !cols[colIdx]) return;
  const colObj = cols[colIdx];
  openUniversalDeleteConfirmModal({
    title: 'Confirm Department Column Removal',
    itemName: `"${colObj.customLabel || 'Department'}" from ${mealKey.toUpperCase()}`,
    description: 'Are you sure you want to remove this department column from this meal in Daily Kitchen?',
    confirmBtnText: 'Yes, Remove Column',
    onConfirm: () => {
      const curPlan = ensureDailyPlanForDate(dateStr);
      markDailyKitchenDirty(dateStr);
      const curCols = curPlan.meals[mealKey].deptCols;
      if (!curCols || curCols.length === 0) return;
      const removed = curCols.splice(colIdx, 1)[0];
      if (removed) {
        curPlan.meals[mealKey].rows.forEach(r => {
          if (r.overrides) delete r.overrides[removed.colId];
          r.calcOverride = null;
          r.adjustedQty = Math.ceil(computeRowCalculatedTotal(curPlan.meals[mealKey], r));
        });
      }
      saveState();
      renderDailyKitchenTab();
    }
  });
}

function addDailyDishRow(dateStr, mealKey) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const rec = state.recipes[0];
  if (!rec) return;
  const totalPeople = plan.meals[mealKey].deptCols.reduce((s, c) => s + (Number(c.count) || 0), 0);
  const autoQty = computeDeptDishQty(rec, rec.servingQty, totalPeople);
  plan.meals[mealKey].rows.push({
    recipeId: rec.id,
    servingQty: rec.servingQty,
    overrides: {},
    calcOverride: null,
    adjustedQty: Math.ceil(autoQty) || rec.stdYield
  });
  saveState();
  renderDailyKitchenTab();
}

function removeDailyDishRow(dateStr, mealKey, rowIdx) {
  const plan = ensureDailyPlanForDate(dateStr);
  const rowObj = plan.meals[mealKey]?.rows?.[rowIdx];
  const recObj = rowObj ? getRecipeById(rowObj.recipeId) : null;
  const dishName = recObj ? `"${recObj.name}"` : 'this dish row';
  openUniversalDeleteConfirmModal({
    title: 'Confirm Dish Removal from Daily Kitchen',
    itemName: `${dishName} (${mealKey.toUpperCase()})`,
    description: 'Are you sure you want to remove this dish row from this meal in Daily Kitchen?',
    confirmBtnText: 'Yes, Remove Dish',
    onConfirm: () => {
      const curPlan = ensureDailyPlanForDate(dateStr);
      markDailyKitchenDirty(dateStr);
      curPlan.meals[mealKey].rows.splice(rowIdx, 1);
      saveState();
      renderDailyKitchenTab();
    }
  });
}

function onDailyRowRecipeChange(dateStr, mealKey, rowIdx, newRecId) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  const rec = getRecipeById(newRecId);
  if (!row || !rec) return;
  row.recipeId = newRecId;
  row.servingQty = rec.servingQty;
  row.overrides = {};
  row.calcOverride = null;
  const calcTotal = computeRowCalculatedTotal(plan.meals[mealKey], row);
  row.adjustedQty = Math.ceil(calcTotal) || rec.stdYield;
  saveState();
  renderDailyKitchenTab();
}

function onDailyRowServingQtyChange(dateStr, mealKey, rowIdx, newVal) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row) return;
  row.servingQty = Math.max(0, parseFloat(newVal) || 0);
  row.overrides = {};
  row.calcOverride = null;
  row.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], row));
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function onDailyCellOverride(dateStr, mealKey, rowIdx, colId, newVal) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row) return;
  if (!row.overrides) row.overrides = {};
  row.overrides[colId] = Math.max(0, parseFloat(newVal) || 0);
  row.calcOverride = null;
  row.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], row));
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function clearDailyCellOverride(dateStr, mealKey, rowIdx, colId) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row || !row.overrides) return;
  delete row.overrides[colId];
  row.calcOverride = null;
  row.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], row));
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function onDailyRowCalcOverride(dateStr, mealKey, rowIdx, newVal) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row) return;
  row.calcOverride = Math.max(0, parseFloat(newVal) || 0);
  row.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], row));
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function clearDailyRowCalcOverride(dateStr, mealKey, rowIdx) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row) return;
  row.calcOverride = null;
  row.adjustedQty = Math.ceil(computeRowCalculatedTotal(plan.meals[mealKey], row));
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

function onDailyRowAdjustedQtyChange(dateStr, mealKey, rowIdx, newVal) {
  const plan = ensureDailyPlanForDate(dateStr);
  markDailyKitchenDirty(dateStr);
  const row = plan.meals[mealKey].rows[rowIdx];
  if (!row) return;
  row.adjustedQty = Math.max(0, parseFloat(newVal) || 0);
  syncDailyMealTableDOMInPlace(dateStr, mealKey);
}

// =========================================================================
// COLLAPSIBLE DAILY RECIPES & A4 PRINT VIEW (Closed by Default!)
// =========================================================================
function togglePrintCostVisibility(checked) {
  state.printShowCosts = checked;
  generateDailyRecipesSection(false);
}

function toggleDailyRecipeAccordion(accKey) {
  openDailyRecipeAccordions[accKey] = !openDailyRecipeAccordions[accKey];
  const bodyEl = document.getElementById('accBody-' + accKey);
  const iconEl = document.getElementById('accIcon-' + accKey);
  if (bodyEl) {
    bodyEl.classList.toggle('hidden', !openDailyRecipeAccordions[accKey]);
  }
  if (iconEl) {
    iconEl.style.transform = openDailyRecipeAccordions[accKey] ? 'rotate(180deg)' : 'rotate(0deg)';
  }
}

function setAllDailyRecipeAccordions(openState) {
  const allBodies = document.querySelectorAll('[data-acc-key]');
  allBodies.forEach(el => {
    const key = el.getAttribute('data-acc-key');
    openDailyRecipeAccordions[key] = openState;
    el.classList.toggle('hidden', !openState);
    const iconEl = document.getElementById('accIcon-' + key);
    if (iconEl) {
      iconEl.style.transform = openState ? 'rotate(180deg)' : 'rotate(0deg)';
    }
  });
}

function generateDailyRecipesSection(scrollToView = false) {
  const wrapper = document.getElementById('dailyGeneratedRecipesWrapper');
  if (!wrapper) return;

  const dateStr = state.selectedDailyDate || getTomorrowDateISO();
  const plan = ensureDailyPlanForDate(dateStr, false);
  const dateObj = new Date(dateStr + 'T00:00:00');
  const formattedDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const mealOrder = [
    { key: 'breakfast', label: 'Breakfast (BF)', pillCls: 'bg-amber-100 text-amber-900 border-amber-200' },
    { key: 'lunch',     label: 'Lunch',          pillCls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
    { key: 'dinner',    label: 'Dinner',         pillCls: 'bg-purple-100 text-purple-900 border-purple-200' },
    { key: 'order',     label: 'Order (Special)',pillCls: 'bg-blue-100 text-blue-900 border-blue-200' },
    { key: 'journey',   label: 'Journey Prasad', pillCls: 'bg-rose-100 text-rose-900 border-rose-200' }
  ];

  let generatedCardsHtml = '';
  let dailyTotalCalcCost = 0;
  let dailyTotalAdjCost = 0;
  let totalRecipesCount = 0;
  const consolidatedIngredients = {};

  mealOrder.forEach(mInfo => {
    const mPlan = plan.meals[mInfo.key];
    if (!mPlan || !mPlan.enabled || mPlan.fasting) return;
    if (state.dailyMealFilter !== 'ALL' && state.dailyMealFilter !== mInfo.key) return;

    (mPlan.rows || []).forEach((row, rIdx) => {
      const cookQty = Number(row.adjustedQty) || 0;
      if (cookQty <= 0) return;
      const recipe = getRecipeById(row.recipeId);
      if (!recipe) return;

      totalRecipesCount++;
      const accKey = `${dateStr}_${mInfo.key}_${rIdx}_${recipe.id}`;
      const isOpen = Boolean(openDailyRecipeAccordions[accKey]); // Closed by default!

      const stdYield = Number(recipe.stdYield) || 1;
      const scaleRatio = cookQty / stdYield;
      const calcQty = computeRowCalculatedTotal(mPlan, row);

      const deptBreakdown = (mPlan.deptCols || []).map(col => {
        const ov = row.overrides && row.overrides[col.colId];
        const val = (ov !== undefined && ov !== null && ov !== '')
          ? Number(ov)
          : computeDeptDishQty(recipe, row.servingQty, col.count);
        return `${escapeHtml(col.customLabel || 'Dept')} (${col.count}): <strong>${formatNum(val, 2)} ${recipe.yieldUnit}</strong>`;
      }).join(' • ');

      let recipeCalcCost = 0;
      let rowsHtml = '';

      recipe.steps.forEach(step => {
        const items = step.items || [];
        const span = Math.max(items.length, 1);
        items.forEach((it, idx) => {
          const ing = getIngredientById(it.ingId);
          const stdIngQty = Number(it.stdQty) || 0;
          const reqIngQty = stdIngQty * scaleRatio;
          const rowCost = calculateIngredientCost(reqIngQty, it.unit, ing);
          recipeCalcCost += rowCost;

          if (ing) {
            if (!consolidatedIngredients[ing.id]) {
              consolidatedIngredients[ing.id] = { ing, qtyInPurchaseUnit: 0, cost: 0 };
            }
            const factor = getUnitConversionFactor(it.unit, ing.unit);
            consolidatedIngredients[ing.id].qtyInPurchaseUnit += reqIngQty * factor;
            consolidatedIngredients[ing.id].cost += rowCost;
          }

          const uDisp = it.unit === 'g' ? 'gm' : it.unit;

          rowsHtml += `
            <tr>
              <td class="font-semibold text-slate-800">${escapeHtml(getRecipeItemDisplayName(it, ing))}</td>
              <td class="text-right text-slate-500 whitespace-nowrap">${formatNum(stdIngQty, 3)} ${uDisp}</td>
              <td class="text-right font-extrabold text-orange-900 bg-amber-50/55 whitespace-nowrap">${formatNum(reqIngQty, 3)} ${uDisp}</td>
              ${idx === 0 ? `<td rowspan="${span}" class="align-middle text-center hindi-text text-xs sm:text-sm text-slate-700 bg-slate-50/40 px-3 py-2">${escapeHtml(step.process || '—')}</td>` : ''}
              ${state.printShowCosts ? `
                <td class="text-right text-xs text-slate-500 whitespace-nowrap">${ing ? `₹${formatNum(ing.price)}/${ing.unit}` : '—'}</td>
                <td class="text-right font-bold text-slate-900 whitespace-nowrap">₹${formatNum(rowCost, 2)}</td>
              ` : ''}
            </tr>
          `;
        });
      });

      const recipeAdjCost = recipeCalcCost * (Number(state.multiplier) || 1);
      dailyTotalCalcCost += recipeCalcCost;
      dailyTotalAdjCost += recipeAdjCost;

      generatedCardsHtml += `
        <div class="bg-white/95 rounded-2xl border border-slate-200/90 shadow-xs hover:border-orange-300/90 transition-all a4-avoid-break overflow-hidden">
          <!-- Clickable Accordion Header (Closed by default, click to toggle open/close) -->
          <button type="button" onclick="toggleDailyRecipeAccordion('${accKey}')" class="w-full text-left px-5 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-orange-50/35 transition cursor-pointer">
            <div class="flex flex-wrap items-center gap-3">
              <span class="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/70 flex items-center justify-center font-extrabold text-sm">
                🍲
              </span>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h4 class="text-base sm:text-lg font-extrabold text-slate-900">${escapeHtml(recipe.name)}</h4>
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${mInfo.pillCls}">
                    ${escapeHtml(mInfo.label)}
                  </span>
                </div>
                <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>🔔 Bhoga: <strong class="text-slate-700">${formatTime12h(mPlan.bhogaTime)}</strong></span>
                  <span>•</span>
                  <span>🍛 Serving: <strong class="text-slate-700">${formatTime12h(mPlan.servingTime)}</strong></span>
                  <span>•</span>
                  <span>Std: ${formatNum(stdYield)} ${escapeHtml(recipe.yieldUnit)}</span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <div class="text-right bg-emerald-50/90 border border-emerald-200 px-3.5 py-1.5 rounded-xl">
                <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Final Cook Yield</div>
                <div class="text-base font-extrabold text-emerald-950">${formatNum(cookQty, 2)} ${escapeHtml(recipe.yieldUnit)}</div>
              </div>
              ${state.printShowCosts ? `
                <div class="hidden sm:block text-right bg-orange-50/80 border border-orange-200/80 px-3.5 py-1.5 rounded-xl">
                  <div class="text-[10px] font-bold uppercase tracking-wider text-orange-700">Adjusted Cost</div>
                  <div class="text-base font-extrabold text-orange-600">${formatCurrency(recipeAdjCost)}</div>
                </div>
              ` : ''}
              <span id="accIcon-${accKey}" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold transition-transform duration-300 no-print" style="transform: ${isOpen ? 'rotate(180deg)' : 'rotate(0deg)'};">
                ▼
              </span>
            </div>
          </button>

          <!-- Collapsible Recipe Body (Hidden by default on screen, automatically expanded when printing A4!) -->
          <div id="accBody-${accKey}" data-acc-key="${accKey}" class="${isOpen ? '' : 'hidden'} print-force-open px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 animate-row-in">
            <!-- Dept Distribution Strip -->
            <div class="text-xs bg-slate-50/90 border border-slate-200/80 rounded-xl px-3.5 py-2 text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>Department Breakdown (Std Serving: ${formatNum(row.servingQty)} ${recipe.servingUnit}/person):</strong>
                ${deptBreakdown}
              </div>
              <div class="text-slate-500">
                Calculated Need: <strong>${formatNum(calcQty, 2)} ${escapeHtml(recipe.yieldUnit)}</strong>
              </div>
            </div>

            <!-- Scaled Recipe Table -->
            <div class="modern-table-wrap">
              <div class="overflow-x-auto">
                <table class="sheet-table text-xs sm:text-sm">
                  <thead>
                    <tr class="bg-gradient-to-r from-slate-50 via-orange-50/40 to-amber-50/40 text-slate-700">
                      <th class="text-left font-bold text-xs uppercase tracking-wider w-44">Ingredient</th>
                      <th class="text-right font-bold text-xs uppercase tracking-wider w-28">Std (${formatNum(stdYield)} ${recipe.yieldUnit})</th>
                      <th class="text-right font-bold text-xs uppercase tracking-wider w-32 bg-amber-50/80 text-orange-900">Cook Now (${formatNum(cookQty, 2)} ${recipe.yieldUnit})</th>
                      <th class="text-center font-bold text-xs uppercase tracking-wider">Cooking Process</th>
                      ${state.printShowCosts ? `
                        <th class="text-right font-bold text-xs uppercase tracking-wider w-24">Rate</th>
                        <th class="text-right font-bold text-xs uppercase tracking-wider w-28 bg-orange-50/40">Amount (₹)</th>
                      ` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                  </tbody>
                  ${state.printShowCosts ? `
                    <tfoot>
                      <tr class="bg-slate-50/90 font-bold">
                        <td colspan="4" class="text-right text-slate-600">1) Calculated Ingredient Cost:</td>
                        <td colspan="2" class="text-right text-sm font-extrabold text-slate-900">${formatCurrency(recipeCalcCost)}</td>
                      </tr>
                      <tr class="bg-orange-50/60 font-bold">
                        <td colspan="4" class="text-right text-orange-900">2) Adjusted Cost (${Number(state.multiplier).toFixed(2)}x Multiplier):</td>
                        <td colspan="2" class="text-right text-base font-extrabold text-orange-600">${formatCurrency(recipeAdjCost)}</td>
                      </tr>
                    </tfoot>
                  ` : ''}
                </table>
              </div>
            </div>
          </div>
        </div>
      `;
    });
  });

  const consolidatedList = Object.values(consolidatedIngredients);

  wrapper.innerHTML = `
    <div class="glass-card rounded-3xl border border-slate-200/85 shadow-xs p-5 space-y-5">
      <!-- Print Header Controls (No-Print) -->
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 no-print">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">
            Generated Daily Recipes & A4 Print Preview (${totalRecipesCount} Dishes)
          </h3>
          <p class="text-xs text-slate-500">
            Click any dish below to open or close its full recipe sheet. All dishes automatically expand when printing in A4.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="setAllDailyRecipeAccordions(true)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">
            ▼ Expand All
          </button>
          <button type="button" onclick="setAllDailyRecipeAccordions(false)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">
            ▲ Collapse All
          </button>
          <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-xl cursor-pointer">
            <input type="checkbox" ${state.printShowCosts ? 'checked' : ''} onchange="togglePrintCostVisibility(this.checked)" class="rounded text-orange-600" />
            <span>Show Costs</span>
          </label>
          <button onclick="triggerA4Print()" class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shadow-sm hover-lift flex items-center gap-1.5">
            <span>🖨️</span> <span>Print A4 Sheets</span>
          </button>
        </div>
      </div>

      <!-- Daily Cost & Consolidated Store Requisition Summary -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 a4-avoid-break">
        <div class="lg:col-span-4 bg-gradient-to-br from-orange-50/90 to-amber-50/90 border border-orange-200/80 rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-orange-800">Daily Cost Summary</div>
            <div class="text-sm font-bold text-slate-800 mt-0.5">${escapeHtml(formattedDate)}</div>
          </div>
          <div class="my-4 space-y-2">
            <div class="flex items-center justify-between text-sm">
              <span class="text-slate-600 font-medium">1) Calculated Cost:</span>
              <span class="font-extrabold text-slate-900 text-base">${formatCurrency(dailyTotalCalcCost)}</span>
            </div>
            <div class="flex items-center justify-between text-sm pt-2 border-t border-orange-200/80">
              <span class="text-orange-900 font-bold">2) Adjusted Cost (${Number(state.multiplier).toFixed(2)}x):</span>
              <span class="font-extrabold text-orange-600 text-xl">${formatCurrency(dailyTotalAdjCost)}</span>
            </div>
          </div>
          <div class="text-[11px] text-slate-500">
            Includes ${totalRecipesCount} scaled dishes across active meals.
          </div>
        </div>

        <div class="lg:col-span-8 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
          <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            Consolidated Raw Ingredients Required for the Day (Store Issue Summary)
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
            ${consolidatedList.map(item => `
              <div class="bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 text-xs flex items-center justify-between gap-1 shadow-2xs">
                <span class="font-semibold text-slate-700 truncate">${escapeHtml(item.ing.name)}</span>
                <span class="font-extrabold text-orange-700 whitespace-nowrap">${formatNum(item.qtyInPurchaseUnit, 2)} ${item.ing.unit}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Individual Collapsible A4 Recipe Accordion Cards -->
      <div class="space-y-3">
        ${generatedCardsHtml || `<div class="py-8 text-center text-slate-400">No dishes with Adjusted Quantity > 0 found.</div>`}
      </div>
    </div>
  `;

  if (scrollToView) {
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Generated ${totalRecipesCount} collapsible recipes for ${formattedDate}!`);
  }
}

function triggerA4Print() {
  generateDailyRecipesSection(false);
  window.print();
}

