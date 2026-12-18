// =========================================================================
// PRODUCTION 10-TABLE POSTGRESQL SCHEMA FOR SUPABASE (NO kitchen_daily_plans)
// =========================================================================
const NORMALIZED_SUPABASE_SQL = `-- SRIMATI RADHARANI KI RASOI: 10-TABLE PRODUCTION SCHEMA (ZERO >10KB BLOBS)
-- Paste in Supabase Dashboard -> SQL Editor -> New Query -> Click Run
-- Drops legacy 'kitchen_state' and unnecessary 'kitchen_daily_plans' tables!

DROP TABLE IF EXISTS public.kitchen_state;
DROP TABLE IF EXISTS public.kitchen_daily_plans;

CREATE TABLE IF NOT EXISTS public.kitchen_settings (
  id text PRIMARY KEY,
  multiplier numeric DEFAULT 1.2,
  bg_opacity integer DEFAULT 35,
  standard_timings jsonb DEFAULT '{}'::jsonb,
  google_sheet_config jsonb DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_ingredients (
  id text PRIMARY KEY,
  name text NOT NULL,
  unit text NOT NULL,
  price numeric NOT NULL DEFAULT 1,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_recipes (
  id text PRIMARY KEY,
  name text NOT NULL,
  std_yield numeric NOT NULL DEFAULT 1,
  target_yield numeric NOT NULL DEFAULT 1,
  yield_unit text NOT NULL DEFAULT 'L',
  serving_qty numeric NOT NULL DEFAULT 1,
  serving_unit text NOT NULL DEFAULT 'ml',
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_departments (
  id text PRIMARY KEY,
  name text NOT NULL,
  count integer NOT NULL DEFAULT 0,
  chargeable boolean NOT NULL DEFAULT false,
  profit_multiplier numeric NOT NULL DEFAULT 1.0,
  icon text DEFAULT '🏛️',
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_calendar_days (
  date text PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_history (
  date text PRIMARY KEY,
  total_dishes_cooked integer DEFAULT 0,
  total_calc_cost numeric DEFAULT 0,
  total_adj_cost numeric DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kitchen_history_items (
  id text PRIMARY KEY,
  date text NOT NULL,
  meal text NOT NULL,
  row_index integer NOT NULL DEFAULT 0,
  recipe_id text NOT NULL,
  recipe_name text NOT NULL,
  serving_qty numeric NOT NULL DEFAULT 0,
  serving_unit text NOT NULL DEFAULT 'ml',
  yield_unit text NOT NULL DEFAULT 'L',
  calc_total numeric NOT NULL DEFAULT 0,
  cook_qty numeric NOT NULL DEFAULT 0,
  calc_cost numeric NOT NULL DEFAULT 0,
  adj_cost numeric NOT NULL DEFAULT 0,
  dept_allocations jsonb NOT NULL DEFAULT '{}'::jsonb,
  recipe_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kitchen_history_items_date ON public.kitchen_history_items(date);

CREATE TABLE IF NOT EXISTS public.kitchen_expenses (
  id text PRIMARY KEY,
  date text NOT NULL,
  type text NOT NULL,
  particulars text NOT NULL,
  debit numeric NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kitchen_expenses_date ON public.kitchen_expenses(date);

CREATE TABLE IF NOT EXISTS public.kitchen_claims (
  id text PRIMARY KEY,
  date text NOT NULL,
  dept_id text NOT NULL,
  dept_name text NOT NULL,
  calculated_cost numeric NOT NULL DEFAULT 0,
  final_cost numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  paid_amount numeric NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kitchen_claims_date ON public.kitchen_claims(date);

CREATE TABLE IF NOT EXISTS public.kitchen_manual_revenue (
  id text PRIMARY KEY,
  date text NOT NULL,
  dept_id text NOT NULL,
  dept_name text NOT NULL,
  menu text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kitchen_manual_revenue_date ON public.kitchen_manual_revenue(date);

ALTER TABLE public.kitchen_settings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_ingredients DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_recipes DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_departments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_calendar_days DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_history DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_history_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_expenses DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_claims DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_manual_revenue DISABLE ROW LEVEL SECURITY;`;

// =========================================================================
// GOOGLE APPS SCRIPT WEBHOOK CODE (FOR PERMANENT GOOGLE SHEETS ARCHIVE)
// =========================================================================
const GOOGLE_APPS_SCRIPT_CODE = `// ============================================================================
// SRIMATI RADHARANI KI RASOI — AUTOMATED GOOGLE SHEETS ARCHIVE BACKUP SCRIPT
// 1. Open your Google Sheet -> Extensions -> Apps Script
// 2. Paste this code -> Click Deploy -> New deployment -> Web app (Access: Anyone)
// 3. Copy the Web App URL (.../exec) and paste it into the Kitchen Web App!
// ============================================================================

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(25000);
  try {
var payload = JSON.parse(e.postData.contents);
var ss = SpreadsheetApp.getActiveSpreadsheet();
var stats = {};

if (payload.historyRows) {
  stats.history = upsertSheetRows(ss, 'History_Archive', [
    'Record Key (Date__Meal__Dish)', 'Date', 'Archived At', 'Meal', 'Dish Name',
    'Yield Unit', 'Std Serving', 'Department Allocations', 'Total Qty',
    'Cooked Qty', 'Kitchen Multiplier', 'Frozen Calculated Cost (₹)', 'Frozen Adjusted Cost (₹)'
  ], payload.historyRows);
}

if (payload.expenseRows) {
  stats.expenses = upsertSheetRows(ss, 'Expenses_Archive', [
    'Expense ID', 'Date', 'Expense Type', 'Particulars', 'Debit Amount (₹)', 'Synced At'
  ], payload.expenseRows);
}

if (payload.claimRows) {
  stats.claims = upsertSheetRows(ss, 'Claims_Archive', [
    'Claim ID (Date__Dept)', 'Date', 'Department Name', 'Profit Multiplier',
    'Menu & Quantities Provided', 'Base Adjusted Cost (₹)', 'Calculated Chargeable Cost (₹)',
    'Final Chargeable Cost (₹)', 'Payment Status', 'Paid Amount (₹)', 'Pending Balance (₹)', 'Synced At'
  ], payload.claimRows);
}

if (payload.revenueRows) {
  stats.revenue = upsertSheetRows(ss, 'Revenue_Archive', [
    'Revenue ID', 'Date', 'Department Name', 'Source (CLAIM/MANUAL)',
    'Payment Status', 'Menu / Particulars', 'Realized Amount (₹)', 'Synced At'
  ], payload.revenueRows);
}

var logSheet = ss.getSheetByName('Backup_Log');
if (!logSheet) {
  logSheet = ss.insertSheet('Backup_Log');
  logSheet.appendRow(['Backup Timestamp', 'Backup Trigger', 'History Rows', 'Expense Rows', 'Claim Rows', 'Revenue Rows']);
  logSheet.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#fff7ed');
  logSheet.setFrozenRows(1);
}
logSheet.appendRow([
  new Date().toISOString(),
  payload.trigger || 'Auto Daily Backup',
  (payload.historyRows || []).length,
  (payload.expenseRows || []).length,
  (payload.claimRows || []).length,
  (payload.revenueRows || []).length
]);

return ContentService.createTextOutput(JSON.stringify({ status: 'ok', stats: stats }))
  .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: String(err) }))
  .setMimeType(ContentService.MimeType.JSON);
  } finally {
lock.releaseLock();
  }
}

// Appends new rows permanently and updates modified rows in place (NEVER deletes old rows!)
function upsertSheetRows(ss, sheetName, headers, incomingRows) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
sheet = ss.insertSheet(sheetName);
sheet.appendRow(headers);
sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ffedd5');
sheet.setFrozenRows(1);
  }

  var lastRow = sheet.getLastRow();
  var keyToRowIndex = {};
  if (lastRow > 1) {
var existingKeys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
for (var i = 0; i < existingKeys.length; i++) {
  var k = String(existingKeys[i][0] || '').trim();
  if (k) keyToRowIndex[k] = i + 2;
}
  }

  var appended = 0;
  var updated = 0;
  var rowsToAppend = [];

  for (var r = 0; r < incomingRows.length; r++) {
var rowData = incomingRows[r];
var key = String(rowData[0] || '').trim();
if (!key) continue;
if (keyToRowIndex[key]) {
  sheet.getRange(keyToRowIndex[key], 1, 1, rowData.length).setValues([rowData]);
  updated++;
} else {
  rowsToAppend.push(rowData);
  appended++;
}
  }

  if (rowsToAppend.length > 0) {
sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, rowsToAppend[0].length).setValues(rowsToAppend);
  }

  return { appended: appended, updated: updated };
}`;

function getSupabaseCredentials() {
  let url = DEFAULT_SUPABASE_URL.trim();
  let key = DEFAULT_SUPABASE_ANON_KEY.trim();
  try {
    const saved = JSON.parse(localStorage.getItem(SB_CONFIG_KEY) || '{}');
    if (saved && typeof saved.url === 'string' && saved.url.trim().startsWith('http') &&
        typeof saved.key === 'string' && saved.key.trim().length > 20) {
      url = saved.url.trim();
      key = saved.key.trim();
    }
  } catch (e) {}
  return { url, key };
}

function resetToHardcodedSupabaseDefaults() {
  try {
    localStorage.removeItem(SB_CONFIG_KEY);
  } catch (e) {}
  const urlEl = document.getElementById('sbUrlInput');
  const keyEl = document.getElementById('sbKeyInput');
  if (urlEl) urlEl.value = DEFAULT_SUPABASE_URL;
  if (keyEl) keyEl.value = DEFAULT_SUPABASE_ANON_KEY;
  initSupabaseClient();
  loadStateFromCloud(true);
  showToast('Restored default hardcoded Srimati Radharani ki Rasoi Supabase credentials!');
}

function initSupabaseClient() {
  const { url, key } = getSupabaseCredentials();
  const statusText = document.getElementById('cloudSyncStatusText');
  const statusBtn = document.getElementById('cloudSyncStatusBtn');
  if (url && key && window.supabase && typeof window.supabase.createClient === 'function') {
    try {
      supabaseClient = window.supabase.createClient(url, key);
      if (statusText) {
        statusText.textContent = dbArchitectureMode === 'NORMALIZED_10_TABLES'
          ? 'Cloud Sync ✓'
          : 'Cloud Sync Active';
      }
      if (statusBtn) {
        statusBtn.title = 'Cloud Sync Active ✓ — Click to manage in Settings';
      }
      return true;
    } catch (err) {
      supabaseClient = null;
    }
  }
  supabaseClient = null;
  if (statusText) statusText.textContent = 'Connect Cloud DB';
  return false;
}

// Cleans a single calendar day object so any invalid or legacy hardcoded recipe IDs are stripped out
function sanitizeCalendarDayObject(dateStr, rawDay, validRecIdSet) {
  if (!rawDay || typeof rawDay !== 'object') return null;
  const st = state ? state.standardTimings : {
    breakfast: { bhoga: '07:15', serving: '08:00' },
    lunch:     { bhoga: '12:00', serving: '13:00' },
    dinner:    { bhoga: '19:30', serving: '20:15' }
  };
  const cleanDishes = (arr) => (Array.isArray(arr) ? arr : []).filter(id => Boolean(id && (!validRecIdSet || validRecIdSet.has(id))));
  const cleaned = {
    breakfast: {
      enabled: true,
      fasting: rawDay.breakfast?.fasting !== undefined ? Boolean(rawDay.breakfast.fasting) : getDefaultFastingForDateMeal(dateStr, 'breakfast'),
      bhogaTime: rawDay.breakfast?.bhogaTime || st.breakfast.bhoga,
      servingTime: rawDay.breakfast?.servingTime || st.breakfast.serving,
      customTime: Boolean(rawDay.breakfast?.customTime),
      dishes: cleanDishes(rawDay.breakfast?.dishes)
    },
    lunch: {
      enabled: true,
      fasting: rawDay.lunch?.fasting !== undefined ? Boolean(rawDay.lunch.fasting) : getDefaultFastingForDateMeal(dateStr, 'lunch'),
      bhogaTime: rawDay.lunch?.bhogaTime || st.lunch.bhoga,
      servingTime: rawDay.lunch?.servingTime || st.lunch.serving,
      customTime: Boolean(rawDay.lunch?.customTime),
      dishes: cleanDishes(rawDay.lunch?.dishes)
    },
    dinner: {
      enabled: true,
      fasting: rawDay.dinner?.fasting !== undefined ? Boolean(rawDay.dinner.fasting) : getDefaultFastingForDateMeal(dateStr, 'dinner'),
      bhogaTime: rawDay.dinner?.bhogaTime || st.dinner.bhoga,
      servingTime: rawDay.dinner?.servingTime || st.dinner.serving,
      customTime: Boolean(rawDay.dinner?.customTime),
      dishes: cleanDishes(rawDay.dinner?.dishes)
    },
    order: {
      enabled: Boolean(rawDay.order?.enabled),
      fasting: false,
      bhogaTime: rawDay.order?.bhogaTime || '11:00',
      servingTime: rawDay.order?.servingTime || '11:30',
      dishes: cleanDishes(rawDay.order?.dishes)
    },
    journey: {
      enabled: Boolean(rawDay.journey?.enabled),
      fasting: false,
      bhogaTime: rawDay.journey?.bhogaTime || '06:00',
      servingTime: rawDay.journey?.servingTime || '06:30',
      dishes: cleanDishes(rawDay.journey?.dishes)
    },
    userUpdated: Boolean(rawDay.userUpdated)
  };

  const totalValidDishes =
    cleaned.breakfast.dishes.length +
    cleaned.lunch.dishes.length +
    cleaned.dinner.dishes.length +
    cleaned.order.dishes.length +
    cleaned.journey.dishes.length;

  const hasCustomFasting =
    cleaned.breakfast.fasting !== getDefaultFastingForDateMeal(dateStr, 'breakfast') ||
    cleaned.lunch.fasting !== getDefaultFastingForDateMeal(dateStr, 'lunch') ||
    cleaned.dinner.fasting !== getDefaultFastingForDateMeal(dateStr, 'dinner');

  const hasExtraMeal = cleaned.order.enabled || cleaned.journey.enabled;

  if (totalValidDishes === 0 && !hasCustomFasting && !hasExtraMeal && !cleaned.userUpdated) {
    return null;
  }
  return cleaned;
}

function normalizeAndUpgradeState(s) {
  const def = getDefaultState();
  if (!s || typeof s !== 'object') return def;
  if (s.activeTab === 'multiplier' || s.activeTab === 'departments') {
    s.activeTab = 'settings';
  }
  s.bgOpacity = 35;

  if (!Array.isArray(s.ingredients) || s.ingredients.length === 0) {
    s.ingredients = def.ingredients;
  }
  if (!Array.isArray(s.recipes) || s.recipes.length === 0) {
    s.recipes = def.recipes;
  }
  if (!s.selectedRecipeId || !s.recipes.some(r => r.id === s.selectedRecipeId)) {
    s.selectedRecipeId = s.recipes[0]?.id || 'rec_test';
  }

  if (!Array.isArray(s.departments)) s.departments = [];
  s.departments.forEach(d => {
    if (d.profitMultiplier === undefined || d.profitMultiplier === null || isNaN(Number(d.profitMultiplier))) {
      d.profitMultiplier = d.chargeable ? 1.20 : 1.0;
    } else {
      d.profitMultiplier = Number(d.profitMultiplier);
    }
  });

  const validRecIds = new Set((s.recipes || []).map(r => r.id));
  const cleanCal = {};
  if (s.calendarDays && typeof s.calendarDays === 'object') {
    Object.keys(s.calendarDays).forEach(dateStr => {
      const cleanedDay = sanitizeCalendarDayObject(dateStr, s.calendarDays[dateStr], validRecIds);
      if (cleanedDay) {
        cleanCal[dateStr] = cleanedDay;
      }
    });
  }
  s.calendarDays = cleanCal;

  if (!s.dailyPlans || typeof s.dailyPlans !== 'object') s.dailyPlans = {};
  const validDeptMap = new Map((s.departments || []).map(d => [d.id, d]));
  Object.keys(s.dailyPlans).forEach(dStr => {
    const dp = s.dailyPlans[dStr];
    if (!dp || !dp.meals) return;
    // Skip dates that are locked by a History snapshot
    if (s.history && s.history[dStr]) return;
    ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mk => {
      const mp = dp.meals[mk];
      if (!mp) return;
      if (Array.isArray(mp.deptCols)) {
        mp.deptCols = mp.deptCols.filter(col => {
          if (!col) return false;
          if (col.deptId) return validDeptMap.has(col.deptId);
          // Drop any legacy hardcoded Temple / Abhay Hostel fallback columns
          if (col.customLabel === 'Temple' || col.customLabel === 'Abhay Hostel') return false;
          return Boolean(dp.userModified);
        });
      } else {
        mp.deptCols = [];
      }
      if (Array.isArray(mp.rows)) {
        mp.rows = mp.rows.filter(r => r && r.recipeId && validRecIds.has(r.recipeId));
      } else {
        mp.rows = [];
      }
    });
  });

  if (!s.history || typeof s.history !== 'object') s.history = {};
  Object.keys(s.history).forEach(d => { s.history[d] = pruneHistoryRecord(s.history[d]); });
  const histDates = Object.keys(s.history).sort().reverse();
  if (!s.selectedHistoryDate) {
    s.selectedHistoryDate = histDates[0] || getTodayDateISO();
  }

  if (!s.accounts || typeof s.accounts !== 'object') {
    s.accounts = def.accounts;
  } else {
    if (!Array.isArray(s.accounts.expenses)) s.accounts.expenses = [];
    if (!s.accounts.claims || typeof s.accounts.claims !== 'object') s.accounts.claims = {};
    if (!Array.isArray(s.accounts.manualRevenue)) s.accounts.manualRevenue = [];
  }

  // Repair any existing claims that were previously computed from Cooked Qty instead of the exact quantity supplied to that department
  if (s.history && typeof s.history === 'object' && s.accounts && s.accounts.claims) {
    Object.keys(s.history).forEach(dStr => {
      const hRec = s.history[dStr];
      if (!hRec || !hRec.mealsSnapshot || !hRec.deptSnapshots || !hRec.recipeSnapshots) return;
      const deptAgg = {};
      ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mk => {
        const mp = hRec.mealsSnapshot[mk];
        if (!mp || !mp.enabled || mp.fasting) return;
        const dCols = mp.deptCols || [];
        (mp.rows || []).forEach(r => {
          const rSnap = hRec.recipeSnapshots[r.recipeId];
          if (!rSnap) return;
          dCols.forEach(col => {
            const suppliedQty = (r.frozenDeptQtys && r.frozenDeptQtys[col.colId] !== undefined)
              ? (Number(r.frozenDeptQtys[col.colId]) || 0)
              : computeDeptDishQty(rSnap, r.servingQty, col.count);
            const dSnap = hRec.deptSnapshots[col.deptId];
            if (dSnap && dSnap.chargeable && suppliedQty > 0) {
              if (!deptAgg[dSnap.id]) {
                deptAgg[dSnap.id] = { deptSnap: dSnap, dishesMap: {}, totalAdjCost: 0 };
              }
              const agg = deptAgg[dSnap.id];
              if (!agg.dishesMap[rSnap.id]) {
                agg.dishesMap[rSnap.id] = {
                  recipeId: rSnap.id,
                  name: rSnap.name,
                  yieldUnit: rSnap.yieldUnit,
                  totalQty: 0,
                  adjCostPerUnit: Number(rSnap.adjCostPerYieldUnit) || 0,
                  totalAdjCost: 0
                };
              }
              const de = agg.dishesMap[rSnap.id];
              de.totalQty += suppliedQty;
              const dCost = suppliedQty * (Number(rSnap.adjCostPerYieldUnit) || 0);
              de.totalAdjCost += dCost;
              agg.totalAdjCost += dCost;
            }
          });
        });
      });
      Object.keys(deptAgg).forEach(deptId => {
        const cId = `${dStr}__${deptId}`;
        const existing = s.accounts.claims[cId];
        if (existing && existing.supplyQtyFixedVersion !== 2) {
          const agg = deptAgg[deptId];
          const dSnap = agg.deptSnap;
          const dishItems = Object.values(agg.dishesMap);
          const calcCost = agg.totalAdjCost * (Number(dSnap.profitMultiplier) || 1.2);
          const roundedFinal = Math.round(calcCost);
          existing.dishes = dishItems;
          existing.menuText = dishItems.map(di => `${di.name} (${formatNum(di.totalQty, 2)} ${di.yieldUnit})`).join(', ');
          existing.adjustedCostBase = agg.totalAdjCost;
          existing.calculatedChargeableCost = calcCost;
          existing.finalChargeableCost = roundedFinal;
          if (existing.status === 'paid') existing.paidAmount = roundedFinal;
          else if (existing.status === 'partial' && existing.paidAmount > roundedFinal) existing.paidAmount = roundedFinal;
          existing.supplyQtyFixedVersion = 2;
        }
      });
    });
  }
  if (!s.accountsSubTab) s.accountsSubTab = 'expenses';

  if (!s.googleSheetConfig || typeof s.googleSheetConfig !== 'object') {
    s.googleSheetConfig = def.googleSheetConfig;
  }
  if (s.googleSheetConfig && s.googleSheetConfig.uamConfig && !s.uamConfig) {
    s.uamConfig = s.googleSheetConfig.uamConfig;
  }
  s.uamConfig = normalizeUamConfig(s.uamConfig);
  if (s.googleSheetConfig && s.googleSheetConfig.aiImportConfig && !s.aiImportConfig) {
    s.aiImportConfig = s.googleSheetConfig.aiImportConfig;
  }
  s.aiImportConfig = normalizeAiImportConfig(s.aiImportConfig);
  try {
    const localAi = JSON.parse(localStorage.getItem(AI_IMPORT_CONFIG_STORAGE_KEY) || '{}');
    if (localAi && typeof localAi === 'object') {
      if (localAi.apiKey && !s.aiImportConfig.apiKey) s.aiImportConfig.apiKey = String(localAi.apiKey).trim();
      if (localAi.model && !s.aiImportConfig.model) s.aiImportConfig.model = localAi.model;
      if (localAi.defaultNewIngRate !== undefined && s.aiImportConfig.defaultNewIngRate === 11) {
        const r = Number(localAi.defaultNewIngRate);
        if (!isNaN(r) && r >= 0) s.aiImportConfig.defaultNewIngRate = r;
      }
    }
  } catch (e) {}
  try {
    const localGs = JSON.parse(localStorage.getItem(GSHEET_CONFIG_KEY) || '{}');
    if (localGs && localGs.webhookUrl && !s.googleSheetConfig.webhookUrl) {
      s.googleSheetConfig = { ...s.googleSheetConfig, ...localGs };
    }
  } catch (e) {}

  return s;
}

function loadState() {
  let s = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ingredients && parsed.recipes) {
        s = normalizeAndUpgradeState(parsed);
      }
    }
  } catch (e) {}
  if (!s) s = normalizeAndUpgradeState(getDefaultState());
  // Always default Daily Kitchen date to Tomorrow whenever the app is opened
  const tomorrowIso = getTomorrowDateISO();
  s.selectedDailyDate = tomorrowIso;
  s.selectedCalendarDate = tomorrowIso;
  const [tmY, tmM] = tomorrowIso.split('-').map(Number);
  if (tmY) s.calendarYear = tmY;
  if (tmM) s.calendarMonth = tmM - 1;
  return s;
}

// Prunes a history record in-place so it ONLY stores compact cost metadata (NEVER full recipe steps!)
function pruneHistoryRecord(h) {
  if (!h || typeof h !== 'object') return h;
  const usedDeptIds = new Set();
  const usedRecIds = new Set();
  const mealKeys = ['breakfast', 'lunch', 'dinner', 'order', 'journey'];
  const meals = h.mealsSnapshot || {};
  mealKeys.forEach(mk => {
    const mp = meals[mk];
    if (!mp || !mp.enabled || mp.fasting) return;
    (mp.deptCols || []).forEach(c => { if (c && c.deptId) usedDeptIds.add(c.deptId); });
    (mp.rows || []).forEach(r => { if (r && r.recipeId) usedRecIds.add(r.recipeId); });
  });
  if (h.deptSnapshots && usedDeptIds.size > 0) {
    const slimDepts = {};
    usedDeptIds.forEach(id => {
      if (h.deptSnapshots[id]) slimDepts[id] = h.deptSnapshots[id];
    });
    h.deptSnapshots = slimDepts;
  }
  if (h.recipeSnapshots) {
    const slimRecs = {};
    usedRecIds.forEach(id => {
      const rs = h.recipeSnapshots[id];
      if (rs) {
        const copy = { ...rs };
        delete copy.steps;
        slimRecs[id] = copy;
      }
    });
    h.recipeSnapshots = slimRecs;
  }
  return h;
}

function decomposeHistoryDateForSupabase(dateStr, h, nowIso) {
  pruneHistoryRecord(h);
  const mealKeys = ['breakfast', 'lunch', 'dinner', 'order', 'journey'];
  const mealsMeta = {};
  const itemRows = [];

  mealKeys.forEach(mKey => {
    const mp = (h.mealsSnapshot && h.mealsSnapshot[mKey]) || null;
    if (!mp) return;
    mealsMeta[mKey] = {
      enabled: Boolean(mp.enabled),
      fasting: Boolean(mp.fasting),
      bhogaTime: mp.bhogaTime || '',
      servingTime: mp.servingTime || '',
      deptCols: mp.deptCols || []
    };
    if (!mp.enabled || mp.fasting) return;
    (mp.rows || []).forEach((row, rIdx) => {
      const recSnap = (h.recipeSnapshots && h.recipeSnapshots[row.recipeId]) || getRecipeById(row.recipeId) || {};
      const slimSnap = {
        id: recSnap.id || row.recipeId || '',
        name: recSnap.name || 'Dish',
        stdYield: Number(recSnap.stdYield) || 1,
        yieldUnit: recSnap.yieldUnit || 'L',
        servingQty: Number(recSnap.servingQty) || 1,
        servingUnit: recSnap.servingUnit || 'ml',
        calcCostPerYieldUnit: Number(recSnap.calcCostPerYieldUnit) || 0,
        adjCostPerYieldUnit: Number(recSnap.adjCostPerYieldUnit) || 0
      };
      itemRows.push({
        id: `${dateStr}__${mKey}__${rIdx}`,
        date: dateStr,
        meal: mKey,
        row_index: rIdx,
        recipe_id: row.recipeId || '',
        recipe_name: slimSnap.name,
        serving_qty: Number(row.servingQty) || 0,
        serving_unit: slimSnap.servingUnit,
        yield_unit: slimSnap.yieldUnit,
        calc_total: Number(row.frozenCalcTotal ?? 0),
        cook_qty: Number(row.frozenCookQty ?? row.adjustedQty ?? 0),
        calc_cost: Number(row.frozenRowCalcCost ?? 0),
        adj_cost: Number(row.frozenRowAdjCost ?? 0),
        dept_allocations: {
          frozenDeptQtys: row.frozenDeptQtys || {},
          overrides: row.overrides || {},
          calcOverride: row.calcOverride ?? null
        },
        recipe_snapshot: slimSnap,
        updated_at: nowIso
      });
    });
  });

  const headerRow = {
    date: dateStr,
    total_dishes_cooked: Number(h.totalDishesCooked || 0),
    total_calc_cost: Number(h.totalCalcCost || 0),
    total_adj_cost: Number(h.totalAdjCost || 0),
    data: {
      date: dateStr,
      updatedAt: h.updatedAt || nowIso,
      kitchenMultiplierSnapshot: Number(h.kitchenMultiplierSnapshot || 1.2),
      deptSnapshots: h.deptSnapshots || {},
      mealsMeta: mealsMeta,
      splitVersion: 2
    },
    updated_at: nowIso
  };

  return { headerRow, itemRows };
}

function reconstructHistoryFromSupabase(histRows, histItemRows) {
  const historyMap = {};
  const itemsByDate = {};
  if (Array.isArray(histItemRows)) {
    histItemRows.forEach(it => {
      if (!it || !it.date) return;
      if (!itemsByDate[it.date]) itemsByDate[it.date] = [];
      itemsByDate[it.date].push(it);
    });
  }

  (histRows || []).forEach(r => {
    if (!r || !r.date) return;
    const rawData = r.data || {};
    const dateItems = (itemsByDate[r.date] || []).sort((a, b) => (Number(a.row_index) || 0) - (Number(b.row_index) || 0));

    if (rawData.mealsMeta || dateItems.length > 0) {
      const mealsSnapshot = {};
      const recipeSnapshots = {};
      const srcMeta = rawData.mealsMeta || rawData.mealsSnapshot || {};
      ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mk => {
        const m = srcMeta[mk];
        if (m) {
          mealsSnapshot[mk] = {
            enabled: Boolean(m.enabled),
            fasting: Boolean(m.fasting),
            bhogaTime: m.bhogaTime || '07:15',
            servingTime: m.servingTime || '08:00',
            deptCols: m.deptCols || [],
            rows: []
          };
        }
      });

      dateItems.forEach(it => {
        const mk = it.meal || 'lunch';
        if (!mealsSnapshot[mk]) {
          mealsSnapshot[mk] = { enabled: true, fasting: false, bhogaTime: '12:00', servingTime: '13:00', deptCols: [], rows: [] };
        }
        const alloc = it.dept_allocations || {};
        mealsSnapshot[mk].rows.push({
          recipeId: it.recipe_id,
          servingQty: Number(it.serving_qty) || 0,
          overrides: alloc.overrides || {},
          calcOverride: alloc.calcOverride ?? null,
          adjustedQty: Number(it.cook_qty) || 0,
          frozenDeptQtys: alloc.frozenDeptQtys || {},
          frozenCalcTotal: Number(it.calc_total) || 0,
          frozenCookQty: Number(it.cook_qty) || 0,
          frozenRowCalcCost: Number(it.calc_cost) || 0,
          frozenRowAdjCost: Number(it.adj_cost) || 0
        });
        if (it.recipe_id && it.recipe_snapshot && Object.keys(it.recipe_snapshot).length > 0) {
          const snapCopy = { ...it.recipe_snapshot };
          delete snapCopy.steps;
          recipeSnapshots[it.recipe_id] = snapCopy;
        }
      });

      historyMap[r.date] = {
        date: r.date,
        updatedAt: rawData.updatedAt || r.updated_at,
        kitchenMultiplierSnapshot: Number(rawData.kitchenMultiplierSnapshot || 1.2),
        deptSnapshots: rawData.deptSnapshots || {},
        recipeSnapshots: recipeSnapshots,
        mealsSnapshot: mealsSnapshot,
        totalDishesCooked: Number(r.total_dishes_cooked ?? rawData.totalDishesCooked ?? 0),
        totalCalcCost: Number(r.total_calc_cost ?? rawData.totalCalcCost ?? 0),
        totalAdjCost: Number(r.total_adj_cost ?? rawData.totalAdjCost ?? 0)
      };
    } else {
      historyMap[r.date] = pruneHistoryRecord(rawData);
    }
  });

  return historyMap;
}

// Builds per-row JSON signatures across all 10 tables (no kitchen_daily_plans)
function buildRowSignatures(st) {
  const sig = {
    settings: JSON.stringify({
      multiplier: st.multiplier,
      bgOpacity: st.bgOpacity,
      standardTimings: st.standardTimings,
      googleSheetConfig: st.googleSheetConfig,
      uamConfig: st.uamConfig,
      aiImportConfig: st.aiImportConfig
    }),
    ingredients: {},
    recipes: {},
    departments: {},
    calendarDays: {},
    history: {},
    expenses: {},
    claims: {},
    manualRevenue: {}
  };
  (st.ingredients || []).forEach(x => { sig.ingredients[x.id] = JSON.stringify(x); });
  (st.recipes || []).forEach(x => { sig.recipes[x.id] = JSON.stringify(x); });
  (st.departments || []).forEach(x => { sig.departments[x.id] = JSON.stringify(x); });
  Object.keys(st.calendarDays || {}).forEach(d => { sig.calendarDays[d] = JSON.stringify(st.calendarDays[d]); });
  Object.keys(st.history || {}).forEach(d => { sig.history[d] = JSON.stringify(st.history[d]); });
  ((st.accounts && st.accounts.expenses) || []).forEach(x => { sig.expenses[x.id] = JSON.stringify(x); });
  Object.keys((st.accounts && st.accounts.claims) || {}).forEach(id => { sig.claims[id] = JSON.stringify(st.accounts.claims[id]); });
  ((st.accounts && st.accounts.manualRevenue) || []).forEach(x => { sig.manualRevenue[x.id] = JSON.stringify(x); });
  return sig;
}

function updateDatabaseAndBackupStatusUI() {
  const statusText = document.getElementById('cloudSyncStatusText');
  const modalBadge = document.getElementById('sbModalModeBadge');
  const settingsBadge = document.getElementById('settingsDbModeBadge');
  const settingsTelemetry = document.getElementById('settingsDbTelemetryBox');
  const modalTelemetry = document.getElementById('sbLastGranularSyncLabel');

  const isNormalized = dbArchitectureMode === 'NORMALIZED_10_TABLES';
  const syncBtn = document.getElementById('cloudSyncStatusBtn');
  const syncDot = document.getElementById('cloudSyncStatusDot');
  if (statusText && supabaseClient) {
    statusText.textContent = isNormalized ? 'Cloud Sync ✓' : 'Cloud Sync (Legacy)';
  }
  if (syncBtn) {
    syncBtn.title = supabaseClient
      ? 'Cloud Sync Active ✓ — Click to view Settings'
      : 'Offline / Local Mode — Click to configure Cloud Sync in Settings';
  }
  if (syncDot) {
    syncDot.className = supabaseClient
      ? 'w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white absolute -top-0.5 -right-0.5'
      : 'w-2.5 h-2.5 rounded-full bg-slate-400 ring-2 ring-white absolute -top-0.5 -right-0.5';
  }
  if (modalBadge) {
    modalBadge.textContent = isNormalized ? '10-Table Granular Mode ✓' : 'Legacy 1-Table Mode';
    modalBadge.className = isNormalized
      ? 'px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300'
      : 'px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300';
  }
  if (settingsBadge) {
    settingsBadge.textContent = isNormalized ? '10-Table Granular Mode ✓' : 'Legacy 1-Table Mode';
    settingsBadge.className = isNormalized
      ? 'px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300'
      : 'px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300';
  }
  if (settingsTelemetry) settingsTelemetry.textContent = lastGranularSyncTelemetry;
  if (modalTelemetry) modalTelemetry.textContent = lastGranularSyncTelemetry;

  const gsCfg = state.googleSheetConfig || {};
  const hasUrl = Boolean(gsCfg.webhookUrl && gsCfg.webhookUrl.trim());
  const gsSettingsBadge = document.getElementById('settingsGsheetBadge');
  const gsSettingsBox = document.getElementById('settingsGsheetLastSyncBox');
  const gsModalInfo = document.getElementById('gsModalLastBackupInfo');
  const gsModalPill = document.getElementById('gsModalStatusPill');
  if (gsSettingsBadge) {
    gsSettingsBadge.textContent = hasUrl ? (gsCfg.autoDaily ? 'Auto-Daily Active ✓' : 'Webhook Configured ✓') : 'Setup Needed';
  }
  const infoStr = gsCfg.lastBackupTimestamp
    ? `Last Backed Up: ${new Date(gsCfg.lastBackupTimestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} (${gsCfg.totalRowsArchived || 0} rows archived)`
    : (hasUrl ? 'Webhook URL connected — Click "Backup Now" to run first sync' : 'Not backed up yet — Paste Google Apps Script URL to enable');
  if (gsSettingsBox) gsSettingsBox.textContent = infoStr;
  if (gsModalInfo) gsModalInfo.textContent = infoStr;
  if (gsModalPill) gsModalPill.textContent = hasUrl ? 'Connected ✓' : 'Setup Guide';
}

async function loadStateFromCloud(notify = false) {
  if (!supabaseClient) {
    hasCompletedInitialCloudLoad = true;
    return;
  }
  try {
    const { data: settingsRow, error: settingsErr } = await supabaseClient
      .from('kitchen_settings')
      .select('*')
      .eq('id', 'main')
      .maybeSingle();

    if (!settingsErr) {
      dbArchitectureMode = 'NORMALIZED_10_TABLES';

      // Always fetch all normalized tables from Supabase (even if settingsRow is empty)
      const [
        ingRes, recRes, deptRes, calRes, histRes, histItemsRes, expRes, claimRes, revRes
      ] = await Promise.all([
        supabaseClient.from('kitchen_ingredients').select('*'),
        supabaseClient.from('kitchen_recipes').select('*'),
        supabaseClient.from('kitchen_departments').select('*'),
        supabaseClient.from('kitchen_calendar_days').select('*'),
        supabaseClient.from('kitchen_history').select('*'),
        supabaseClient.from('kitchen_history_items').select('*'),
        supabaseClient.from('kitchen_expenses').select('*'),
        supabaseClient.from('kitchen_claims').select('*'),
        supabaseClient.from('kitchen_manual_revenue').select('*')
      ]);

      if (true) {
        const assembled = getDefaultState();
        assembled.activeTab = state.activeTab || 'daily';
        assembled.selectedCalendarDate = state.selectedCalendarDate || getTomorrowDateISO();
        assembled.selectedDailyDate = state.selectedDailyDate || getTomorrowDateISO();
        const [calY, calM] = assembled.selectedCalendarDate.split('-').map(Number);
        if (calY) assembled.calendarYear = calY;
        if (calM) assembled.calendarMonth = calM - 1;

        // Preserve in-progress Daily Kitchen edits cached in localStorage on this browser!
        if (state && state.dailyPlans && typeof state.dailyPlans === 'object') {
          assembled.dailyPlans = {};
          Object.keys(state.dailyPlans).forEach(dStr => {
            if (state.dailyPlans[dStr] && state.dailyPlans[dStr].userModified) {
              assembled.dailyPlans[dStr] = JSON.parse(JSON.stringify(state.dailyPlans[dStr]));
            }
          });
        }

        if (state && state.uamConfig) {
          assembled.uamConfig = normalizeUamConfig(state.uamConfig);
        }
        if (settingsRow) {
          if (settingsRow.multiplier !== undefined && settingsRow.multiplier !== null) {
            assembled.multiplier = Number(settingsRow.multiplier);
          }
          assembled.bgOpacity = 35;
          if (settingsRow.standard_timings && Object.keys(settingsRow.standard_timings).length > 0) {
            assembled.standardTimings = settingsRow.standard_timings;
          }
          if (settingsRow.google_sheet_config && Object.keys(settingsRow.google_sheet_config).length > 0) {
            const { uamConfig: cloudUam, aiImportConfig: cloudAiCfg, ...restGs } = settingsRow.google_sheet_config;
            assembled.googleSheetConfig = { ...assembled.googleSheetConfig, ...restGs };
            if (cloudAiCfg) {
              const localAi = (state && state.aiImportConfig) ? normalizeAiImportConfig(state.aiImportConfig) : getDefaultAiImportConfig();
              const normCloudAi = normalizeAiImportConfig(cloudAiCfg);
              assembled.aiImportConfig = {
                apiKey: normCloudAi.apiKey || localAi.apiKey,
                model: normCloudAi.model || localAi.model,
                defaultNewIngRate: normCloudAi.defaultNewIngRate
              };
            } else if (state && state.aiImportConfig) {
              assembled.aiImportConfig = normalizeAiImportConfig(state.aiImportConfig);
            }
            if (cloudUam) {
              const hasCloudUsers = (cloudUam.admins || []).some(a => a && a.username) || (cloudUam.managers || []).some(m => m && m.username);
              const localUam = (state && state.uamConfig) ? normalizeUamConfig(state.uamConfig) : null;
              const hasLocalUsers = localUam && ((localUam.admins || []).some(a => a && a.username) || (localUam.managers || []).some(m => m && m.username));
              assembled.uamConfig = (!hasCloudUsers && hasLocalUsers) ? localUam : normalizeUamConfig(cloudUam);
            } else if (state && state.uamConfig) {
              assembled.uamConfig = normalizeUamConfig(state.uamConfig);
            }
          } else if (state && state.uamConfig) {
            assembled.uamConfig = normalizeUamConfig(state.uamConfig);
          }
        }

        if (Array.isArray(ingRes.data) && ingRes.data.length > 0) {
          assembled.ingredients = ingRes.data.map(r => ({
            id: r.id,
            name: r.name,
            unit: r.unit,
            price: Number(r.price)
          }));
        }
        if (Array.isArray(recRes.data) && recRes.data.length > 0) {
          assembled.recipes = recRes.data.map(r => ({
            id: r.id,
            name: r.name,
            stdYield: Number(r.std_yield),
            targetYield: Number(r.target_yield),
            yieldUnit: r.yield_unit,
            servingQty: Number(r.serving_qty),
            servingUnit: r.serving_unit,
            steps: r.steps || []
          }));
        }
        // Strictly populate departments from Supabase kitchen_departments (if table is empty, departments is [])
        if (Array.isArray(deptRes.data)) {
          assembled.departments = deptRes.data.map(r => ({
            id: r.id,
            name: r.name,
            count: Number(r.count),
            chargeable: Boolean(r.chargeable),
            profitMultiplier: Number(r.profit_multiplier || 1.0),
            icon: r.icon || '🏛️'
          }));
        } else {
          assembled.departments = [];
        }

        // Strictly load Calendar Days from Supabase AND purge any old hardcoded recipe IDs (like rec_alu_bagan_badi, rec_jeera_rice, rec_dal_fry)
        const validRecIds = new Set(assembled.recipes.map(r => r.id));
        assembled.calendarDays = {};
        const staleCalDatesToDelete = [];
        const cleanedCalRowsToUpsert = [];

        if (Array.isArray(calRes.data)) {
          calRes.data.forEach(r => {
            if (!r || !r.date) return;
            const rawJson = JSON.stringify(r.data || {});
            const cleanedDay = sanitizeCalendarDayObject(r.date, r.data, validRecIds);
            if (!cleanedDay) {
              staleCalDatesToDelete.push(r.date);
            } else {
              assembled.calendarDays[r.date] = cleanedDay;
              if (JSON.stringify(cleanedDay) !== rawJson) {
                cleanedCalRowsToUpsert.push({
                  date: r.date,
                  data: cleanedDay,
                  updated_at: new Date().toISOString()
                });
              }
            }
          });
        }

        // Clean up any stale auto-hardcoded rows in kitchen_calendar_days (and empty out obsolete kitchen_daily_plans) in the background
        if (staleCalDatesToDelete.length > 0) {
          supabaseClient.from('kitchen_calendar_days').delete().in('date', staleCalDatesToDelete).then(() => {}).catch(() => {});
        }
        if (cleanedCalRowsToUpsert.length > 0) {
          supabaseClient.from('kitchen_calendar_days').upsert(cleanedCalRowsToUpsert).then(() => {}).catch(() => {});
        }
        supabaseClient.from('kitchen_daily_plans').delete().neq('date', '').then(() => {}).catch(() => {});

        if (Array.isArray(histRes.data) && histRes.data.length > 0) {
          assembled.history = reconstructHistoryFromSupabase(histRes.data, histItemsRes && !histItemsRes.error ? histItemsRes.data : []);
        } else {
          assembled.history = {};
        }

        if (Array.isArray(expRes.data)) {
          assembled.accounts.expenses = expRes.data.map(r => ({
            id: r.id,
            date: r.date,
            type: r.type,
            particulars: r.particulars,
            debit: Number(r.debit)
          }));
        }
        if (Array.isArray(claimRes.data)) {
          assembled.accounts.claims = {};
          claimRes.data.forEach(r => {
            assembled.accounts.claims[r.id] = {
              ...(r.data || {}),
              id: r.id,
              date: r.date,
              deptId: r.dept_id,
              deptName: r.dept_name,
              calculatedChargeableCost: Number(r.calculated_cost),
              finalChargeableCost: Number(r.final_cost),
              status: r.status,
              paidAmount: Number(r.paid_amount)
            };
          });
        }
        if (Array.isArray(revRes.data)) {
          assembled.accounts.manualRevenue = revRes.data.map(r => ({
            id: r.id,
            date: r.date,
            deptId: r.dept_id,
            deptName: r.dept_name,
            menu: r.menu,
            amount: Number(r.amount)
          }));
        }

        state = normalizeAndUpgradeState(assembled);
        calEditorDraftDate = null;
        calEditorDraft = null;
        calEditorDirty = false;
        hasCompletedInitialCloudLoad = true;
        cloudRowSignatures = buildRowSignatures(state);
        lastGranularSyncTelemetry = `Loaded from Supabase (${state.ingredients.length} ing, ${state.recipes.length} rec, ${Object.keys(state.calendarDays).length} calendar days, ${Object.keys(state.history).length} history days)`;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
        revalidateActiveUamSessionAfterCloudSync();
        applyUamRolePermissions();
        updateNavCounts();
        updateDatabaseAndBackupStatusUI();
        switchTab(state.activeTab || 'daily');
        if (notify) showToast('Loaded kitchen data from Supabase!');
        checkAndRunDailyGoogleSheetAutoBackup();
        return;
      } else {
        hasCompletedInitialCloudLoad = true;
        await migrateStateToNormalizedTables(notify);
        checkAndRunDailyGoogleSheetAutoBackup();
        return;
      }
    }

    hasCompletedInitialCloudLoad = true;
    updateDatabaseAndBackupStatusUI();
  } catch (err) {
    hasCompletedInitialCloudLoad = true;
    if (notify) showToast('Could not reach Supabase cloud', 'error');
  }
}

async function migrateStateToNormalizedTables(notify = true) {
  if (!supabaseClient) {
    if (notify) showToast('Supabase client not connected', 'error');
    return;
  }
  try {
    const statusText = document.getElementById('cloudSyncStatusText');
    if (statusText) statusText.textContent = 'Syncing Tables...';
    const nowIso = new Date().toISOString();

    const { error: setErr } = await supabaseClient.from('kitchen_settings').upsert({
      id: 'main',
      multiplier: Number(state.multiplier) || 1.2,
      bg_opacity: 35,
      standard_timings: state.standardTimings || {},
      google_sheet_config: { ...(state.googleSheetConfig || {}), uamConfig: state.uamConfig || getDefaultUamConfig(), aiImportConfig: state.aiImportConfig || getDefaultAiImportConfig() },
      updated_at: nowIso
    });

    if (setErr) {
      if (notify) {
        showToast('Please run the SQL Script in Supabase SQL Editor first! (' + setErr.message + ')', 'error');
      }
      return;
    }

    const ingRows = (state.ingredients || []).map(x => ({
      id: x.id, name: x.name, unit: x.unit, price: Number(x.price) || 0, updated_at: nowIso
    }));
    const recRows = (state.recipes || []).map(r => ({
      id: r.id, name: r.name, std_yield: Number(r.stdYield) || 1, target_yield: Number(r.targetYield) || 1,
      yield_unit: r.yieldUnit || 'L', serving_qty: Number(r.servingQty) || 1,
      serving_unit: r.servingUnit || 'ml', steps: r.steps || [], updated_at: nowIso
    }));
    const deptRows = (state.departments || []).map(d => ({
      id: d.id, name: d.name, count: Number(d.count) || 0, chargeable: Boolean(d.chargeable),
      profit_multiplier: Number(d.profitMultiplier || 1.0), icon: d.icon || '🏛️', updated_at: nowIso
    }));
    const calRows = Object.keys(state.calendarDays || {}).map(d => ({
      date: d, data: state.calendarDays[d], updated_at: nowIso
    }));
    const histRows = [];
    const histItemRows = [];
    Object.keys(state.history || {}).forEach(d => {
      const { headerRow, itemRows } = decomposeHistoryDateForSupabase(d, state.history[d], nowIso);
      histRows.push(headerRow);
      histItemRows.push(...itemRows);
    });
    const expRows = ((state.accounts && state.accounts.expenses) || []).map(e => ({
      id: e.id, date: e.date, type: e.type, particulars: e.particulars, debit: Number(e.debit) || 0, updated_at: nowIso
    }));
    const claimRows = Object.values((state.accounts && state.accounts.claims) || {}).map(c => ({
      id: c.id, date: c.date, dept_id: c.deptId, dept_name: c.deptName,
      calculated_cost: Number(c.calculatedChargeableCost) || 0,
      final_cost: Number(c.finalChargeableCost) || 0,
      status: c.status || 'pending',
      paid_amount: Number(c.paidAmount) || 0,
      data: c,
      updated_at: nowIso
    }));
    const revRows = ((state.accounts && state.accounts.manualRevenue) || []).map(r => ({
      id: r.id, date: r.date, dept_id: r.deptId, dept_name: r.deptName, menu: r.menu, amount: Number(r.amount) || 0, updated_at: nowIso
    }));

    const tasks = [];
    if (ingRows.length) tasks.push(supabaseClient.from('kitchen_ingredients').upsert(ingRows));
    if (recRows.length) tasks.push(supabaseClient.from('kitchen_recipes').upsert(recRows));
    if (deptRows.length) tasks.push(supabaseClient.from('kitchen_departments').upsert(deptRows));
    if (calRows.length) tasks.push(supabaseClient.from('kitchen_calendar_days').upsert(calRows));
    if (histRows.length) tasks.push(supabaseClient.from('kitchen_history').upsert(histRows));
    if (histItemRows.length) tasks.push(supabaseClient.from('kitchen_history_items').upsert(histItemRows));
    tasks.push(supabaseClient.from('kitchen_state').delete().eq('id', 'main').then(() => {}).catch(() => {}));
    tasks.push(supabaseClient.from('kitchen_daily_plans').delete().neq('date', '').then(() => {}).catch(() => {}));
    if (expRows.length) tasks.push(supabaseClient.from('kitchen_expenses').upsert(expRows));
    if (claimRows.length) tasks.push(supabaseClient.from('kitchen_claims').upsert(claimRows));
    if (revRows.length) tasks.push(supabaseClient.from('kitchen_manual_revenue').upsert(revRows));

    await Promise.all(tasks);

    dbArchitectureMode = 'NORMALIZED_10_TABLES';
    cloudRowSignatures = buildRowSignatures(state);
    lastGranularSyncTelemetry = `Synced 10 Normalized Tables (${ingRows.length} ing, ${recRows.length} rec, ${calRows.length} cal days, ${histRows.length} hist days)`;
    updateDatabaseAndBackupStatusUI();
    if (notify) {
      showToast('Synced all data to Normalized Supabase Tables!');
    }
  } catch (err) {
    if (notify) showToast('Migration error: ' + err.message, 'error');
  }
}

let isCloudSyncInFlight = false;
let hasPendingCloudSync = false;

// Granular Row-Level Diff Sync Engine: Only pushes the specific row(s) that were added/edited/deleted!
async function saveStateToCloud(notify = false) {
  if (!supabaseClient || !hasCompletedInitialCloudLoad) return;
  if (isCloudSyncInFlight) {
    hasPendingCloudSync = true;
    return;
  }
  isCloudSyncInFlight = true;
  try {
    const statusText = document.getElementById('cloudSyncStatusText');
    if (statusText) statusText.textContent = 'Syncing...';

    if (dbArchitectureMode === 'NORMALIZED_10_TABLES') {
      const prevSig = cloudRowSignatures || {
        settings: '', ingredients: {}, recipes: {}, departments: {},
        calendarDays: {}, history: {}, expenses: {}, claims: {}, manualRevenue: {}
      };
      const nextSig = buildRowSignatures(state);
      const nowIso = new Date().toISOString();
      const ops = [];
      const touchedTables = [];
      let rowCountSynced = 0;

      // 1. Settings diff
      if (nextSig.settings !== prevSig.settings) {
        ops.push(supabaseClient.from('kitchen_settings').upsert({
          id: 'main',
          multiplier: Number(state.multiplier) || 1.2,
          bg_opacity: 35,
          standard_timings: state.standardTimings || {},
          google_sheet_config: { ...(state.googleSheetConfig || {}), uamConfig: state.uamConfig || getDefaultUamConfig(), aiImportConfig: state.aiImportConfig || getDefaultAiImportConfig() },
          updated_at: nowIso
        }));
        touchedTables.push('kitchen_settings');
        rowCountSynced++;
      }

      // 2. Ingredients diff
      const changedIngs = (state.ingredients || []).filter(x => prevSig.ingredients[x.id] !== nextSig.ingredients[x.id])
        .map(x => ({ id: x.id, name: x.name, unit: x.unit, price: Number(x.price) || 0, updated_at: nowIso }));
      if (changedIngs.length > 0) {
        ops.push(supabaseClient.from('kitchen_ingredients').upsert(changedIngs));
        touchedTables.push('kitchen_ingredients');
        rowCountSynced += changedIngs.length;
      }
      const deletedIngIds = Object.keys(prevSig.ingredients).filter(id => !nextSig.ingredients[id]);
      if (deletedIngIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_ingredients').delete().in('id', deletedIngIds));
        touchedTables.push('kitchen_ingredients(del)');
        rowCountSynced += deletedIngIds.length;
      }

      // 3. Recipes diff
      const changedRecs = (state.recipes || []).filter(r => prevSig.recipes[r.id] !== nextSig.recipes[r.id])
        .map(r => ({
          id: r.id, name: r.name, std_yield: Number(r.stdYield) || 1, target_yield: Number(r.targetYield) || 1,
          yield_unit: r.yieldUnit || 'L', serving_qty: Number(r.servingQty) || 1,
          serving_unit: r.servingUnit || 'ml', steps: r.steps || [], updated_at: nowIso
        }));
      if (changedRecs.length > 0) {
        ops.push(supabaseClient.from('kitchen_recipes').upsert(changedRecs));
        touchedTables.push('kitchen_recipes');
        rowCountSynced += changedRecs.length;
      }
      const deletedRecIds = Object.keys(prevSig.recipes).filter(id => !nextSig.recipes[id]);
      if (deletedRecIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_recipes').delete().in('id', deletedRecIds));
        touchedTables.push('kitchen_recipes(del)');
        rowCountSynced += deletedRecIds.length;
      }

      // 4. Departments diff
      const changedDepts = (state.departments || []).filter(d => prevSig.departments[d.id] !== nextSig.departments[d.id])
        .map(d => ({
          id: d.id, name: d.name, count: Number(d.count) || 0, chargeable: Boolean(d.chargeable),
          profit_multiplier: Number(d.profitMultiplier || 1.0), icon: d.icon || '🏛️', updated_at: nowIso
        }));
      if (changedDepts.length > 0) {
        ops.push(supabaseClient.from('kitchen_departments').upsert(changedDepts));
        touchedTables.push('kitchen_departments');
        rowCountSynced += changedDepts.length;
      }
      const deletedDeptIds = Object.keys(prevSig.departments).filter(id => !nextSig.departments[id]);
      if (deletedDeptIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_departments').delete().in('id', deletedDeptIds));
        touchedTables.push('kitchen_departments(del)');
        rowCountSynced += deletedDeptIds.length;
      }

      // 5. Calendar Days diff (Only updated when user clicks "Update" or copies a day/month menu!)
      const changedCalDays = Object.keys(state.calendarDays || {})
        .filter(d => prevSig.calendarDays[d] !== nextSig.calendarDays[d])
        .map(d => ({ date: d, data: state.calendarDays[d], updated_at: nowIso }));
      if (changedCalDays.length > 0) {
        ops.push(supabaseClient.from('kitchen_calendar_days').upsert(changedCalDays));
        touchedTables.push('kitchen_calendar_days');
        rowCountSynced += changedCalDays.length;
      }
      const deletedCalDates = Object.keys(prevSig.calendarDays).filter(d => !nextSig.calendarDays[d]);
      if (deletedCalDates.length > 0) {
        ops.push(supabaseClient.from('kitchen_calendar_days').delete().in('date', deletedCalDates));
        touchedTables.push('kitchen_calendar_days(del)');
        rowCountSynced += deletedCalDates.length;
      }

      // 6. History Archive diff
      const changedHistDates = Object.keys(state.history || {})
        .filter(d => prevSig.history[d] !== nextSig.history[d]);
      if (changedHistDates.length > 0) {
        const changedHistHeaders = [];
        const changedHistItems = [];
        changedHistDates.forEach(d => {
          const { headerRow, itemRows } = decomposeHistoryDateForSupabase(d, state.history[d], nowIso);
          changedHistHeaders.push(headerRow);
          changedHistItems.push(...itemRows);
        });
        ops.push(supabaseClient.from('kitchen_history').upsert(changedHistHeaders));
        touchedTables.push('kitchen_history');
        rowCountSynced += changedHistHeaders.length;
        ops.push(
          supabaseClient.from('kitchen_history_items').delete().in('date', changedHistDates)
            .then(() => changedHistItems.length > 0 ? supabaseClient.from('kitchen_history_items').upsert(changedHistItems) : null)
        );
        touchedTables.push('kitchen_history_items');
        rowCountSynced += changedHistItems.length;
      }

      // 7. Expenses diff
      const changedExps = ((state.accounts && state.accounts.expenses) || [])
        .filter(e => prevSig.expenses[e.id] !== nextSig.expenses[e.id])
        .map(e => ({ id: e.id, date: e.date, type: e.type, particulars: e.particulars, debit: Number(e.debit) || 0, updated_at: nowIso }));
      if (changedExps.length > 0) {
        ops.push(supabaseClient.from('kitchen_expenses').upsert(changedExps));
        touchedTables.push('kitchen_expenses');
        rowCountSynced += changedExps.length;
      }
      const deletedExpIds = Object.keys(prevSig.expenses).filter(id => !nextSig.expenses[id]);
      if (deletedExpIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_expenses').delete().in('id', deletedExpIds));
        touchedTables.push('kitchen_expenses(del)');
        rowCountSynced += deletedExpIds.length;
      }

      // 8. Claims diff
      const changedClaims = Object.values((state.accounts && state.accounts.claims) || {})
        .filter(c => prevSig.claims[c.id] !== nextSig.claims[c.id])
        .map(c => ({
          id: c.id, date: c.date, dept_id: c.deptId, dept_name: c.deptName,
          calculated_cost: Number(c.calculatedChargeableCost) || 0,
          final_cost: Number(c.finalChargeableCost) || 0,
          status: c.status || 'pending',
          paid_amount: Number(c.paidAmount) || 0,
          data: c,
          updated_at: nowIso
        }));
      if (changedClaims.length > 0) {
        ops.push(supabaseClient.from('kitchen_claims').upsert(changedClaims));
        touchedTables.push('kitchen_claims');
        rowCountSynced += changedClaims.length;
      }
      const deletedClaimIds = Object.keys(prevSig.claims).filter(id => !nextSig.claims[id]);
      if (deletedClaimIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_claims').delete().in('id', deletedClaimIds));
        touchedTables.push('kitchen_claims(del)');
        rowCountSynced += deletedClaimIds.length;
      }

      // 9. Manual Revenue diff
      const changedRevs = ((state.accounts && state.accounts.manualRevenue) || [])
        .filter(r => prevSig.manualRevenue[r.id] !== nextSig.manualRevenue[r.id])
        .map(r => ({ id: r.id, date: r.date, dept_id: r.deptId, dept_name: r.deptName, menu: r.menu, amount: Number(r.amount) || 0, updated_at: nowIso }));
      if (changedRevs.length > 0) {
        ops.push(supabaseClient.from('kitchen_manual_revenue').upsert(changedRevs));
        touchedTables.push('kitchen_manual_revenue');
        rowCountSynced += changedRevs.length;
      }
      const deletedRevIds = Object.keys(prevSig.manualRevenue).filter(id => !nextSig.manualRevenue[id]);
      if (deletedRevIds.length > 0) {
        ops.push(supabaseClient.from('kitchen_manual_revenue').delete().in('id', deletedRevIds));
        touchedTables.push('kitchen_manual_revenue(del)');
        rowCountSynced += deletedRevIds.length;
      }

      if (ops.length > 0) {
        await Promise.all(ops);
        cloudRowSignatures = nextSig;
        lastGranularSyncTelemetry = `Granular Sync: ${rowCountSynced} row(s) -> [${touchedTables.join(', ')}] at ${new Date().toLocaleTimeString()}`;
      }
      if (statusText) statusText.textContent = 'Synced ✓';
      updateDatabaseAndBackupStatusUI();
      if (notify) showToast(`Synced ${rowCountSynced || 'all'} changed row(s) to Supabase!`);
      return;
    }
  } catch (e) {
  } finally {
    isCloudSyncInFlight = false;
    if (hasPendingCloudSync) {
      hasPendingCloudSync = false;
      saveStateToCloud(false);
    }
  }
}

function saveState() {
  try {
    if (state && state.uamConfig) {
      localStorage.setItem("srr_rasoi_uam_config_v1", JSON.stringify(state.uamConfig));
    }
    if (state && state.aiImportConfig) {
      localStorage.setItem(AI_IMPORT_CONFIG_STORAGE_KEY, JSON.stringify(state.aiImportConfig));
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (state.googleSheetConfig) {
      localStorage.setItem(GSHEET_CONFIG_KEY, JSON.stringify(state.googleSheetConfig));
    }
  } catch (e) {}
  updateNavCounts();
  if (supabaseClient && hasCompletedInitialCloudLoad) {
    saveStateToCloud(false);
  }
}

function updateBgOpacity(val) {
  const num = Number(val);
  state.bgOpacity = num;
  const wrap = document.getElementById('sacredBgWrapper');
  if (wrap) {
    wrap.style.opacity = (num / 100).toFixed(2);
  }
  saveState();
}

function openSupabaseModal() {
  const modal = document.getElementById('supabaseModal');
  const { url, key } = getSupabaseCredentials();
  const urlEl = document.getElementById('sbUrlInput');
  const keyEl = document.getElementById('sbKeyInput');
  const sqlEl = document.getElementById('sbSqlCodePreview');
  if (urlEl) urlEl.value = url;
  if (keyEl) keyEl.value = key;
  if (sqlEl) sqlEl.textContent = NORMALIZED_SUPABASE_SQL;
  updateDatabaseAndBackupStatusUI();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeSupabaseModal() {
  const modal = document.getElementById('supabaseModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function copyNormalizedSupabaseSQL() {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(NORMALIZED_SUPABASE_SQL).then(() => {
      showToast('Copied 10-Table PostgreSQL Script! Paste it in Supabase SQL Editor and click Run.');
    });
  }
}

async function saveSupabaseConfig() {
  const url = (document.getElementById('sbUrlInput')?.value || '').trim() || DEFAULT_SUPABASE_URL;
  const key = (document.getElementById('sbKeyInput')?.value || '').trim() || DEFAULT_SUPABASE_ANON_KEY;
  try {
    localStorage.setItem(SB_CONFIG_KEY, JSON.stringify({ url, key }));
  } catch (e) {}
  const ok = initSupabaseClient();
  if (ok) {
    closeSupabaseModal();
    await loadStateFromCloud(true);
  } else {
    showToast('Could not initialize Supabase client. Check your URL and Key.', 'error');
  }
}

async function pullFromSupabaseNow() {
  if (!supabaseClient) {
    await saveSupabaseConfig();
  } else {
    await loadStateFromCloud(true);
    closeSupabaseModal();
  }
}

function disconnectSupabase() {
  try {
    localStorage.removeItem(SB_CONFIG_KEY);
  } catch (e) {}
  supabaseClient = null;
  const statusText = document.getElementById('cloudSyncStatusText');
  if (statusText) statusText.textContent = 'Offline Mode';
  closeSupabaseModal();
  showToast('Paused Cloud Sync (hardcoded keys remain safe — click Restore Default Keys anytime)');
}

