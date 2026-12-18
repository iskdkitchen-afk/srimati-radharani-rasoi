// =========================================================================
// AI RECIPE IMPORTER (SCREENSHOT / PDF -> GEMINI VISION -> EDITABLE TABLE)
// =========================================================================
const AI_SUPPORTED_UNITS = ['Kg', 'g', 'mg', 'L', 'ml', 'piece'];
let aiSelectedFile = null; // { name, size, mimeType, base64Data, dataUrl }
let aiImportDraft = null;  // { name, stdYield, yieldUnit, servingQty, servingUnit, steps: [{ process, items: [...] }] }

// Rich Hindi / Hinglish / English kitchen ingredient synonym groups for local verification & fallback matching
const AI_ING_SYNONYM_GROUPS = [
  ['aloo', 'alu', 'aaloo', 'aalu', 'potato', 'potatoes', 'batata'],
  ['baingan', 'baigan', 'bagan', 'brinjal', 'eggplant', 'aubergine', 'begun'],
  ['badi', 'bari', 'vadi', 'wadi', 'urad badi', 'moong badi', 'dal badi'],
  ['tamatar', 'tomato', 'tomatoes', 'tomato chopped', 'chopped tomato'],
  ['sarso tel', 'sarson tel', 'sarson ka tel', 'mustard oil', 'sarso oil', 'sarson oil'],
  ['refind', 'refined oil', 'sunflower oil', 'vegetable oil', 'soya oil', 'soybean oil'],
  ['ghee', 'desi ghee', 'cow ghee', 'shuddh ghee'],
  ['tejpatta', 'tej patta', 'bay leaf', 'bay leaves', 'tejpata'],
  ['sukha mircha', 'sukhi mirch', 'sukha mirch', 'lal mirch sabut', 'dry red chilli', 'dry red chili', 'whole red chilli', 'red chilli whole'],
  ['lal mirch powder', 'red chilli powder', 'red chili powder', 'mirch powder', 'chilli powder', 'kashmiri mirch'],
  ['g chilli', 'g. chilli', 'green chilli', 'green chili', 'hari mirch', 'hari mircha', 'hara mirch', 'green chillies'],
  ['panchforan', 'panch phoran', 'panchforon', 'panch phoron', 'five spice'],
  ['hing', 'heeng', 'asafoetida', 'asafetida'],
  ['adrak', 'ginger', 'ginger paste', 'adrak paste'],
  ['haldi', 'haldi powder', 'turmeric', 'turmeric powder'],
  ['jeera', 'jira', 'cumin', 'cumin seeds', 'jeera sabut', 'sabut jeera'],
  ['jeera powder', 'jira powder', 'cumin powder', 'roasted cumin'],
  ['dhaniya', 'dhania', 'coriander', 'coriander leaves', 'hara dhaniya', 'cilantro', 'dhaniya patta'],
  ['dhaniya powder', 'dhania powder', 'coriander powder'],
  ['namak', 'salt', 'sendha namak', 'rock salt', 'tata salt', 'iodized salt'],
  ['kala namak', 'black salt'],
  ['chini', 'cheeni', 'sugar', 'shakkar'],
  ['gud', 'gur', 'jaggery'],
  ['paneer', 'panir', 'cottage cheese'],
  ['doodh', 'dudh', 'milk'],
  ['dahi', 'curd', 'yogurt', 'yoghurt'],
  ['chawal', 'rice', 'basmati rice', 'gobindobhog rice'],
  ['atta', 'aata', 'wheat flour', 'gehu atta', 'gehun atta'],
  ['maida', 'all purpose flour', 'refined flour'],
  ['besan', 'gram flour', 'chickpea flour'],
  ['suji', 'sooji', 'rava', 'semolina'],
  ['matar', 'mutter', 'green peas', 'peas', 'hara matar'],
  ['gobi', 'gobhi', 'phool gobhi', 'cauliflower', 'fulgobhi'],
  ['patta gobhi', 'band gobhi', 'cabbage'],
  ['palak', 'spinach'],
  ['bhindi', 'okra', 'lady finger', 'ladyfinger'],
  ['lauki', 'ghiya', 'bottle gourd', 'dudhi'],
  ['kaddu', 'kumda', 'pumpkin', 'sitaphal'],
  ['gajar', 'carrot', 'carrots'],
  ['shimla mirch', 'capsicum', 'bell pepper'],
  ['kaju', 'cashew', 'cashews', 'cashew nut'],
  ['kishmish', 'kismis', 'raisins', 'raisin'],
  ['badam', 'almond', 'almonds'],
  ['moongfali', 'mungfali', 'peanut', 'peanuts', 'groundnut'],
  ['nariyal', 'coconut'],
  ['elaichi', 'ilaychi', 'cardamom', 'choti elaichi', 'green cardamom'],
  ['badi elaichi', 'black cardamom'],
  ['laung', 'lavang', 'clove', 'cloves'],
  ['dalchini', 'cinnamon'],
  ['kali mirch', 'black pepper', 'pepper'],
  ['garam masala', 'garam mashala'],
  ['sabji masala', 'sabzi masala', 'kitchen king'],
  ['kasuri methi', 'kasoori methi', 'dried fenugreek'],
  ['methi', 'methi dana', 'fenugreek', 'fenugreek seeds'],
  ['rai', 'sarson', 'mustard seeds', 'mustard seed'],
  ['ajwain', 'carom seeds'],
  ['saunf', 'fennel', 'fennel seeds'],
  ['amchur', 'aamchur', 'dry mango powder'],
  ['imli', 'tamarind'],
  ['nimbu', 'neebu', 'lemon', 'lime'],
  ['kadi patta', 'curry patta', 'curry leaves', 'curry leaf'],
  ['moong dal', 'mung dal', 'yellow moong dal'],
  ['toor dal', 'arhar dal', 'tuvar dal'],
  ['chana dal', 'bengal gram dal'],
  ['urad dal', 'black gram dal'],
  ['kabuli chana', 'chole', 'chickpeas', 'white chana'],
  ['kala chana', 'black chickpeas', 'desi chana'],
  ['rajma', 'kidney beans'],
  ['pani', 'paani', 'water']
];

function normalizeAiText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\(\)\[\]\{\}\.,\-\/\\_:;'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAiUnit(rawUnit) {
  const u = String(rawUnit || '').trim().toLowerCase();
  if (!u) return 'g';
  if (['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'].includes(u)) return 'Kg';
  if (['g', 'gm', 'gms', 'gram', 'grams', 'grm'].includes(u)) return 'g';
  if (['mg', 'mgs', 'milligram', 'milligrams'].includes(u)) return 'mg';
  if (['l', 'ltr', 'ltrs', 'liter', 'liters', 'litre', 'litres'].includes(u)) return 'L';
  if (['ml', 'mls', 'milliliter', 'milliliters', 'millilitre', 'millilitres'].includes(u)) return 'ml';
  if (['piece', 'pieces', 'pc', 'pcs', 'nos', 'no', 'unit', 'units', 'pkt', 'packet', 'bunch'].includes(u)) return 'piece';
  return 'g';
}

function getAiSynonymGroupIndex(normName) {
  if (!normName) return -1;
  for (let i = 0; i < AI_ING_SYNONYM_GROUPS.length; i++) {
    const grp = AI_ING_SYNONYM_GROUPS[i];
    if (grp.includes(normName)) return i;
  }
  // Secondary check: stripped descriptors like "chopped", "fresh", "paste", "sliced"
  const core = normName.replace(/\b(chopped|sliced|diced|fresh|raw|boiled|roasted|grated|crushed|whole|sabut|kata|kati|pisa|powdered)\b/g, '').replace(/\s+/g, ' ').trim();
  if (core && core !== normName) {
    for (let i = 0; i < AI_ING_SYNONYM_GROUPS.length; i++) {
      if (AI_ING_SYNONYM_GROUPS[i].includes(core)) return i;
    }
  }
  return -1;
}

function localMatchIngredient(extractedName) {
  const norm = normalizeAiText(extractedName);
  if (!norm) return { matchType: 'new', matchedIngId: null, matchNote: 'No match found' };
  const list = state.ingredients || [];

  // 1. Exact case-insensitive match
  for (const ing of list) {
    if (String(ing.name || '').trim().toLowerCase() === String(extractedName || '').trim().toLowerCase()) {
      return { matchType: 'exact', matchedIngId: ing.id, matchNote: 'Exact match' };
    }
  }

  // 2. Normalized punctuation/whitespace match
  for (const ing of list) {
    if (normalizeAiText(ing.name) === norm) {
      return { matchType: 'exact', matchedIngId: ing.id, matchNote: 'Exact match (normalized)' };
    }
  }

  // 3. Synonym group match (Hindi / Hinglish / English)
  const extGrp = getAiSynonymGroupIndex(norm);
  if (extGrp !== -1) {
    for (const ing of list) {
      const ingNorm = normalizeAiText(ing.name);
      if (getAiSynonymGroupIndex(ingNorm) === extGrp) {
        return { matchType: 'variant', matchedIngId: ing.id, matchNote: 'Alternate spelling / Hindi-English variant' };
      }
    }
  }

  // 4. Token containment fallback (e.g. "Tomato Chopped" -> "Tomato", "Alu" -> "Aloo")
  const core = norm.replace(/\b(chopped|sliced|diced|fresh|raw|boiled|roasted|grated|crushed)\b/g, '').replace(/\s+/g, ' ').trim();
  if (core.length >= 3) {
    for (const ing of list) {
      const ingNorm = normalizeAiText(ing.name);
      if (ingNorm === core || (ingNorm.length >= 4 && (norm.includes(ingNorm) || ingNorm.includes(core)))) {
        return { matchType: 'variant', matchedIngId: ing.id, matchNote: 'Matched by root ingredient name' };
      }
    }
  }

  return { matchType: 'new', matchedIngId: null, matchNote: 'Not in Ingredients list' };
}

// ---- SETTINGS CARD FUNCTIONS ----
function renderAiImportSettingsCard() {
  state.aiImportConfig = normalizeAiImportConfig(state.aiImportConfig);
  const cfg = state.aiImportConfig;
  const keyEl = document.getElementById('aiSettingsApiKey');
  const modelEl = document.getElementById('aiSettingsModel');
  const rateEl = document.getElementById('aiSettingsDefaultRate');
  const badgeEl = document.getElementById('aiSettingsStatusBadge');
  if (keyEl) keyEl.value = cfg.apiKey || '';
  if (modelEl) modelEl.value = cfg.model || 'gemini-3.8-flash';
  if (rateEl) rateEl.value = cfg.defaultNewIngRate;
  if (badgeEl) {
    if (cfg.apiKey) {
      badgeEl.textContent = '✓ API Key Saved (' + cfg.model + ')';
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200';
    } else {
      badgeEl.textContent = 'API Key Not Set';
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200';
    }
  }
}

function toggleAiApiKeyVisibility(inputId, btnEl) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    if (btnEl) btnEl.textContent = 'Hide';
  } else {
    inp.type = 'password';
    if (btnEl) btnEl.textContent = 'Show';
  }
}

function saveAiImportSettingsFromCard() {
  const keyEl = document.getElementById('aiSettingsApiKey');
  const modelEl = document.getElementById('aiSettingsModel');
  const rateEl = document.getElementById('aiSettingsDefaultRate');
  const rateVal = parseFloat(rateEl ? rateEl.value : '11');
  state.aiImportConfig = normalizeAiImportConfig({
    apiKey: keyEl ? keyEl.value.trim() : '',
    model: modelEl ? modelEl.value : 'gemini-3.8-flash',
    defaultNewIngRate: (!isNaN(rateVal) && rateVal >= 0) ? rateVal : 11
  });
  saveState();
  renderAiImportSettingsCard();
  showToast('Gemini AI Importer settings saved!', 'success');
}

const AI_FALLBACK_MODEL_CHAIN = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

function shouldFallbackGeminiError(status, errMsg) {
  const msg = String(errMsg || '').toLowerCase();
  if (status === 401 || status === 403 || msg.includes('api key not valid') || msg.includes('invalid api key')) {
    return false;
  }
  return (
    status === 429 || status === 500 || status === 502 || status === 503 || status === 504 || status === 404 ||
    msg.includes('high demand') || msg.includes('overloaded') || msg.includes('unavailable') ||
    msg.includes('no longer available') || msg.includes('not found') || msg.includes('temporarily') ||
    msg.includes('resource exhausted') || msg.includes('rate limit')
  );
}

async function callGeminiWithFallback(apiKey, preferredModel, payload, onStatusUpdate) {
  const chain = [preferredModel, ...AI_FALLBACK_MODEL_CHAIN].filter((m, idx, arr) => m && arr.indexOf(m) === idx);
  let lastError = null;
  for (let i = 0; i < chain.length; i++) {
    const currentModel = chain[i];
    if (i > 0 && typeof onStatusUpdate === 'function') {
      onStatusUpdate('Switching to ' + currentModel + ' (auto-fallback)...');
    }
    try {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(currentModel) + ':generateContent?key=' + encodeURIComponent(apiKey);
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (resp.ok) {
        return { data: data, usedModel: currentModel, fellBack: i > 0 };
      }
      const errMsg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + resp.status);
      lastError = new Error(errMsg);
      if (i < chain.length - 1 && shouldFallbackGeminiError(resp.status, errMsg)) {
        await new Promise(r => setTimeout(r, 500));
        continue;
      }
      throw lastError;
    } catch (err) {
      lastError = err;
      if (i < chain.length - 1 && shouldFallbackGeminiError(0, err && err.message)) {
        await new Promise(r => setTimeout(r, 500));
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('All Gemini models are currently busy. Please try again in a moment.');
}

async function testGeminiApiConnection() {
  const keyEl = document.getElementById('aiSettingsApiKey');
  const modelEl = document.getElementById('aiSettingsModel');
  const msgEl = document.getElementById('aiSettingsTestMsg');
  const apiKey = (keyEl ? keyEl.value.trim() : '') || (state.aiImportConfig ? state.aiImportConfig.apiKey : '');
  const model = (modelEl ? modelEl.value : '') || 'gemini-3.8-flash';
  if (!apiKey) {
    if (msgEl) msgEl.innerHTML = '<span class="text-rose-600 font-semibold">Please enter a Gemini API key first.</span>';
    return;
  }
  if (msgEl) msgEl.innerHTML = '<span class="text-indigo-600">Testing connection to ' + escapeHtml(model) + '...</span>';
  try {
    const res = await callGeminiWithFallback(
      apiKey,
      model,
      {
        contents: [{ parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { maxOutputTokens: 10 }
      },
      function(statusMsg) {
        if (msgEl) msgEl.innerHTML = '<span class="text-amber-700">' + escapeHtml(statusMsg) + '</span>';
      }
    );
    const note = res.fellBack ? ' (via auto-fallback)' : '';
    if (msgEl) msgEl.innerHTML = '<span class="text-emerald-700 font-bold">✓ Connected successfully to ' + escapeHtml(res.usedModel) + note + '!</span>';
    showToast('Gemini API connected (' + res.usedModel + ')!', 'success');
  } catch (err) {
    if (msgEl) msgEl.innerHTML = '<span class="text-rose-600 font-semibold">✕ Connection failed: ' + escapeHtml(err.message || String(err)) + '</span>';
  }
}

// ---- MODAL OPEN / CLOSE / CONFIG ----
function openAiRecipeImportModal() {
  state.aiImportConfig = normalizeAiImportConfig(state.aiImportConfig);
  const modal = document.getElementById('aiRecipeImportModal');
  if (!modal) return;

  // Reset to Step 1
  aiSelectedFile = null;
  aiImportDraft = null;
  const step1 = document.getElementById('aiImportStep1');
  const step2 = document.getElementById('aiImportStep2');
  const step2Footer = document.getElementById('aiImportStep2Footer');
  if (step1) step1.classList.remove('hidden');
  if (step2) step2.classList.add('hidden');
  if (step2Footer) step2Footer.classList.add('hidden');

  clearAiSelectedFile();
  hideAiExtractError();
  syncAiModalConfigUI();

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeAiRecipeImportModal() {
  const modal = document.getElementById('aiRecipeImportModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function syncAiModalConfigUI() {
  const cfg = normalizeAiImportConfig(state.aiImportConfig);
  const keyInp = document.getElementById('aiModalApiKeyInput');
  const modelSel = document.getElementById('aiModalModelSelect');
  const rateInp = document.getElementById('aiModalDefaultRateInput');
  const pill = document.getElementById('aiModalApiStatusPill');
  const wrap = document.getElementById('aiModalApiInputsWrap');
  const liveCnt = document.getElementById('aiModalLiveIngCount');
  const dropRate = document.getElementById('aiDropzoneRateBadge');

  if (keyInp) keyInp.value = cfg.apiKey || '';
  if (modelSel) modelSel.value = cfg.model || 'gemini-3.8-flash';
  if (rateInp) rateInp.value = cfg.defaultNewIngRate;
  if (liveCnt) liveCnt.textContent = String((state.ingredients || []).length);
  if (dropRate) dropRate.textContent = String(cfg.defaultNewIngRate);

  if (pill) {
    if (cfg.apiKey) {
      pill.textContent = '✓ Connected (' + cfg.model + ' • New item ₹' + cfg.defaultNewIngRate + ')';
      pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200';
      if (wrap) wrap.classList.add('hidden');
    } else {
      pill.textContent = 'API Key Required';
      pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200';
      if (wrap) wrap.classList.remove('hidden');
    }
  }
}

function toggleAiModalApiInputs() {
  const wrap = document.getElementById('aiModalApiInputsWrap');
  if (wrap) wrap.classList.toggle('hidden');
}

function saveAiConfigFromModal() {
  const keyInp = document.getElementById('aiModalApiKeyInput');
  const modelSel = document.getElementById('aiModalModelSelect');
  const rateInp = document.getElementById('aiModalDefaultRateInput');
  const rateVal = parseFloat(rateInp ? rateInp.value : '11');
  state.aiImportConfig = normalizeAiImportConfig({
    apiKey: keyInp ? keyInp.value.trim() : '',
    model: modelSel ? modelSel.value : 'gemini-3.8-flash',
    defaultNewIngRate: (!isNaN(rateVal) && rateVal >= 0) ? rateVal : 11
  });
  saveState();
  syncAiModalConfigUI();
  renderAiImportSettingsCard();
  showToast('Gemini AI settings saved!', 'success');
}

// ---- FILE UPLOAD & PREVIEW ----
function handleAiFileDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('aiDropzone');
  if (dz) dz.classList.add('border-indigo-600', 'bg-indigo-50/70');
}

function handleAiFileDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('aiDropzone');
  if (dz) dz.classList.remove('border-indigo-600', 'bg-indigo-50/70');
}

function handleAiFileDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  handleAiFileDragLeave(e);
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files.length > 0) {
    loadAiSelectedFile(files[0]);
  }
}

function handleAiRecipeFileSelected(e) {
  const files = e.target && e.target.files;
  if (files && files.length > 0) {
    loadAiSelectedFile(files[0]);
  }
}

function loadAiSelectedFile(file) {
  hideAiExtractError();
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type)) {
    showAiExtractError('Unsupported file format. Please upload a PNG, JPG, WEBP screenshot or a PDF file.');
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    showAiExtractError('File is larger than 15 MB. Please upload a smaller screenshot or PDF.');
    return;
  }
  const reader = new FileReader();
  reader.onload = function(ev) {
    const dataUrl = String(ev.target.result || '');
    const commaIdx = dataUrl.indexOf(',');
    const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
    aiSelectedFile = {
      name: file.name,
      size: file.size,
      mimeType: file.type,
      base64Data: base64Data,
      dataUrl: dataUrl
    };
    const box = document.getElementById('aiFilePreviewBox');
    const thumb = document.getElementById('aiFilePreviewThumb');
    const nameEl = document.getElementById('aiFilePreviewName');
    const metaEl = document.getElementById('aiFilePreviewMeta');
    if (nameEl) nameEl.textContent = file.name;
    if (metaEl) metaEl.textContent = (file.type === 'application/pdf' ? 'PDF Document' : 'Image Screenshot') + ' • ' + (file.size / 1024).toFixed(1) + ' KB';
    if (thumb) {
      if (file.type === 'application/pdf') {
        thumb.innerHTML = '<div class="text-center"><div class="text-3xl">📄</div><div class="text-[10px] font-bold text-rose-700 mt-0.5">PDF</div></div>';
      } else {
        thumb.innerHTML = '<img src="' + dataUrl + '" alt="Recipe preview" class="w-full h-full object-cover" />';
      }
    }
    if (box) box.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

function clearAiSelectedFile() {
  aiSelectedFile = null;
  const inp = document.getElementById('aiRecipeFileInput');
  if (inp) inp.value = '';
  const box = document.getElementById('aiFilePreviewBox');
  if (box) box.classList.add('hidden');
}

function showAiExtractError(msg) {
  const box = document.getElementById('aiExtractErrorBox');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('hidden');
}

function hideAiExtractError() {
  const box = document.getElementById('aiExtractErrorBox');
  if (!box) return;
  box.textContent = '';
  box.classList.add('hidden');
}

function goBackToAiUploadStep() {
  const step1 = document.getElementById('aiImportStep1');
  const step2 = document.getElementById('aiImportStep2');
  const step2Footer = document.getElementById('aiImportStep2Footer');
  if (step1) step1.classList.remove('hidden');
  if (step2) step2.classList.add('hidden');
  if (step2Footer) step2Footer.classList.add('hidden');
}

// ---- GEMINI API EXTRACTION ----
async function runAiRecipeExtraction() {
  hideAiExtractError();
  // Auto-pick key from inline input if user typed it without clicking Save Key
  const inlineKey = (document.getElementById('aiModalApiKeyInput') || {}).value || '';
  const inlineModel = (document.getElementById('aiModalModelSelect') || {}).value || '';
  const inlineRate = parseFloat((document.getElementById('aiModalDefaultRateInput') || {}).value || '11');
  if (inlineKey.trim()) {
    state.aiImportConfig = normalizeAiImportConfig({
      apiKey: inlineKey.trim(),
      model: inlineModel || (state.aiImportConfig && state.aiImportConfig.model) || 'gemini-3.8-flash',
      defaultNewIngRate: (!isNaN(inlineRate) && inlineRate >= 0) ? inlineRate : 11
    });
    saveState();
    syncAiModalConfigUI();
    renderAiImportSettingsCard();
  }

  const cfg = normalizeAiImportConfig(state.aiImportConfig);
  if (!cfg.apiKey) {
    showAiExtractError('Please enter your Google Gemini API key above (or in Settings → AI Recipe Importer) before extracting.');
    const wrap = document.getElementById('aiModalApiInputsWrap');
    if (wrap) wrap.classList.remove('hidden');
    return;
  }
  if (!aiSelectedFile || !aiSelectedFile.base64Data) {
    showAiExtractError('Please upload a recipe screenshot (PNG/JPG/WEBP) or PDF file first.');
    return;
  }

  const btn = document.getElementById('aiExtractBtn');
  const btnIcon = document.getElementById('aiExtractBtnIcon');
  const btnText = document.getElementById('aiExtractBtnText');
  if (btn) btn.disabled = true;
  if (btnIcon) btnIcon.textContent = '⏳';
  if (btnText) btnText.textContent = 'Analyzing with Gemini AI...';

  try {
    const liveCatalog = (state.ingredients || []).map(i => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      price: i.price
    }));

    const promptText = [
      'You are an expert Indian temple kitchen recipe extractor for Srimati Radharani ki Rasoi.',
      'Extract the recipe from the attached screenshot or PDF and return STRICT JSON only (no markdown fences).',
      '',
      'LIVE EXISTING INGREDIENTS LIST (match against this list carefully):',
      JSON.stringify(liveCatalog),
      '',
      'RULES:',
      '1. Recipe Header:',
      '   - "name": Recipe title (e.g. "Alu Bagan Badi").',
      '   - "stdYield": Numeric standard yield. If the sheet shows two yield columns (e.g. "30 | 20 | L" where the first column is Standard/Base Batch and the second is Scaled), ALWAYS use the FIRST (Standard) yield column and its matching ingredient quantities.',
      '   - "yieldUnit": strictly "L" or "pcs".',
      '   - "servingQty": Numeric standard serving per person (default 150 if yieldUnit is "L", or 2 if yieldUnit is "pcs", unless explicitly stated).',
      '   - "servingUnit": "ml" when yieldUnit is "L", or "pcs" when yieldUnit is "pcs".',
      '2. Cooking Steps & Merged Cells:',
      '   - Group ingredients into steps matching the merged Cooking Process cells in the table.',
      '   - Keep BOTH Hindi and English (or Hinglish) versions of a step together in the SAME "process" string. Do NOT split Hindi and English into separate fields.',
      '   - If an individual step has a blank cooking process cell, set "process": "-".',
      '   - If the ENTIRE recipe has NO cooking steps / instructions at all, put 1 ingredient per step and set "process": "-" for every step.',
      '3. Units:',
      '   - Strictly normalize every ingredient unit to ONE of: "Kg", "g", "mg", "L", "ml", "piece".',
      '   - Convert gm/gms/gram -> "g", kg/kgs -> "Kg", ltr/litre -> "L", pcs/pc/nos -> "piece".',
      '4. Smart Ingredient Matching against LIVE EXISTING INGREDIENTS LIST:',
      '   - Recognize spelling variations, abbreviations, and Hindi/Hinglish/English equivalents (e.g. Alu/Aloo/Potato, Bagan/Baingan/Brinjal, G Chilli/Green Chilli/Hari Mirch, Sarso Tel/Mustard Oil, Haldi/Turmeric, Tejpatta/Bay Leaf, Hing/Asafoetida, Sukha Mircha/Dry Red Chilli, Tomato Chopped/Tomato).',
      '   - For each ingredient return:',
      '     * "extractedName": exact name as written in the image/PDF',
      '     * "qty": numeric quantity from the Standard column',
      '     * "unit": normalized unit ("Kg"|"g"|"mg"|"L"|"ml"|"piece")',
      '     * "matchType": "exact" (same name), "variant" (matched existing item with alternate spelling/language/abbreviation), or "new" (not found in existing list at all)',
      '     * "matchedIngId": exact "id" from LIVE EXISTING INGREDIENTS LIST if matchType is "exact" or "variant", else null',
      '     * "matchNote": short 3-8 word explanation (e.g. "Exact match", "Alu matched to Aloo", "Not in existing list")',
      '',
      'RETURN EXACT JSON SCHEMA:',
      '{',
      '  "name": "string",',
      '  "stdYield": 30,',
      '  "yieldUnit": "L",',
      '  "servingQty": 150,',
      '  "servingUnit": "ml",',
      '  "hasCookingSteps": true,',
      '  "steps": [',
      '    {',
      '      "process": "string (Hindi & English together, or \'-\' if blank)",',
      '      "items": [',
      '        {',
      '          "extractedName": "string",',
      '          "qty": 15,',
      '          "unit": "L",',
      '          "matchType": "exact | variant | new",',
      '          "matchedIngId": "ing_xxx or null",',
      '          "matchNote": "string"',
      '        }',
      '      ]',
      '    }',
      '  ]',
      '}'
    ].join('\n');

    const payload = {
      contents: [{
        parts: [
          { text: promptText },
          {
            inline_data: {
              mime_type: aiSelectedFile.mimeType,
              data: aiSelectedFile.base64Data
            }
          }
        ]
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    };

    const aiResult = await callGeminiWithFallback(
      cfg.apiKey,
      cfg.model,
      payload,
      function(statusMsg) {
        if (btnText) btnText.textContent = statusMsg;
      }
    );
    const data = aiResult.data;

    const rawText = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
      ? data.candidates[0].content.parts.map(p => p.text || '').join('')
      : '';
    if (!rawText.trim()) {
      throw new Error('Gemini returned an empty response. Please try a clearer screenshot or PDF.');
    }

    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    buildAiImportDraftFromParsed(parsed, cfg.defaultNewIngRate);

    // Switch to Step 2
    const step1 = document.getElementById('aiImportStep1');
    const step2 = document.getElementById('aiImportStep2');
    const step2Footer = document.getElementById('aiImportStep2Footer');
    if (step1) step1.classList.add('hidden');
    if (step2) step2.classList.remove('hidden');
    if (step2Footer) step2Footer.classList.remove('hidden');

    const srcName = document.getElementById('aiReviewSourceName');
    if (srcName) srcName.textContent = aiSelectedFile.name;

    renderAiDraftReviewUI();
    showToast(aiResult.fellBack ? ('Recipe extracted using ' + aiResult.usedModel + ' (auto-fallback)! Please review and confirm.') : ('Recipe extracted with ' + aiResult.usedModel + '! Please review matches and confirm.'), 'success');
  } catch (err) {
    showAiExtractError('Extraction failed: ' + (err.message || String(err)));
  } finally {
    if (btn) btn.disabled = false;
    if (btnIcon) btnIcon.textContent = '✨';
    if (btnText) btnText.textContent = 'Extract Recipe with Gemini AI';
  }
}

function buildAiImportDraftFromParsed(parsed, defaultRate) {
  const yieldUnit = (parsed && parsed.yieldUnit === 'pcs') ? 'pcs' : 'L';
  const stdYield = Number(parsed && parsed.stdYield) > 0 ? Number(parsed.stdYield) : (yieldUnit === 'L' ? 30 : 50);
  const servingUnit = yieldUnit === 'pcs' ? 'pcs' : 'ml';
  const servingQty = Number(parsed && parsed.servingQty) > 0 ? Number(parsed.servingQty) : (yieldUnit === 'pcs' ? 2 : 150);

  let rawSteps = Array.isArray(parsed && parsed.steps) ? parsed.steps : [];

  // Check if there are NO cooking steps at all -> enforce 1 ingredient per step with "-"
  const anyRealProcess = rawSteps.some(st => {
    const p = String((st && st.process) || '').trim();
    return p.length > 0 && p !== '-' && p !== '—' && p.toLowerCase() !== 'none' && p.toLowerCase() !== 'n/a';
  });

  if (!anyRealProcess && rawSteps.length > 0) {
    const flattened = [];
    rawSteps.forEach(st => {
      (Array.isArray(st && st.items) ? st.items : []).forEach(it => {
        flattened.push({ process: '-', items: [it] });
      });
    });
    if (flattened.length > 0) rawSteps = flattened;
  }

  const normSteps = rawSteps.map(st => {
    const rawProc = String((st && st.process) || '').trim();
    const process = (!rawProc || rawProc === '—') ? '-' : rawProc;
    const items = (Array.isArray(st && st.items) ? st.items : []).map(it => {
      const extractedName = String((it && it.extractedName) || '').trim() || 'Unnamed Ingredient';
      const qty = Number(it && it.qty) >= 0 ? Number(it.qty) : 0;
      const unit = normalizeAiUnit(it && it.unit);

      // Verify Gemini's match against live state.ingredients + run local fallback if needed
      let matchedIng = it && it.matchedIngId ? getIngredientById(it.matchedIngId) : null;
      let matchType = (it && ['exact', 'variant', 'new'].includes(it.matchType)) ? it.matchType : 'new';
      let matchNote = String((it && it.matchNote) || '').trim();

      if (matchedIng) {
        // Confirm exact vs variant
        if (normalizeAiText(matchedIng.name) === normalizeAiText(extractedName)) {
          matchType = 'exact';
          if (!matchNote) matchNote = 'Exact match';
        } else {
          matchType = 'variant';
          if (!matchNote) matchNote = 'Matched to ' + matchedIng.name;
        }
      } else {
        // Run local fallback matcher so we never miss obvious Hindi/English variants
        const localRes = localMatchIngredient(extractedName);
        matchType = localRes.matchType;
        matchedIng = localRes.matchedIngId ? getIngredientById(localRes.matchedIngId) : null;
        matchNote = localRes.matchNote;
      }

      return {
        extractedName: extractedName,
        qty: qty,
        unit: unit,
        matchType: matchedIng ? matchType : 'new',
        matchedIngId: matchedIng ? matchedIng.id : null,
        matchNote: matchNote,
        newIngName: extractedName,
        newIngUnit: unit,
        newIngPrice: defaultRate
      };
    });
    return { process: process, items: items };
  });

  aiImportDraft = {
    name: String((parsed && parsed.name) || 'Imported Recipe').trim(),
    stdYield: stdYield,
    yieldUnit: yieldUnit,
    servingQty: servingQty,
    servingUnit: servingUnit,
    steps: normSteps.length > 0 ? normSteps : [{ process: '-', items: [] }]
  };
}

// ---- RENDER EDITABLE REVIEW TABLE + LIVE 3-CATEGORY SUMMARY ----
function renderAiDraftReviewUI() {
  if (!aiImportDraft) return;

  const nameEl = document.getElementById('aiDraftRecipeName');
  const yieldEl = document.getElementById('aiDraftStdYield');
  const yieldUnitEl = document.getElementById('aiDraftYieldUnit');
  const servQtyEl = document.getElementById('aiDraftServingQty');
  const servUnitLbl = document.getElementById('aiDraftServingUnitLabel');
  if (nameEl) nameEl.value = aiImportDraft.name || '';
  if (yieldEl) yieldEl.value = aiImportDraft.stdYield;
  if (yieldUnitEl) yieldUnitEl.value = aiImportDraft.yieldUnit;
  if (servQtyEl) servQtyEl.value = aiImportDraft.servingQty;
  if (servUnitLbl) servUnitLbl.textContent = aiImportDraft.servingUnit;

  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function handleAiDraftYieldUnitChange(val) {
  if (!aiImportDraft) return;
  aiImportDraft.yieldUnit = val === 'pcs' ? 'pcs' : 'L';
  aiImportDraft.servingUnit = aiImportDraft.yieldUnit === 'pcs' ? 'pcs' : 'ml';
  const lbl = document.getElementById('aiDraftServingUnitLabel');
  if (lbl) lbl.textContent = aiImportDraft.servingUnit;
}

function renderAiDraftTableRows() {
  const tbody = document.getElementById('aiDraftTableBody');
  if (!tbody || !aiImportDraft) return;

  const sortedIngs = [...(state.ingredients || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

  tbody.innerHTML = aiImportDraft.steps.map((step, sIdx) => {
    const itemsHtml = (step.items || []).map((item, iIdx) => {
      const isNew = !item.matchedIngId || item.matchType === 'new';
      const badgeHtml = isNew
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">➕ NEW</span>'
        : (item.matchType === 'exact'
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">✅ EXACT</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-200">🔄 VARIANT</span>');

      const ingOptions = '<option value="__NEW__"' + (isNew ? ' selected' : '') + '>➕ Add as New Ingredient</option>' +
        sortedIngs.map(ing => {
          const sel = (!isNew && item.matchedIngId === ing.id) ? ' selected' : '';
          return '<option value="' + escapeHtml(ing.id) + '"' + sel + '>' + escapeHtml(ing.name) + ' (' + escapeHtml(ing.unit) + ' • ₹' + ing.price + ')</option>';
        }).join('');

      const unitOptions = AI_SUPPORTED_UNITS.map(u => {
        return '<option value="' + u + '"' + (item.unit === u ? ' selected' : '') + '>' + u + '</option>';
      }).join('');

      const newItemRow = isNew ? (
        '<div class="mt-1.5 flex flex-wrap items-center gap-1.5 bg-rose-50/80 border border-rose-200/80 rounded-lg px-2 py-1.5">' +
          '<span class="text-[10px] font-bold text-rose-800">New Master Item:</span>' +
          '<input type="text" value="' + escapeHtml(item.newIngName || item.extractedName) + '" onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'newIngName\',this.value)" placeholder="New ingredient name" class="px-2 py-1 rounded border border-rose-200 bg-white text-[11px] font-semibold text-slate-800 w-36" />' +
          '<span class="text-[10px] text-slate-500">Rate ₹</span>' +
          '<input type="number" min="0" step="0.5" value="' + item.newIngPrice + '" onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'newIngPrice\',parseFloat(this.value)||0)" class="px-2 py-1 rounded border border-rose-200 bg-white text-[11px] font-bold text-rose-900 w-16" />' +
          '<span class="text-[10px] text-slate-500">/</span>' +
          '<select onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'newIngUnit\',this.value)" class="px-1.5 py-1 rounded border border-rose-200 bg-white text-[11px] font-semibold text-slate-800">' +
            AI_SUPPORTED_UNITS.map(u => '<option value="' + u + '"' + ((item.newIngUnit || item.unit) === u ? ' selected' : '') + '>' + u + '</option>').join('') +
          '</select>' +
        '</div>'
      ) : (
        item.matchType === 'variant' && item.matchNote
          ? '<div class="mt-1 text-[10px] text-amber-800 font-medium">↳ ' + escapeHtml(item.matchNote) + '</div>'
          : ''
      );

      return (
        '<div class="p-2 rounded-xl border ' + (isNew ? 'border-rose-200/90 bg-rose-50/20' : (item.matchType === 'variant' ? 'border-amber-200/90 bg-amber-50/20' : 'border-slate-200 bg-slate-50/50')) + '">' +
          '<div class="flex flex-wrap items-center gap-1.5">' +
            badgeHtml +
            '<input type="text" value="' + escapeHtml(item.extractedName) + '" onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'extractedName\',this.value)" title="Extracted ingredient name" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 w-32" />' +
            '<select onchange="handleAiDraftIngMappingChange(' + sIdx + ',' + iIdx + ',this.value)" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 flex-1 min-w-[165px]">' +
              ingOptions +
            '</select>' +
            '<input type="number" min="0" step="0.01" value="' + item.qty + '" onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'qty\',parseFloat(this.value)||0)" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 w-18 text-right" />' +
            '<select onchange="updateAiDraftItemField(' + sIdx + ',' + iIdx + ',\'unit\',this.value)" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 w-18">' +
              unitOptions +
            '</select>' +
            '<button type="button" onclick="removeAiDraftItem(' + sIdx + ',' + iIdx + ')" title="Remove ingredient" class="w-6 h-6 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-700 font-bold flex items-center justify-center">×</button>' +
          '</div>' +
          newItemRow +
        '</div>'
      );
    }).join('');

    return (
      '<tr class="align-top hover:bg-slate-50/60">' +
        '<td class="px-3 py-3 text-center font-extrabold text-indigo-700">' + (sIdx + 1) + '</td>' +
        '<td class="px-3 py-3 space-y-2">' +
          itemsHtml +
          '<button type="button" onclick="addAiDraftItem(' + sIdx + ')" class="px-2.5 py-1 rounded-lg border border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-[11px] font-bold">+ Add Ingredient</button>' +
        '</td>' +
        '<td class="px-3 py-3">' +
          '<textarea rows="3" oninput="aiImportDraft.steps[' + sIdx + '].process = this.value" placeholder="Hindi &amp; English cooking steps in the same cell (or - if none)" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-400">' + escapeHtml(step.process || '-') + '</textarea>' +
        '</td>' +
        '<td class="px-3 py-3 text-center">' +
          '<button type="button" onclick="removeAiDraftStep(' + sIdx + ')" title="Delete step" class="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-700">🗑️</button>' +
        '</td>' +
      '</tr>'
    );
  }).join('');
}

function handleAiDraftIngMappingChange(sIdx, iIdx, selectedVal) {
  if (!aiImportDraft || !aiImportDraft.steps[sIdx] || !aiImportDraft.steps[sIdx].items[iIdx]) return;
  const item = aiImportDraft.steps[sIdx].items[iIdx];
  if (selectedVal === '__NEW__') {
    item.matchedIngId = null;
    item.matchType = 'new';
    item.matchNote = 'Marked to add as new';
    if (!item.newIngName) item.newIngName = item.extractedName;
    if (!item.newIngUnit) item.newIngUnit = item.unit;
  } else {
    const ing = getIngredientById(selectedVal);
    if (ing) {
      item.matchedIngId = ing.id;
      item.matchType = (normalizeAiText(ing.name) === normalizeAiText(item.extractedName)) ? 'exact' : 'variant';
      item.matchNote = item.matchType === 'exact' ? 'Exact match' : ('Mapped to ' + ing.name);
    }
  }
  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function updateAiDraftItemField(sIdx, iIdx, field, val) {
  if (!aiImportDraft || !aiImportDraft.steps[sIdx] || !aiImportDraft.steps[sIdx].items[iIdx]) return;
  aiImportDraft.steps[sIdx].items[iIdx][field] = val;
  if (field === 'unit' && aiImportDraft.steps[sIdx].items[iIdx].matchType === 'new') {
    aiImportDraft.steps[sIdx].items[iIdx].newIngUnit = val;
  }
  updateAiMatchSummaryCards();
}

function addAiDraftStep() {
  if (!aiImportDraft) return;
  const defRate = (state.aiImportConfig && Number(state.aiImportConfig.defaultNewIngRate) >= 0) ? Number(state.aiImportConfig.defaultNewIngRate) : 11;
  aiImportDraft.steps.push({
    process: '-',
    items: [{
      extractedName: '',
      qty: 0,
      unit: 'g',
      matchType: 'new',
      matchedIngId: null,
      matchNote: 'Manual entry',
      newIngName: '',
      newIngUnit: 'g',
      newIngPrice: defRate
    }]
  });
  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function removeAiDraftStep(sIdx) {
  if (!aiImportDraft) return;
  if (aiImportDraft.steps.length <= 1) {
    showToast('A recipe must have at least 1 step.', 'error');
    return;
  }
  aiImportDraft.steps.splice(sIdx, 1);
  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function addAiDraftItem(sIdx) {
  if (!aiImportDraft || !aiImportDraft.steps[sIdx]) return;
  const defRate = (state.aiImportConfig && Number(state.aiImportConfig.defaultNewIngRate) >= 0) ? Number(state.aiImportConfig.defaultNewIngRate) : 11;
  aiImportDraft.steps[sIdx].items.push({
    extractedName: '',
    qty: 0,
    unit: 'g',
    matchType: 'new',
    matchedIngId: null,
    matchNote: 'Manual entry',
    newIngName: '',
    newIngUnit: 'g',
    newIngPrice: defRate
  });
  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function removeAiDraftItem(sIdx, iIdx) {
  if (!aiImportDraft || !aiImportDraft.steps[sIdx]) return;
  aiImportDraft.steps[sIdx].items.splice(iIdx, 1);
  renderAiDraftTableRows();
  updateAiMatchSummaryCards();
}

function updateAiMatchSummaryCards() {
  if (!aiImportDraft) return;
  const exactSet = new Map();
  const variantSet = new Map();
  const newSet = new Map();

  aiImportDraft.steps.forEach(st => {
    (st.items || []).forEach(it => {
      const ing = it.matchedIngId ? getIngredientById(it.matchedIngId) : null;
      if (ing && it.matchType === 'exact') {
        exactSet.set(ing.id, ing.name);
      } else if (ing && it.matchType === 'variant') {
        const key = normalizeAiText(it.extractedName) + '->' + ing.id;
        variantSet.set(key, { extracted: it.extractedName, matched: ing.name, note: it.matchNote });
      } else {
        const newName = String(it.newIngName || it.extractedName || '').trim();
        if (newName) {
          const key = normalizeAiText(newName);
          if (!newSet.has(key)) {
            newSet.set(key, { name: newName, unit: it.newIngUnit || it.unit, price: Number(it.newIngPrice) || 0 });
          }
        }
      }
    });
  });

  const exCnt = document.getElementById('aiMatchExactCount');
  const vaCnt = document.getElementById('aiMatchVariantCount');
  const nwCnt = document.getElementById('aiMatchNewCount');
  const exList = document.getElementById('aiMatchExactList');
  const vaList = document.getElementById('aiMatchVariantList');
  const nwList = document.getElementById('aiMatchNewList');

  if (exCnt) exCnt.textContent = String(exactSet.size);
  if (vaCnt) vaCnt.textContent = String(variantSet.size);
  if (nwCnt) nwCnt.textContent = String(newSet.size);

  if (exList) {
    exList.innerHTML = exactSet.size === 0
      ? '<div class="text-emerald-700/70 italic">None</div>'
      : Array.from(exactSet.values()).map(n => '<div>• ' + escapeHtml(n) + '</div>').join('');
  }
  if (vaList) {
    vaList.innerHTML = variantSet.size === 0
      ? '<div class="text-amber-700/70 italic">None</div>'
      : Array.from(variantSet.values()).map(v => '<div>• <b>' + escapeHtml(v.extracted) + '</b> → ' + escapeHtml(v.matched) + '</div>').join('');
  }
  if (nwList) {
    nwList.innerHTML = newSet.size === 0
      ? '<div class="text-rose-700/70 italic">All ingredients matched!</div>'
      : Array.from(newSet.values()).map(n => '<div>• <b>' + escapeHtml(n.name) + '</b> (₹' + n.price + '/' + escapeHtml(n.unit) + ')</div>').join('');
  }

  const btnTxt = document.getElementById('aiConfirmSaveRecipeBtnText');
  const hintEl = document.getElementById('aiSaveFooterHint');
  if (btnTxt) {
    btnTxt.textContent = newSet.size > 0
      ? ('Confirm & Save Recipe (+' + newSet.size + ' New Ingredient' + (newSet.size > 1 ? 's' : '') + ')')
      : 'Confirm & Save Recipe';
  }
  if (hintEl) {
    hintEl.textContent = newSet.size > 0
      ? (newSet.size + ' unmatched ingredient(s) will be added to Ingredients at their placeholder rate so you can update actual rates later.')
      : 'All ingredients matched to your live Ingredients list. Ready to save!';
  }
}

// ---- FINAL CONFIRM & SAVE TO STATE + SUPABASE ----
function confirmAndSaveAiImportedRecipe() {
  if (!aiImportDraft) return;
  const recName = String(aiImportDraft.name || '').trim();
  if (!recName) {
    showToast('Please enter a Recipe Name before saving.', 'error');
    return;
  }
  const stdYield = Number(aiImportDraft.stdYield) > 0 ? Number(aiImportDraft.stdYield) : 30;
  const yieldUnit = aiImportDraft.yieldUnit === 'pcs' ? 'pcs' : 'L';
  const servingUnit = yieldUnit === 'pcs' ? 'pcs' : 'ml';
  const servingQty = Number(aiImportDraft.servingQty) > 0 ? Number(aiImportDraft.servingQty) : (yieldUnit === 'pcs' ? 2 : 150);

  // 1. Auto-add unique unmatched new ingredients to state.ingredients
  const createdByNormName = new Map();
  let newIngAddedCount = 0;
  const baseTs = Date.now();

  const finalSteps = [];
  aiImportDraft.steps.forEach(st => {
    const procText = String(st.process || '').trim() || '-';
    const stepItems = [];
    (st.items || []).forEach(it => {
      let ingId = it.matchedIngId && getIngredientById(it.matchedIngId) ? it.matchedIngId : null;
      if (!ingId) {
        const newName = String(it.newIngName || it.extractedName || '').trim();
        if (!newName) return; // skip empty manual rows
        const normKey = normalizeAiText(newName);
        if (createdByNormName.has(normKey)) {
          ingId = createdByNormName.get(normKey);
        } else {
          // Double-check if an identical ingredient already exists
          const existing = (state.ingredients || []).find(x => normalizeAiText(x.name) === normKey);
          if (existing) {
            ingId = existing.id;
          } else {
            const newId = 'ing_' + baseTs + '_' + (++newIngAddedCount) + '_' + Math.random().toString(36).slice(2, 6);
            const newIngObj = {
              id: newId,
              name: newName,
              unit: normalizeAiUnit(it.newIngUnit || it.unit),
              price: Number(it.newIngPrice) >= 0 ? Number(it.newIngPrice) : 11
            };
            state.ingredients.push(newIngObj);
            ingId = newId;
          }
          createdByNormName.set(normKey, ingId);
        }
      }
      stepItems.push({
        ingId: ingId,
        stdQty: Number(it.qty) >= 0 ? Number(it.qty) : 0,
        unit: normalizeAiUnit(it.unit)
      });
    });

    if (stepItems.length > 0 || (procText && procText !== '-')) {
      finalSteps.push({
        process: procText,
        items: stepItems
      });
    }
  });

  if (finalSteps.length === 0) {
    showToast('Please keep at least one ingredient or cooking step before saving.', 'error');
    return;
  }

  // 2. Create new recipe object matching exact app schema
  const newRecipeId = 'rec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const newRecipe = {
    id: newRecipeId,
    name: recName,
    stdYield: stdYield,
    targetYield: stdYield,
    yieldUnit: yieldUnit,
    servingQty: servingQty,
    servingUnit: servingUnit,
    steps: finalSteps
  };

  state.recipes.push(newRecipe);
  state.selectedRecipeId = newRecipeId;
  saveState();
  closeAiRecipeImportModal();
  renderRecipesTab();
  if (typeof renderIngredientsTab === 'function') renderIngredientsTab();

  const msg = newIngAddedCount > 0
    ? ('Recipe "' + recName + '" saved! Added ' + newIngAddedCount + ' new ingredient(s) at placeholder rate.')
    : ('Recipe "' + recName + '" saved successfully!');
  showToast(msg, 'success');
}
