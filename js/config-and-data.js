const STORAGE_KEY = 'iskcon_radharani_rasoi_v4_clean';
try {
  localStorage.removeItem('iskcon_dhanbad_rasoi_v5');
  localStorage.removeItem('iskcon_radharani_rasoi_v3_clean');
} catch (e) {}
const SB_CONFIG_KEY = 'iskcon_radharani_supabase_cfg';
let hasCompletedInitialCloudLoad = false;
let calEditorDraft = null;
let calEditorDraftDate = null;
let calEditorDirty = false;

// =========================================================================
// OPTIONAL: PASTE YOUR SUPABASE URL & ANON KEY HERE BEFORE DEPLOYING TO VERCEL
// (Or simply paste them using the "☁️ Connect Cloud DB" button in the top bar!)
// =========================================================================
const DEFAULT_SUPABASE_URL = 'https://qkjshpomuzjalhcoxtvt.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFranNocG9tdXpqYWxoY294dHZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3NTE2NDMsImV4cCI6MjEwODMyNzY0M30.X4vR38D-JIO6etEA4rJOXBnFFpb_KOCQpeQsi3eLc-s';
const GSHEET_CONFIG_KEY = 'iskcon_radharani_gsheet_cfg';
let supabaseClient = null;
let dbArchitectureMode = 'AUTO_DETECT'; // 'NORMALIZED_10_TABLES' | 'LEGACY_SINGLE_JSONB'
let cloudRowSignatures = null;
let lastGranularSyncTelemetry = 'Ready (Connected to qkjshpomuzjalhcoxtvt)';

// Tracks which generated daily recipe accordions are open (Closed by default!)
let openDailyRecipeAccordions = {};

// Custom Time Picker & Date Picker state
let tpTargetCallback = null;
let tpHour = 7;
let tpMinute = 15;
let tpPeriod = 'AM';

let dpYear = 2026;
let dpMonth = 9; // October (0-indexed)

// =========================================================================
// 2026 ISKCON VAISHNAVA CALENDAR (Jan - Dec 2026 Festivals, Ekadashis & Fasts)
// Source: ISKCON Vaishnava Calendar 2026 (https://www.mayapur.com/calendar)
// =========================================================================
const VAISHNAVA_CALENDAR_2026 = {
  // JANUARY 2026
  '2026-01-03': { events: ['Sri Krishna Pushya Abhishek'], type: 'festival', fastMeals: [] },
  '2026-01-07': { events: ['Appearance of Srila Gopala Bhatta Goswami', 'Disappearance of Sri Ramacandra Kaviraja'], type: 'appearance', fastMeals: [] },
  '2026-01-08': { events: ['Disappearance of Sri Jayadeva Goswami'], type: 'disappearance', fastMeals: [] },
  '2026-01-09': { events: ['Disappearance of Sri Locana Dasa Thakura'], type: 'disappearance', fastMeals: [] },
  '2026-01-14': { events: ['Sat-tila Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-01-15': { events: ['Makara Sankranti', 'Ganga Sagara Mela'], type: 'festival', fastMeals: [] },
  '2026-01-23': { events: ['Vasanta Pancami', 'Appearance of Srimati Vishnupriya Devi', 'Disappearance of Srila Visvanatha Cakravarti Thakura', 'Appearance of Srila Raghunatha Dasa Goswami'], type: 'festival', fastMeals: [] },
  '2026-01-24': { events: ['Sri Advaita Acharya Appearance (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-01-26': { events: ['Bhismastami', 'Disappearance of Sri Madhvacharya'], type: 'disappearance', fastMeals: [] },
  '2026-01-27': { events: ['Disappearance of Sri Ramanujacharya'], type: 'disappearance', fastMeals: [] },
  '2026-01-29': { events: ['Bhaimi Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-01-30': { events: ['Varaha Dvadasi — Appearance of Lord Varahadeva (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-01-31': { events: ['Nityananda Trayodasi — Appearance of Sri Nityananda Prabhu (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },

  // FEBRUARY 2026
  '2026-02-01': { events: ['Sri Krishna Madhura Utsava', 'Appearance of Srila Narottama Dasa Thakura'], type: 'festival', fastMeals: [] },
  '2026-02-06': { events: ['Appearance of Srila Bhaktisiddhanta Sarasvati Thakura (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-02-13': { events: ['Vijaya Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-02-14': { events: ['Disappearance of Sri Isvara Puri'], type: 'disappearance', fastMeals: [] },
  '2026-02-16': { events: ['Sri Siva Ratri'], type: 'festival', fastMeals: [] },
  '2026-02-18': { events: ['Disappearance of Srila Jagannatha Dasa Babaji & Sri Rasikananda'], type: 'disappearance', fastMeals: [] },
  '2026-02-21': { events: ['Appearance of Sri Purusottama Dasa Thakura'], type: 'appearance', fastMeals: [] },
  '2026-02-27': { events: ['Amalaki Vrata Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-02-28': { events: ['Disappearance of Sri Madhavendra Puri'], type: 'disappearance', fastMeals: [] },

  // MARCH 2026
  '2026-03-03': { events: ['Gaura Purnima — Appearance of Sri Caitanya Mahaprabhu (Fast till moonrise)'], type: 'major_fast', fastNote: 'Fast till moonrise', fastMeals: ['breakfast', 'lunch'] },
  '2026-03-04': { events: ['Festival of Jagannatha Misra'], type: 'festival', fastMeals: [] },
  '2026-03-11': { events: ['Appearance of Sri Srivasa Pandita'], type: 'appearance', fastMeals: [] },
  '2026-03-15': { events: ['Papamochani Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-03-16': { events: ['Disappearance of Sri Govinda Ghosh'], type: 'disappearance', fastMeals: [] },
  '2026-03-23': { events: ['Appearance of Sri Ramanujacharya'], type: 'appearance', fastMeals: [] },
  '2026-03-27': { events: ['Sri Rama Navami — Appearance of Lord Sri Ramacandra (Fast till sunset)'], type: 'major_fast', fastNote: 'Fast till sunset', fastMeals: ['breakfast', 'lunch'] },
  '2026-03-29': { events: ['Kamada Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-03-30': { events: ['Damanaka Ropana Dvadasi'], type: 'festival', fastMeals: [] },

  // APRIL 2026
  '2026-04-02': { events: ['Sri Balarama Rasayatra', 'Sri Krishna Vasanta Rasa', 'Appearance of Sri Syamananda Prabhu'], type: 'festival', fastMeals: [] },
  '2026-04-09': { events: ['Disappearance of Sri Abhirama Thakura'], type: 'disappearance', fastMeals: [] },
  '2026-04-12': { events: ['Disappearance of Srila Vrndavana Dasa Thakura'], type: 'disappearance', fastMeals: [] },
  '2026-04-13': { events: ['Varuthini Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-04-15': { events: ['Beginning of Salagrama & Tulasi Jala Dana'], type: 'festival', fastMeals: [] },
  '2026-04-17': { events: ['Appearance of Sri Gadadhara Pandita'], type: 'appearance', fastMeals: [] },
  '2026-04-20': { events: ['Aksaya Tritiya — Candana Yatra Starts'], type: 'festival', fastMeals: [] },
  '2026-04-23': { events: ['Jahnu Saptami'], type: 'festival', fastMeals: [] },
  '2026-04-25': { events: ['Appearance of Srimati Sita Devi & Srimati Jahnava Devi'], type: 'appearance', fastMeals: [] },
  '2026-04-27': { events: ['Mohini Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-04-28': { events: ['Rukmini Dvadasi'], type: 'festival', fastMeals: [] },
  '2026-04-29': { events: ['Disappearance of Sri Jayananda Prabhu'], type: 'disappearance', fastMeals: [] },
  '2026-04-30': { events: ['Narasimha Caturdasi — Appearance of Lord Narasimhadeva (Fast till dusk)'], type: 'major_fast', fastNote: 'Fast till dusk', fastMeals: ['breakfast', 'lunch'] },

  // MAY 2026
  '2026-05-01': { events: ['Krishna Phula Dola', 'Appearance of Sri Sri Radha-Ramana Devji', 'Appearance of Sri Srinivasa Acharya'], type: 'festival', fastMeals: [] },
  '2026-05-07': { events: ['Disappearance of Sri Ramananda Raya'], type: 'disappearance', fastMeals: [] },
  '2026-05-13': { events: ['Apara Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-05-14': { events: ['Appearance of Srila Vrndavana Dasa Thakura'], type: 'appearance', fastMeals: [] },
  '2026-05-15': { events: ['End of Jala Dana'], type: 'festival', fastMeals: [] },
  '2026-05-27': { events: ['Padmini Mahadvadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Mahadvadashi Fast', fastMeals: ['breakfast'] },

  // JUNE 2026
  '2026-06-11': { events: ['Parama Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-06-24': { events: ['Ganga Puja', 'Disappearance of Sri Baladeva Vidyabhusana'], type: 'disappearance', fastMeals: [] },
  '2026-06-25': { events: ['Pandava Nirjala Ekadashi (Total fast even from water)'], type: 'ekadashi', fastNote: 'Nirjala Ekadashi Total Fast', fastMeals: ['breakfast', 'lunch', 'dinner'] },
  '2026-06-27': { events: ['Panihati Cida Dahi Utsava'], type: 'festival', fastMeals: [] },
  '2026-06-29': { events: ['Snana Yatra of Lord Jagannatha', 'Disappearance of Sri Mukunda Datta'], type: 'festival', fastMeals: [] },
  '2026-06-30': { events: ['Disappearance of Sri Syamananda Prabhu'], type: 'disappearance', fastMeals: [] },

  // JULY 2026
  '2026-07-05': { events: ['Appearance of Sri Vakresvara Pandita'], type: 'appearance', fastMeals: [] },
  '2026-07-10': { events: ['Disappearance of Sri Srivasa Pandita'], type: 'disappearance', fastMeals: [] },
  '2026-07-11': { events: ['Yogini Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-07-14': { events: ['Disappearance of Sri Gadadhara Pandita & Srila Bhaktivinoda Thakura (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-07-15': { events: ['Gundica Marjana'], type: 'festival', fastMeals: [] },
  '2026-07-16': { events: ['Sri Jagannatha Ratha Yatra', 'Disappearance of Sri Svarupa Damodara Goswami'], type: 'festival', fastMeals: [] },
  '2026-07-18': { events: ['Hera Pancami'], type: 'festival', fastMeals: [] },
  '2026-07-24': { events: ['Return Ratha Yatra (Bahuda Yatra)'], type: 'festival', fastMeals: [] },
  '2026-07-25': { events: ['Sayana Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-07-29': { events: ['Guru (Vyasa) Purnima', 'Disappearance of Srila Sanatana Goswami'], type: 'festival', fastMeals: [] },
  '2026-07-30': { events: ['First Month of Caturmasya Begins (No green leafy vegetables)'], type: 'festival', fastMeals: [] },

  // AUGUST 2026
  '2026-08-03': { events: ['Disappearance of Srila Gopala Bhatta Goswami'], type: 'disappearance', fastMeals: [] },
  '2026-08-06': { events: ['Disappearance of Srila Lokanatha Goswami'], type: 'disappearance', fastMeals: [] },
  '2026-08-07': { events: ['Incorporation of ISKCON in New York'], type: 'festival', fastMeals: [] },
  '2026-08-09': { events: ['Kamika Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-08-16': { events: ['Disappearance of Sri Raghunandana Thakura & Sri Vamsidasa Babaji'], type: 'disappearance', fastMeals: [] },
  '2026-08-23': { events: ['Pavitropana Ekadashi (Fast from grains & beans)', 'Radha Govinda Jhulana Yatra Begins'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-08-24': { events: ['Disappearance of Srila Rupa Goswami & Sri Gauridasa Pandita'], type: 'disappearance', fastMeals: [] },
  '2026-08-28': { events: ['Balarama Purnima — Appearance of Lord Balarama (Fast till noon)', 'Jhulana Yatra Ends'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-08-29': { events: ['Second Month of Caturmasya Begins', "Srila Prabhupada's Departure for the USA"], type: 'festival', fastMeals: [] },

  // SEPTEMBER 2026
  '2026-09-04': { events: ['Sri Krsna Janmastami — Appearance of Lord Sri Krsna (Fast till midnight)'], type: 'major_fast', fastNote: 'Fast till midnight', fastMeals: ['breakfast', 'lunch', 'dinner'] },
  '2026-09-05': { events: ['Nandotsava', 'Appearance of His Divine Grace A.C. Bhaktivedanta Swami Prabhupada (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-09-09': { events: ['Annada Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-09-16': { events: ['Appearance of Srimati Sita Thakurani (Sri Advaita Consort)'], type: 'appearance', fastMeals: [] },
  '2026-09-19': { events: ['Sri Radhastami — Appearance of Srimati Radharani (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-09-22': { events: ['Parsva Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-09-23': { events: ['Sri Vamana Dvadasi — Appearance of Lord Vamanadeva (Fast till noon)', 'Appearance of Srila Jiva Goswami'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-09-24': { events: ['Appearance of Srila Bhaktivinoda Thakura (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-09-25': { events: ['Ananta Caturdasi Vrata', 'Disappearance of Srila Haridasa Thakura'], type: 'disappearance', fastMeals: [] },
  '2026-09-26': { events: ['Sri Visvarupa Mahotsava', 'Acceptance of Sannyasa by Srila Prabhupada'], type: 'festival', fastMeals: [] },
  '2026-09-27': { events: ['Third Month of Caturmasya Begins'], type: 'festival', fastMeals: [] },

  // OCTOBER 2026
  '2026-10-03': { events: ["Srila Prabhupada's Arrival in the USA"], type: 'festival', fastMeals: [] },
  '2026-10-06': { events: ['Indira Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-10-21': { events: ['Ramacandra Vijayotsava', 'Appearance of Sri Madhvacharya'], type: 'festival', fastMeals: [] },
  '2026-10-22': { events: ['Pasankusa Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-10-23': { events: ['Disappearance of Srila Raghunatha Dasa Goswami, Srila Raghunatha Bhatta Goswami & Srila Krsnadasa Kaviraja Goswami'], type: 'disappearance', fastMeals: [] },
  '2026-10-26': { events: ['Sri Krsna Saradiya Rasayatra', 'Disappearance of Sri Murari Gupta', 'Laksmi Puja'], type: 'festival', fastMeals: [] },
  '2026-10-27': { events: ['Fourth Month of Caturmasya Begins', 'Kartika Vrata (Damodara Masa) Begins'], type: 'festival', fastMeals: [] },
  '2026-10-30': { events: ['Disappearance of Srila Narottama Dasa Thakura'], type: 'disappearance', fastMeals: [] },

  // NOVEMBER 2026
  '2026-11-02': { events: ['Appearance of Radha Kunda, Snana Dana', 'Bahulastami'], type: 'festival', fastMeals: [] },
  '2026-11-03': { events: ['Appearance of Sri Virabhadra'], type: 'appearance', fastMeals: [] },
  '2026-11-05': { events: ['Rama Ekadashi (Fast from grains & beans)'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-11-09': { events: ['Dipa Dana, Dipavali (Kali Puja)'], type: 'festival', fastMeals: [] },
  '2026-11-10': { events: ['Govardhana Puja, Go Puja', 'Bali Daityaraja Puja', 'Appearance of Sri Rasikananda'], type: 'festival', fastMeals: [] },
  '2026-11-11': { events: ['Disappearance of Sri Vasudeva Ghosh'], type: 'disappearance', fastMeals: [] },
  '2026-11-13': { events: ['Disappearance of His Divine Grace A.C. Bhaktivedanta Swami Prabhupada (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] },
  '2026-11-17': { events: ['Gopastami, Gosthastami', 'Disappearance of Sri Gadadhara Dasa Goswami, Sri Dhananjaya Pandita & Sri Srinivasa Acharya'], type: 'festival', fastMeals: [] },
  '2026-11-21': { events: ['Utthana Ekadashi (Fast from grains & beans)', 'Disappearance of Srila Gaura Kisora Dasa Babaji (Fast till noon)', 'Bhisma Pancaka Begins'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-11-23': { events: ['Disappearance of Sri Bhugarbha Goswami & Sri Kasisvara Pandita'], type: 'disappearance', fastMeals: [] },
  '2026-11-24': { events: ['Sri Krsna Rasayatra', 'Tulasi-Saligrama Vivaha', 'Last Day of Caturmasya & Kartika Vrata'], type: 'festival', fastMeals: [] },
  '2026-11-25': { events: ['Katyayani Vrata Begins'], type: 'festival', fastMeals: [] },

  // DECEMBER 2026
  '2026-12-04': { events: ['Utpanna Ekadashi (Fast from grains & beans)', 'Disappearance of Sri Narahari Sarakara Thakura'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-12-05': { events: ['Disappearance of Sri Kaliya Krsnadasa'], type: 'disappearance', fastMeals: [] },
  '2026-12-06': { events: ['Disappearance of Sri Saranga Thakura'], type: 'disappearance', fastMeals: [] },
  '2026-12-15': { events: ['Odana Sasthi'], type: 'festival', fastMeals: [] },
  '2026-12-20': { events: ['Moksada Ekadashi (Fast from grains & beans)', 'Advent of Srimad Bhagavad-gita'], type: 'ekadashi', fastNote: 'Ekadashi Fast', fastMeals: ['breakfast'] },
  '2026-12-23': { events: ['Katyayani Vrata Ends'], type: 'festival', fastMeals: [] },
  '2026-12-27': { events: ['Disappearance of Srila Bhaktisiddhanta Sarasvati Thakura (Fast till noon)'], type: 'major_fast', fastNote: 'Fast till noon', fastMeals: ['breakfast'] }
};

function getVaishnavaEvent(dateStr) {
  return VAISHNAVA_CALENDAR_2026[dateStr] || null;
}

function getDefaultFastingForDateMeal(dateStr, mealKey) {
  const v = getVaishnavaEvent(dateStr);
  if (!v || !Array.isArray(v.fastMeals)) return false;
  return v.fastMeals.includes(mealKey);
}

// Legacy hardcoded recipe IDs from earlier prototype versions that must never be auto-inserted
const LEGACY_HARDCODED_RECIPE_IDS = new Set([
  'rec_alu_bagan_badi', 'rec_dal_fry', 'rec_jeera_rice', 'rec_sambhar',
  'rec_idli', 'rec_pav', 'rec_bhaji', 'rec_pasta', 'rec_lemon_juice'
]);

function getTodayDateISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTomorrowDateISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultState() {
  const tomorrowIso = getTomorrowDateISO();
  const [tmY, tmM] = tomorrowIso.split('-').map(Number);
  return {
    activeTab: 'daily',
    selectedRecipeId: 'rec_test',
    multiplier: 1.2,
    bgOpacity: 35,
    standardTimings: {
      breakfast: { bhoga: '07:15', serving: '08:00' },
      lunch:     { bhoga: '12:00', serving: '13:00' },
      dinner:    { bhoga: '19:30', serving: '20:15' }
    },
    calendarYear: tmY || 2026,
    calendarMonth: (tmM ? tmM - 1 : 9),
    selectedCalendarDate: tomorrowIso,
    selectedDailyDate: tomorrowIso,
    dailyMealFilter: 'ALL',
    printShowCosts: true,

    // 1. INGREDIENTS LIST (Only 1 default Test Ingredient — no hardcoded ingredients)
    ingredients: [
      { id: 'ing_test', name: 'Test Ingredient', unit: 'Kg', price: 1 }
    ],

    // 2. RECIPES (Only 1 default Test Recipe with Test Ingredient & Test Step — no hardcoded recipes)
    recipes: [
      {
        id: 'rec_test',
        name: 'Test Recipe',
        stdYield: 1,
        targetYield: 1,
        yieldUnit: 'L',
        servingQty: 1,
        servingUnit: 'ml',
        steps: [
          {
            process: 'Test Step',
            items: [
              { ingId: 'ing_test', stdQty: 1, unit: 'Kg' }
            ]
          }
        ]
      }
    ],

    // 3. MONTHLY MENU CALENDAR (Strictly empty by default — populated only from Supabase or via "Update" button)
    calendarDays: {},

    // 4. DEPARTMENTS (Strictly empty by default — fetched only from Departments section / Supabase)
    departments: [],

    // 5. IN-MEMORY DAILY KITCHEN WORKSPACE (Fetched from Calendar block or History)
    dailyPlans: {},

    // 6. HISTORY ARCHIVE (Populated strictly when "Update History" is clicked or loaded from Supabase)
    selectedHistoryDate: '',
    history: {},

    // 7. ACCOUNTS (Expenses, Claims, Revenue — no hardcoded sample rows)
    accountsSubTab: 'expenses',
    accounts: {
      expenses: [],
      claims: {},
      manualRevenue: []
    },

    // 8. AUTOMATED GOOGLE SHEETS ARCHIVE BACKUP CONFIG
    googleSheetConfig: {
      webhookUrl: '',
      autoDaily: true,
      autoOnHistoryUpdate: true,
      lastBackupDate: '',
      lastBackupTimestamp: '',
      lastBackedUpSignature: '',
      totalRowsArchived: 0
    },

    // 9. USER ACCESS MANAGEMENT (UAM) — 1 Super Admin, Max 3 Admins, Max 5 Managers
    uamConfig: getDefaultUamConfig(),

    // 10. GEMINI AI RECIPE IMPORTER SETTINGS
    aiImportConfig: getDefaultAiImportConfig()
  };
}

const AI_IMPORT_CONFIG_STORAGE_KEY = 'srr_rasoi_ai_import_cfg_v1';
function getDefaultAiImportConfig() {
  return {
    apiKey: '',
    model: 'gemini-3.8-flash',
    defaultNewIngRate: 11
  };
}

function normalizeAiImportConfig(cfg) {
  const def = getDefaultAiImportConfig();
  const src = (cfg && typeof cfg === 'object') ? cfg : {};
  const validModels = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
  const rateNum = Number(src.defaultNewIngRate);
  return {
    apiKey: typeof src.apiKey === 'string' ? src.apiKey.trim() : def.apiKey,
    model: validModels.includes(src.model) ? src.model : def.model,
    defaultNewIngRate: (!isNaN(rateNum) && rateNum >= 0) ? rateNum : def.defaultNewIngRate
  };
}

function getDefaultUamConfig() {
  return {
    superAdmin: {
      slotId: 'super_admin_1',
      role: 'super_admin',
      label: 'Super Admin (1 Max)',
      username: 'superadmin',
      password: 'Radharani@108'
    },
    admins: [
      { slotId: 'admin_1', role: 'admin', label: 'Admin Slot 1', username: '', password: '' },
      { slotId: 'admin_2', role: 'admin', label: 'Admin Slot 2', username: '', password: '' },
      { slotId: 'admin_3', role: 'admin', label: 'Admin Slot 3', username: '', password: '' }
    ],
    managers: [
      { slotId: 'manager_1', role: 'manager', label: 'Manager Slot 1', username: '', password: '' },
      { slotId: 'manager_2', role: 'manager', label: 'Manager Slot 2', username: '', password: '' },
      { slotId: 'manager_3', role: 'manager', label: 'Manager Slot 3', username: '', password: '' },
      { slotId: 'manager_4', role: 'manager', label: 'Manager Slot 4', username: '', password: '' },
      { slotId: 'manager_5', role: 'manager', label: 'Manager Slot 5', username: '', password: '' }
    ]
  };
}

function normalizeUamConfig(rawUam) {
  const def = getDefaultUamConfig();
  let savedLocalUam = null;
  try {
    savedLocalUam = JSON.parse(localStorage.getItem("srr_rasoi_uam_config_v1") || "null");
  } catch (e) {}
  const srcUam = (rawUam && typeof rawUam === "object") ? rawUam : savedLocalUam;
  if (!srcUam || typeof srcUam !== "object") return def;
  rawUam = srcUam;

  if (rawUam.superAdmin && typeof rawUam.superAdmin === 'object') {
    const u = String(rawUam.superAdmin.username || '').trim();
    const p = String(rawUam.superAdmin.password || '').trim();
    def.superAdmin.username = u || 'superadmin';
    def.superAdmin.password = p || 'Radharani@108';
  }

  if (Array.isArray(rawUam.admins)) {
    for (let i = 0; i < 3; i++) {
      const src = rawUam.admins[i];
      if (src && typeof src === 'object') {
        def.admins[i].username = String(src.username || '').trim();
        def.admins[i].password = String(src.password || '').trim();
      }
    }
  }

  if (Array.isArray(rawUam.managers)) {
    for (let i = 0; i < 5; i++) {
      const src = rawUam.managers[i];
      if (src && typeof src === 'object') {
        def.managers[i].username = String(src.username || '').trim();
        def.managers[i].password = String(src.password || '').trim();
      }
    }
  }

  return def;
}

let state = loadState();
let modalRecipeDraft = null;

