// =========================================================================
// TAB 1: INGREDIENTS LIST FUNCTIONS
// =========================================================================
let ingCurrentPage = 1;
let ingPageSize = 15;
let lastIngFilterKey = '';

function setIngredientsPage(page) {
  ingCurrentPage = Math.max(1, Number(page) || 1);
  renderIngredientsTab();
}

function setIngredientsPageSize(size) {
  ingPageSize = Number(size) || 15;
  ingCurrentPage = 1;
  renderIngredientsTab();
}

function buildCompactPageList(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

function renderIngredientsTab() {
  const tbody = document.getElementById('ingredientsTableBody');
  const pagBar = document.getElementById('ingredientsPaginationBar');
  if (!tbody) return;
  const q = (document.getElementById('ingSearchInput')?.value || '').trim().toLowerCase();
  const unitFilter = document.getElementById('ingUnitFilter')?.value || 'ALL';

  const filterKey = `${q}||${unitFilter}`;
  if (filterKey !== lastIngFilterKey) {
    ingCurrentPage = 1;
    lastIngFilterKey = filterKey;
  }

  const filtered = state.ingredients.filter(item => {
    const matchesQ = !q || item.name.toLowerCase().includes(q);
    const matchesU = unitFilter === 'ALL' || item.unit === unitFilter;
    return matchesQ && matchesU;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-10 text-center text-slate-400 text-sm">
          No ingredients found matching your filter. Click "+ Add Ingredient" to add one.
        </td>
      </tr>
    `;
    if (pagBar) pagBar.innerHTML = `<span class="text-slate-400">Showing 0 ingredients</span>`;
    return;
  }

  const totalItems = filtered.length;
  const effectivePageSize = ingPageSize >= 9999 ? totalItems : ingPageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  if (ingCurrentPage > totalPages) ingCurrentPage = totalPages;
  if (ingCurrentPage < 1) ingCurrentPage = 1;

  const startIdx = (ingCurrentPage - 1) * effectivePageSize;
  const endIdx = Math.min(startIdx + effectivePageSize, totalItems);
  const pageItems = filtered.slice(startIdx, endIdx);

  tbody.innerHTML = pageItems.map((item, idx) => `
    <tr class="hover:bg-orange-50/40 transition-colors duration-150 animate-row-in">
      <td class="py-3.5 px-5 text-slate-400 font-medium">${startIdx + idx + 1}</td>
      <td class="py-3.5 px-5 font-bold text-slate-800">${escapeHtml(item.name)}</td>
      <td class="py-3.5 px-5 text-center">
        <span class="inline-flex items-center justify-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100/90 text-slate-700 border border-slate-200/80 min-w-[42px]">
          ${escapeHtml(item.unit)}
        </span>
      </td>
      <td class="py-3.5 px-5 text-right font-extrabold text-orange-600 text-base">
        ₹${formatNum(item.price, 2)}
      </td>
      <td class="py-3.5 px-5 text-right">
        <div class="inline-flex items-center gap-2">
          <button onclick="openIngredientModal('${item.id}')" class="px-3 py-1 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition">
            Edit
          </button>
          <button onclick="deleteIngredient('${item.id}')" class="px-3 py-1 rounded-xl text-xs font-semibold text-red-600 bg-red-50/80 hover:bg-red-100 border border-red-200/80 transition">
            Del
          </button>
        </div>
      </td>
    </tr>
  `).join('');

  if (pagBar) {
    const pages = buildCompactPageList(ingCurrentPage, totalPages);
    pagBar.innerHTML = `
      <div class="flex flex-wrap items-center gap-3 text-slate-600 font-medium">
        <span>Showing <strong class="text-slate-900">${startIdx + 1}–${endIdx}</strong> of <strong class="text-slate-900">${totalItems}</strong></span>
        <select onchange="setIngredientsPageSize(this.value)" class="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400">
          ${[15, 25, 50, 100].map(sz => `<option value="${sz}" ${ingPageSize === sz ? 'selected' : ''}>${sz} / page</option>`).join('')}
          <option value="9999" ${ingPageSize >= 9999 ? 'selected' : ''}>Show All</option>
        </select>
      </div>
      <div class="flex items-center gap-1">
        <button type="button" onclick="setIngredientsPage(${ingCurrentPage - 1})" ${ingCurrentPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-orange-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
          ← Prev
        </button>
        ${pages.map(p => p === '...'
          ? `<span class="px-1.5 text-slate-400">…</span>`
          : `<button type="button" onclick="setIngredientsPage(${p})" class="min-w-[30px] px-2 py-1 rounded-lg font-bold transition ${p === ingCurrentPage ? 'bg-orange-600 text-white shadow-2xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-orange-50'}">${p}</button>`
        ).join('')}
        <button type="button" onclick="setIngredientsPage(${ingCurrentPage + 1})" ${ingCurrentPage >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-orange-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
          Next →
        </button>
      </div>
    `;
  }
}

function quickAddIngredient() {
  const nameEl = document.getElementById('quickIngName');
  const unitEl = document.getElementById('quickIngUnit');
  const priceEl = document.getElementById('quickIngPrice');
  const name = (nameEl?.value || '').trim();
  const unit = unitEl?.value || 'Kg';
  const price = parseFloat(priceEl?.value);

  if (!name) {
    showToast('Please enter an ingredient name', 'error');
    return;
  }
  if (isNaN(price) || price < 0) {
    showToast('Please enter a valid price per unit', 'error');
    return;
  }

  state.ingredients.push({
    id: 'ing_' + Date.now(),
    name,
    unit,
    price
  });
  nameEl.value = '';
  priceEl.value = '';
  saveState();
  renderIngredientsTab();
  showToast(`Added "${name}" (₹${price}/${unit})`);
}

function openIngredientModal(ingId = null) {
  const modal = document.getElementById('ingredientModal');
  const title = document.getElementById('ingModalTitle');
  const idInput = document.getElementById('ingModalId');
  const nameInput = document.getElementById('ingModalName');
  const unitInput = document.getElementById('ingModalUnit');
  const priceInput = document.getElementById('ingModalPrice');

  if (ingId) {
    const ing = getIngredientById(ingId);
    if (!ing) return;
    title.textContent = 'Edit Ingredient';
    idInput.value = ing.id;
    nameInput.value = ing.name;
    unitInput.value = ing.unit;
    priceInput.value = ing.price;
  } else {
    title.textContent = 'Add New Ingredient';
    idInput.value = '';
    nameInput.value = '';
    unitInput.value = 'Kg';
    priceInput.value = '';
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeIngredientModal() {
  const modal = document.getElementById('ingredientModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function saveIngredientModal() {
  const id = document.getElementById('ingModalId').value;
  const name = document.getElementById('ingModalName').value.trim();
  const unit = document.getElementById('ingModalUnit').value;
  const price = parseFloat(document.getElementById('ingModalPrice').value);

  if (!name) {
    showToast('Please enter an ingredient name', 'error');
    return;
  }
  if (isNaN(price) || price < 0) {
    showToast('Please enter a valid price', 'error');
    return;
  }

  if (id) {
    const ing = getIngredientById(id);
    if (ing) {
      ing.name = name;
      ing.unit = unit;
      ing.price = price;
      showToast(`Updated "${name}"`);
    }
  } else {
    state.ingredients.push({
      id: 'ing_' + Date.now(),
      name,
      unit,
      price
    });
    showToast(`Added "${name}"`);
  }
  closeIngredientModal();
  saveState();
  renderIngredientsTab();
}

// =========================================================================
// UNIVERSAL DELETE CONFIRMATION MODAL ENGINE
// =========================================================================
let pendingUniversalDeleteCallback = null;

function openUniversalDeleteConfirmModal({ title, itemName, description, confirmBtnText, onConfirm }) {
  const modal = document.getElementById('universalDeleteConfirmModal');
  const titleEl = document.getElementById('universalDeleteModalTitle');
  const nameEl = document.getElementById('universalDeleteModalItemName');
  const descEl = document.getElementById('universalDeleteModalDesc');
  const btnEl = document.getElementById('universalDeleteModalConfirmBtn');

  pendingUniversalDeleteCallback = typeof onConfirm === 'function' ? onConfirm : null;
  if (titleEl) titleEl.textContent = title || 'Confirm Deletion';
  if (nameEl) nameEl.textContent = itemName || 'this item';
  if (descEl) {
    if (description) {
      descEl.textContent = description;
      descEl.classList.remove('hidden');
    } else {
      descEl.classList.add('hidden');
    }
  }
  if (btnEl) btnEl.textContent = confirmBtnText || 'Yes, Delete';
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeUniversalDeleteConfirmModal() {
  const modal = document.getElementById('universalDeleteConfirmModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  pendingUniversalDeleteCallback = null;
}

function confirmUniversalDeleteNow() {
  const cb = pendingUniversalDeleteCallback;
  closeUniversalDeleteConfirmModal();
  if (typeof cb === 'function') {
    cb();
  }
}

function deleteIngredient(ingId) {
  const idx = state.ingredients.findIndex(i => i.id === ingId);
  if (idx === -1) return;
  const ing = state.ingredients[idx];
  openUniversalDeleteConfirmModal({
    title: 'Confirm Ingredient Deletion',
    itemName: `"${ing.name}" (₹${formatNum(ing.price, 2)}/${ing.unit})`,
    description: 'This will remove the ingredient from the Ingredients Master List. Past archived cooking records in the History tab will remain unaffected.',
    confirmBtnText: 'Yes, Delete Ingredient',
    onConfirm: () => {
      const curIdx = state.ingredients.findIndex(i => i.id === ingId);
      if (curIdx === -1) return;
      const removed = state.ingredients[curIdx];
      state.ingredients.splice(curIdx, 1);
      saveState();
      renderIngredientsTab();
      showToast(`Deleted "${removed.name}"`);
    }
  });
}

// =========================================================================
// TAB 2: RECIPES FUNCTIONS (Beautified Curved Light-Bordered Table)
// =========================================================================
let recipeCurrentPage = 1;
const RECIPE_PAGE_SIZE = 10;
let lastRecipeSearchKey = '';

function setRecipesPage(page) {
  recipeCurrentPage = Math.max(1, Number(page) || 1);
  renderRecipesTab();
}

function renderRecipesTab() {
  const listEl = document.getElementById('recipeSelectorList');
  const pagBar = document.getElementById('recipesPaginationBar');
  const countBadge = document.getElementById('recipeSidebarCountBadge');
  const container = document.getElementById('activeRecipeContainer');
  if (!listEl || !container) return;

  if (!state.selectedRecipeId && state.recipes.length > 0) {
    state.selectedRecipeId = state.recipes[0].id;
  }

  const q = (document.getElementById('recipeSidebarSearchInput')?.value || '').trim().toLowerCase();
  if (q !== lastRecipeSearchKey) {
    recipeCurrentPage = 1;
    lastRecipeSearchKey = q;
  }

  const filteredRecipes = state.recipes.filter(r =>
    !q || String(r.name || '').toLowerCase().includes(q)
  );

  if (countBadge) {
    countBadge.textContent = `${filteredRecipes.length} total`;
  }

  const totalRecipes = filteredRecipes.length;
  const totalPages = Math.max(1, Math.ceil(totalRecipes / RECIPE_PAGE_SIZE));
  if (recipeCurrentPage > totalPages) recipeCurrentPage = totalPages;
  if (recipeCurrentPage < 1) recipeCurrentPage = 1;

  const startIdx = (recipeCurrentPage - 1) * RECIPE_PAGE_SIZE;
  const endIdx = Math.min(startIdx + RECIPE_PAGE_SIZE, totalRecipes);
  const pageRecipes = filteredRecipes.slice(startIdx, endIdx);

  if (pageRecipes.length === 0) {
    listEl.innerHTML = `<div class="py-6 text-center text-xs text-slate-400">No recipes match "${escapeHtml(q)}".</div>`;
  } else {
    listEl.innerHTML = pageRecipes.map(r => {
      const isSelected = r.id === state.selectedRecipeId;
      return `
        <button onclick="selectRecipe('${r.id}')" class="w-full text-left px-3.5 py-2.5 rounded-xl transition-all duration-200 flex items-center justify-between gap-2 ${
          isSelected
            ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white font-bold shadow-xs scale-[1.01]'
            : 'hover:bg-orange-50/70 text-slate-700 font-medium'
        }">
          <div class="truncate">
            <div class="text-sm truncate">${escapeHtml(r.name)}</div>
            <div class="text-[11px] ${isSelected ? 'text-orange-100' : 'text-slate-400'}">
              Std Yield: ${formatNum(r.stdYield)} ${escapeHtml(r.yieldUnit)} • Serving: ${formatNum(r.servingQty)} ${escapeHtml(r.servingUnit)}
            </div>
          </div>
          <span class="text-xs">→</span>
        </button>
      `;
    }).join('');
  }

  if (pagBar) {
    if (totalRecipes <= RECIPE_PAGE_SIZE) {
      pagBar.innerHTML = `<span class="text-[11px] text-slate-400">Showing ${totalRecipes} recipe${totalRecipes === 1 ? '' : 's'}</span>`;
    } else {
      pagBar.innerHTML = `
        <button type="button" onclick="setRecipesPage(${recipeCurrentPage - 1})" ${recipeCurrentPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-orange-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
          ← Prev
        </button>
        <span class="text-[11px] font-bold text-slate-500">Page ${recipeCurrentPage} / ${totalPages}</span>
        <button type="button" onclick="setRecipesPage(${recipeCurrentPage + 1})" ${recipeCurrentPage >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-orange-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
          Next →
        </button>
      `;
    }
  }

  const recipe = getRecipeById(state.selectedRecipeId);
  if (!recipe) {
    container.innerHTML = `<div class="py-12 text-center text-slate-400">Select or create a recipe to view its details.</div>`;
    return;
  }

  const stdYield = Number(recipe.stdYield) || 1;
  const targetYield = Number(recipe.targetYield) || stdYield;
  const scaleRatio = targetYield / stdYield;

  let stdCalculatedCost = 0;
  let targetCalculatedCost = 0;

  let bodyRowsHtml = '';
  recipe.steps.forEach((step, stepIdx) => {
    const items = step.items || [];
    const rowSpanCount = Math.max(items.length, 1);

    items.forEach((item, itemIdx) => {
      const ing = getIngredientById(item.ingId);
      const ingName = getRecipeItemDisplayName(item, ing);
      const ingRateText = ing ? `₹${formatNum(ing.price)} / ${ing.unit}` : 'N/A';

      const stdQty = Number(item.stdQty) || 0;
      const scaledQty = stdQty * scaleRatio;

      const stdRowCost = calculateIngredientCost(stdQty, item.unit, ing);
      const targetRowCost = calculateIngredientCost(scaledQty, item.unit, ing);

      stdCalculatedCost += stdRowCost;
      targetCalculatedCost += targetRowCost;

      const unitDisplay = item.unit === 'g' ? 'gm' : item.unit;
      const convFactor = ing ? getUnitConversionFactor(item.unit, ing.unit) : 1;
      const convHint = (ing && item.unit !== ing.unit)
        ? `<div class="text-[10px] text-slate-400 mt-0.5">(${formatNum(scaledQty, 2)} ${unitDisplay} = ${formatNum(scaledQty * convFactor, 4)} ${ing.unit})</div>`
        : '';

      bodyRowsHtml += `
        <tr class="animate-row-in">
          <td class="font-semibold text-slate-800">${escapeHtml(ingName)}</td>
          <td class="text-right font-medium text-slate-600 whitespace-nowrap">
            ${formatNum(stdQty, 3)} <span class="text-xs text-slate-400">${escapeHtml(unitDisplay)}</span>
          </td>
          <td id="recScaledQtyCell-${stepIdx}-${itemIdx}" class="text-right font-bold text-orange-700 bg-amber-50/45 whitespace-nowrap">
            ${formatNum(scaledQty, 4)} <span class="text-xs text-orange-800 font-semibold">${escapeHtml(unitDisplay)}</span>
          </td>
          ${itemIdx === 0 ? `
            <td rowspan="${rowSpanCount}" class="align-middle text-center hindi-text text-sm text-slate-700 bg-slate-50/40 px-4 py-3 max-w-xs leading-relaxed">
              ${escapeHtml(step.process || '—')}
            </td>
          ` : ''}
          <td class="text-right text-slate-600 font-medium whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-md bg-slate-100/80 text-xs">${ingRateText}</span>
          </td>
          <td id="recScaledCostCell-${stepIdx}-${itemIdx}" class="text-right font-bold text-slate-900 whitespace-nowrap">
            <div>₹${formatNum(targetRowCost, 2)}</div>
            ${convHint}
          </td>
        </tr>
      `;
    });
  });

  const stdAdjustedCost = stdCalculatedCost * (Number(state.multiplier) || 1);
  const targetAdjustedCost = targetCalculatedCost * (Number(state.multiplier) || 1);

  container.innerHTML = `
    <!-- Recipe Header Actions -->
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
      <div>
        <div class="flex flex-wrap items-center gap-2.5">
          <h3 class="text-xl font-extrabold text-slate-900">${escapeHtml(recipe.name)}</h3>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200/80">
            Yield Type: ${recipe.yieldUnit === 'L' ? 'Liters (L)' : 'Piecewise (pcs)'}
          </span>
          <span class="px-3 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
            🍽️ Standard Serving: ${formatNum(recipe.servingQty)} ${escapeHtml(recipe.servingUnit)} / person
          </span>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button onclick="openRecipeModal('${recipe.id}')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold hover-lift cursor-pointer">
          ✏️ Edit Recipe
        </button>
        <button onclick="deleteRecipe('${recipe.id}')" class="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/80 text-xs font-bold transition cursor-pointer">
          🗑️ Delete
        </button>
      </div>
    </div>

    <!-- Inline Quick Edit Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
      <div class="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
        <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Standard Recipe Yield</label>
        <div class="flex items-center gap-1.5">
          <input type="number" step="0.5" min="0.1" value="${recipe.stdYield}" onchange="updateRecipeQuickField('${recipe.id}', 'stdYield', this.value)" class="w-28 px-3 py-1.5 text-sm font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500" />
          <span class="text-xs font-bold text-slate-600">${escapeHtml(recipe.yieldUnit)}</span>
        </div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
        <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Std Serving Qty / Devotee</label>
        <div class="flex items-center gap-1.5">
          <input type="number" step="1" min="0.5" value="${recipe.servingQty}" onchange="updateRecipeQuickField('${recipe.id}', 'servingQty', this.value)" class="w-28 px-3 py-1.5 text-sm font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500" />
          <span class="text-xs font-bold text-slate-600">${escapeHtml(recipe.servingUnit)} / person</span>
        </div>
      </div>
      <div class="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80">
        <label class="block text-[11px] font-bold uppercase tracking-wider text-orange-700 mb-1">Cook Right Now (Target Yield)</label>
        <div class="flex items-center gap-1.5">
          <input id="recipeTargetYieldTopInput" type="number" step="0.5" min="0.1" value="${targetYield}" oninput="updateRecipeTargetYield('${recipe.id}', this.value, this)" class="w-28 px-3 py-1.5 text-sm font-extrabold bg-white border border-amber-400 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 shadow-2xs" />
          <span id="recipeScalePercentBadge" class="text-xs font-bold text-orange-800">${escapeHtml(recipe.yieldUnit)} (${formatNum(scaleRatio * 100, 0)}%)</span>
        </div>
      </div>
    </div>

    <!-- Beautified 6-Column Curved Recipe Sheet -->
    <div class="modern-table-wrap">
      <div class="overflow-x-auto">
        <table class="sheet-table text-sm">
          <thead>
            <tr class="bg-gradient-to-r from-slate-50 via-orange-50/40 to-amber-50/40 text-slate-700">
              <th class="text-left font-bold text-xs uppercase tracking-wider w-44">Ingredient</th>
              <th class="text-right font-bold text-xs uppercase tracking-wider w-28" title="Standard Recipe Yield">
                Std Yield<br/><span class="text-slate-900 font-extrabold text-sm">${formatNum(stdYield)} ${escapeHtml(recipe.yieldUnit)}</span>
              </th>
              <th class="text-right font-bold text-xs uppercase tracking-wider w-40 bg-amber-50/80 text-orange-900" title="Enter how much quantity you want to cook right now">
                Cook Now<br/>
                <div class="inline-flex items-center justify-end gap-1 mt-1">
                  <input id="recipeTargetYieldColInput" type="number" step="0.5" min="0.1" value="${targetYield}" oninput="updateRecipeTargetYield('${recipe.id}', this.value, this)" class="w-20 px-2 py-1 text-right font-extrabold bg-white border border-amber-300 rounded-lg text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-orange-400" />
                  <span class="text-xs font-extrabold text-orange-900">${escapeHtml(recipe.yieldUnit)}</span>
                </div>
              </th>
              <th class="text-center font-bold text-xs uppercase tracking-wider text-slate-600">
                Cooking Process
              </th>
              <th class="text-right font-bold text-xs uppercase tracking-wider w-28">
                Live Rate
              </th>
              <th id="recipeAmountColHeader" class="text-right font-bold text-xs uppercase tracking-wider w-32 bg-orange-50/40 text-orange-950">
                Amount (${formatNum(targetYield)} ${escapeHtml(recipe.yieldUnit)})
              </th>
            </tr>
          </thead>
          <tbody>
            ${bodyRowsHtml}
          </tbody>
          <tfoot>
            <tr class="bg-slate-50/90 font-bold border-t border-slate-200 recipe-end-summary-row">
              <td colspan="4" class="text-right py-3 px-4 text-slate-600">
                1) Calculated Cost (Sum Total of Ingredients):
              </td>
              <td class="text-right text-xs text-slate-400" title="Cost for Standard Yield (${formatNum(stdYield)} ${recipe.yieldUnit})">
                Std: ${formatCurrency(stdCalculatedCost)}
              </td>
              <td id="recipeFooterTargetCalcCost" class="text-right text-base font-extrabold text-slate-900 bg-amber-50/60">
                ${formatCurrency(targetCalculatedCost)}
              </td>
            </tr>
            <tr class="bg-gradient-to-r from-orange-50/60 to-amber-50/80 font-bold recipe-end-summary-row">
              <td colspan="4" class="text-right py-3 px-4 text-orange-900">
                2) Adjusted Cost (with <span class="underline cursor-pointer hover:text-orange-600" onclick="switchTab('settings')">${Number(state.multiplier).toFixed(2)}x Multiplier</span>):
              </td>
              <td class="text-right text-xs text-orange-700" title="Adjusted Cost for Standard Yield">
                Std: ${formatCurrency(stdAdjustedCost)}
              </td>
              <td id="recipeFooterTargetAdjCost" class="text-right text-lg font-extrabold text-orange-600 bg-orange-100/60">
                ${formatCurrency(targetAdjustedCost)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `;
}

function selectRecipe(recId) {
  state.selectedRecipeId = recId;
  saveState();
  renderRecipesTab();
}

// In-place live DOM update so typing multi-digit numbers in "Cook Right Now" NEVER loses focus or cursor position!
function updateRecipeTargetYield(recId, newVal, sourceInput = null) {
  const rec = getRecipeById(recId);
  if (!rec) return;
  const val = parseFloat(newVal);
  if (isNaN(val) || val <= 0) return;
  rec.targetYield = val;
  saveState();

  const topInp = document.getElementById('recipeTargetYieldTopInput');
  const colInp = document.getElementById('recipeTargetYieldColInput');
  if (topInp && topInp !== sourceInput && document.activeElement !== topInp) {
    topInp.value = val;
  }
  if (colInp && colInp !== sourceInput && document.activeElement !== colInp) {
    colInp.value = val;
  }

  const stdYield = Number(rec.stdYield) || 1;
  const scaleRatio = val / stdYield;

  const badgeEl = document.getElementById('recipeScalePercentBadge');
  if (badgeEl) {
    badgeEl.textContent = `${rec.yieldUnit} (${formatNum(scaleRatio * 100, 0)}%)`;
  }
  const amtHdrEl = document.getElementById('recipeAmountColHeader');
  if (amtHdrEl) {
    amtHdrEl.textContent = `Amount (${formatNum(val)} ${rec.yieldUnit})`;
  }

  let targetCalculatedCost = 0;
  (rec.steps || []).forEach((step, stepIdx) => {
    (step.items || []).forEach((item, itemIdx) => {
      const ing = getIngredientById(item.ingId);
      const stdQty = Number(item.stdQty) || 0;
      const scaledQty = stdQty * scaleRatio;
      const targetRowCost = calculateIngredientCost(scaledQty, item.unit, ing);
      targetCalculatedCost += targetRowCost;

      const unitDisplay = item.unit === 'g' ? 'gm' : item.unit;
      const convFactor = ing ? getUnitConversionFactor(item.unit, ing.unit) : 1;
      const convHint = (ing && item.unit !== ing.unit)
        ? `<div class="text-[10px] text-slate-400 mt-0.5">(${formatNum(scaledQty, 2)} ${unitDisplay} = ${formatNum(scaledQty * convFactor, 4)} ${ing.unit})</div>`
        : '';

      const qtyCell = document.getElementById(`recScaledQtyCell-${stepIdx}-${itemIdx}`);
      if (qtyCell) {
        qtyCell.innerHTML = `${formatNum(scaledQty, 4)} <span class="text-xs text-orange-800 font-semibold">${escapeHtml(unitDisplay)}</span>`;
      }
      const costCell = document.getElementById(`recScaledCostCell-${stepIdx}-${itemIdx}`);
      if (costCell) {
        costCell.innerHTML = `<div>₹${formatNum(targetRowCost, 2)}</div>${convHint}`;
      }
    });
  });

  const targetAdjustedCost = targetCalculatedCost * (Number(state.multiplier) || 1);
  const footCalcEl = document.getElementById('recipeFooterTargetCalcCost');
  if (footCalcEl) footCalcEl.textContent = formatCurrency(targetCalculatedCost);
  const footAdjEl = document.getElementById('recipeFooterTargetAdjCost');
  if (footAdjEl) footAdjEl.textContent = formatCurrency(targetAdjustedCost);
}

function updateRecipeQuickField(recId, field, newVal) {
  const rec = getRecipeById(recId);
  if (!rec) return;
  const val = parseFloat(newVal);
  if (isNaN(val) || val <= 0) return;
  rec[field] = val;
  saveState();
  renderRecipesTab();
  showToast(`Updated ${rec.name}`);
}

function deleteRecipe(recId) {
  if (state.recipes.length <= 1) {
    showToast('At least one recipe must remain in the kitchen.', 'error');
    return;
  }
  const rec = getRecipeById(recId);
  if (!rec) return;
  const modal = document.getElementById('deleteRecipeConfirmModal');
  const idEl = document.getElementById('deleteRecipeConfirmId');
  const nameEl = document.getElementById('deleteRecipeConfirmName');
  if (idEl) idEl.value = rec.id;
  if (nameEl) nameEl.textContent = `"${rec.name}"`;
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeDeleteRecipeConfirmModal() {
  const modal = document.getElementById('deleteRecipeConfirmModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function confirmDeleteRecipeNow() {
  const recId = document.getElementById('deleteRecipeConfirmId')?.value;
  closeDeleteRecipeConfirmModal();
  if (!recId) return;
  if (state.recipes.length <= 1) {
    showToast('At least one recipe must remain in the kitchen.', 'error');
    return;
  }
  const idx = state.recipes.findIndex(r => r.id === recId);
  if (idx === -1) return;
  const name = state.recipes[idx].name;
  state.recipes.splice(idx, 1);
  state.selectedRecipeId = state.recipes[0]?.id || null;
  saveState();
  renderRecipesTab();
  showToast(`Deleted recipe "${name}"`);
}

function openRecipeModal(recId = null) {
  const modal = document.getElementById('recipeModal');
  const title = document.getElementById('recipeModalTitle');
  const idEl = document.getElementById('recipeModalId');
  const nameEl = document.getElementById('recipeModalName');
  const stdYieldEl = document.getElementById('recipeModalStdYield');
  const yieldUnitEl = document.getElementById('recipeModalYieldUnit');
  const servingQtyEl = document.getElementById('recipeModalServingQty');

  if (recId) {
    const rec = getRecipeById(recId);
    if (!rec) return;
    title.textContent = `Edit Recipe — ${rec.name}`;
    idEl.value = rec.id;
    nameEl.value = rec.name;
    stdYieldEl.value = rec.stdYield;
    yieldUnitEl.value = rec.yieldUnit;
    servingQtyEl.value = rec.servingQty;
    modalRecipeDraft = JSON.parse(JSON.stringify(rec.steps));
  } else {
    title.textContent = 'Create New Kitchen Recipe';
    idEl.value = '';
    nameEl.value = '';
    stdYieldEl.value = 1;
    yieldUnitEl.value = 'L';
    servingQtyEl.value = 1;
    modalRecipeDraft = [
      {
        process: 'Test Step',
        items: [
          { ingId: state.ingredients[0]?.id || '', stdQty: 1, unit: 'Kg' }
        ]
      }
    ];
  }
  onRecipeYieldUnitChange();
  renderRecipeModalSteps();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeRecipeModal() {
  const modal = document.getElementById('recipeModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modalRecipeDraft = null;
}

function onRecipeYieldUnitChange() {
  const yieldUnit = document.getElementById('recipeModalYieldUnit')?.value || 'L';
  const badge = document.getElementById('recipeModalServingUnitBadge');
  if (badge) {
    badge.textContent = yieldUnit === 'L' ? 'ml' : 'pcs';
  }
}

function renderRecipeModalSteps() {
  const container = document.getElementById('recipeModalStepsContainer');
  if (!container || !modalRecipeDraft) return;

  container.innerHTML = modalRecipeDraft.map((step, sIdx) => `
    <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3 animate-row-in">
      <div class="flex items-center justify-between gap-2">
        <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-800 text-white">
          Cooking Process Step ${sIdx + 1} (Spans ${step.items.length} ingredient${step.items.length > 1 ? 's' : ''})
        </span>
        <div class="flex items-center gap-2">
          <button type="button" onclick="addIngredientToModalStep(${sIdx})" class="px-2.5 py-1 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-900 text-xs font-bold transition">
            + Add Ingredient to Step ${sIdx + 1}
          </button>
          ${modalRecipeDraft.length > 1 ? `
            <button type="button" onclick="removeRecipeModalStep(${sIdx})" class="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold">
              Remove Step
            </button>
          ` : ''}
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Cooking Process Instructions for Step ${sIdx + 1} (Hindi or English)</label>
        <textarea rows="2" oninput="updateModalStepProcess(${sIdx}, this.value)" placeholder="Write the cooking instruction corresponding to these ingredients..." class="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl hindi-text">${escapeHtml(step.process)}</textarea>
      </div>

      <div class="space-y-2">
        ${step.items.map((it, iIdx) => `
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-slate-200/80 animate-row-in">
            <div class="sm:col-span-6 relative">
              ${(() => {
                const selIng = getIngredientById(it.ingId);
                const selLabel = selIng ? `${selIng.name} — Rate: ₹${selIng.price}/${selIng.unit}` : '';
                if (it.isCustom) {
                  return `
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[10px] font-bold uppercase text-orange-600">Custom Ingredient</label>
                        <input
                          type="text"
                          id="customIngName_${sIdx}_${iIdx}"
                          value="${escapeHtml(it.customName || '')}"
                          placeholder="e.g. Tomato (Boil and Puree)"
                          autocomplete="off"
                          onclick="handleModalCustomIngTripleClick(event, ${sIdx}, ${iIdx})"
                          oninput="updateModalStepItem(${sIdx}, ${iIdx}, 'customName', this.value)"
                          title="Triple-click to switch back to standard ingredient dropdown"
                          class="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-orange-300 rounded-lg bg-orange-50/40 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
                        />
                      </div>
                      <div class="relative">
                        <label class="block text-[10px] font-bold uppercase text-slate-400">Base Ingredient (For Rate)</label>
                        <div class="relative">
                          <input
                            type="text"
                            id="ingSearch_${sIdx}_${iIdx}"
                            value="${escapeHtml(selLabel)}"
                            placeholder="🔍 Select base ingredient..."
                            autocomplete="off"
                            onfocus="openModalIngDropdown(${sIdx}, ${iIdx}, true)"
                            oninput="filterModalIngDropdown(${sIdx}, ${iIdx}, this.value)"
                            onblur="closeModalIngDropdownDelayed(${sIdx}, ${iIdx})"
                            class="w-full px-2.5 py-1.5 pr-7 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                          <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">▾</span>
                          <div
                            id="ingDropdown_${sIdx}_${iIdx}"
                            class="hidden absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-50 divide-y divide-slate-100"
                          ></div>
                        </div>
                      </div>
                    </div>
                  `;
                }
                return `
                  <label class="block text-[10px] font-bold uppercase text-slate-400">Ingredient</label>
                  <div class="relative">
                    <input
                      type="text"
                      id="ingSearch_${sIdx}_${iIdx}"
                      value="${escapeHtml(selLabel)}"
                      placeholder="🔍 Search ingredient..."
                      autocomplete="off"
                      onclick="handleModalIngTripleClick(event, ${sIdx}, ${iIdx})"
                      onfocus="openModalIngDropdown(${sIdx}, ${iIdx}, true)"
                      oninput="filterModalIngDropdown(${sIdx}, ${iIdx}, this.value)"
                      onblur="closeModalIngDropdownDelayed(${sIdx}, ${iIdx})"
                      class="w-full px-2.5 py-1.5 pr-7 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-400"
                    />
                    <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">▾</span>
                    <div
                      id="ingDropdown_${sIdx}_${iIdx}"
                      class="hidden absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-50 divide-y divide-slate-100"
                    ></div>
                  </div>
                `;
              })()}
            </div>
            <div class="sm:col-span-3">
              <label class="block text-[10px] font-bold uppercase text-slate-400">Standard Qty</label>
              <input type="number" step="0.01" min="0" value="${it.stdQty}" oninput="updateModalStepItem(${sIdx}, ${iIdx}, 'stdQty', this.value)" class="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg font-bold" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[10px] font-bold uppercase text-slate-400">Unit</label>
              <select onchange="updateModalStepItem(${sIdx}, ${iIdx}, 'unit', this.value)" class="w-full px-2 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white font-bold">
                ${['Kg', 'g', 'mg', 'L', 'ml', 'piece'].map(u => `<option value="${u}" ${it.unit === u ? 'selected' : ''}>${u === 'g' ? 'g (gm)' : u}</option>`).join('')}
              </select>
            </div>
            <div class="sm:col-span-1 text-right pt-3">
              ${step.items.length > 1 ? `
                <button type="button" onclick="removeIngredientFromModalStep(${sIdx}, ${iIdx})" class="text-red-500 hover:text-red-700 font-bold text-sm px-2" title="Remove ingredient">✕</button>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function updateModalStepProcess(sIdx, val) {
  if (modalRecipeDraft && modalRecipeDraft[sIdx]) {
    modalRecipeDraft[sIdx].process = val;
  }
}

function updateModalStepItem(sIdx, iIdx, field, val) {
  if (!modalRecipeDraft || !modalRecipeDraft[sIdx] || !modalRecipeDraft[sIdx].items[iIdx]) return;
  if (field === 'stdQty') {
    modalRecipeDraft[sIdx].items[iIdx].stdQty = parseFloat(val) || 0;
  } else {
    modalRecipeDraft[sIdx].items[iIdx][field] = val;
  }
}

const modalIngClickTracker = {};

function detectTripleClick(key, evt) {
  if (evt && evt.detail >= 3) {
    delete modalIngClickTracker[key];
    return true;
  }
  const now = Date.now();
  const prev = modalIngClickTracker[key];
  if (prev && (now - prev.lastTs) <= 650) {
    prev.count += 1;
    prev.lastTs = now;
    if (prev.count >= 3) {
      delete modalIngClickTracker[key];
      return true;
    }
  } else {
    modalIngClickTracker[key] = { count: 1, lastTs: now };
  }
  return false;
}

function handleModalIngTripleClick(evt, sIdx, iIdx) {
  if (!detectTripleClick(`ing_${sIdx}_${iIdx}`, evt)) return;
  if (!modalRecipeDraft || !modalRecipeDraft[sIdx] || !modalRecipeDraft[sIdx].items[iIdx]) return;
  const item = modalRecipeDraft[sIdx].items[iIdx];
  item.isCustom = true;
  if (typeof item.customName !== 'string') item.customName = '';
  renderRecipeModalSteps();
  setTimeout(() => {
    const customInp = document.getElementById(`customIngName_${sIdx}_${iIdx}`);
    if (customInp) customInp.focus();
  }, 0);
}

function handleModalCustomIngTripleClick(evt, sIdx, iIdx) {
  if (!detectTripleClick(`custom_${sIdx}_${iIdx}`, evt)) return;
  if (!modalRecipeDraft || !modalRecipeDraft[sIdx] || !modalRecipeDraft[sIdx].items[iIdx]) return;
  const item = modalRecipeDraft[sIdx].items[iIdx];
  item.isCustom = false;
  delete item.customName;
  renderRecipeModalSteps();
  setTimeout(() => {
    const ingInp = document.getElementById(`ingSearch_${sIdx}_${iIdx}`);
    if (ingInp) ingInp.focus();
  }, 0);
}

function openModalIngDropdown(sIdx, iIdx, selectAll) {
  const inp = document.getElementById(`ingSearch_${sIdx}_${iIdx}`);
  if (inp && selectAll) inp.select();
  filterModalIngDropdown(sIdx, iIdx, '');
}

function filterModalIngDropdown(sIdx, iIdx, query) {
  const dd = document.getElementById(`ingDropdown_${sIdx}_${iIdx}`);
  if (!dd) return;
  const q = String(query || '').trim().toLowerCase();
  const currentIngId = modalRecipeDraft?.[sIdx]?.items?.[iIdx]?.ingId || '';
  const matches = (state.ingredients || []).filter(ing =>
    !q || String(ing.name || '').toLowerCase().includes(q)
  );

  if (matches.length === 0) {
    dd.innerHTML = `<div class="px-3 py-2 text-xs text-slate-400 italic">No matching ingredient found</div>`;
  } else {
    dd.innerHTML = matches.map(ing => {
      const isSel = ing.id === currentIngId;
      return `
        <button
          type="button"
          onmousedown="selectModalStepIngredient(${sIdx}, ${iIdx}, '${escapeHtml(ing.id)}')"
          class="w-full text-left px-3 py-2 text-xs sm:text-sm hover:bg-orange-50 flex items-center justify-between gap-2 ${isSel ? 'bg-orange-100/80 font-bold text-orange-900' : 'text-slate-700'}"
        >
          <span class="truncate">${escapeHtml(ing.name)}</span>
          <span class="text-[11px] text-slate-500 shrink-0">₹${ing.price}/${escapeHtml(ing.unit)}</span>
        </button>
      `;
    }).join('');
  }
  dd.classList.remove('hidden');
}

function selectModalStepIngredient(sIdx, iIdx, ingId) {
  updateModalStepItem(sIdx, iIdx, 'ingId', ingId);
  const ing = getIngredientById(ingId);
  const inp = document.getElementById(`ingSearch_${sIdx}_${iIdx}`);
  const dd = document.getElementById(`ingDropdown_${sIdx}_${iIdx}`);
  if (inp && ing) inp.value = `${ing.name} — Rate: ₹${ing.price}/${ing.unit}`;
  if (dd) dd.classList.add('hidden');
}

function closeModalIngDropdownDelayed(sIdx, iIdx) {
  setTimeout(() => {
    const dd = document.getElementById(`ingDropdown_${sIdx}_${iIdx}`);
    if (dd) dd.classList.add('hidden');
    const ingId = modalRecipeDraft?.[sIdx]?.items?.[iIdx]?.ingId;
    const ing = getIngredientById(ingId);
    const inp = document.getElementById(`ingSearch_${sIdx}_${iIdx}`);
    if (inp && ing) inp.value = `${ing.name} — Rate: ₹${ing.price}/${ing.unit}`;
  }, 150);
}

function addRecipeModalStep() {
  if (!modalRecipeDraft) return;
  modalRecipeDraft.push({
    process: '',
    items: [
      { ingId: state.ingredients[0]?.id || '', stdQty: 1, unit: 'Kg' }
    ]
  });
  renderRecipeModalSteps();
}

function removeRecipeModalStep(sIdx) {
  if (!modalRecipeDraft || modalRecipeDraft.length <= 1) return;
  openUniversalDeleteConfirmModal({
    title: 'Confirm Cooking Step Removal',
    itemName: `Cooking Process Step ${sIdx + 1}`,
    description: 'Are you sure you want to remove this cooking step and its linked ingredients from this recipe?',
    confirmBtnText: 'Yes, Remove Step',
    onConfirm: () => {
      if (!modalRecipeDraft || modalRecipeDraft.length <= 1) return;
      modalRecipeDraft.splice(sIdx, 1);
      renderRecipeModalSteps();
    }
  });
}

function addIngredientToModalStep(sIdx) {
  if (!modalRecipeDraft || !modalRecipeDraft[sIdx]) return;
  modalRecipeDraft[sIdx].items.push({
    ingId: state.ingredients[0]?.id || '',
    stdQty: 1,
    unit: 'Kg'
  });
  renderRecipeModalSteps();
}

function removeIngredientFromModalStep(sIdx, iIdx) {
  if (!modalRecipeDraft || !modalRecipeDraft[sIdx] || modalRecipeDraft[sIdx].items.length <= 1) return;
  const item = modalRecipeDraft[sIdx].items[iIdx];
  const ingObj = item ? getIngredientById(item.ingId) : null;
  const dispName = item ? getRecipeItemDisplayName(item, ingObj) : '';
  const ingLabel = (dispName && dispName !== 'Unknown Ingredient') ? `"${dispName}"` : 'this ingredient row';
  openUniversalDeleteConfirmModal({
    title: 'Confirm Step Ingredient Removal',
    itemName: `${ingLabel} from Step ${sIdx + 1}`,
    description: 'Are you sure you want to remove this ingredient from the cooking step?',
    confirmBtnText: 'Yes, Remove Ingredient',
    onConfirm: () => {
      if (!modalRecipeDraft || !modalRecipeDraft[sIdx] || modalRecipeDraft[sIdx].items.length <= 1) return;
      modalRecipeDraft[sIdx].items.splice(iIdx, 1);
      renderRecipeModalSteps();
    }
  });
}

function saveRecipeFromModal() {
  const id = document.getElementById('recipeModalId').value;
  const name = document.getElementById('recipeModalName').value.trim();
  const stdYield = parseFloat(document.getElementById('recipeModalStdYield').value);
  const yieldUnit = document.getElementById('recipeModalYieldUnit').value;
  const servingQty = parseFloat(document.getElementById('recipeModalServingQty').value);
  const servingUnit = yieldUnit === 'L' ? 'ml' : 'pcs';

  if (!name) {
    showToast('Please enter a recipe name', 'error');
    return;
  }
  if (isNaN(stdYield) || stdYield <= 0) {
    showToast('Please enter a valid Standard Yield', 'error');
    return;
  }
  if (isNaN(servingQty) || servingQty <= 0) {
    showToast('Please enter a valid Standard Serving Quantity', 'error');
    return;
  }

  for (let sIdx = 0; sIdx < (modalRecipeDraft || []).length; sIdx++) {
    const step = modalRecipeDraft[sIdx];
    for (let iIdx = 0; iIdx < (step.items || []).length; iIdx++) {
      const it = step.items[iIdx];
      if (it.isCustom) {
        const trimmedCustom = String(it.customName || '').trim();
        if (!trimmedCustom) {
          showToast(`Please enter a custom ingredient name in Step ${sIdx + 1}`, 'error');
          return;
        }
        if (!it.ingId || !getIngredientById(it.ingId)) {
          showToast(`Please select a base ingredient for "${trimmedCustom}" in Step ${sIdx + 1}`, 'error');
          return;
        }
        it.customName = trimmedCustom;
      } else {
        delete it.isCustom;
        delete it.customName;
      }
    }
  }

  const normalizedSteps = JSON.parse(JSON.stringify(modalRecipeDraft));

  if (id) {
    const existing = getRecipeById(id);
    if (existing) {
      existing.name = name;
      existing.stdYield = stdYield;
      existing.yieldUnit = yieldUnit;
      existing.servingQty = servingQty;
      existing.servingUnit = servingUnit;
      existing.steps = normalizedSteps;
      showToast(`Updated recipe "${name}"`);
    }
  } else {
    const newId = 'rec_' + Date.now();
    state.recipes.push({
      id: newId,
      name,
      stdYield,
      targetYield: stdYield,
      yieldUnit,
      servingQty,
      servingUnit,
      steps: normalizedSteps
    });
    state.selectedRecipeId = newId;
    showToast(`Created recipe "${name}"`);
  }

  closeRecipeModal();
  saveState();
  renderRecipesTab();
}

