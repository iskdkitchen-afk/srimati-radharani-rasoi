// =========================================================================
// TAB 5: SETTINGS (Combined Departments + Multiplier + Standard Timings)
// =========================================================================
function renderSettingsTab() {
  renderDepartmentsSection();
  renderMultiplierAndTimingsSection();
  updateDatabaseAndBackupStatusUI();
  renderAiImportSettingsCard();
  renderUamSettingsSection();
}

// =========================================================================
// USER ACCESS MANAGEMENT (UAM) ENGINE — SUPER ADMIN (1), ADMIN (3), MANAGER (5)
// =========================================================================
const UAM_SESSION_STORAGE_KEY = 'srr_rasoi_active_uam_session_v1';
let currentUamSession = null;
let uamVisiblePasswordSlots = {};

function loadActiveUamSession() {
  try {
    localStorage.removeItem(UAM_SESSION_STORAGE_KEY);
    const raw = sessionStorage.getItem(UAM_SESSION_STORAGE_KEY) ||
      (window.name && window.name.startsWith("SRR_UAM:") ? window.name.slice(8) : null);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.role && parsed.username) {
        return parsed;
      }
    }
  } catch (e) {}
  return null;
}

function saveActiveUamSession(sess) {
  currentUamSession = sess;
  try {
    localStorage.removeItem(UAM_SESSION_STORAGE_KEY);
    if (sess) {
      const jsonStr = JSON.stringify(sess);
      sessionStorage.setItem(UAM_SESSION_STORAGE_KEY, jsonStr);
      window.name = "SRR_UAM:" + jsonStr;
    } else {
      sessionStorage.removeItem(UAM_SESSION_STORAGE_KEY);
      if (window.name && window.name.startsWith("SRR_UAM:")) {
        window.name = "";
      }
    }
  } catch (e) {}
}

function isCurrentUserSuperAdmin() {
  return Boolean(currentUamSession && currentUamSession.role === 'super_admin');
}

function isCurrentUserAdmin() {
  return Boolean(currentUamSession && currentUamSession.role === 'admin');
}

function isCurrentUserManager() {
  return Boolean(currentUamSession && currentUamSession.role === 'manager');
}

function getAllConfiguredUamAccounts() {
  state.uamConfig = normalizeUamConfig(state.uamConfig);
  const uam = state.uamConfig;
  const list = [];
  if (uam.superAdmin && uam.superAdmin.username && uam.superAdmin.password) {
    list.push({
      slotId: uam.superAdmin.slotId || 'super_admin_1',
      role: 'super_admin',
      roleDisplay: 'Super Admin',
      label: 'Super Admin',
      username: uam.superAdmin.username.trim(),
      password: uam.superAdmin.password
    });
  }
  (uam.admins || []).forEach((a, idx) => {
    if (a && a.username && a.username.trim() && a.password) {
      list.push({
        slotId: a.slotId || `admin_${idx + 1}`,
        role: 'admin',
        roleDisplay: 'Admin',
        label: `Admin ${idx + 1}`,
        username: a.username.trim(),
        password: a.password
      });
    }
  });
  (uam.managers || []).forEach((m, idx) => {
    if (m && m.username && m.username.trim() && m.password) {
      list.push({
        slotId: m.slotId || `manager_${idx + 1}`,
        role: 'manager',
        roleDisplay: 'Manager',
        label: `Manager ${idx + 1}`,
        username: m.username.trim(),
        password: m.password
      });
    }
  });
  return list;
}

function revalidateActiveUamSessionAfterCloudSync() {
  if (!currentUamSession) return;
  // Keep the logged-in user session active across all page refreshes in this tab!
  const accounts = getAllConfiguredUamAccounts();
  const matched = accounts.find(a =>
    a.role === currentUamSession.role &&
    a.username.toLowerCase() === String(currentUamSession.username || '').trim().toLowerCase()
  );
  if (matched) {
    currentUamSession.label = matched.label;
    currentUamSession.roleDisplay = matched.roleDisplay;
  }
  saveActiveUamSession(currentUamSession);
}

function applyUamRolePermissions() {
  const loginOverlay = document.getElementById('uamLoginOverlay');
  if (!currentUamSession) {
    if (loginOverlay) {
      loginOverlay.classList.remove('hidden');
      loginOverlay.classList.add('flex');
    }
    return;
  }
  if (loginOverlay) {
    loginOverlay.classList.add('hidden');
    loginOverlay.classList.remove('flex');
  }

  // 1. Update Header Role Badge
  const badge = document.getElementById('uamHeaderUserBadge');
  const iconEl = document.getElementById('uamHeaderRoleIcon');
  const roleEl = document.getElementById('uamHeaderRoleLabel');
  const userEl = document.getElementById('uamHeaderUsernameText');

  if (badge && iconEl && roleEl && userEl) {
    badge.classList.remove('hidden');
    badge.classList.add('inline-flex');
    if (currentUamSession.role === 'super_admin') {
      iconEl.textContent = '👑';
      roleEl.textContent = 'Super Admin';
      badge.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-50 text-amber-900 border border-amber-200/90 shadow-2xs';
    } else if (currentUamSession.role === 'admin') {
      iconEl.textContent = '🛡️';
      roleEl.textContent = currentUamSession.label || 'Admin';
      badge.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-50 text-indigo-900 border border-indigo-200/90 shadow-2xs';
    } else {
      iconEl.textContent = '📋';
      roleEl.textContent = currentUamSession.label || 'Manager';
      badge.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-50 text-emerald-900 border border-emerald-200/90 shadow-2xs';
    }
    userEl.textContent = `(${currentUamSession.username})`;
  }

  // 2. Enforce Tab Visibility for Manager (Manager cannot access Menu Calendar or Daily Kitchen)
  const isMgr = isCurrentUserManager();
  const dailyTabBtn = document.getElementById('tabBtn-daily');
  const calTabBtn = document.getElementById('tabBtn-calendar');
  if (dailyTabBtn) dailyTabBtn.classList.toggle('hidden', isMgr);
  if (calTabBtn) calTabBtn.classList.toggle('hidden', isMgr);

  // Hide "Edit in Daily Kitchen" button inside History tab for Manager
  const histEditBtn = document.getElementById('historyEditInDailyBtn');
  if (histEditBtn) histEditBtn.classList.toggle('hidden', isMgr);

  // 3. Enforce UAM Settings Visibility (UAM is strictly visible ONLY to Super Admin; hidden for Admin and Manager)
  const uamSection = document.getElementById('uamSettingsSection');
  if (uamSection) {
    uamSection.classList.toggle('hidden', !isCurrentUserSuperAdmin());
  }

  // 4. Redirect Manager away from 'daily' or 'calendar' if currently on either tab
  if (isMgr && (state.activeTab === 'daily' || state.activeTab === 'calendar')) {
    switchTab('history');
  }
}

function toggleUamLoginPasswordVisibility() {
  const inp = document.getElementById('uamLoginPassword');
  const icon = document.getElementById('uamLoginPassEyeIcon');
  if (!inp) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    if (icon) icon.textContent = '🙈';
  } else {
    inp.type = 'password';
    if (icon) icon.textContent = '👁️';
  }
}

async function handleUamLoginSubmit(e) {
  if (e) e.preventDefault();
  const userInp = document.getElementById('uamLoginUsername');
  const passInp = document.getElementById('uamLoginPassword');
  const errBox = document.getElementById('uamLoginErrorBox');
  const submitBtn = document.getElementById('uamLoginSubmitBtn');

  const username = (userInp?.value || '').trim();
  const password = (passInp?.value || '').trim();

  if (errBox) errBox.classList.add('hidden');
  if (!username || !password) {
    if (errBox) {
      errBox.textContent = 'Please enter both username and password.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  const tryMatch = () => {
    const accounts = getAllConfiguredUamAccounts();
    return accounts.find(a =>
      a.username.toLowerCase() === username.toLowerCase() &&
      a.password === password
    );
  };

  let matched = tryMatch();

  // If not matched locally and Supabase is connected, fetch latest kitchen_settings once in case Super Admin just updated credentials
  if (!matched && supabaseClient) {
    if (submitBtn) submitBtn.textContent = 'Verifying...';
    try {
      const { data: settingsRow } = await supabaseClient
        .from('kitchen_settings')
        .select('*')
        .eq('id', 'main')
        .maybeSingle();
      if (settingsRow && settingsRow.google_sheet_config && settingsRow.google_sheet_config.uamConfig) {
        state.uamConfig = normalizeUamConfig(settingsRow.google_sheet_config.uamConfig);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) {}
        matched = tryMatch();
      }
    } catch (err) {}
    if (submitBtn) submitBtn.innerHTML = '<span>Sign In to Rasoī</span><span>→</span>';
  }

  if (!matched) {
    if (errBox) {
      errBox.textContent = 'Invalid username or password. Please check your credentials.';
      errBox.classList.remove('hidden');
    }
    showToast('Invalid username or password', 'error');
    return;
  }

  saveActiveUamSession({
    slotId: matched.slotId,
    role: matched.role,
    roleDisplay: matched.roleDisplay,
    label: matched.label,
    username: matched.username
  });

  if (passInp) passInp.value = '';
  applyUamRolePermissions();
  if (matched.role === 'manager' && (state.activeTab === 'daily' || state.activeTab === 'calendar')) {
    switchTab('history');
  } else {
    switchTab(state.activeTab || 'daily');
  }
  showToast(`Welcome, ${matched.label} (${matched.username})!`);
}

function logoutUamSession(silent = false) {
  saveActiveUamSession(null);
  const userInp = document.getElementById('uamLoginUsername');
  const passInp = document.getElementById('uamLoginPassword');
  const errBox = document.getElementById('uamLoginErrorBox');
  if (userInp) userInp.value = '';
  if (passInp) {
    passInp.value = '';
    passInp.type = 'password';
  }
  if (errBox) errBox.classList.add('hidden');
  applyUamRolePermissions();
  if (!silent) {
    showToast('Signed out of Śrīmatī Rādhārāṇī kī Rasoī');
  }
}

function toggleUamSlotPasswordVisibility(slotKey) {
  uamVisiblePasswordSlots[slotKey] = !uamVisiblePasswordSlots[slotKey];
  const inp = document.getElementById(`uamPass_${slotKey}`);
  const eye = document.getElementById(`uamEye_${slotKey}`);
  if (inp) {
    inp.type = uamVisiblePasswordSlots[slotKey] ? 'text' : 'password';
  }
  if (eye) {
    eye.textContent = uamVisiblePasswordSlots[slotKey] ? '🙈' : '👁️';
  }
}

function renderUamSettingsSection() {
  const sectionEl = document.getElementById('uamSettingsSection');
  const summaryEl = document.getElementById('uamSummaryStrip');
  const containerEl = document.getElementById('uamSlotsContainer');
  if (!sectionEl || !summaryEl || !containerEl) return;

  // Strictly hide UAM section if current user is NOT Super Admin
  if (!isCurrentUserSuperAdmin()) {
    sectionEl.classList.add('hidden');
    return;
  }
  sectionEl.classList.remove('hidden');

  state.uamConfig = normalizeUamConfig(state.uamConfig);
  const uam = state.uamConfig;

  const activeAdmins = (uam.admins || []).filter(a => a.username && a.password).length;
  const activeManagers = (uam.managers || []).filter(m => m.username && m.password).length;

  summaryEl.innerHTML = `
    <div class="glass-card p-4 rounded-2xl border border-amber-200/90 bg-amber-50/40 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-bold text-amber-900">Super Admin (Max 1)</div>
        <div class="text-2xl font-extrabold text-slate-900 mt-0.5">1 / 1 <span class="text-xs font-semibold text-emerald-700">Active</span></div>
        <div class="text-[11px] text-slate-500 mt-0.5">Full Access + UAM Control</div>
      </div>
      <span class="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center text-xl">👑</span>
    </div>
    <div class="glass-card p-4 rounded-2xl border border-indigo-200/90 bg-indigo-50/40 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-bold text-indigo-900">Admins (Max 3)</div>
        <div class="text-2xl font-extrabold text-slate-900 mt-0.5">${activeAdmins} / 3 <span class="text-xs font-semibold text-indigo-700">Configured</span></div>
        <div class="text-[11px] text-slate-500 mt-0.5">All tabs except UAM section</div>
      </div>
      <span class="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center justify-center text-xl">🛡️</span>
    </div>
    <div class="glass-card p-4 rounded-2xl border border-emerald-200/90 bg-emerald-50/40 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-bold text-emerald-900">Managers (Max 5)</div>
        <div class="text-2xl font-extrabold text-slate-900 mt-0.5">${activeManagers} / 5 <span class="text-xs font-semibold text-emerald-700">Configured</span></div>
        <div class="text-[11px] text-slate-500 mt-0.5">No Menu Calendar or Daily Kitchen</div>
      </div>
      <span class="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center justify-center text-xl">📋</span>
    </div>
  `;

  const renderSlotCard = (slotObj, slotKey, roleBadgeText, roleColorCls, isSuper = false) => {
    const isConfigured = Boolean(slotObj.username && slotObj.password);
    const showPass = Boolean(uamVisiblePasswordSlots[slotKey]);
    return `
      <div class="bg-white/95 rounded-2xl border ${isConfigured ? 'border-slate-200/90' : 'border-dashed border-slate-300'} p-4 shadow-2xs space-y-3 transition">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${roleColorCls}">
              ${escapeHtml(slotObj.label || roleBadgeText)}
            </span>
            ${isConfigured
              ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">● Active</span>`
              : `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">Empty Slot</span>`
            }
          </div>
          ${!isSuper && isConfigured ? `
            <button type="button" onclick="clearUamSlot('${slotKey}')" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/80 text-[11px] font-bold transition cursor-pointer" title="Revoke & Clear this slot">
              Revoke ✕
            </button>
          ` : ''}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Username</label>
            <input id="uamUser_${slotKey}" type="text" value="${escapeHtml(slotObj.username || '')}" placeholder="${isSuper ? 'superadmin' : 'Set username...'}" class="w-full px-3 py-2 text-xs sm:text-sm font-bold bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Password</label>
            <div class="relative">
              <input id="uamPass_${slotKey}" type="${showPass ? 'text' : 'password'}" value="${escapeHtml(slotObj.password || '')}" placeholder="${isSuper ? 'Enter password' : 'Set password...'}" class="w-full pl-3 pr-9 py-2 text-xs sm:text-sm font-bold bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500" />
              <button type="button" onclick="toggleUamSlotPasswordVisibility('${slotKey}')" class="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 cursor-pointer" title="Show / Hide Password">
                <span id="uamEye_${slotKey}">${showPass ? '🙈' : '👁️'}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="pt-1 flex items-center justify-end">
          <button type="button" onclick="saveSingleUamSlot('${slotKey}')" class="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer">
            Save ${escapeHtml(slotObj.label || roleBadgeText)}
          </button>
        </div>
      </div>
    `;
  };

  const superCardHtml = `
    <div class="glass-card rounded-2xl border border-amber-200/80 p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <span>👑</span> <span>1) Super Admin Credentials (Limit: 1 Max)</span>
        </h4>
        <span class="text-xs text-slate-500">Full Dashboard + User Access Management</span>
      </div>
      <div class="max-w-xl">
        ${renderSlotCard(uam.superAdmin, 'super_admin_1', 'Super Admin', 'bg-amber-100 text-amber-950 border-amber-300', true)}
      </div>
    </div>
  `;

  const adminCardsHtml = `
    <div class="glass-card rounded-2xl border border-indigo-200/80 p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h4 class="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <span>🛡️</span> <span>2) Admin Accounts (Limit: 3 Admins Max)</span>
        </h4>
        <span class="text-xs text-slate-500">Can access all tabs (Daily Kitchen, Calendar, Recipes, Ingredients, History, Accounts, Settings) except UAM</span>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        ${(uam.admins || []).map((adm, idx) => renderSlotCard(adm, `admin_${idx + 1}`, `Admin ${idx + 1}`, 'bg-indigo-100 text-indigo-950 border-indigo-300', false)).join('')}
      </div>
    </div>
  `;

  const managerCardsHtml = `
    <div class="glass-card rounded-2xl border border-emerald-200/80 p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h4 class="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <span>📋</span> <span>3) Manager Accounts (Limit: 5 Managers Max)</span>
        </h4>
        <span class="text-xs text-slate-500">Can access Recipes, Ingredients, History, Accounts &amp; Settings (Menu Calendar &amp; Daily Kitchen hidden)</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        ${(uam.managers || []).map((mgr, idx) => renderSlotCard(mgr, `manager_${idx + 1}`, `Manager ${idx + 1}`, 'bg-emerald-100 text-emerald-950 border-emerald-300', false)).join('')}
      </div>
    </div>
  `;

  containerEl.innerHTML = superCardHtml + adminCardsHtml + managerCardsHtml;
}

function collectAndValidateUamFromDOM() {
  const draft = normalizeUamConfig(state.uamConfig);

  // Super Admin
  const saUserEl = document.getElementById('uamUser_super_admin_1');
  const saPassEl = document.getElementById('uamPass_super_admin_1');
  if (saUserEl && saPassEl) {
    const u = saUserEl.value.trim();
    const p = saPassEl.value.trim();
    if (!u || !p) {
      showToast('Super Admin username and password cannot be empty!', 'error');
      return null;
    }
    draft.superAdmin.username = u;
    draft.superAdmin.password = p;
  }

  // 3 Admins
  for (let i = 0; i < 3; i++) {
    const uEl = document.getElementById(`uamUser_admin_${i + 1}`);
    const pEl = document.getElementById(`uamPass_admin_${i + 1}`);
    if (uEl && pEl) {
      const u = uEl.value.trim();
      const p = pEl.value.trim();
      if ((u && !p) || (!u && p)) {
        showToast(`Admin Slot ${i + 1}: Please provide both username and password (or leave both blank).`, 'error');
        return null;
      }
      draft.admins[i].username = u;
      draft.admins[i].password = p;
    }
  }

  // 5 Managers
  for (let i = 0; i < 5; i++) {
    const uEl = document.getElementById(`uamUser_manager_${i + 1}`);
    const pEl = document.getElementById(`uamPass_manager_${i + 1}`);
    if (uEl && pEl) {
      const u = uEl.value.trim();
      const p = pEl.value.trim();
      if ((u && !p) || (!u && p)) {
        showToast(`Manager Slot ${i + 1}: Please provide both username and password (or leave both blank).`, 'error');
        return null;
      }
      draft.managers[i].username = u;
      draft.managers[i].password = p;
    }
  }

  // Ensure all non-empty usernames are unique (case-insensitive)
  const seen = new Set();
  const allEntries = [
    { label: 'Super Admin', username: draft.superAdmin.username },
    ...draft.admins.map((a, idx) => ({ label: `Admin Slot ${idx + 1}`, username: a.username })),
    ...draft.managers.map((m, idx) => ({ label: `Manager Slot ${idx + 1}`, username: m.username }))
  ];
  for (const entry of allEntries) {
    if (!entry.username) continue;
    const lower = entry.username.toLowerCase();
    if (seen.has(lower)) {
      showToast(`Duplicate username "${entry.username}" in ${entry.label}. Every user must have a unique username.`, 'error');
      return null;
    }
    seen.add(lower);
  }

  return draft;
}

function saveSingleUamSlot(slotKey) {
  if (!isCurrentUserSuperAdmin()) {
    showToast('Only Super Admin can modify User Access Management.', 'error');
    return;
  }
  const validated = collectAndValidateUamFromDOM();
  if (!validated) return;
  state.uamConfig = validated;
  if (slotKey === 'super_admin_1' && currentUamSession && currentUamSession.role === 'super_admin') {
    currentUamSession.username = validated.superAdmin.username;
    saveActiveUamSession(currentUamSession);
    applyUamRolePermissions();
  }
  saveState();
  renderUamSettingsSection();
  showToast('Saved user credentials & synced to cloud!');
}

function saveAllUamCredentials() {
  if (!isCurrentUserSuperAdmin()) {
    showToast('Only Super Admin can modify User Access Management.', 'error');
    return;
  }
  const validated = collectAndValidateUamFromDOM();
  if (!validated) return;
  state.uamConfig = validated;
  if (currentUamSession && currentUamSession.role === 'super_admin') {
    currentUamSession.username = validated.superAdmin.username;
    saveActiveUamSession(currentUamSession);
    applyUamRolePermissions();
  }
  saveState();
  renderUamSettingsSection();
  showToast('All User Access Management credentials saved & synced!');
}

function clearUamSlot(slotKey) {
  if (!isCurrentUserSuperAdmin()) return;
  const uEl = document.getElementById(`uamUser_${slotKey}`);
  const curUser = (uEl?.value || '').trim();
  openUniversalDeleteConfirmModal({
    title: 'Confirm User Access Revocation',
    itemName: curUser ? `"${curUser}" (${slotKey.replace('_', ' ').toUpperCase()})` : slotKey.replace('_', ' ').toUpperCase(),
    description: 'This will revoke login credentials for this slot and clear the username and password.',
    confirmBtnText: 'Yes, Revoke Access',
    onConfirm: () => {
      const userInp = document.getElementById(`uamUser_${slotKey}`);
      const passInp = document.getElementById(`uamPass_${slotKey}`);
      if (userInp) userInp.value = '';
      if (passInp) passInp.value = '';
      const validated = collectAndValidateUamFromDOM();
      if (!validated) return;
      state.uamConfig = validated;
      saveState();
      renderUamSettingsSection();
      showToast('Revoked & cleared user slot!');
    }
  });
}

function renderDepartmentsSection() {
  const grid = document.getElementById('departmentsGrid');
  const summary = document.getElementById('departmentsSummaryBar');
  if (!grid || !summary) return;

  const totalDepts = state.departments.length;
  const totalPeople = state.departments.reduce((acc, d) => acc + (Number(d.count) || 0), 0);
  const chargeableCount = state.departments.filter(d => d.chargeable).length;

  summary.innerHTML = `
    <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-semibold text-slate-500">Total Departments</div>
        <div class="text-2xl font-extrabold text-slate-900">${totalDepts}</div>
      </div>
      <span class="text-2xl">🏛️</span>
    </div>
    <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-semibold text-slate-500">Combined Ideal Headcount</div>
        <div class="text-2xl font-extrabold text-orange-600">${totalPeople} <span class="text-sm font-semibold text-slate-500">devotees</span></div>
      </div>
      <span class="text-2xl">👥</span>
    </div>
    <div class="glass-card p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
      <div>
        <div class="text-xs font-semibold text-slate-500">Billing Split</div>
        <div class="text-sm font-bold text-slate-800 mt-1">
          <span class="text-emerald-700">${chargeableCount} Chargeable</span> • <span class="text-slate-600">${totalDepts - chargeableCount} Non-Chargeable</span>
        </div>
      </div>
      <span class="text-2xl">💼</span>
    </div>
  `;

  const cardsHtml = state.departments.map(dept => `
    <div class="glass-card rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover-lift flex flex-col justify-between animate-row-in">
      <div>
        <div class="flex items-start justify-between gap-2 mb-4">
          <div class="w-11 h-11 rounded-xl ${dept.chargeable ? 'bg-orange-50 text-orange-600 border border-orange-200/60' : 'bg-slate-100 text-slate-700'} flex items-center justify-center text-xl">
            ${dept.icon || '🏛️'}
          </div>
          <div class="flex items-center gap-2">
            <button onclick="openDepartmentModal('${dept.id}')" class="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition">
              Edit
            </button>
            <button onclick="deleteDepartment('${dept.id}')" class="px-3 py-1 rounded-lg text-xs font-semibold text-red-600 bg-red-50/80 hover:bg-red-100 border border-red-200/80 transition">
              Del
            </button>
          </div>
        </div>

        <h3 class="text-base font-extrabold text-slate-900">${escapeHtml(dept.name)}</h3>
        <div class="mt-1 flex items-baseline justify-between gap-2">
          <div class="flex items-baseline gap-1.5">
            <span class="text-3xl font-extrabold text-orange-600">${formatNum(dept.count, 0)}</span>
            <span class="text-xs font-medium text-slate-500">people</span>
          </div>
          ${dept.chargeable ? `
            <span class="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200" title="Profit Multiplier applied to Adjusted Cost when calculating Claims">
              📈 Profit Mult: ${Number(dept.profitMultiplier || 1.2).toFixed(2)}x
            </span>
          ` : ''}
        </div>
      </div>

      <div class="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
        <span class="text-xs font-medium text-slate-500">Billing Status:</span>
        <button onclick="toggleDepartmentChargeable('${dept.id}')" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition ${
          dept.chargeable
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200'
        }" title="Click to toggle Chargeable / Non-Chargeable">
          <span>${dept.chargeable ? '💼 Chargeable' : '🌾 Non-Chargeable'}</span>
          <span class="text-[10px]">⇄</span>
        </button>
      </div>
    </div>
  `).join('');

  const addCardHtml = `
    <button onclick="openDepartmentModal(null)" class="rounded-2xl border-2 border-dashed border-slate-300/90 bg-white/40 hover:border-orange-400 hover:bg-orange-50/40 p-6 transition-all flex flex-col items-center justify-center min-h-[195px] text-slate-500 hover:text-orange-600 hover-lift">
      <span class="text-2xl font-bold mb-1">+</span>
      <span class="text-xs sm:text-sm font-bold">Add Department</span>
    </button>
  `;

  grid.innerHTML = cardsHtml + addCardHtml;
}

function renderMultiplierAndTimingsSection() {
  const input = document.getElementById('multiplierInput');
  if (input) input.value = state.multiplier;
  previewMultiplierChange();

  const st = state.standardTimings;
  if (st) {
    const setTimeField = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
      const disp = document.getElementById('display-' + id) || document.getElementById(' display-' + id);
      if (disp) disp.textContent = formatTime12h(v);
    };
    setTimeField('stdTime-breakfast-bhoga', st.breakfast.bhoga);
    setTimeField('stdTime-breakfast-serving', st.breakfast.serving);
    setTimeField('stdTime-lunch-bhoga', st.lunch.bhoga);
    setTimeField('stdTime-lunch-serving', st.lunch.serving);
    setTimeField('stdTime-dinner-bhoga', st.dinner.bhoga);
    setTimeField('stdTime-dinner-serving', st.dinner.serving);
  }
}

function previewMultiplierChange() {
  const val = parseFloat(document.getElementById('multiplierInput')?.value) || 1;
  const outEl = document.getElementById('multiplierExampleOut');
  if (outEl) {
    outEl.textContent = '₹' + formatNum(100 * val, 2);
  }
}

function saveMultiplierSetting() {
  const val = parseFloat(document.getElementById('multiplierInput')?.value);
  if (isNaN(val) || val <= 0) {
    showToast('Please enter a valid positive multiplier (e.g. 1.2)', 'error');
    return;
  }
  state.multiplier = val;
  saveState();
  renderSettingsTab();
  showToast(`Saved Adjusted Cost Multiplier (${val.toFixed(2)}x)`);
}

function saveStandardTimings() {
  const getVal = (id, def) => document.getElementById(id)?.value || def;
  state.standardTimings = {
    breakfast: {
      bhoga: getVal('stdTime-breakfast-bhoga', '07:15'),
      serving: getVal('stdTime-breakfast-serving', '08:00')
    },
    lunch: {
      bhoga: getVal('stdTime-lunch-bhoga', '12:00'),
      serving: getVal('stdTime-lunch-serving', '13:00')
    },
    dinner: {
      bhoga: getVal('stdTime-dinner-bhoga', '19:30'),
      serving: getVal('stdTime-dinner-serving', '20:15')
    }
  };

  Object.keys(state.calendarDays).forEach(dateStr => {
    const d = state.calendarDays[dateStr];
    if (!d.breakfast.customTime) {
      d.breakfast.bhogaTime = state.standardTimings.breakfast.bhoga;
      d.breakfast.servingTime = state.standardTimings.breakfast.serving;
    }
    if (!d.lunch.customTime) {
      d.lunch.bhogaTime = state.standardTimings.lunch.bhoga;
      d.lunch.servingTime = state.standardTimings.lunch.serving;
    }
    if (!d.dinner.customTime) {
      d.dinner.bhogaTime = state.standardTimings.dinner.bhoga;
      d.dinner.servingTime = state.standardTimings.dinner.serving;
    }
  });

  saveState();
  showToast('Standard Meal Timings applied across the calendar!');
}

function onDeptModalChargeableChange() {
  const chg = document.getElementById('deptModalChargeable')?.value === 'true';
  const wrap = document.getElementById('deptModalProfitMultWrap');
  if (wrap) wrap.classList.toggle('hidden', !chg);
}

function toggleDepartmentChargeable(deptId) {
  const dept = getDepartmentById(deptId);
  if (!dept) return;
  dept.chargeable = !dept.chargeable;
  if (dept.chargeable && (!dept.profitMultiplier || dept.profitMultiplier <= 1)) {
    dept.profitMultiplier = 1.20;
  }
  saveState();
  renderDepartmentsSection();
  showToast(`${dept.name} set to ${dept.chargeable ? `Chargeable (${Number(dept.profitMultiplier).toFixed(2)}x profit)` : 'Non-Chargeable'}`);
}

function openDepartmentModal(deptId = null) {
  const modal = document.getElementById('departmentModal');
  const title = document.getElementById('deptModalTitle');
  const idEl = document.getElementById('deptModalId');
  const nameEl = document.getElementById('deptModalName');
  const countEl = document.getElementById('deptModalCount');
  const chgEl = document.getElementById('deptModalChargeable');
  const pmEl = document.getElementById('deptModalProfitMultiplier');

  if (deptId) {
    const d = getDepartmentById(deptId);
    if (!d) return;
    title.textContent = 'Edit Department';
    idEl.value = d.id;
    nameEl.value = d.name;
    countEl.value = d.count;
    chgEl.value = d.chargeable ? 'true' : 'false';
    if (pmEl) pmEl.value = d.profitMultiplier || 1.20;
  } else {
    title.textContent = 'Add New Department';
    idEl.value = '';
    nameEl.value = '';
    countEl.value = 50;
    chgEl.value = 'false';
    if (pmEl) pmEl.value = 1.20;
  }
  onDeptModalChargeableChange();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeDepartmentModal() {
  const modal = document.getElementById('departmentModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function saveDepartmentModal() {
  const id = document.getElementById('deptModalId').value;
  const name = document.getElementById('deptModalName').value.trim();
  const count = parseInt(document.getElementById('deptModalCount').value, 10);
  const chargeable = document.getElementById('deptModalChargeable').value === 'true';
  const profitMultiplier = chargeable
    ? Math.max(1, parseFloat(document.getElementById('deptModalProfitMultiplier')?.value) || 1.20)
    : 1.0;

  if (!name) {
    showToast('Please enter a department name', 'error');
    return;
  }
  if (isNaN(count) || count < 0) {
    showToast('Please enter a valid headcount', 'error');
    return;
  }

  if (id) {
    const d = getDepartmentById(id);
    if (d) {
      d.name = name;
      d.count = count;
      d.chargeable = chargeable;
      d.profitMultiplier = profitMultiplier;
      showToast(`Updated "${name}" (Upcoming History updates will use ${profitMultiplier.toFixed(2)}x)`);
    }
  } else {
    state.departments.push({
      id: 'dept_' + Date.now(),
      name,
      count,
      chargeable,
      profitMultiplier,
      icon: chargeable ? '🏢' : '🏛️'
    });
    showToast(`Added department "${name}"`);
  }
  syncDailyPlansWithCurrentDepartments();
  closeDepartmentModal();
  saveState();
  renderDepartmentsSection();
}

function deleteDepartment(deptId) {
  const idx = state.departments.findIndex(d => d.id === deptId);
  if (idx === -1) return;
  const dept = state.departments[idx];
  openUniversalDeleteConfirmModal({
    title: 'Confirm Department Deletion',
    itemName: `Department "${dept.name}" (${dept.count} devotees)`,
    description: 'This will remove the department from active planning. Past archived records in the History and Accounts tabs will remain unaffected.',
    confirmBtnText: 'Yes, Delete Department',
    onConfirm: () => {
      const curIdx = state.departments.findIndex(d => d.id === deptId);
      if (curIdx === -1) return;
      const name = state.departments[curIdx].name;
      state.departments.splice(curIdx, 1);
      syncDailyPlansWithCurrentDepartments(deptId);
      saveState();
      renderDepartmentsSection();
      showToast(`Deleted department "${name}"`);
    }
  });
}

function syncDailyPlansWithCurrentDepartments(deletedDeptId = null) {
  if (!state.dailyPlans || typeof state.dailyPlans !== 'object') return;
  const validDeptMap = new Map((state.departments || []).map(d => [d.id, d]));
  Object.keys(state.dailyPlans).forEach(dateStr => {
    // Note: state.dailyPlans[dateStr] is the live Daily Kitchen workspace; state.history[dateStr] is a separate frozen snapshot.
    const dp = state.dailyPlans[dateStr];
    if (!dp || !dp.meals) return;
    ['breakfast', 'lunch', 'dinner', 'order', 'journey'].forEach(mKey => {
      const mp = dp.meals[mKey];
      if (!mp) return;
      if (!Array.isArray(mp.deptCols)) mp.deptCols = [];
      // 1. Remove any column for a deleted or non-existent department
      mp.deptCols = mp.deptCols.filter(col => {
        if (!col) return false;
        if (deletedDeptId && col.deptId === deletedDeptId) return false;
        if (col.deptId && !validDeptMap.has(col.deptId)) return false;
        return true;
      });
      // 2. Ensure every department in state.departments is represented if not already present
      (state.departments || []).forEach((d, idx) => {
        const existing = mp.deptCols.find(c => c.deptId === d.id);
        if (!existing) {
          mp.deptCols.push({
            colId: 'c_' + mKey + '_' + (idx + 1) + '_' + d.id,
            deptId: d.id,
            customLabel: d.name,
            count: Number(d.count) || 0
          });
        }
      });
    });
  });
}

