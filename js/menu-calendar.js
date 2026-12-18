// =========================================================================
// TAB 3: MONTHLY MENU CALENDAR (No Default Dishes, Draft Editor + "Update" Button)
// =========================================================================
function getSavedCalendarDay(dateStr) {
  return (state.calendarDays && state.calendarDays[dateStr]) ? state.calendarDays[dateStr] : null;
}

function buildBlankCalendarDayTemplate(dateStr) {
  const st = state.standardTimings || {
    breakfast: { bhoga: '07:15', serving: '08:00' },
    lunch:     { bhoga: '12:00', serving: '13:00' },
    dinner:    { bhoga: '19:30', serving: '20:15' }
  };
  return {
    breakfast: {
      enabled: true,
      fasting: getDefaultFastingForDateMeal(dateStr, 'breakfast'),
      bhogaTime: st.breakfast.bhoga,
      servingTime: st.breakfast.serving,
      dishes: ['']
    },
    lunch: {
      enabled: true,
      fasting: getDefaultFastingForDateMeal(dateStr, 'lunch'),
      bhogaTime: st.lunch.bhoga,
      servingTime: st.lunch.serving,
      dishes: ['']
    },
    dinner: {
      enabled: true,
      fasting: getDefaultFastingForDateMeal(dateStr, 'dinner'),
      bhogaTime: st.dinner.bhoga,
      servingTime: st.dinner.serving,
      dishes: ['']
    },
    order:   { enabled: false, fasting: false, bhogaTime: '11:00', servingTime: '11:30', dishes: [] },
    journey: { enabled: false, fasting: false, bhogaTime: '06:00', servingTime: '06:30', dishes: [] }
  };
}

// Initializes or returns the staging draft for the Selected Date Menu editor panel
function ensureCalEditorDraft(dateStr, forceReset = false) {
  if (!forceReset && calEditorDraft && calEditorDraftDate === dateStr) {
    return calEditorDraft;
  }
  calEditorDraftDate = dateStr;
  calEditorDirty = false;
  const savedDay = getSavedCalendarDay(dateStr);
  if (savedDay) {
    const clone = JSON.parse(JSON.stringify(savedDay));
    ['breakfast', 'lunch', 'dinner'].forEach(mk => {
      if (!clone[mk]) {
        clone[mk] = buildBlankCalendarDayTemplate(dateStr)[mk];
      } else {
        if (clone[mk].fasting === undefined) {
          clone[mk].fasting = getDefaultFastingForDateMeal(dateStr, mk);
        }
        if (!Array.isArray(clone[mk].dishes) || clone[mk].dishes.length === 0) {
          clone[mk].dishes = [''];
        }
      }
    });
    ['order', 'journey'].forEach(mk => {
      if (!clone[mk]) {
        clone[mk] = { enabled: false, fasting: false, bhogaTime: mk === 'order' ? '11:00' : '06:00', servingTime: mk === 'order' ? '11:30' : '06:30', dishes: [] };
      } else if (clone[mk].enabled && (!Array.isArray(clone[mk].dishes) || clone[mk].dishes.length === 0)) {
        clone[mk].dishes = [''];
      }
    });
    calEditorDraft = clone;
  } else {
    calEditorDraft = buildBlankCalendarDayTemplate(dateStr);
  }
  return calEditorDraft;
}

// Commits the staging draft into state.calendarDays[dateStr] and syncs to Supabase ONLY when "Update" is clicked!
function updateSelectedCalendarDayMenu() {
  const dateStr = state.selectedCalendarDate;
  if (!dateStr) return;
  const draft = ensureCalEditorDraft(dateStr);
  const validRecIds = new Set((state.recipes || []).map(r => r.id));

  const toSave = JSON.parse(JSON.stringify(draft));
  ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mk => {
    if (toSave[mk]) {
      toSave[mk].dishes = (toSave[mk].dishes || []).filter(id => Boolean(id && validRecIds.has(id)));
    }
  });
  toSave.userUpdated = true;

  state.calendarDays[dateStr] = toSave;
  calEditorDirty = false;
  ensureCalEditorDraft(dateStr, true);
  syncUnarchivedDailyPlanFromCalendar(dateStr);
  saveState();
  renderCalendarTab();
  showToast(`Updated ${dateStr} menu in Calendar & synced to Supabase!`);
}

function renderCalendarTab() {
  const labelEl = document.getElementById('calendarMonthLabel');
  const gridEl = document.getElementById('calendarGridCells');
  if (!labelEl || !gridEl) return;

  const year = state.calendarYear;
  const month = state.calendarMonth;
  labelEl.textContent = `${MONTH_NAMES[month]} ${year}`;

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  let cellsHtml = '';

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    cellsHtml += `
      <div class="min-h-[130px] bg-slate-50/50 p-2.5 text-xs text-slate-300 font-semibold">
        ${dayNum}
      </div>
    `;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayMenu = getSavedCalendarDay(dateStr); // Strictly read-only: null if not set & updated!
    const isSelected = dateStr === state.selectedCalendarDate;

    const renderPills = (recIds, cls) => (recIds || []).map(rid => {
      if (!rid) return '';
      const rec = getRecipeById(rid);
      if (!rec) return '';
      return `<div class="px-2 py-0.5 rounded-md border text-[11px] font-semibold truncate ${cls}">${escapeHtml(rec.name)}</div>`;
    }).join('');

    const vEvent = getVaishnavaEvent(dateStr);
    let vaishnavaBadge = '';
    if (vEvent && vEvent.events && vEvent.events.length > 0) {
      const isEkadashiOrFast = vEvent.type === 'ekadashi' || vEvent.type === 'major_fast';
      const badgeColors = isEkadashiOrFast
        ? 'bg-red-100/95 text-red-900 border-red-300'
        : 'bg-orange-100/90 text-orange-950 border-orange-300';
      const icon = vEvent.type === 'ekadashi' ? '🌾' : (vEvent.type === 'major_fast' ? '🪷' : '✨');
      vaishnavaBadge = `
        <div class="px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold leading-tight ${badgeColors}" title="${escapeHtml(vEvent.events.join(' • '))}">
          ${icon} ${escapeHtml(vEvent.events[0])}
          ${vEvent.events.length > 1 ? `<span class="opacity-75">+${vEvent.events.length - 1}</span>` : ''}
        </div>
      `;
    }

    const bfFasting = dayMenu ? Boolean(dayMenu.breakfast?.fasting) : getDefaultFastingForDateMeal(dateStr, 'breakfast');
    const lnFasting = dayMenu ? Boolean(dayMenu.lunch?.fasting) : getDefaultFastingForDateMeal(dateStr, 'lunch');
    const dnFasting = dayMenu ? Boolean(dayMenu.dinner?.fasting) : getDefaultFastingForDateMeal(dateStr, 'dinner');

    const bfPills = bfFasting
      ? `<div class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold bg-indigo-50 text-indigo-900 border-indigo-200">🌙 BF: Fasting</div>`
      : (dayMenu ? renderPills(dayMenu.breakfast?.dishes, 'bg-amber-50/90 text-amber-900 border-amber-200') : '');
    const lnPills = lnFasting
      ? `<div class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold bg-indigo-50 text-indigo-900 border-indigo-200">🌙 Lunch: Fasting</div>`
      : (dayMenu ? renderPills(dayMenu.lunch?.dishes, 'bg-emerald-50/90 text-emerald-900 border-emerald-200') : '');
    const dnPills = dnFasting
      ? `<div class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold bg-indigo-50 text-indigo-900 border-indigo-200">🌙 Dinner: Fasting</div>`
      : (dayMenu ? renderPills(dayMenu.dinner?.dishes, 'bg-purple-50/90 text-purple-900 border-purple-200') : '');
    const orPills = (dayMenu && dayMenu.order?.enabled) ? renderPills(dayMenu.order.dishes, 'bg-blue-50/90 text-blue-900 border-blue-200') : '';
    const jnPills = (dayMenu && dayMenu.journey?.enabled) ? renderPills(dayMenu.journey.dishes, 'bg-rose-50/90 text-rose-900 border-rose-200') : '';

    const hasHistory = Boolean(state.history && state.history[dateStr]);

    cellsHtml += `
      <div onclick="selectCalendarDate('${dateStr}')" class="min-h-[148px] p-2.5 cursor-pointer transition-all duration-150 flex flex-col gap-1 ${
        isSelected ? 'bg-orange-50/85 ring-2 ring-inset ring-orange-500 shadow-inner' : (vEvent ? 'bg-amber-50/35 hover:bg-orange-50/45' : 'bg-white/60 hover:bg-orange-50/35')
      }">
        <div class="flex items-center justify-between mb-0.5">
          <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold ${isSelected ? 'bg-orange-600 text-white' : 'text-slate-700'}">${d}</span>
          <div class="flex items-center gap-1">
            ${hasHistory ? `<span class="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 font-extrabold" title="Cooking archived in History">✓ Hist</span>` : ''}
            ${(dayMenu && (dayMenu.order?.enabled || dayMenu.journey?.enabled)) ? `<span class="text-[10px] px-1.5 rounded-full bg-blue-100 text-blue-800 font-bold">+Extra</span>` : ''}
          </div>
        </div>
        <div class="space-y-1">
          ${vaishnavaBadge}
          ${bfPills}
          ${lnPills}
          ${dnPills}
          ${orPills}
          ${jnPills}
        </div>
      </div>
    `;
  }

  const totalCells = firstDayOfWeek + daysInMonth;
  const rem = (7 - (totalCells % 7)) % 7;
  for (let i = 1; i <= rem; i++) {
    cellsHtml += `<div class="min-h-[130px] bg-slate-50/50 p-2.5 text-xs text-slate-300 font-semibold">${i}</div>`;
  }

  gridEl.innerHTML = cellsHtml;
  renderCalendarDayEditor();
}

function selectCalendarDate(dateStr) {
  state.selectedCalendarDate = dateStr;
  ensureCalEditorDraft(dateStr, true);
  renderCalendarTab();
}

function changeCalendarMonth(delta) {
  let m = state.calendarMonth + delta;
  let y = state.calendarYear;
  if (m < 0) { m = 11; y--; }
  if (m > 11) { m = 0; y++; }
  state.calendarMonth = m;
  state.calendarYear = y;
  state.selectedCalendarDate = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  ensureCalEditorDraft(state.selectedCalendarDate, true);
  renderCalendarTab();
}

function copyMonthMenuToNext() {
  openCopyMonthMenuModal();
}

function openCopyMonthMenuModal() {
  const modal = document.getElementById('copyMonthMenuModal');
  const srcLabel = document.getElementById('copyMonthSourceLabel');
  const monthSelect = document.getElementById('copyMonthTargetMonth');
  const yearInput = document.getElementById('copyMonthTargetYear');
  if (!modal) return;

  let defaultM = state.calendarMonth + 1;
  let defaultY = state.calendarYear;
  if (defaultM > 11) { defaultM = 0; defaultY++; }

  if (srcLabel) srcLabel.textContent = `${MONTH_NAMES[state.calendarMonth]} ${state.calendarYear}`;
  if (monthSelect) monthSelect.value = String(defaultM);
  if (yearInput) yearInput.value = String(defaultY);

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCopyMonthMenuModal() {
  const modal = document.getElementById('copyMonthMenuModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function confirmCopyMonthMenu() {
  const monthSelect = document.getElementById('copyMonthTargetMonth');
  const yearInput = document.getElementById('copyMonthTargetYear');
  const targetM = parseInt(monthSelect ? monthSelect.value : state.calendarMonth, 10);
  const targetY = parseInt(yearInput ? yearInput.value : state.calendarYear, 10);

  if (isNaN(targetM) || isNaN(targetY) || targetY < 2000 || targetY > 2100) {
    showToast('Please select a valid target month and year.');
    return;
  }
  if (targetM === state.calendarMonth && targetY === state.calendarYear) {
    showToast('Source and target month are the same! Please pick a different month.');
    return;
  }

  const srcMonthName = MONTH_NAMES[state.calendarMonth];
  const srcYearNum = state.calendarYear;
  const daysInSource = new Date(state.calendarYear, state.calendarMonth + 1, 0).getDate();
  const daysInTarget = new Date(targetY, targetM + 1, 0).getDate();

  let copiedCount = 0;
  for (let d = 1; d <= daysInTarget; d++) {
    const srcDayNum = Math.min(d, daysInSource);
    const srcDate = `${state.calendarYear}-${String(state.calendarMonth + 1).padStart(2, '0')}-${String(srcDayNum).padStart(2, '0')}`;
    const dstDate = `${targetY}-${String(targetM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const srcMenu = getSavedCalendarDay(srcDate);
    if (srcMenu) {
      state.calendarDays[dstDate] = JSON.parse(JSON.stringify(srcMenu));
      syncUnarchivedDailyPlanFromCalendar(dstDate);
      copiedCount++;
    }
  }

  closeCopyMonthMenuModal();
  state.calendarMonth = targetM;
  state.calendarYear = targetY;
  state.selectedCalendarDate = `${targetY}-${String(targetM + 1).padStart(2, '0')}-01`;
  ensureCalEditorDraft(state.selectedCalendarDate, true);
  saveState();
  renderCalendarTab();
  showToast(`Copied ${copiedCount} configured day menu(s) from ${srcMonthName} ${srcYearNum} to ${MONTH_NAMES[targetM]} ${targetY}!`);
}

function openCopyDayMenuModal() {
  const modal = document.getElementById('copyDayMenuModal');
  const srcLabel = document.getElementById('copyDaySourceLabel');
  const dateInput = document.getElementById('copyDayTargetDateInput');
  if (!modal) return;

  const srcDate = state.selectedCalendarDate;
  const dateObj = new Date(srcDate + 'T00:00:00');
  if (srcLabel) {
    srcLabel.textContent = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (dateInput) {
    const nextDayObj = new Date(dateObj.getTime() + 86400000);
    const ny = nextDayObj.getFullYear();
    const nm = String(nextDayObj.getMonth() + 1).padStart(2, '0');
    const nd = String(nextDayObj.getDate()).padStart(2, '0');
    dateInput.value = `${ny}-${nm}-${nd}`;
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCopyDayMenuModal() {
  const modal = document.getElementById('copyDayMenuModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function confirmCopyDayMenu() {
  const dateInput = document.getElementById('copyDayTargetDateInput');
  const dstDate = dateInput ? dateInput.value.trim() : '';
  const srcDate = state.selectedCalendarDate;

  if (!dstDate || !/^\d{4}-\d{2}-\d{2}$/.test(dstDate)) {
    showToast('Please pick a valid target date.');
    return;
  }
  if (dstDate === srcDate) {
    showToast('Target date is the same as the source date! Please select another date.');
    return;
  }

  const validRecIds = new Set((state.recipes || []).map(r => r.id));
  const srcDraft = getSavedCalendarDay(srcDate) || ensureCalEditorDraft(srcDate);
  const cleanedCopy = JSON.parse(JSON.stringify(srcDraft));
  ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mk => {
    if (cleanedCopy[mk]) {
      cleanedCopy[mk].dishes = (cleanedCopy[mk].dishes || []).filter(id => Boolean(id && validRecIds.has(id)));
    }
  });
  cleanedCopy.userUpdated = true;

  state.calendarDays[dstDate] = cleanedCopy;
  syncUnarchivedDailyPlanFromCalendar(dstDate);

  const [ty, tm] = dstDate.split('-').map(Number);
  state.calendarYear = ty;
  state.calendarMonth = tm - 1;
  state.selectedCalendarDate = dstDate;
  ensureCalEditorDraft(dstDate, true);

  closeCopyDayMenuModal();
  saveState();
  renderCalendarTab();
  showToast(`Copied menu from ${srcDate} to ${dstDate}!`);
}

function renderCalendarDayEditor() {
  const titleEl = document.getElementById('calEditorDateTitle');
  const bodyEl = document.getElementById('calDayEditorBody');
  if (!titleEl || !bodyEl) return;

  const dateStr = state.selectedCalendarDate;
  const dayMenu = ensureCalEditorDraft(dateStr);
  const isSavedOnCalendar = Boolean(getSavedCalendarDay(dateStr));

  const dateObj = new Date(dateStr + 'T00:00:00');
  titleEl.textContent = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

  const hdrUpdateBtn = document.getElementById('calHeaderUpdateBtn');
  if (hdrUpdateBtn) {
    if (calEditorDirty) {
      hdrUpdateBtn.className = 'px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold hover-lift shadow-sm ring-2 ring-emerald-300 transition cursor-pointer flex items-center gap-1';
      hdrUpdateBtn.innerHTML = '<span>✓</span> <span>Update*</span>';
    } else {
      hdrUpdateBtn.className = 'px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold hover-lift shadow-xs transition cursor-pointer flex items-center gap-1';
      hdrUpdateBtn.innerHTML = '<span>✓</span> <span>Update</span>';
    }
  }

  const mealConfigs = [
    { key: 'breakfast', label: 'Breakfast', badgeCls: 'bg-amber-100 text-amber-900 border-amber-300', alwaysOn: true },
    { key: 'lunch',     label: 'Lunch',     badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300', alwaysOn: true },
    { key: 'dinner',    label: 'Dinner',    badgeCls: 'bg-purple-100 text-purple-900 border-purple-300', alwaysOn: true },
    { key: 'order',     label: 'Order (Special)', badgeCls: 'bg-blue-100 text-blue-900 border-blue-300', alwaysOn: false },
    { key: 'journey',   label: 'Journey Prasad', badgeCls: 'bg-rose-100 text-rose-900 border-rose-300', alwaysOn: false }
  ];

  let html = '';

  // Status strip showing whether this day's menu is saved in Calendar or has unsaved draft selections
  if (calEditorDirty) {
    html += `
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center justify-between gap-2">
        <span class="font-bold">⚠️ Unsaved dish selections — Click <strong>"Update"</strong> to show on Calendar &amp; sync!</span>
        <button type="button" onclick="updateSelectedCalendarDayMenu()" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shrink-0 cursor-pointer">✓ Update</button>
      </div>
    `;
  } else if (!isSavedOnCalendar) {
    html += `
      <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500 font-medium">
        No dishes saved for this date yet. Select dishes below and click <strong>"Update"</strong>.
      </div>
    `;
  }

  const vEvent = getVaishnavaEvent(dateStr);
  if (vEvent && vEvent.events && vEvent.events.length > 0) {
    const isFastDay = vEvent.type === 'ekadashi' || vEvent.type === 'major_fast';
    html += `
      <div class="p-3.5 rounded-2xl border ${isFastDay ? 'bg-red-50/90 border-red-200 text-red-950' : 'bg-amber-50/90 border-amber-200 text-amber-950'} space-y-1.5 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1">
            <span>🪷</span> <span>Vaishnava Calendar (Mayapur)</span>
          </span>
          ${vEvent.fastNote ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white">${escapeHtml(vEvent.fastNote)}</span>` : ''}
        </div>
        <ul class="text-xs font-bold space-y-0.5 list-disc list-inside">
          ${vEvent.events.map(ev => `<li>${escapeHtml(ev)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  mealConfigs.forEach(cfg => {
    const mObj = dayMenu[cfg.key];
    if (!cfg.alwaysOn && !mObj?.enabled) return;

    const isFasting = Boolean(cfg.alwaysOn && mObj?.fasting);
    const dishes = mObj.dishes || [];
    const selectsHtml = dishes.map((recId, idx) => {
      const curRec = recId ? getRecipeById(recId) : null;
      const curName = curRec ? curRec.name : 'Select Dish...';
      const curMeta = curRec ? `${formatNum(curRec.stdYield)} ${curRec.yieldUnit}` : '';
      const ddId = `calRecSearch_${dateStr}_${cfg.key}_${idx}`;
      return `
        <div class="flex items-center gap-1.5 relative" data-cal-rec-dropdown="${ddId}">
          <div class="relative flex-1">
            <button type="button" onclick="openCalRecipeSearchDropdown(event, '${ddId}')" class="w-full px-3 py-2 text-xs sm:text-sm bg-white hover:bg-orange-50/50 border ${curRec ? 'border-slate-200 text-slate-800 font-semibold' : 'border-dashed border-orange-300 text-slate-400 font-medium'} rounded-xl flex items-center justify-between gap-2 shadow-2xs transition cursor-pointer text-left">
              <span class="truncate">${escapeHtml(curName)}</span>
              <span class="flex items-center gap-1 shrink-0 text-[11px] text-slate-400">
                <span>${escapeHtml(curMeta)}</span>
                <span class="text-orange-600 font-bold">▾</span>
              </span>
            </button>
            <div id="${ddId}_menu" class="cal-recipe-search-menu hidden absolute left-0 right-0 top-full mt-1 z-[90] bg-white rounded-2xl border-2 border-orange-300 shadow-2xl overflow-hidden">
              <div class="p-2 bg-orange-50 border-b border-orange-200">
                <div class="relative">
                  <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">🔍</span>
                  <input id="${ddId}_input" type="text" placeholder="Type to search recipes..." oninput="filterCalRecipeSearchList('${ddId}', '${dateStr}', '${cfg.key}', ${idx}, this.value)" onkeydown="onCalRecipeSearchKeydown(event, '${ddId}', '${dateStr}', '${cfg.key}', ${idx})" class="w-full pl-7 pr-2.5 py-1.5 text-xs font-semibold bg-white border border-orange-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900" />
                </div>
              </div>
              <div id="${ddId}_list" class="max-h-52 overflow-y-auto divide-y divide-slate-100 p-1 bg-white">
                ${renderCalRecipeSearchOptionsHtml(dateStr, cfg.key, idx, recId, '')}
              </div>
            </div>
          </div>
          <button type="button" onclick="removeCalDayDish('${dateStr}', '${cfg.key}', ${idx})" class="px-2.5 py-2 text-xs font-bold text-red-500 hover:bg-red-50 rounded-xl transition cursor-pointer" title="Remove dish">✕</button>
        </div>
      `;
    }).join('');

    const bhogaVal = mObj.bhogaTime || '07:15';
    const servVal = mObj.servingTime || '08:00';

    html += `
      <div data-cal-meal-card="${cfg.key}" class="relative p-4 rounded-2xl border ${isFasting ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200/80 bg-white/95'} space-y-3 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold border ${cfg.badgeCls}">
              ${cfg.label}
            </span>
            ${cfg.alwaysOn ? `
              <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border transition ${isFasting ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-indigo-50'}">
                <input type="checkbox" ${isFasting ? 'checked' : ''} onchange="toggleCalMealFasting('${dateStr}', '${cfg.key}', this.checked)" class="rounded text-indigo-600 focus:ring-indigo-500" />
                <span>🌙 Fasting</span>
              </label>
            ` : ''}
          </div>
          <div class="flex items-center gap-1.5">
            ${!isFasting ? `
              <button type="button" onclick="addCalDayDish('${dateStr}', '${cfg.key}')" class="text-xs font-bold text-orange-700 hover:bg-orange-100 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 transition cursor-pointer">
                + Add Dish
              </button>
            ` : ''}
            ${!cfg.alwaysOn ? `
              <button type="button" onclick="toggleCalExtraMeal('${dateStr}', '${cfg.key}', false)" class="text-xs font-bold text-red-600 hover:text-red-800 px-1.5 py-0.5 cursor-pointer">
                Remove
              </button>
            ` : ''}
          </div>
        </div>

        ${isFasting ? `
          <div class="p-3 rounded-xl bg-indigo-100/70 border border-indigo-200 text-xs text-indigo-950 font-semibold flex items-center gap-2">
            <span class="text-base">🌙</span>
            <div>
              <strong>Fasting Observed for ${cfg.label}</strong>
              <div class="text-[11px] text-indigo-800 font-normal">Menu selection is hidden and no cooking table will be generated in Daily Kitchen for this meal. Untick "Fasting" above to set a menu.</div>
            </div>
          </div>
        ` : `
          <!-- Beautified Custom Time Picker Triggers -->
          <div class="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Bhoga Ready</label>
              <button type="button" onclick="openCalMealTimePicker(event, '${dateStr}', '${cfg.key}', 'bhogaTime', '${bhogaVal}', '${cfg.label} Bhoga Ready')" class="w-full px-2.5 py-1.5 text-xs font-bold bg-slate-50 hover:bg-orange-50 border border-slate-200 rounded-xl flex items-center justify-between transition cursor-pointer">
                <span>🔔 ${formatTime12h(bhogaVal)}</span>
                <span class="text-[10px] text-orange-600">▾</span>
              </button>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Serving Time</label>
              <button type="button" onclick="openCalMealTimePicker(event, '${dateStr}', '${cfg.key}', 'servingTime', '${servVal}', '${cfg.label} Serving Time')" class="w-full px-2.5 py-1.5 text-xs font-bold bg-slate-50 hover:bg-orange-50 border border-slate-200 rounded-xl flex items-center justify-between transition cursor-pointer">
                <span>🍛 ${formatTime12h(servVal)}</span>
                <span class="text-[10px] text-orange-600">▾</span>
              </button>
            </div>
          </div>

          <!-- Dish Dropdowns -->
          <div class="space-y-2 pt-1">
            ${selectsHtml || `<div class="text-xs text-slate-400 italic">No dish slot. Click "+ Add Dish" above.</div>`}
          </div>
        `}
      </div>
    `;
  });

  const showOrderBtn = !dayMenu.order?.enabled;
  const showJourneyBtn = !dayMenu.journey?.enabled;
  if (showOrderBtn || showJourneyBtn) {
    html += `
      <div class="pt-3 border-t border-slate-100 space-y-2">
        <div class="text-[11px] font-bold uppercase text-slate-400">Optional Extra Meals for This Date</div>
        <div class="flex flex-wrap gap-2">
          ${showOrderBtn ? `
            <button type="button" onclick="toggleCalExtraMeal('${dateStr}', 'order', true)" class="px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-800 text-xs font-bold transition cursor-pointer">
              + Add "Order" Meal
            </button>
          ` : ''}
          ${showJourneyBtn ? `
            <button type="button" onclick="toggleCalExtraMeal('${dateStr}', 'journey', true)" class="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-800 text-xs font-bold transition cursor-pointer">
              + Add "Journey Prasad"
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Bottom Full-Width "Update Day Menu" Action Button
  html += `
    <div class="pt-3 border-t border-slate-200/80">
      <button type="button" onclick="updateSelectedCalendarDayMenu()" class="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs sm:text-sm font-extrabold shadow-sm hover-lift transition cursor-pointer flex items-center justify-center gap-2">
        <span>✓</span>
        <span>Update Menu for ${escapeHtml(dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</span>
      </button>
    </div>
  `;

  bodyEl.innerHTML = html;
}

function openCalMealTimePicker(evt, dateStr, mealKey, field, curVal, label) {
  openCustomTimePicker(evt, curVal, label, (new24) => {
    updateCalMealTime(dateStr, mealKey, field, new24);
    renderCalendarDayEditor();
  });
}

function toggleCalMealFasting(dateStr, mealKey, isFasting) {
  const draft = ensureCalEditorDraft(dateStr);
  if (draft[mealKey]) {
    draft[mealKey].fasting = Boolean(isFasting);
  }
  calEditorDirty = true;
  renderCalendarDayEditor();
}

function syncUnarchivedDailyPlanFromCalendar(dateStr) {
  if (state.dailyPlans[dateStr]) {
    delete state.dailyPlans[dateStr];
  }
  ensureDailyPlanForDate(dateStr, true);
}

function renderCalRecipeSearchOptionsHtml(dateStr, mealKey, dishIdx, selectedRecId, queryStr = '') {
  const q = (queryStr || '').trim().toLowerCase();
  const matches = (state.recipes || []).filter(r => !q || r.name.toLowerCase().includes(q) || (r.yieldUnit || '').toLowerCase().includes(q));
  const clearOptionHtml = !q ? `
    <button type="button" data-rec-id="" onclick="selectCalRecipeFromSearch('${dateStr}', '${mealKey}', ${dishIdx}, '')" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
      !selectedRecId ? 'bg-slate-100 text-slate-700 font-bold' : 'hover:bg-slate-50 text-slate-400 italic'
    }">
      <span>-- No Dish Selected (Empty) --</span>
    </button>
  ` : '';

  if (matches.length === 0) {
    return clearOptionHtml + `<div class="py-3 px-3 text-xs text-slate-400 text-center italic">No matching recipes found</div>`;
  }
  return clearOptionHtml + matches.map(r => {
    const isSel = r.id === selectedRecId;
    return `
      <button type="button" data-rec-id="${r.id}" onclick="selectCalRecipeFromSearch('${dateStr}', '${mealKey}', ${dishIdx}, '${r.id}')" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
        isSel ? 'bg-orange-100/90 text-orange-950 font-extrabold' : 'hover:bg-orange-50 text-slate-700'
      }">
        <span class="truncate">${escapeHtml(r.name)}</span>
        <span class="text-[10px] px-1.5 py-0.5 rounded-md ${isSel ? 'bg-orange-200/80 text-orange-900' : 'bg-slate-100 text-slate-500'} shrink-0">${formatNum(r.stdYield)} ${escapeHtml(r.yieldUnit)}</span>
      </button>
    `;
  }).join('');
}

function closeAllCalRecipeSearchDropdowns() {
  document.querySelectorAll('.cal-recipe-search-menu').forEach(m => m.classList.add('hidden'));
  document.querySelectorAll('[data-cal-meal-card]').forEach(c => { c.style.zIndex = ''; });
  document.querySelectorAll('[data-cal-rec-dropdown]').forEach(r => { r.style.zIndex = ''; });
}

function openCalRecipeSearchDropdown(evt, ddId) {
  if (evt) evt.stopPropagation();
  const targetMenu = document.getElementById(`${ddId}_menu`);
  const wasOpen = targetMenu && !targetMenu.classList.contains('hidden');
  closeAllCalRecipeSearchDropdowns();
  if (targetMenu && !wasOpen) {
    // Elevate the active dish row and active meal card so subsequent rows/cards NEVER overlap the open dropdown!
    const rowWrap = targetMenu.closest('[data-cal-rec-dropdown]');
    const mealCard = targetMenu.closest('[data-cal-meal-card]');
    if (mealCard) mealCard.style.zIndex = '60';
    if (rowWrap) rowWrap.style.zIndex = '70';

    targetMenu.classList.remove('hidden');
    const inp = document.getElementById(`${ddId}_input`);
    if (inp) {
      inp.value = '';
      inp.focus();
      inp.dispatchEvent(new Event('input'));
    }
  }
}

function filterCalRecipeSearchList(ddId, dateStr, mealKey, dishIdx, queryVal) {
  const listEl = document.getElementById(`${ddId}_list`);
  if (!listEl) return;
  const draft = ensureCalEditorDraft(dateStr);
  const curRecId = draft[mealKey]?.dishes?.[dishIdx] || '';
  listEl.innerHTML = renderCalRecipeSearchOptionsHtml(dateStr, mealKey, dishIdx, curRecId, queryVal);
}

function onCalRecipeSearchKeydown(evt, ddId, dateStr, mealKey, dishIdx) {
  if (evt.key === 'Enter') {
    evt.preventDefault();
    const listEl = document.getElementById(`${ddId}_list`);
    const firstBtn = listEl ? listEl.querySelector('button[data-rec-id]:not([data-rec-id=""])') : null;
    if (firstBtn) {
      const rid = firstBtn.getAttribute('data-rec-id');
      if (rid !== null) selectCalRecipeFromSearch(dateStr, mealKey, dishIdx, rid);
    }
  } else if (evt.key === 'Escape') {
    closeAllCalRecipeSearchDropdowns();
  }
}

function selectCalRecipeFromSearch(dateStr, mealKey, dishIdx, newRecId) {
  closeAllCalRecipeSearchDropdowns();
  updateCalDayDish(dateStr, mealKey, dishIdx, newRecId);
}

document.addEventListener('click', (evt) => {
  if (!evt.target.closest('[data-cal-rec-dropdown]')) {
    closeAllCalRecipeSearchDropdowns();
  }
});

function updateCalDayDish(dateStr, mealKey, dishIdx, newRecId) {
  const draft = ensureCalEditorDraft(dateStr);
  draft[mealKey].dishes[dishIdx] = newRecId;
  calEditorDirty = true;
  renderCalendarDayEditor();
}

function addCalDayDish(dateStr, mealKey) {
  const draft = ensureCalEditorDraft(dateStr);
  // Always push empty string '' so NO dish is pre-selected by default!
  draft[mealKey].dishes.push('');
  calEditorDirty = true;
  renderCalendarDayEditor();
}

function removeCalDayDish(dateStr, mealKey, dishIdx) {
  const draft = ensureCalEditorDraft(dateStr);
  const recId = draft[mealKey]?.dishes?.[dishIdx];
  const recObj = recId ? getRecipeById(recId) : null;
  const dishLabel = recObj ? `"${recObj.name}"` : 'this dish slot';
  openUniversalDeleteConfirmModal({
    title: 'Confirm Dish Removal from Menu',
    itemName: `${dishLabel} (${mealKey.toUpperCase()} on ${dateStr})`,
    description: 'Are you sure you want to remove this dish from the meal menu? Remember to click "Update" afterwards to save changes to the calendar block.',
    confirmBtnText: 'Yes, Remove Dish',
    onConfirm: () => {
      const curDraft = ensureCalEditorDraft(dateStr);
      if (!curDraft[mealKey] || !Array.isArray(curDraft[mealKey].dishes)) return;
      curDraft[mealKey].dishes.splice(dishIdx, 1);
      calEditorDirty = true;
      renderCalendarDayEditor();
    }
  });
}

function updateCalMealTime(dateStr, mealKey, field, val) {
  const draft = ensureCalEditorDraft(dateStr);
  draft[mealKey][field] = val;
  draft[mealKey].customTime = true;
  calEditorDirty = true;
  renderCalendarDayEditor();
}

function toggleCalExtraMeal(dateStr, mealKey, enabled) {
  const draft = ensureCalEditorDraft(dateStr);
  draft[mealKey].enabled = enabled;
  if (enabled && (!draft[mealKey].dishes || draft[mealKey].dishes.length === 0)) {
    draft[mealKey].dishes = [''];
  }
  calEditorDirty = true;
  renderCalendarDayEditor();
}

function openSelectedCalendarDateInDaily() {
  state.selectedDailyDate = state.selectedCalendarDate;
  const picker = document.getElementById('dailyDatePicker');
  if (picker) picker.value = state.selectedDailyDate;
  switchTab('daily');
}

