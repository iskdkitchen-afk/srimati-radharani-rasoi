// =========================================================================
// TAB 6: ACCOUNTS (Sub-Tabs: a) Expenses, b) Revenue, c) Claims)
// =========================================================================
function switchAccountsSubTab(subTab) {
  if (!['expenses', 'revenue', 'claims'].includes(subTab)) subTab = 'expenses';
  state.accountsSubTab = subTab;
  ['expenses', 'revenue', 'claims'].forEach(st => {
    const panel = document.getElementById(`accSubPanel-${st}`);
    const btn = document.getElementById(`accSubBtn-${st}`);
    if (panel) panel.classList.toggle('hidden', st !== subTab);
    if (btn) {
      if (st === subTab) {
        btn.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center gap-1.5 bg-white text-slate-900 shadow-xs border border-slate-200/80';
      } else {
        btn.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 text-slate-600 hover:text-slate-900';
      }
    }
  });
  renderAccountsTab();
  saveState();
}

function formatDateDDMMYYYY(isoDate) {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function renderAccountsTab() {
  if (!state.accounts) state.accounts = { expenses: [], claims: {}, manualRevenue: [] };
  const subTab = state.accountsSubTab || 'expenses';
  ['expenses', 'revenue', 'claims'].forEach(st => {
    const panel = document.getElementById(`accSubPanel-${st}`);
    const btn = document.getElementById(`accSubBtn-${st}`);
    if (panel) panel.classList.toggle('hidden', st !== subTab);
    if (btn) {
      if (st === subTab) {
        btn.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center gap-1.5 bg-white text-slate-900 shadow-xs border border-slate-200/80';
      } else {
        btn.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 text-slate-600 hover:text-slate-900';
      }
    }
  });

  renderAccountsOverviewKpis();
  renderExpensesSubTab();
  renderClaimsSubTab();
  renderRevenueSubTab();
  updateNavCounts();
}

function renderAccountsOverviewKpis() {
  const kpiWrap = document.getElementById('accountsKpiOverview');
  if (!kpiWrap) return;

  const totalExpenses = (state.accounts.expenses || []).reduce((s, e) => s + (Number(e.debit) || 0), 0);
  const claimsList = Object.values(state.accounts.claims || {});
  const totalClaimsBilled = claimsList.reduce((s, c) => s + (Number(c.finalChargeableCost) || 0), 0);
  const totalClaimsPaid = claimsList.reduce((s, c) => {
    if (c.status === 'paid') return s + (Number(c.finalChargeableCost) || 0);
    if (c.status === 'partial') return s + (Number(c.paidAmount) || 0);
    return s;
  }, 0);
  const totalClaimsPending = Math.max(0, totalClaimsBilled - totalClaimsPaid);
  const totalManualRev = (state.accounts.manualRevenue || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const totalRevenue = totalClaimsPaid + totalManualRev;

  kpiWrap.innerHTML = `
    <div onclick="switchAccountsSubTab('expenses')" class="p-3.5 rounded-2xl bg-red-50/70 border border-red-200/80 cursor-pointer hover:bg-red-50 transition">
      <div class="text-[11px] font-bold uppercase text-red-800">a) Total Expenses (Debit)</div>
      <div class="text-xl font-extrabold text-red-700 mt-0.5">${formatCurrency(totalExpenses)}</div>
      <div class="text-[11px] text-red-600">${(state.accounts.expenses || []).length} manual entries</div>
    </div>
    <div onclick="switchAccountsSubTab('revenue')" class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 cursor-pointer hover:bg-emerald-50 transition">
      <div class="text-[11px] font-bold uppercase text-emerald-800">b) Total Realized Revenue</div>
      <div class="text-xl font-extrabold text-emerald-700 mt-0.5">${formatCurrency(totalRevenue)}</div>
      <div class="text-[11px] text-emerald-700">Claims Paid: ${formatCurrency(totalClaimsPaid)} + Manual: ${formatCurrency(totalManualRev)}</div>
    </div>
    <div onclick="switchAccountsSubTab('claims')" class="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 cursor-pointer hover:bg-blue-50 transition">
      <div class="text-[11px] font-bold uppercase text-blue-800">c) Total Dept Claims Billed</div>
      <div class="text-xl font-extrabold text-blue-800 mt-0.5">${formatCurrency(totalClaimsBilled)}</div>
      <div class="text-[11px] text-blue-700">${claimsList.length} chargeable dept records from History</div>
    </div>
    <div onclick="switchAccountsSubTab('claims')" class="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 cursor-pointer hover:bg-amber-50 transition">
      <div class="text-[11px] font-bold uppercase text-amber-900">Pending Claims Receivable</div>
      <div class="text-xl font-extrabold text-amber-700 mt-0.5">${formatCurrency(totalClaimsPending)}</div>
      <div class="text-[11px] text-amber-800">Balance yet to be collected</div>
    </div>
  `;
}

// -------------------------------------------------------------------------
// SUB-TAB A: EXPENSES FUNCTIONS
// -------------------------------------------------------------------------
function getExpenseTypeBadgeClass(type) {
  const map = {
    'Bulk - Grocery': 'bg-amber-100 text-amber-900 border-amber-300',
    'Bulk - Vegetable': 'bg-emerald-100 text-emerald-900 border-emerald-300',
    'Petty - Grocery': 'bg-orange-50 text-orange-800 border-orange-200',
    'Petty - Vegetable': 'bg-teal-50 text-teal-800 border-teal-200',
    'Fruits': 'bg-rose-50 text-rose-800 border-rose-200',
    'Maintenance': 'bg-purple-50 text-purple-800 border-purple-200',
    'Salaries': 'bg-blue-100 text-blue-900 border-blue-300',
    'Gas Cylinders': 'bg-red-100 text-red-900 border-red-300',
    'Others': 'bg-slate-100 text-slate-800 border-slate-300'
  };
  return map[type] || 'bg-slate-100 text-slate-800 border-slate-200';
}

function renderExpensesSubTab() {
  const tbody = document.getElementById('expensesTableBody');
  const tfoot = document.getElementById('expensesTableFoot');
  if (!tbody || !tfoot) return;

  const dateFrom = document.getElementById('expFilterDateFrom')?.value || '';
  const dateTo = document.getElementById('expFilterDateTo')?.value || '';
  const typeFilter = document.getElementById('expFilterType')?.value || 'ALL';
  const minPriceRaw = document.getElementById('expFilterMinPrice')?.value;
  const maxPriceRaw = document.getElementById('expFilterMaxPrice')?.value;
  const searchQ = (document.getElementById('expFilterSearch')?.value || '').trim().toLowerCase();

  const minPrice = minPriceRaw !== '' && minPriceRaw !== undefined ? Number(minPriceRaw) : null;
  const maxPrice = maxPriceRaw !== '' && maxPriceRaw !== undefined ? Number(maxPriceRaw) : null;

  const list = (state.accounts.expenses || []).filter(item => {
    if (dateFrom && item.date < dateFrom) return false;
    if (dateTo && item.date > dateTo) return false;
    if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
    const amt = Number(item.debit) || 0;
    if (minPrice !== null && amt < minPrice) return false;
    if (maxPrice !== null && amt > maxPrice) return false;
    if (searchQ && !(item.particulars || '').toLowerCase().includes(searchQ) && !(item.type || '').toLowerCase().includes(searchQ)) return false;
    return true;
  }).sort((a, b) => (a.date > b.date ? 1 : -1));

  let totalDebit = 0;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-slate-400">No expense entries match the current filters.</td></tr>`;
  } else {
    tbody.innerHTML = list.map(item => {
      const amt = Number(item.debit) || 0;
      totalDebit += amt;
      return `
        <tr class="hover:bg-orange-50/35 transition animate-row-in">
          <td class="py-3.5 px-5 font-bold text-slate-800 whitespace-nowrap">${formatDateDDMMYYYY(item.date)}</td>
          <td class="py-3.5 px-5">
            <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${getExpenseTypeBadgeClass(item.type)}">
              ${escapeHtml(item.type)}
            </span>
          </td>
          <td class="py-3.5 px-5 font-semibold text-slate-800">${escapeHtml(item.particulars)}</td>
          <td class="py-3.5 px-5 text-right font-extrabold text-slate-900 whitespace-nowrap">${formatCurrency(amt)}</td>
          <td class="py-3.5 px-5 text-right whitespace-nowrap">
            <button onclick="openExpenseModal('${item.id}')" class="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-600 hover:bg-blue-50 transition mr-1">Edit</button>
            <button onclick="deleteExpenseEntry('${item.id}')" class="px-2.5 py-1 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 transition">Del</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  tfoot.innerHTML = `
    <tr>
      <td colspan="3" class="py-3.5 px-5 text-right text-slate-700 uppercase text-xs tracking-wider">Total Filtered Debit (${list.length} entries):</td>
      <td class="py-3.5 px-5 text-right text-base font-extrabold text-red-700">${formatCurrency(totalDebit)}</td>
      <td></td>
    </tr>
  `;
}

function addExpenseEntry() {
  const date = document.getElementById('expAddDate')?.value || getTodayDateISO();
  const type = document.getElementById('expAddType')?.value || 'Bulk - Grocery';
  const particulars = (document.getElementById('expAddParticulars')?.value || '').trim();
  const debit = parseFloat(document.getElementById('expAddDebit')?.value);

  if (!date || !particulars) {
    showToast('Please enter Date and Particulars for the expense', 'error');
    return;
  }
  if (isNaN(debit) || debit < 0) {
    showToast('Please enter a valid Debit amount', 'error');
    return;
  }

  state.accounts.expenses.push({
    id: 'exp_' + Date.now(),
    date,
    type,
    particulars,
    debit
  });
  document.getElementById('expAddParticulars').value = '';
  document.getElementById('expAddDebit').value = '';
  saveState();
  renderAccountsTab();
  showToast(`Added expense "${particulars}" (${formatCurrency(debit)})`);
}

function openExpenseModal(expId) {
  const item = (state.accounts.expenses || []).find(e => e.id === expId);
  if (!item) return;
  document.getElementById('expModalId').value = item.id;
  document.getElementById('expModalDate').value = item.date;
  document.getElementById('expModalType').value = item.type;
  document.getElementById('expModalParticulars').value = item.particulars;
  document.getElementById('expModalDebit').value = item.debit;
  const m = document.getElementById('expenseModal');
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function closeExpenseModal() {
  const m = document.getElementById('expenseModal');
  m.classList.add('hidden');
  m.classList.remove('flex');
}

function saveExpenseModal() {
  const id = document.getElementById('expModalId').value;
  const item = (state.accounts.expenses || []).find(e => e.id === id);
  if (!item) return;
  const date = document.getElementById('expModalDate').value;
  const type = document.getElementById('expModalType').value;
  const particulars = document.getElementById('expModalParticulars').value.trim();
  const debit = parseFloat(document.getElementById('expModalDebit').value);
  if (!date || !particulars || isNaN(debit) || debit < 0) {
    showToast('Please fill all expense fields validly', 'error');
    return;
  }
  item.date = date;
  item.type = type;
  item.particulars = particulars;
  item.debit = debit;
  closeExpenseModal();
  saveState();
  renderAccountsTab();
  showToast('Updated expense entry');
}

function deleteExpenseEntry(expId) {
  const idx = (state.accounts.expenses || []).findIndex(e => e.id === expId);
  if (idx === -1) return;
  const exp = state.accounts.expenses[idx];
  openUniversalDeleteConfirmModal({
    title: 'Confirm Expense Entry Deletion',
    itemName: `"${exp.particulars}" (${exp.type} — ${formatCurrency(exp.debit)} on ${exp.date})`,
    description: 'Are you sure you want to permanently delete this expense entry from Accounts?',
    confirmBtnText: 'Yes, Delete Expense',
    onConfirm: () => {
      const curIdx = (state.accounts.expenses || []).findIndex(e => e.id === expId);
      if (curIdx === -1) return;
      state.accounts.expenses.splice(curIdx, 1);
      saveState();
      renderAccountsTab();
      showToast('Deleted expense entry');
    }
  });
}

function resetExpenseFilters() {
  ['expFilterDateFrom', 'expFilterDateTo', 'expFilterMinPrice', 'expFilterMaxPrice', 'expFilterSearch'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const t = document.getElementById('expFilterType');
  if (t) t.value = 'ALL';
  renderExpensesSubTab();
}

// -------------------------------------------------------------------------
// SUB-TAB C: CLAIMS FUNCTIONS (Auto-Fetched from History for Chargeable Depts)
// -------------------------------------------------------------------------
function renderClaimsSubTab() {
  const tbody = document.getElementById('claimsTableBody');
  const tfoot = document.getElementById('claimsTableFoot');
  const deptFilterEl = document.getElementById('claimFilterDept');
  if (!tbody || !tfoot) return;

  const allClaims = Object.values(state.accounts.claims || {}).sort((a, b) => (a.date < b.date ? 1 : -1));

  if (deptFilterEl) {
    const curVal = deptFilterEl.value || 'ALL';
    const chargeableDepts = state.departments.filter(d => d.chargeable);
    deptFilterEl.innerHTML = `<option value="ALL">All Chargeable Depts</option>` +
      chargeableDepts.map(d => `<option value="${d.id}" ${d.id === curVal ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('');
  }

  const dateFrom = document.getElementById('claimFilterDateFrom')?.value || '';
  const dateTo = document.getElementById('claimFilterDateTo')?.value || '';
  const deptFilter = document.getElementById('claimFilterDept')?.value || 'ALL';
  const statusFilter = document.getElementById('claimFilterStatus')?.value || 'ALL';
  const minCostRaw = document.getElementById('claimFilterMinCost')?.value;
  const maxCostRaw = document.getElementById('claimFilterMaxCost')?.value;
  const minCost = minCostRaw !== '' && minCostRaw !== undefined ? Number(minCostRaw) : null;
  const maxCost = maxCostRaw !== '' && maxCostRaw !== undefined ? Number(maxCostRaw) : null;

  const filtered = allClaims.filter(c => {
    if (dateFrom && c.date < dateFrom) return false;
    if (dateTo && c.date > dateTo) return false;
    if (deptFilter !== 'ALL' && c.deptId !== deptFilter) return false;
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    const fc = Number(c.finalChargeableCost) || 0;
    if (minCost !== null && fc < minCost) return false;
    if (maxCost !== null && fc > maxCost) return false;
    return true;
  });

  let sumCalc = 0;
  let sumFinal = 0;
  let sumPaid = 0;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">No chargeable department claims match the current filters. Click "Update History" in Daily Kitchen to generate claims.</td></tr>`;
  } else {
    tbody.innerHTML = filtered.map(c => {
      const calcCost = Number(c.calculatedChargeableCost) || 0;
      const finalCost = Number(c.finalChargeableCost) || 0;
      const paidAmt = c.status === 'paid' ? finalCost : (c.status === 'partial' ? (Number(c.paidAmount) || 0) : 0);
      const balance = Math.max(0, finalCost - paidAmt);

      sumCalc += calcCost;
      sumFinal += finalCost;
      sumPaid += paidAmt;

      const dishPills = (c.dishes || []).map(di => `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200 mr-1.5 mb-1" title="Adjusted Cost: ${formatCurrency(di.totalAdjCost)}">
          <span>🍲 ${escapeHtml(di.name)}:</span>
          <span class="text-orange-700 font-extrabold">${formatNum(di.totalQty, 2)} ${di.yieldUnit}</span>
        </span>
      `).join('');

      const statusBadgeCls = c.status === 'paid'
        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
        : (c.status === 'partial' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-red-50 text-red-800 border-red-200');

      return `
        <tr class="hover:bg-blue-50/25 transition align-top animate-row-in">
          <td class="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap">
            <div>${formatDateDDMMYYYY(c.date)}</div>
            <div class="text-[10px] text-slate-400">${c.date}</div>
          </td>
          <td class="py-3.5 px-4">
            <div class="font-extrabold text-slate-900 flex items-center gap-1.5">
              <span>${c.deptIcon || '🏢'}</span>
              <span>${escapeHtml(c.deptName)}</span>
            </div>
            <div class="text-[11px] font-bold text-emerald-700 mt-0.5">
              Profit Mult: ${Number(c.profitMultiplierSnapshot || 1.2).toFixed(2)}x
            </div>
          </td>
          <td class="py-3.5 px-4">
            <div class="flex flex-wrap">${dishPills}</div>
            <div class="text-[11px] text-slate-500 mt-1">
              Base Adjusted Cost: <strong>${formatCurrency(c.adjustedCostBase || 0)}</strong> (at ${Number(c.kitchenMultiplierSnapshot || 1.2).toFixed(2)}x kitchen mult)
            </div>
          </td>
          <td class="py-3.5 px-4 text-right whitespace-nowrap">
            <div class="font-extrabold text-slate-900 text-sm">${formatCurrency(calcCost)}</div>
            <div class="text-[10px] text-slate-500">
              ${formatCurrency(c.adjustedCostBase || 0)} × ${Number(c.profitMultiplierSnapshot || 1.2).toFixed(2)}x
            </div>
          </td>
          <td class="py-3.5 px-4 text-right whitespace-nowrap">
            <div class="inline-flex items-center justify-end gap-1">
              <span class="text-xs font-bold text-slate-400">₹</span>
              <input type="number" step="1" min="0" value="${finalCost}"
                onchange="onClaimFinalCostEdit('${c.id}', this.value)"
                class="w-28 px-2.5 py-1.5 text-right text-sm font-extrabold bg-white border-2 border-blue-300 rounded-xl text-blue-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
                title="Rounded to nearest rupee by default. Click to manually edit Final Chargeable Cost." />
            </div>
            <div class="text-[10px] text-slate-400 mt-0.5">
              Nearest round-off (Editable)
            </div>
          </td>
          <td class="py-3.5 px-4">
            <div class="space-y-2">
              <select onchange="onClaimStatusChange('${c.id}', this.value)" class="w-full px-3 py-1.5 text-xs font-extrabold rounded-xl border ${statusBadgeCls} focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer">
                <option value="pending" ${c.status === 'pending' ? 'selected' : ''}>⏳ Pending</option>
                <option value="partial" ${c.status === 'partial' ? 'selected' : ''}>🌗 Partially Done</option>
                <option value="paid" ${c.status === 'paid' ? 'selected' : ''}>✅ Paid (Full)</option>
              </select>

              ${c.status === 'partial' ? `
                <div class="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 space-y-1">
                  <label class="block text-[10px] font-extrabold uppercase text-amber-900">Amount Paid So Far (₹):</label>
                  <input type="number" step="1" min="0" max="${finalCost}" value="${Number(c.paidAmount) || 0}"
                    onchange="onClaimPaidAmountEdit('${c.id}', this.value)"
                    class="w-full px-2.5 py-1 text-xs font-extrabold bg-white border border-amber-300 rounded-lg text-slate-900" />
                  <div class="text-[10px] font-bold text-amber-800 flex justify-between">
                    <span>Paid: ${formatCurrency(paidAmt)}</span>
                    <span>Bal: ${formatCurrency(balance)}</span>
                  </div>
                </div>
              ` : ''}

              ${c.status === 'paid' ? `
                <div class="text-[11px] font-bold text-emerald-700 flex items-center justify-between px-1">
                  <span>✓ Synced to Revenue:</span>
                  <span>${formatCurrency(finalCost)}</span>
                </div>
              ` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  tfoot.innerHTML = `
    <tr>
      <td colspan="3" class="py-3.5 px-4 text-right text-slate-700 uppercase text-xs tracking-wider">Totals (${filtered.length} Claims):</td>
      <td class="py-3.5 px-4 text-right font-extrabold text-slate-800">${formatCurrency(sumCalc)}</td>
      <td class="py-3.5 px-4 text-right font-extrabold text-blue-900 text-base">${formatCurrency(sumFinal)}</td>
      <td class="py-3.5 px-4 text-xs font-extrabold text-emerald-800">
        Collected: ${formatCurrency(sumPaid)} • Pending: ${formatCurrency(Math.max(0, sumFinal - sumPaid))}
      </td>
    </tr>
  `;
}

function onClaimFinalCostEdit(claimId, newVal) {
  const c = state.accounts.claims[claimId];
  if (!c) return;
  const val = Math.max(0, Math.round(parseFloat(newVal) || 0));
  c.finalChargeableCost = val;
  c.finalCostManuallyEdited = true;
  if (c.status === 'paid') {
    c.paidAmount = val;
  }
  saveState();
  renderAccountsTab();
  showToast(`Updated Final Chargeable Cost for ${c.deptName} to ${formatCurrency(val)}`);
}

function onClaimStatusChange(claimId, newStatus) {
  const c = state.accounts.claims[claimId];
  if (!c) return;
  c.status = newStatus;
  if (newStatus === 'paid') {
    c.paidAmount = Number(c.finalChargeableCost) || 0;
  } else if (newStatus === 'pending') {
    c.paidAmount = 0;
  } else if (newStatus === 'partial' && (!c.paidAmount || c.paidAmount <= 0 || c.paidAmount >= c.finalChargeableCost)) {
    c.paidAmount = Math.round((Number(c.finalChargeableCost) || 0) / 2);
  }
  saveState();
  renderAccountsTab();
  showToast(`Updated ${c.deptName} claim status to "${newStatus.toUpperCase()}" (Revenue updated automatically)`);
}

function onClaimPaidAmountEdit(claimId, newPaidVal) {
  const c = state.accounts.claims[claimId];
  if (!c) return;
  const paid = Math.max(0, parseFloat(newPaidVal) || 0);
  c.paidAmount = paid;
  saveState();
  renderAccountsTab();
  showToast(`Recorded partial payment of ${formatCurrency(paid)} for ${c.deptName} (Synced to Revenue)`);
}

function resetClaimFilters() {
  ['claimFilterDateFrom', 'claimFilterDateTo', 'claimFilterMinCost', 'claimFilterMaxCost'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const d = document.getElementById('claimFilterDept');
  if (d) d.value = 'ALL';
  const s = document.getElementById('claimFilterStatus');
  if (s) s.value = 'ALL';
  renderClaimsSubTab();
}

// -------------------------------------------------------------------------
// SUB-TAB B: REVENUE FUNCTIONS (Auto from Claims Paid/Partial + Manual)
// -------------------------------------------------------------------------
function renderRevenueSubTab() {
  const tbody = document.getElementById('revenueTableBody');
  const tfoot = document.getElementById('revenueTableFoot');
  const addDeptSelect = document.getElementById('revAddDept');
  const filterDeptSelect = document.getElementById('revFilterDept');
  if (!tbody || !tfoot) return;

  // Populate ALL departments in both the Manual Entry dropdown and Filter dropdown
  if (addDeptSelect) {
    const curAdd = addDeptSelect.value;
    addDeptSelect.innerHTML = state.departments.map(d =>
      `<option value="${d.id}" ${d.id === curAdd ? 'selected' : ''}>${escapeHtml(d.name)} (${d.chargeable ? 'Chargeable' : 'Non-Chargeable'})</option>`
    ).join('');
  }
  if (filterDeptSelect) {
    const curFilt = filterDeptSelect.value || 'ALL';
    filterDeptSelect.innerHTML = `<option value="ALL">All Departments</option>` +
      state.departments.map(d => `<option value="${d.id}" ${d.id === curFilt ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('');
  }

  // 1. Gather automatic revenue entries from Claims where status is 'paid' or 'partial' (and amount > 0)
  const autoClaimRevenues = [];
  Object.values(state.accounts.claims || {}).forEach(c => {
    if (c.status === 'paid' || c.status === 'partial') {
      const amt = c.status === 'paid' ? (Number(c.finalChargeableCost) || 0) : (Number(c.paidAmount) || 0);
      if (amt > 0) {
        autoClaimRevenues.push({
          id: 'claimrev_' + c.id,
          source: 'CLAIM',
          claimStatus: c.status,
          date: c.date,
          deptId: c.deptId,
          deptName: c.deptName,
          menu: c.menuText || (c.dishes || []).map(d => `${d.name} (${formatNum(d.totalQty, 2)} ${d.yieldUnit})`).join(', '),
          amount: amt
        });
      }
    }
  });

  // 2. Gather manual revenue entries
  const manualRevs = (state.accounts.manualRevenue || []).map(m => ({
    id: m.id,
    source: 'MANUAL',
    date: m.date,
    deptId: m.deptId,
    deptName: m.deptName || (getDepartmentById(m.deptId)?.name || 'Department'),
    menu: m.menu,
    amount: Number(m.amount) || 0
  }));

  const combined = [...autoClaimRevenues, ...manualRevs].sort((a, b) => (a.date < b.date ? 1 : -1));

  const dateFrom = document.getElementById('revFilterDateFrom')?.value || '';
  const dateTo = document.getElementById('revFilterDateTo')?.value || '';
  const deptFilter = document.getElementById('revFilterDept')?.value || 'ALL';
  const sourceFilter = document.getElementById('revFilterSource')?.value || 'ALL';
  const minAmtRaw = document.getElementById('revFilterMinAmount')?.value;
  const maxAmtRaw = document.getElementById('revFilterMaxAmount')?.value;
  const minAmt = minAmtRaw !== '' && minAmtRaw !== undefined ? Number(minAmtRaw) : null;
  const maxAmt = maxAmtRaw !== '' && maxAmtRaw !== undefined ? Number(maxAmtRaw) : null;

  const filtered = combined.filter(r => {
    if (dateFrom && r.date < dateFrom) return false;
    if (dateTo && r.date > dateTo) return false;
    if (deptFilter !== 'ALL' && r.deptId !== deptFilter) return false;
    if (sourceFilter !== 'ALL' && r.source !== sourceFilter) return false;
    if (minAmt !== null && r.amount < minAmt) return false;
    if (maxAmt !== null && r.amount > maxAmt) return false;
    return true;
  });

  let totalRevenueAmt = 0;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-slate-400">No revenue entries match the current filters.</td></tr>`;
  } else {
    tbody.innerHTML = filtered.map(r => {
      totalRevenueAmt += r.amount;
      return `
        <tr class="hover:bg-emerald-50/30 transition animate-row-in">
          <td class="py-3.5 px-5 font-bold text-slate-800 whitespace-nowrap">${formatDateDDMMYYYY(r.date)}</td>
          <td class="py-3.5 px-5 font-extrabold text-slate-900">${escapeHtml(r.deptName)}</td>
          <td class="py-3.5 px-5 text-slate-700 font-medium">${escapeHtml(r.menu)}</td>
          <td class="py-3.5 px-5 text-right font-extrabold text-emerald-700 whitespace-nowrap">${formatCurrency(r.amount)}</td>
          <td class="py-3.5 px-5 text-right whitespace-nowrap">
            ${r.source === 'CLAIM' ? `
              <span onclick="switchAccountsSubTab('claims')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${r.claimStatus === 'paid' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-900 border border-amber-200'} cursor-pointer" title="Automatically fetched from Claims sub-tab">
                <span>⚡ Auto (${r.claimStatus === 'paid' ? 'Paid Claim' : 'Partial Claim'})</span>
              </span>
            ` : `
              <div class="inline-flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Manual</span>
                <button onclick="deleteManualRevenueEntry('${r.id}')" class="px-2 py-1 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 transition">Del</button>
              </div>
            `}
          </td>
        </tr>
      `;
    }).join('');
  }

  tfoot.innerHTML = `
    <tr>
      <td colspan="3" class="py-3.5 px-5 text-right text-slate-700 uppercase text-xs tracking-wider">Total Filtered Revenue (${filtered.length} entries):</td>
      <td class="py-3.5 px-5 text-right text-base font-extrabold text-emerald-800">${formatCurrency(totalRevenueAmt)}</td>
      <td></td>
    </tr>
  `;
}

function addManualRevenueEntry() {
  const date = document.getElementById('revAddDate')?.value || getTodayDateISO();
  const deptId = document.getElementById('revAddDept')?.value || (state.departments[0]?.id || '');
  const deptObj = getDepartmentById(deptId);
  const menu = (document.getElementById('revAddMenu')?.value || '').trim();
  const amount = parseFloat(document.getElementById('revAddAmount')?.value);

  if (!date || !deptId || !menu) {
    showToast('Please select Date, Department, and enter Menu description', 'error');
    return;
  }
  if (isNaN(amount) || amount <= 0) {
    showToast('Please enter a valid positive Revenue Amount', 'error');
    return;
  }

  if (!state.accounts.manualRevenue) state.accounts.manualRevenue = [];
  state.accounts.manualRevenue.push({
    id: 'mrev_' + Date.now(),
    date,
    deptId,
    deptName: deptObj ? deptObj.name : 'Department',
    menu,
    amount
  });
  document.getElementById('revAddMenu').value = '';
  document.getElementById('revAddAmount').value = '';
  saveState();
  renderAccountsTab();
  showToast(`Added manual revenue of ${formatCurrency(amount)} for ${deptObj ? deptObj.name : 'Department'}`);
}

function deleteManualRevenueEntry(revId) {
  const idx = (state.accounts.manualRevenue || []).findIndex(r => r.id === revId);
  if (idx === -1) return;
  const rev = state.accounts.manualRevenue[idx];
  openUniversalDeleteConfirmModal({
    title: 'Confirm Revenue Entry Deletion',
    itemName: `"${rev.menu}" (${rev.deptName} — ${formatCurrency(rev.amount)} on ${rev.date})`,
    description: 'Are you sure you want to permanently delete this manual revenue entry from Accounts?',
    confirmBtnText: 'Yes, Delete Revenue Entry',
    onConfirm: () => {
      const curIdx = (state.accounts.manualRevenue || []).findIndex(r => r.id === revId);
      if (curIdx === -1) return;
      state.accounts.manualRevenue.splice(curIdx, 1);
      saveState();
      renderAccountsTab();
      showToast('Deleted manual revenue entry');
    }
  });
}

function resetRevenueFilters() {
  ['revFilterDateFrom', 'revFilterDateTo', 'revFilterMinAmount', 'revFilterMaxAmount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const d = document.getElementById('revFilterDept');
  if (d) d.value = 'ALL';
  const s = document.getElementById('revFilterSource');
  if (s) s.value = 'ALL';
  renderRevenueSubTab();
}

