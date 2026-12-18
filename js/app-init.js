// =========================================================================
// INITIAL WELCOMING ANIMATION & SOOTHING DEVOTIONAL MUSIC (Fresh Open Only)
// =========================================================================
state = loadState();
let welcomeStageTimers = [];

function dismissWelcomeScreenNow() {
  welcomeStageTimers.forEach(t => clearTimeout(t));
  welcomeStageTimers = [];
  const overlay = document.getElementById('welcomeScreenOverlay');
  if (overlay) {
    overlay.style.opacity = '0';
    setTimeout(() => {
      overlay.classList.add('hidden');
      overlay.classList.remove('flex');
    }, 650);
  }
}

function maybeRunInitialWelcomeAnimation() {
  try {
    const navEntries = performance.getEntriesByType && performance.getEntriesByType('navigation');
    const isPageReload = navEntries && navEntries.length > 0 && navEntries[0].type === 'reload';
    const alreadyWelcomedInSession = sessionStorage.getItem('srr_rasoi_session_welcomed_v1') === '1';

    // Play ONLY when the web app is opened freshly, NOT on every refresh!
    if (alreadyWelcomedInSession || isPageReload) {
      sessionStorage.setItem('srr_rasoi_session_welcomed_v1', '1');
      return;
    }
    sessionStorage.setItem('srr_rasoi_session_welcomed_v1', '1');
  } catch (e) {}

  const overlay = document.getElementById('welcomeScreenOverlay');
  const stage1 = document.getElementById('welcomeStage1Text');
  const stage2 = document.getElementById('welcomeStage2Text');
  if (!overlay || !stage1 || !stage2) return;

  overlay.classList.remove('hidden');
  overlay.classList.add('flex');
  overlay.style.opacity = '1';

  // Stage 1: Animate in "rādhikāra pakka anna vividha byañjana / parama ānande kṛṣṇa korena bhojana"
  welcomeStageTimers.push(setTimeout(() => {
    stage1.classList.remove('opacity-0', 'translate-y-6', 'scale-95');
    stage1.classList.add('opacity-100', 'translate-y-0', 'scale-100');
  }, 120));

  // Fade out Stage 1 (Doubled duration from 3600ms to 7200ms so devotees can comfortably read the full verse)
  welcomeStageTimers.push(setTimeout(() => {
    stage1.classList.remove('opacity-100', 'translate-y-0', 'scale-100');
    stage1.classList.add('opacity-0', '-translate-y-6', 'scale-105');
  }, 7200));

  // Stage 2: Hide Stage 1 and animate in "Śrīmatī Rādhārāṇī kī Rasoī mein / āpkā svāgat hai"
  welcomeStageTimers.push(setTimeout(() => {
    stage1.classList.add('hidden');
    stage2.classList.remove('hidden');
    void stage2.offsetWidth;
    stage2.classList.remove('opacity-0', 'translate-y-6', 'scale-95');
    stage2.classList.add('opacity-100', 'translate-y-0', 'scale-100');
  }, 8000));

  // Fade out Stage 2 & dissolve Welcome Screen
  welcomeStageTimers.push(setTimeout(() => {
    stage2.classList.remove('opacity-100', 'translate-y-0', 'scale-100');
    stage2.classList.add('opacity-0', '-translate-y-4', 'scale-105');
  }, 11800));

  welcomeStageTimers.push(setTimeout(() => {
    dismissWelcomeScreenNow();
  }, 12500));
}

// Initialize App on Load
window.addEventListener('DOMContentLoaded', () => {
  ensureInitialHistorySnapshots();
  const todayIso = getTodayDateISO();
  const tomorrowIso = getTomorrowDateISO();
  state.selectedDailyDate = tomorrowIso;
  const dailyPickerEl = document.getElementById('dailyDatePicker');
  if (dailyPickerEl) dailyPickerEl.value = tomorrowIso;
  const expDateEl = document.getElementById('expAddDate');
  if (expDateEl) expDateEl.value = todayIso;
  const revDateEl = document.getElementById('revAddDate');
  if (revDateEl) revDateEl.value = todayIso;
  cloudRowSignatures = buildRowSignatures(state);
  state.bgOpacity = 35;
  const wrap = document.getElementById('sacredBgWrapper');
  if (wrap) wrap.style.opacity = '0.35';

  currentUamSession = loadActiveUamSession();
  revalidateActiveUamSessionAfterCloudSync();
  applyUamRolePermissions();
  updateNavCounts();
  updateDatabaseAndBackupStatusUI();
  switchTab(state.activeTab || 'daily');
  maybeRunInitialWelcomeAnimation();

  if (initSupabaseClient()) {
    loadStateFromCloud(false);
  }
  // Periodic background check (every 15 mins) so if dashboard stays open overnight, the daily Google Sheet backup fires automatically
  setInterval(() => {
    checkAndRunDailyGoogleSheetAutoBackup();
  }, 15 * 60 * 1000);
});

