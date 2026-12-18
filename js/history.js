// =========================================================================
// TAB 5: IMMUTABLE HISTORY ARCHIVE & SNAPSHOT ENGINE
// (Guarantees that future changes to ingredient prices, recipes, or
//  multipliers NEVER alter past History, Claims, or Revenue records!)
// =========================================================================
let openHistoryRecipeAccordions = {};

function computeCurrentRecipeSnapshot(recipe, kitchenMultiplier) {
  if (!recipe) return null;
  const stdYield = Number(recipe.stdYield) || 1;
  let stdCalcCost = 0;
  (recipe.steps || []).forEach(step => {
    (step.items || []).forEach(it => {
      const ing = getIngredientById(it.ingId);
      const stdQty = Number(it.stdQty) || 0;
      stdCalcCost += calculateIngredientCost(stdQty, it.unit, ing);
    });
  });
  const mult = Number(kitchenMultiplier) || 1;
  const stdAdjCost = stdCalcCost * mult;
  return {
    id: recipe.id,
    name: recipe.name,
    stdYield: stdYield,
    yieldUnit: recipe.yieldUnit || 'L',
    servingQty: Number(recipe.servingQty) || 1,
    servingUnit: recipe.servingUnit || 'ml',
    stdCalcCost: stdCalcCost,
    stdAdjCost: stdAdjCost,
    calcCostPerYieldUnit: stdCalcCost / stdYield,
    adjCostPerYieldUnit: stdAdjCost / stdYield
  };
}

function buildHistoryRecordForDate(dateStr, planObj, statusOverridesForClaims = {}) {
  const kitchenMult = Number(state.multiplier) || 1.2;
  const mealsClone = JSON.parse(JSON.stringify(planObj.meals || {}));
  const mealKeys = ['breakfast', 'lunch', 'dinner', 'order', 'journey'];

  // Only snapshot the specific departments and recipes actually used on this date!
  const usedDeptIds = new Set();
  const usedRecipeIds = new Set();
  mealKeys.forEach(mKey => {
    const mPlan = mealsClone[mKey];
    if (!mPlan || !mPlan.enabled || mPlan.fasting) return;
    (mPlan.deptCols || []).forEach(col => { if (col && col.deptId) usedDeptIds.add(col.deptId); });
    (mPlan.rows || []).forEach(row => { if (row && row.recipeId) usedRecipeIds.add(row.recipeId); });
  });

  const deptSnapshots = {};
  state.departments.forEach(d => {
    if (usedDeptIds.has(d.id)) {
      deptSnapshots[d.id] = {
        id: d.id,
        name: d.name,
        count: Number(d.count) || 0,
        chargeable: Boolean(d.chargeable),
        profitMultiplier: d.chargeable ? (Number(d.profitMultiplier) || 1.2) : 1.0,
        icon: d.icon || '🏛️'
      };
    }
  });

  const recipeSnapshots = {};
  state.recipes.forEach(r => {
    if (usedRecipeIds.has(r.id)) {
      recipeSnapshots[r.id] = computeCurrentRecipeSnapshot(r, kitchenMult);
    }
  });

  let totalDishesCooked = 0;
  let totalCalcCost = 0;
  let totalAdjCost = 0;

  // Also aggregate chargeable department allocations across the day's meals for Claims
  const chargeableDeptAgg = {}; // deptId -> { deptSnap, dishesMap: { recId -> { name, unit, qty, adjCost } }, totalAdjCost }

  mealKeys.forEach(mKey => {
    const mPlan = mealsClone[mKey];
    if (!mPlan || !mPlan.enabled || mPlan.fasting) return;

    const deptCols = mPlan.deptCols || [];
    (mPlan.rows || []).forEach(row => {
      const recSnap = recipeSnapshots[row.recipeId];
      if (!recSnap) return;

      // Compute exact quantity supplied to each department column and freeze it
      row.frozenDeptQtys = {};
      let rowSum = 0;
      deptCols.forEach(col => {
        const ov = row.overrides && row.overrides[col.colId];
        const val = (ov !== undefined && ov !== null && ov !== '')
          ? Number(ov)
          : computeDeptDishQty(recSnap, row.servingQty, col.count);
        const cleanVal = Number(val) || 0;
        row.frozenDeptQtys[col.colId] = cleanVal;
        rowSum += cleanVal;
      });

      row.frozenCalcTotal = (row.calcOverride !== null && row.calcOverride !== undefined && row.calcOverride !== '')
        ? (Number(row.calcOverride) || 0)
        : rowSum;

      const cookQty = Number(row.adjustedQty) || 0;
      row.frozenCookQty = cookQty;

      // Charge each chargeable department strictly according to the exact quantity supplied to that particular department
      deptCols.forEach(col => {
        const suppliedQty = Number(row.frozenDeptQtys[col.colId]) || 0;
        const dSnap = deptSnapshots[col.deptId];
        if (dSnap && dSnap.chargeable && suppliedQty > 0) {
          if (!chargeableDeptAgg[dSnap.id]) {
            chargeableDeptAgg[dSnap.id] = {
              deptSnap: dSnap,
              dishesMap: {},
              totalAdjCost: 0
            };
          }
          const agg = chargeableDeptAgg[dSnap.id];
          if (!agg.dishesMap[recSnap.id]) {
            agg.dishesMap[recSnap.id] = {
              recipeId: recSnap.id,
              name: recSnap.name,
              yieldUnit: recSnap.yieldUnit,
              totalQty: 0,
              adjCostPerUnit: recSnap.adjCostPerYieldUnit,
              totalAdjCost: 0
            };
          }
          const dishEntry = agg.dishesMap[recSnap.id];
          dishEntry.totalQty += suppliedQty;
          const dishAdjCost = suppliedQty * recSnap.adjCostPerYieldUnit;
          dishEntry.totalAdjCost += dishAdjCost;
          agg.totalAdjCost += dishAdjCost;
        }
      });

      if (cookQty > 0) {
        totalDishesCooked++;
        const rowCalcCost = cookQty * recSnap.calcCostPerYieldUnit;
        const rowAdjCost = cookQty * recSnap.adjCostPerYieldUnit;
        row.frozenRowCalcCost = rowCalcCost;
        row.frozenRowAdjCost = rowAdjCost;
        totalCalcCost += rowCalcCost;
        totalAdjCost += rowAdjCost;
      } else {
        row.frozenRowCalcCost = 0;
        row.frozenRowAdjCost = 0;
      }
    });
  });

  // Update frozen claims for this dateStr
  if (!state.accounts) state.accounts = { expenses: [], claims: {}, manualRevenue: [] };
  if (!state.accounts.claims) state.accounts.claims = {};

  // Remove any old claims for this dateStr Whose department is no longer served on this date
  Object.keys(state.accounts.claims).forEach(claimKey => {
    const c = state.accounts.claims[claimKey];
    if (c && c.date === dateStr && !chargeableDeptAgg[c.deptId]) {
      delete state.accounts.claims[claimKey];
    }
  });

  Object.keys(chargeableDeptAgg).forEach(deptId => {
    const agg = chargeableDeptAgg[deptId];
    const dSnap = agg.deptSnap;
    const claimId = `${dateStr}__${deptId}`;
    const existingClaim = state.accounts.claims[claimId];
    const presetOverride = statusOverridesForClaims[claimId] || null;

    const dishItems = Object.values(agg.dishesMap);
    const menuSummaryText = dishItems
      .map(di => `${di.name} (${formatNum(di.totalQty, 2)} ${di.yieldUnit})`)
      .join(', ');

    const calcChargeableCost = agg.totalAdjCost * dSnap.profitMultiplier;
    const roundedFinalCost = Math.round(calcChargeableCost);

    // Preserve user's manual finalChargeableCost/status/paidAmount if they already customized it,
    // unless calculated cost changed or presetOverride is supplied
    let finalCost = roundedFinalCost;
    let status = 'pending';
    let paidAmount = 0;

    if (presetOverride) {
      finalCost = presetOverride.finalChargeableCost ?? roundedFinalCost;
      status = presetOverride.status || 'pending';
      paidAmount = presetOverride.paidAmount ?? 0;
    } else if (existingClaim) {
      status = existingClaim.status || 'pending';
      paidAmount = Number(existingClaim.paidAmount) || 0;
      // Always update finalChargeableCost to the newly calculated History cost whenever History is updated!
      finalCost = roundedFinalCost;
      if (status === 'paid') {
        paidAmount = finalCost;
      } else if (status === 'partial' && paidAmount > finalCost) {
        paidAmount = finalCost;
      }
    }

    state.accounts.claims[claimId] = {
      id: claimId,
      date: dateStr,
      deptId: dSnap.id,
      deptName: dSnap.name,
      deptIcon: dSnap.icon || '🏢',
      kitchenMultiplierSnapshot: kitchenMult,
      profitMultiplierSnapshot: dSnap.profitMultiplier,
      dishes: dishItems,
      menuText: menuSummaryText,
      adjustedCostBase: agg.totalAdjCost,
      calculatedChargeableCost: calcChargeableCost,
      finalChargeableCost: finalCost,
      finalCostManuallyEdited: false,
      supplyQtyFixedVersion: 2,
      status: status, // 'pending' | 'partial' | 'paid'
      paidAmount: paidAmount,
      updatedAt: new Date().toISOString()
    };
  });

  return {
    date: dateStr,
    updatedAt: new Date().toISOString(),
    kitchenMultiplierSnapshot: kitchenMult,
    deptSnapshots: deptSnapshots,
    recipeSnapshots: recipeSnapshots,
    mealsSnapshot: mealsClone,
    totalDishesCooked: totalDishesCooked,
    totalCalcCost: totalCalcCost,
    totalAdjCost: totalAdjCost
  };
}

function ensureInitialHistorySnapshots() {
  // No hardcoded history records — History is populated strictly from Supabase or when "Update History" is clicked!
  if (!state.history || typeof state.history !== 'object') {
    state.history = {};
  }
}

let updateHistoryAnimTimer1 = null;
let updateHistoryAnimTimer2 = null;

function updateDailyHistory() {
  const dateStrCheck = state.selectedDailyDate || getTomorrowDateISO();
  if (!isDateAllowedForHistoryUpdate(dateStrCheck)) {
    showToast('Update History is disabled for dates more than 7 days before today.');
    return;
  }
  const slot = document.getElementById('updateHistoryStatusSlot');
  if (slot) {
    if (updateHistoryAnimTimer1) clearTimeout(updateHistoryAnimTimer1);
    if (updateHistoryAnimTimer2) clearTimeout(updateHistoryAnimTimer2);
    slot.classList.remove('opacity-0');
    slot.classList.add('opacity-100');
    slot.innerHTML = `<svg class="w-4 h-4 animate-spin text-white" viewBox="0 0 24 24" fill="none"><circle class="opacity-30" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle><path class="opacity-95" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"></path></svg>`;
  }

  const dateStr = state.selectedDailyDate || getTomorrowDateISO();
  const plan = ensureDailyPlanForDate(dateStr, false);
  plan.hasUnarchivedChanges = false;
  hasUnsavedDailyKitchenChanges = Object.values(state.dailyPlans || {}).some(p => p && p.hasUnarchivedChanges === true);
  const record = pruneHistoryRecord(buildHistoryRecordForDate(dateStr, plan));
  if (!state.history) state.history = {};
  state.history[dateStr] = record;
  state.selectedHistoryDate = dateStr;
  saveState();
  renderHistoryTab();
  renderAccountsTab();
  showToast(`Updated History & Accounts for ${dateStr}!`);

  if (state.googleSheetConfig && state.googleSheetConfig.webhookUrl && state.googleSheetConfig.autoOnHistoryUpdate !== false) {
    backupToGoogleSheetNow(false, `Update History (${dateStr})`);
  }

  updateHistoryAnimTimer1 = setTimeout(() => {
    const activeSlot = document.getElementById('updateHistoryStatusSlot');
    if (activeSlot) {
      activeSlot.innerHTML = `<span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-white text-emerald-700 text-[11px] font-extrabold shadow-2xs">✓</span>`;
    }
    updateHistoryAnimTimer2 = setTimeout(() => {
      const s2 = document.getElementById('updateHistoryStatusSlot');
      if (s2) {
        s2.classList.remove('opacity-100');
        s2.classList.add('opacity-0');
      }
    }, 2000);
  }, 450);
}

function onHistoryDateSelect(dateStr) {
  if (!dateStr) return;
  state.selectedHistoryDate = dateStr;
  saveState();
  renderHistoryTab();
}

function openHistoryDateInDailyKitchen() {
  if (isCurrentUserManager()) {
    showToast('Manager role does not have access to Daily Kitchen', 'error');
    return;
  }
  const dateStr = state.selectedHistoryDate || getTomorrowDateISO();
  state.selectedDailyDate = dateStr;
  const picker = document.getElementById('dailyDatePicker');
  if (picker) picker.value = dateStr;
  switchTab('daily');
}

function toggleHistoryRecipeAccordion(accKey) {
  openHistoryRecipeAccordions[accKey] = !openHistoryRecipeAccordions[accKey];
  const bodyEl = document.getElementById('histAccBody-' + accKey);
  const iconEl = document.getElementById('histAccIcon-' + accKey);
  if (bodyEl) bodyEl.classList.toggle('hidden', !openHistoryRecipeAccordions[accKey]);
  if (iconEl) iconEl.style.transform = openHistoryRecipeAccordions[accKey] ? 'rotate(180deg)' : 'rotate(0deg)';
}

function renderHistoryTab() {
  const kpiEl = document.getElementById('historyKpiStrip');
  const contentEl = document.getElementById('historyContentContainer');
  if (!contentEl) return;

  const dates = Object.keys(state.history || {}).sort().reverse();
  if (!state.selectedHistoryDate) {
    state.selectedHistoryDate = dates.length > 0 ? dates[0] : getTodayDateISO();
  }
  const activeDate = state.selectedHistoryDate;
  const dateObj = new Date(activeDate + 'T00:00:00');
  const formattedDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const shortPrettyDate = dateObj.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

  const prettyLbl = document.getElementById('historyDatePrettyLabel');
  if (prettyLbl) prettyLbl.textContent = shortPrettyDate;
  const hiddenPicker = document.getElementById('historyDatePicker');
  if (hiddenPicker) hiddenPicker.value = activeDate;

  const record = state.history ? state.history[activeDate] : null;
  if (!record) {
    if (kpiEl) kpiEl.innerHTML = '';
    contentEl.innerHTML = `
      <div class="glass-card rounded-3xl border border-slate-200 p-10 text-center space-y-3">
        <div class="text-4xl">📜</div>
        <h3 class="text-base font-extrabold text-slate-900">History is not generated for this date yet</h3>
        <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
          No cooking history has been generated for <strong>${escapeHtml(formattedDate)}</strong> (${escapeHtml(activeDate)}). ${isCurrentUserManager() ? 'Once an Admin or Super Admin updates the cooking history for this date, it will appear here.' : 'Go to the <strong>Daily Kitchen</strong> tab, review your department quantities and cooked yields, and click <strong>"💾 Update History"</strong> to archive this day\'s cooking.'}
        </p>
        ${isCurrentUserManager() ? '' : `
        <div class="pt-2">
          <button onclick="openHistoryDateInDailyKitchen()" class="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs transition cursor-pointer">
            Open ${escapeHtml(shortPrettyDate)} in Daily Kitchen →
          </button>
        </div>
        `}
      </div>
    `;
    return;
  }

  const mealFilter = document.getElementById('historyMealFilter')?.value || 'ALL';
  const updatedTimeStr = record.updatedAt ? new Date(record.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Archived';
  const vEvent = getVaishnavaEvent(activeDate);

  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div class="text-[11px] font-bold uppercase text-slate-400">Archived Date</div>
        <div class="text-sm font-extrabold text-slate-900 mt-1">${escapeHtml(formattedDate)}</div>
        <div class="text-[11px] text-emerald-700 font-semibold mt-0.5">Saved: ${escapeHtml(updatedTimeStr)}</div>
      </div>
      <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div class="text-[11px] font-bold uppercase text-slate-400">Vaishnava Calendar</div>
        <div class="text-xs font-extrabold text-orange-900 mt-1 line-clamp-2">${vEvent ? escapeHtml(vEvent.events.join(' • ')) : 'Regular Temple Service Day'}</div>
      </div>
      <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div class="text-[11px] font-bold uppercase text-slate-400">Dishes Cooked</div>
        <div class="text-2xl font-extrabold text-slate-900 mt-0.5">${record.totalDishesCooked || 0} <span class="text-xs font-semibold text-slate-500">preparations</span></div>
      </div>
      <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div class="text-[11px] font-bold uppercase text-slate-400">Frozen Calculated Cost</div>
        <div class="text-xl font-extrabold text-slate-900 mt-0.5">${formatCurrency(record.totalCalcCost || 0)}</div>
        <div class="text-[10px] text-slate-500">Locked ingredient rates</div>
      </div>
      <div class="glass-card p-4 rounded-2xl border border-orange-200/90 bg-orange-50/50 shadow-2xs">
        <div class="text-[11px] font-bold uppercase text-orange-800">Frozen Adjusted Cost (${Number(record.kitchenMultiplierSnapshot || 1.2).toFixed(2)}x)</div>
        <div class="text-xl font-extrabold text-orange-600 mt-0.5">${formatCurrency(record.totalAdjCost || 0)}</div>
        <div class="text-[10px] text-orange-800">Immune to future price edits</div>
      </div>
    `;
  }

  const mealMeta = [
    { key: 'breakfast', shortCode: 'BF', title: 'Breakfast (BF)', headerBg: 'from-amber-50/90 via-orange-50/50 to-amber-50/80', badgeBg: 'bg-amber-600', pillCls: 'bg-amber-100 text-amber-900 border-amber-200' },
    { key: 'lunch',     shortCode: 'LUNCH', title: 'Lunch', headerBg: 'from-emerald-50/90 via-teal-50/50 to-emerald-50/80', badgeBg: 'bg-emerald-600', pillCls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
    { key: 'dinner',    shortCode: 'DINNER', title: 'Dinner', headerBg: 'from-purple-50/90 via-indigo-50/50 to-purple-50/80', badgeBg: 'bg-purple-600', pillCls: 'bg-purple-100 text-purple-900 border-purple-200' },
    { key: 'order',     shortCode: 'ORDER', title: 'Order Meal (Special)', headerBg: 'from-blue-50/90 via-sky-50/50 to-blue-50/80', badgeBg: 'bg-blue-600', pillCls: 'bg-blue-100 text-blue-900 border-blue-200' },
    { key: 'journey',   shortCode: 'JOURNEY', title: 'Journey Prasad', headerBg: 'from-rose-50/90 via-pink-50/50 to-rose-50/80', badgeBg: 'bg-rose-600', pillCls: 'bg-rose-100 text-rose-900 border-rose-200' }
  ];

  let tablesHtml = '';
  let recipeCardsHtml = '';

  mealMeta.forEach(meta => {
    const mPlan = record.mealsSnapshot ? record.mealsSnapshot[meta.key] : null;
    if (!mPlan || !mPlan.enabled) return;
    if (mealFilter !== 'ALL' && mealFilter !== meta.key) return;

    if (mPlan.fasting) {
      tablesHtml += `
        <div class="glass-card rounded-3xl border border-indigo-200/90 bg-indigo-50/55 p-5 shadow-xs flex items-center gap-4">
          <div class="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-xl">🌙</div>
          <div>
            <span class="px-2.5 py-0.5 rounded-lg ${meta.badgeBg} text-white text-xs font-extrabold">${meta.title}</span>
            <h4 class="text-sm font-extrabold text-indigo-950 mt-1">${meta.title} — Fasting Observed (No Cooking)</h4>
          </div>
        </div>
      `;
      return;
    }

    const deptCols = mPlan.deptCols || [];
    const totalHeadcount = deptCols.reduce((acc, c) => acc + (Number(c.count) || 0), 0);

    const deptHeaderCells = deptCols.map(col => {
      const dSnap = record.deptSnapshots ? record.deptSnapshots[col.deptId] : null;
      return `
        <th class="bg-sky-50/60 text-center p-2.5 min-w-[140px]">
          <div class="text-xs font-extrabold text-slate-900">${escapeHtml(col.customLabel || (dSnap ? dSnap.name : 'Department'))}</div>
          ${dSnap && dSnap.chargeable ? `<div class="text-[10px] font-bold text-emerald-700">Chargeable (${Number(dSnap.profitMultiplier).toFixed(2)}x)</div>` : `<div class="text-[10px] text-slate-400">Non-Chargeable</div>`}
        </th>
      `;
    }).join('');

    const deptCountCells = deptCols.map(col => `
      <th class="bg-amber-50/50 text-center p-2">
        <span class="text-sm font-extrabold text-slate-900">${formatNum(col.count, 0)}</span>
        <span class="text-[10px] font-semibold text-slate-500 block">devotees</span>
      </th>
    `).join('');

    const dishRowsHtml = (mPlan.rows || []).map((row, rIdx) => {
      const recSnap = (record.recipeSnapshots && record.recipeSnapshots[row.recipeId]) || getRecipeById(row.recipeId);
      const recName = recSnap ? recSnap.name : 'Unknown Dish';
      const yieldUnit = recSnap ? recSnap.yieldUnit : 'L';
      const servingUnit = recSnap ? recSnap.servingUnit : 'ml';
      const calcTotal = row.frozenCalcTotal !== undefined ? row.frozenCalcTotal : computeRowCalculatedTotal(mPlan, row);
      const cookQty = row.frozenCookQty !== undefined ? row.frozenCookQty : row.adjustedQty;
      const rowAdjCost = row.frozenRowAdjCost !== undefined ? row.frozenRowAdjCost : 0;

      const deptCells = deptCols.map(col => {
        const val = (row.frozenDeptQtys && row.frozenDeptQtys[col.colId] !== undefined)
          ? row.frozenDeptQtys[col.colId]
          : computeDeptDishQty(recSnap, row.servingQty, col.count);
        return `
          <td class="text-center p-2.5 font-bold text-slate-800">
            ${formatNum(val, 2)} <span class="text-xs font-medium text-slate-400">${yieldUnit}</span>
          </td>
        `;
      }).join('');

      // Also build collapsible read-only archived recipe card
      if (cookQty > 0 && recSnap && recSnap.steps) {
        const accKey = `hist_${activeDate}_${meta.key}_${rIdx}`;
        const isOpen = Boolean(openHistoryRecipeAccordions[accKey]);
        const scaleRatio = cookQty / (Number(recSnap.stdYield) || 1);
        let stepRowsHtml = '';
        recSnap.steps.forEach(st => {
          const items = st.items || [];
          const span = Math.max(items.length, 1);
          items.forEach((it, idx) => {
            const reqQty = (Number(it.stdQty) || 0) * scaleRatio;
            const itemCost = (Number(it.itemStdCost) || 0) * scaleRatio;
            const uDisp = it.unit === 'g' ? 'gm' : it.unit;
            stepRowsHtml += `
              <tr>
                <td class="font-semibold text-slate-800">${escapeHtml(it.ingName || getRecipeItemDisplayName(it, getIngredientById(it.ingId)))}</td>
                <td class="text-right text-slate-500">${formatNum(it.stdQty, 3)} ${uDisp}</td>
                <td class="text-right font-extrabold text-orange-900 bg-amber-50/50">${formatNum(reqQty, 3)} ${uDisp}</td>
                ${idx === 0 ? `<td rowspan="${span}" class="align-middle text-center hindi-text text-xs sm:text-sm text-slate-700 bg-slate-50/40 px-3 py-2">${escapeHtml(st.process || '—')}</td>` : ''}
                <td class="text-right text-xs text-slate-500">₹${formatNum(it.ingPrice)}/${it.ingUnit}</td>
                <td class="text-right font-bold text-slate-900">₹${formatNum(itemCost, 2)}</td>
              </tr>
            `;
          });
        });

        recipeCardsHtml += `
          <div class="bg-white/95 rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <button type="button" onclick="toggleHistoryRecipeAccordion('${accKey}')" class="w-full text-left px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition cursor-pointer">
              <div class="flex items-center gap-3">
                <span class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center text-sm font-bold">📜</span>
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-extrabold text-slate-900 text-sm sm:text-base">${escapeHtml(recName)}</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.pillCls}">${escapeHtml(meta.title)}</span>
                  </div>
                  <div class="text-xs text-slate-500">Cooked Qty: <strong>${formatNum(cookQty, 2)} ${yieldUnit}</strong> • Frozen Adjusted Cost: <strong class="text-orange-600">${formatCurrency(rowAdjCost)}</strong></div>
                </div>
              </div>
              <span id="histAccIcon-${accKey}" class="w-7 h-7 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold transition-transform" style="transform: ${isOpen ? 'rotate(180deg)' : 'rotate(0deg)'};">▼</span>
            </button>
            <div id="histAccBody-${accKey}" class="${isOpen ? '' : 'hidden'} px-5 pb-4 pt-2 border-t border-slate-100">
              <div class="modern-table-wrap">
                <div class="overflow-x-auto">
                  <table class="sheet-table text-xs sm:text-sm">
                    <thead>
                      <tr class="bg-slate-50 text-slate-600">
                        <th class="text-left">Ingredient (Frozen Rate)</th>
                        <th class="text-right">Std (${formatNum(recSnap.stdYield)} ${yieldUnit})</th>
                        <th class="text-right bg-amber-50/70 text-orange-900">Cooked (${formatNum(cookQty, 2)} ${yieldUnit})</th>
                        <th class="text-center">Cooking Process</th>
                        <th class="text-right">Frozen Rate</th>
                        <th class="text-right">Frozen Cost</th>
                      </tr>
                    </thead>
                    <tbody>${stepRowsHtml}</tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      return `
        <tr>
          <td class="p-2.5 font-extrabold text-slate-900">${escapeHtml(recName)} <span class="text-xs font-normal text-slate-400">(${yieldUnit})</span></td>
          <td class="text-center p-2.5 font-semibold text-slate-700">${formatNum(row.servingQty)} <span class="text-xs text-slate-400">${servingUnit}</span></td>
          ${deptCells}
          <td class="bg-amber-50/45 text-center p-2.5 font-extrabold text-amber-950">${formatNum(calcTotal, 2)} ${yieldUnit}</td>
          <td class="bg-emerald-50/55 text-center p-2.5 font-extrabold text-emerald-900">${formatNum(cookQty, 2)} ${yieldUnit}</td>
          <td class="bg-orange-50/45 text-right p-2.5 font-extrabold text-orange-700">${formatCurrency(rowAdjCost)}</td>
        </tr>
      `;
    }).join('');

    tablesHtml += `
      <div class="glass-card rounded-3xl border border-slate-200/85 shadow-xs overflow-hidden">
        <div class="px-5 py-3.5 bg-gradient-to-r ${meta.headerBg} border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <span class="px-3.5 py-1 rounded-xl ${meta.badgeBg} text-white text-xs sm:text-sm font-extrabold">${meta.title}</span>
            <span class="text-xs font-bold text-slate-700 bg-white/80 px-3 py-1 rounded-xl border border-slate-200/80">🔔 Bhoga Ready: ${formatTime12h(mPlan.bhogaTime)}</span>
            <span class="text-xs font-bold text-slate-700 bg-white/80 px-3 py-1 rounded-xl border border-slate-200/80">🍛 Serving: ${formatTime12h(mPlan.servingTime)}</span>
          </div>
          <span class="text-xs font-bold text-slate-500">🔒 Read-Only Archive Snapshot</span>
        </div>
        <div class="p-4 sm:p-5">
          <div class="modern-table-wrap">
            <div class="overflow-x-auto">
              <table class="sheet-table text-sm">
                <thead>
                  <tr class="bg-slate-50/90 text-slate-700">
                    <th class="text-left font-extrabold text-slate-800 min-w-[180px]">Dish (${escapeHtml(meta.shortCode)})</th>
                    <th class="text-center font-bold text-xs uppercase text-slate-500 w-28">Std Serving</th>
                    ${deptHeaderCells}
                    <th class="bg-amber-50/70 text-center font-bold text-xs uppercase text-amber-900 w-32">Total Qty</th>
                    <th class="bg-emerald-50/75 text-center font-bold text-xs uppercase text-emerald-950 w-36">Cooked Qty</th>
                    <th class="bg-orange-50/60 text-right font-bold text-xs uppercase text-orange-900 w-36">Frozen Adj. Cost</th>
                  </tr>
                  <tr class="bg-slate-50/40">
                    <th class="text-left text-xs text-slate-400">Read-only record</th>
                    <th class="text-center text-[11px] text-slate-400">per person</th>
                    ${deptCountCells}
                    <th class="bg-amber-50/50 text-center font-extrabold text-amber-950 text-sm">${totalHeadcount} <span class="text-[10px] font-normal block">total people</span></th>
                    <th class="bg-emerald-50/60 text-center text-xs font-bold text-emerald-800">Final Cook</th>
                    <th class="bg-orange-50/40 text-right text-[11px] font-semibold text-orange-800">${Number(record.kitchenMultiplierSnapshot || 1.2).toFixed(2)}x Mult</th>
                  </tr>
                </thead>
                <tbody>
                  ${dishRowsHtml || `<tr><td colspan="${deptCols.length + 5}" class="py-6 text-center text-slate-400">No dishes recorded for this meal.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  contentEl.innerHTML = `
    <div class="space-y-6">
      ${tablesHtml}
    </div>
  `;
}

