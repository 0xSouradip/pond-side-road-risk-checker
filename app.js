(() => {
  "use strict";

  const STORAGE_KEY = "pond_side_road_reports_v1";
  const LANG_KEY = "pond_side_road_lang_v1";
  const TRANSLATIONS = window.APP_TRANSLATIONS || {};

  const ROUTES = {
    home: "page-home",
    check: "page-check",
    result: "page-result",
    saved: "page-saved",
    map: "page-map",
    "how-it-works": "page-how-it-works",
    about: "page-about"
  };

  const RISK_COLORS = {
    Low: "#2E7D32",
    Medium: "#B7791F",
    High: "#B3261E"
  };

  const DEFAULT_MAP_CENTER = [22.5726, 88.3639];
  const DEFAULT_MAP_ZOOM = 6;

  const FIELD_ORDER = ["distance", "slope", "cracks", "washout", "protection", "rain", "vehicles"];

  const state = {
    lang: "en",
    currentReport: null,
    viewingSavedId: null,
    pendingDeleteId: null,
    compressedPhotoDataUrl: null,
    photoApproxKb: null,
    letterOpen: false,
    letterEdited: false,
    compareOpen: false,
    compareSpotKey: null,
    compareBeforeId: null,
    compareAfterId: null,
    selectedCoords: null,
    pickerMap: null,
    pickerMarker: null,
    spotsMap: null,
    spotsLayer: null,
    tmModel: null,
    tmModelMissing: false,
    aiPhotoOutcome: null
  };

  // DOM references
  const navToggle = document.getElementById("nav-toggle");
  const mainNav = document.getElementById("main-nav");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const langButtons = Array.from(document.querySelectorAll(".lang-btn"));
  const pages = Array.from(document.querySelectorAll(".page"));

  const form = document.getElementById("road-check-form");
  const locationInput = document.getElementById("location-name");
  const dateInput = document.getElementById("check-date");
  const photoInput = document.getElementById("road-photo");
  const photoPreviewWrap = document.getElementById("photo-preview-wrap");
  const photoPreviewImg = document.getElementById("photo-preview-img");
  const photoInfoText = document.getElementById("photo-info-text");
  const btnRemovePhoto = document.getElementById("btn-remove-photo");
  const aiPhotoCheck = document.getElementById("ai-photo-check");
  const aiPhotoResult = document.getElementById("ai-photo-result");
  const aiModelUploadWrap = document.getElementById("ai-model-upload-wrap");
  const tmModelFilesInput = document.getElementById("tm-model-files");
  const resultAiNote = document.getElementById("result-ai-note");
  const resultAiText = document.getElementById("result-ai-text");
  const btnUseGps = document.getElementById("btn-use-gps");
  const btnClearCoords = document.getElementById("btn-clear-coords");
  const coordsStatus = document.getElementById("coords-status");
  const pickerMapEl = document.getElementById("picker-map");
  const spotsMapEl = document.getElementById("spots-map");
  const mapStatusNote = document.getElementById("map-status-note");
  const formError = document.getElementById("form-error");

  const resultMeta = document.getElementById("result-meta");
  const resultRiskBadge = document.getElementById("result-risk-badge");
  const resultScore = document.getElementById("result-score");
  const resultLevelText = document.getElementById("result-level-text");
  const resultPhotoWrap = document.getElementById("result-photo-wrap");
  const resultPhotoImg = document.getElementById("result-photo-img");
  const resultReasons = document.getElementById("result-reasons");
  const resultAction = document.getElementById("result-action");
  const saveStatusMsg = document.getElementById("save-status-msg");
  const btnSaveReport = document.getElementById("btn-save-report");
  const btnPrintReport = document.getElementById("btn-print-report");
  const btnCreateLetter = document.getElementById("btn-create-letter");
  const btnNewCheck = document.getElementById("btn-new-check");
  const btnBackSaved = document.getElementById("btn-back-saved");

  const letterSection = document.getElementById("complaint-letter-section");
  const letterTextarea = document.getElementById("complaint-letter-text");
  const letterPrintView = document.getElementById("complaint-letter-print");
  const letterCopyMsg = document.getElementById("letter-copy-msg");
  const btnCopyLetter = document.getElementById("btn-copy-letter");
  const btnPrintLetter = document.getElementById("btn-print-letter");
  const btnCloseLetter = document.getElementById("btn-close-letter");

  const savedReportsList = document.getElementById("saved-reports-list");
  const deleteConfirmBanner = document.getElementById("delete-confirm-banner");
  const deleteConfirmText = document.getElementById("delete-confirm-text");
  const btnConfirmDelete = document.getElementById("btn-confirm-delete");
  const btnCancelDelete = document.getElementById("btn-cancel-delete");

  const comparisonSection = document.getElementById("comparison-section");
  const btnCloseCompare = document.getElementById("btn-close-compare");
  const compareSpotSelect = document.getElementById("compare-spot-select");
  const compareBeforeSelect = document.getElementById("compare-before-select");
  const compareAfterSelect = document.getElementById("compare-after-select");
  const compareSummaryBox = document.getElementById("compare-summary-box");
  const compareSideBySide = document.getElementById("compare-side-by-side");
  const compareAnswersWrap = document.getElementById("compare-answers-wrap");

  function t() {
    return TRANSLATIONS[state.lang] || TRANSLATIONS.en;
  }

  function getByPath(obj, path) {
    return path.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function formatStr(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getSavedLanguage() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return TRANSLATIONS[saved] ? saved : "en";
    } catch {
      return "en";
    }
  }

  function setLanguage(lang) {
    if (!TRANSLATIONS[lang]) return;
    state.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage error for preference
    }

    const dict = t();
    document.documentElement.lang = dict.langCode;
    document.title = dict.brand;

    langButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = getByPath(dict, el.dataset.i18n);
      if (typeof val === "string") {
        el.textContent = val;
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const val = getByPath(dict, el.dataset.i18nPlaceholder);
      if (typeof val === "string") {
        el.placeholder = val;
      }
    });

    if (state.photoApproxKb !== null) {
      photoInfoText.textContent = formatStr(dict.check.photoCompressedInfo, { kb: state.photoApproxKb });
    }

    if (state.currentReport) {
      renderResult(state.currentReport, Boolean(state.viewingSavedId), true);
    }

    if (document.getElementById("page-saved").classList.contains("active")) {
      renderSavedReports();
    } else if (state.compareOpen) {
      renderComparisonSection();
    }

    updateCoordsDisplay();

    if (document.getElementById("page-map").classList.contains("active")) {
      renderSpotsMap();
    }

    renderAiPhotoBox();
  }

  function updateCoordsDisplay() {
    const dict = t();
    if (state.selectedCoords) {
      const latStr = state.selectedCoords.lat.toFixed(5);
      const lngStr = state.selectedCoords.lng.toFixed(5);
      coordsStatus.textContent = formatStr(dict.check.coordsSet, { lat: latStr, lng: lngStr });
      btnClearCoords.hidden = false;
    } else {
      coordsStatus.textContent = dict.check.coordsNone;
      btnClearCoords.hidden = true;
    }
  }

  function setPickerCoords(lat, lng, panMap = true) {
    state.selectedCoords = { lat: Number(lat), lng: Number(lng) };
    updateCoordsDisplay();
    if (window.L && state.pickerMap) {
      if (state.pickerMarker) {
        state.pickerMarker.setLatLng([lat, lng]);
      } else {
        state.pickerMarker = window.L.circleMarker([lat, lng], {
          radius: 8,
          fillColor: "#1F3A5F",
          color: "#FFFFFF",
          weight: 2,
          fillOpacity: 0.95
        }).addTo(state.pickerMap);
      }
      if (panMap) {
        state.pickerMap.setView([lat, lng], Math.max(state.pickerMap.getZoom(), 14));
      }
    }
  }

  function clearPickerCoords() {
    state.selectedCoords = null;
    updateCoordsDisplay();
    if (window.L && state.pickerMap && state.pickerMarker) {
      state.pickerMap.removeLayer(state.pickerMarker);
      state.pickerMarker = null;
    }
  }

  function ensurePickerMap() {
    if (!window.L || !pickerMapEl) return;
    if (!state.pickerMap) {
      state.pickerMap = window.L.map(pickerMapEl).setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(state.pickerMap);
      state.pickerMap.on("click", (e) => {
        setPickerCoords(e.latlng.lat, e.latlng.lng, false);
      });
    }
    setTimeout(() => {
      if (state.pickerMap) state.pickerMap.invalidateSize();
    }, 50);
  }

  function renderSpotsMap() {
    const dict = t();
    if (!spotsMapEl) return;

    const groups = groupReportsBySpot(getSavedReports());
    const mappedSpots = [];

    groups.forEach((g) => {
      const latest = g.inspections[0];
      if (!latest) return;
      // Use latest inspection's coordinates, or fallback to latest coordinates recorded for this spot
      const withCoords = g.inspections.find(
        (r) => typeof r.lat === "number" && typeof r.lng === "number"
      );
      if (withCoords) {
        mappedSpots.push({
          report: latest,
          lat: withCoords.lat,
          lng: withCoords.lng
        });
      }
    });

    if (mappedSpots.length === 0) {
      mapStatusNote.textContent = dict.map.emptyNote;
    } else {
      mapStatusNote.textContent = formatStr(dict.map.countNote, { count: mappedSpots.length });
    }

    if (!window.L) {
      mapStatusNote.textContent = dict.map.unavailableNote;
      return;
    }

    if (!state.spotsMap) {
      state.spotsMap = window.L.map(spotsMapEl).setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(state.spotsMap);
      state.spotsLayer = window.L.layerGroup().addTo(state.spotsMap);
    }

    state.spotsLayer.clearLayers();
    const bounds = [];

    mappedSpots.forEach(({ report, lat, lng }) => {
      const color = RISK_COLORS[report.riskLevel] || RISK_COLORS.Low;
      const riskName = dict.result.riskNames[report.riskLevel] || report.riskLevel;
      const labelText = `${report.locationName} (${riskName} ${report.score}/18)`;

      const marker = window.L.circleMarker([lat, lng], {
        radius: 9,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2,
        fillOpacity: 0.95
      });

      marker.bindTooltip(labelText, {
        permanent: true,
        direction: "top",
        offset: [0, -8],
        className: "map-spot-label"
      });

      marker.on("click", () => {
        renderResult(report, true);
        showPage("result");
      });

      marker.addTo(state.spotsLayer);
      bounds.push([lat, lng]);
    });

    setTimeout(() => {
      if (!state.spotsMap) return;
      state.spotsMap.invalidateSize();
      if (bounds.length === 1) {
        state.spotsMap.setView(bounds[0], 14);
      } else if (bounds.length > 1) {
        state.spotsMap.fitBounds(bounds, { padding: [36, 36] });
      }
    }, 50);
  }

  function showPage(routeKey) {
    const targetKey = ROUTES[routeKey] ? routeKey : "home";
    const targetId = ROUTES[targetKey];

    pages.forEach((section) => {
      const isTarget = section.id === targetId;
      section.hidden = !isTarget;
      section.classList.toggle("active", isTarget);
    });

    const activeNavKey = targetKey === "result" ? (state.viewingSavedId ? "saved" : "check") : targetKey;
    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.nav === activeNavKey);
    });

    if (mainNav.classList.contains("open")) {
      mainNav.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    }

    if (targetKey === "saved") {
      renderSavedReports();
    } else if (targetKey === "check") {
      ensurePickerMap();
    } else if (targetKey === "map") {
      renderSpotsMap();
    }

    if (window.location.hash !== `#${targetKey}`) {
      history.replaceState(null, "", `#${targetKey}`);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function getSavedReports() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistReports(reports) {
    const dict = t();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
      return { ok: true };
    } catch (err) {
      const isQuota =
        err &&
        (err.name === "QuotaExceededError" ||
          err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
          err.code === 22);
      return {
        ok: false,
        message: isQuota ? dict.result.storageFullMsg : dict.result.storageFailMsg
      };
    }
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(t().check.errPhoto));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error(t().check.errPhoto));
        img.onload = () => {
          const maxDim = 900;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error(t().check.errPhoto));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
          resolve(dataUrl);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function formatAiOutcomeText(outcome) {
    const dict = t();
    if (!outcome) return "";
    if (outcome.type === "checking") return dict.check.aiChecking;
    if (outcome.type === "missing") return dict.check.aiMissingModel;
    if (outcome.type === "bad_files") return dict.check.aiLoadFilesBad;
    if (outcome.type === "error") return dict.check.aiLoadError;
    if (outcome.type === "crack") return formatStr(dict.check.aiPossibleCrack, { pct: outcome.pct });
    if (outcome.type === "no_crack") return formatStr(dict.check.aiNoCrack, { pct: outcome.pct });
    if (outcome.type === "not_sure") return formatStr(dict.check.aiNotSure, { pct: outcome.pct });
    return "";
  }

  function renderAiPhotoBox() {
    if (!aiPhotoCheck || !aiPhotoResult) return;
    if (!state.aiPhotoOutcome) {
      aiPhotoCheck.hidden = true;
      aiPhotoResult.textContent = "";
      if (aiModelUploadWrap) aiModelUploadWrap.hidden = true;
      return;
    }
    aiPhotoResult.textContent = formatAiOutcomeText(state.aiPhotoOutcome);
    if (aiModelUploadWrap) {
      aiModelUploadWrap.hidden = !["missing", "bad_files"].includes(state.aiPhotoOutcome.type);
    }
    aiPhotoCheck.hidden = false;
  }

  function classifyPredictions(predictions) {
    if (!Array.isArray(predictions) || predictions.length === 0) {
      return { type: "error" };
    }
    const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
    const top = sorted[0];
    const pct = Math.round((top.probability || 0) * 100);
    if ((top.probability || 0) < 0.7) {
      return { type: "not_sure", pct };
    }
    const name = String(top.className || "").trim().toLowerCase();
    if (/no[\s_-]*crack/.test(name)) {
      return { type: "no_crack", pct };
    }
    if (/crack/.test(name)) {
      return { type: "crack", pct };
    }
    return { type: "not_sure", pct };
  }

  async function loadTeachableModel() {
    if (state.tmModel) return { model: state.tmModel };
    if (state.tmModelMissing) return { missing: true };
    if (!window.tmImage || typeof window.tmImage.load !== "function") {
      return { error: true };
    }

    const candidates = [
      "./model/",
      "./tm-my-image-model/",
      "./"
    ];

    for (const base of candidates) {
      const modelUrl = `${base}model.json`;
      const metaUrl = `${base}metadata.json`;
      try {
        if (typeof fetch === "function") {
          const res = await fetch(modelUrl, { method: "GET" });
          if (!res.ok) continue;
        }
        const model = await window.tmImage.load(modelUrl, metaUrl);
        state.tmModel = model;
        return { model };
      } catch {
        // Try next candidate path
      }
    }

    state.tmModelMissing = true;
    return { missing: true };
  }

  async function runPhotoAiCheck(imgEl) {
    state.aiPhotoOutcome = { type: "checking" };
    renderAiPhotoBox();

    const loaded = await loadTeachableModel();
    if (loaded.missing) {
      state.aiPhotoOutcome = { type: "missing" };
      renderAiPhotoBox();
      return;
    }
    if (!loaded.model) {
      state.aiPhotoOutcome = { type: "error" };
      renderAiPhotoBox();
      return;
    }

    try {
      const predictions = await loaded.model.predict(imgEl);
      state.aiPhotoOutcome = classifyPredictions(predictions);
    } catch {
      state.aiPhotoOutcome = { type: "error" };
    }
    renderAiPhotoBox();
  }

  function clearPhotoSelection() {
    state.compressedPhotoDataUrl = null;
    state.photoApproxKb = null;
    state.aiPhotoOutcome = null;
    photoInput.value = "";
    photoPreviewImg.removeAttribute("src");
    photoPreviewWrap.hidden = true;
    photoInfoText.textContent = "";
    renderAiPhotoBox();
  }

  function getSelectedOption(name) {
    return form.querySelector(`input[name="${name}"]:checked`);
  }

  function buildLocalizedReasons(report) {
    const dict = t();
    if (!report.answers) {
      return report.reasons || [];
    }

    const reasons = [];
    for (const field of FIELD_ORDER) {
      const val = String(report.answers[field]);
      const pts = Number(val);
      if (pts > 0) {
        const promptText = dict.result.prompts[field] || field;
        const optText = (dict.result.options[field] && dict.result.options[field][val]) || val;
        const unit = pts === 1 ? dict.result.pointSingular : dict.result.pointPlural;
        reasons.push(`${promptText}: ${optText} (+${pts} ${unit})`);
      }
    }

    if (String(report.answers.cracks) === "4" && report.score <= 10) {
      reasons.push(dict.result.wideCracksOverrideReason);
    }

    if (reasons.length === 0) {
      reasons.push(dict.result.noPointsReason);
    }
    return reasons;
  }

  function buildComplaintLetterText(report) {
    const dict = t();
    const reasons = buildLocalizedReasons(report);
    const problemsList = reasons.map((r) => `- ${r}`).join("\n");
    const riskName = dict.result.riskNames[report.riskLevel] || report.riskLevel;

    return formatStr(dict.letter.template, {
      recipient: dict.letter.recipientBlank,
      sender: dict.letter.senderBlank,
      date: report.checkDate,
      location: report.locationName,
      riskLevel: riskName,
      score: report.score,
      problems: problemsList
    });
  }

  function calculateAssessment() {
    const dict = t();
    const locationName = locationInput.value.trim();
    const checkDate = dateInput.value;

    if (!locationName) {
      return { error: dict.check.errLocation };
    }
    if (!checkDate) {
      return { error: dict.check.errDate };
    }

    let score = 0;
    const answers = {};

    for (const field of FIELD_ORDER) {
      const selected = getSelectedOption(field);
      if (!selected) {
        const promptText = dict.result.prompts[field] || field;
        return { error: formatStr(dict.check.errAnswer, { prompt: promptText }) };
      }
      const pts = Number(selected.value);
      answers[field] = String(selected.value);
      score += pts;
    }

    const wideCracksOverride = answers.cracks === "4";
    let riskLevel = "Low";
    if (wideCracksOverride) {
      riskLevel = "High";
    } else if (score >= 11) {
      riskLevel = "High";
    } else if (score >= 6) {
      riskLevel = "Medium";
    }

    const report = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      locationName,
      checkDate,
      score,
      riskLevel,
      answers,
      reasons: [],
      suggestedAction: dict.result.actions[riskLevel],
      photoDataUrl: state.compressedPhotoDataUrl || null,
      aiPhotoOutcome:
        state.aiPhotoOutcome &&
        ["crack", "no_crack", "not_sure"].includes(state.aiPhotoOutcome.type)
          ? state.aiPhotoOutcome
          : null,
      lat: state.selectedCoords ? state.selectedCoords.lat : null,
      lng: state.selectedCoords ? state.selectedCoords.lng : null,
      createdAt: new Date().toISOString()
    };
    report.reasons = buildLocalizedReasons(report);

    return { report };
  }

  function renderResult(report, isSavedView, keepLetterState = false) {
    const dict = t();
    state.currentReport = report;
    state.viewingSavedId = isSavedView ? report.id : null;

    resultMeta.textContent =
      typeof report.lat === "number" && typeof report.lng === "number"
        ? `${report.locationName} • ${report.checkDate} • ${report.lat.toFixed(5)}, ${report.lng.toFixed(5)}`
        : `${report.locationName} • ${report.checkDate}`;
    resultScore.textContent = `${report.score} / 18`;

    const levelLower = report.riskLevel.toLowerCase();
    resultRiskBadge.textContent = dict.result.riskBadges[report.riskLevel] || `${report.riskLevel.toUpperCase()} RISK`;
    resultRiskBadge.className = `risk-badge risk-${levelLower}`;

    resultLevelText.textContent = dict.result.riskNames[report.riskLevel] || report.riskLevel;
    resultLevelText.className = `score-value text-${levelLower}`;

    if (report.photoDataUrl) {
      resultPhotoImg.src = report.photoDataUrl;
      resultPhotoWrap.hidden = false;
      if (report.aiPhotoOutcome) {
        resultAiText.textContent = formatAiOutcomeText(report.aiPhotoOutcome);
        resultAiNote.hidden = false;
      } else {
        resultAiText.textContent = "";
        resultAiNote.hidden = true;
      }
    } else {
      resultPhotoImg.removeAttribute("src");
      resultPhotoWrap.hidden = true;
      resultAiText.textContent = "";
      resultAiNote.hidden = true;
    }

    const localizedReasons = buildLocalizedReasons(report);
    resultReasons.innerHTML = "";
    localizedReasons.forEach((reason) => {
      const li = document.createElement("li");
      li.textContent = reason;
      resultReasons.appendChild(li);
    });

    resultAction.textContent = dict.result.actions[report.riskLevel] || report.suggestedAction;

    if (!keepLetterState) {
      saveStatusMsg.hidden = true;
      saveStatusMsg.textContent = "";
      saveStatusMsg.className = "alert-box";
      state.letterOpen = false;
      state.letterEdited = false;
      letterSection.hidden = true;
      letterCopyMsg.hidden = true;
      letterTextarea.value = "";
      letterPrintView.textContent = "";
    } else if (state.letterOpen && !state.letterEdited) {
      const draft = buildComplaintLetterText(report);
      letterTextarea.value = draft;
      letterPrintView.textContent = draft;
    }

    if (isSavedView) {
      btnSaveReport.hidden = true;
      btnBackSaved.hidden = false;
    } else {
      btnSaveReport.hidden = false;
      const alreadySaved = getSavedReports().some((r) => r.id === report.id);
      btnSaveReport.disabled = alreadySaved;
      btnSaveReport.textContent = alreadySaved ? dict.result.savedBtn : dict.result.saveBtn;
      btnBackSaved.hidden = true;
    }
  }

  function groupReportsBySpot(reports) {
    const map = new Map();
    reports.forEach((rep) => {
      const display = (rep.locationName || "").trim() || "Unnamed Spot";
      const key = display.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { key, name: display, inspections: [] });
      }
      map.get(key).inspections.push(rep);
    });

    const groups = Array.from(map.values());
    groups.forEach((g) => {
      g.inspections.sort((a, b) => {
        const dateCmp = String(b.checkDate || "").localeCompare(String(a.checkDate || ""));
        if (dateCmp !== 0) return dateCmp;
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      });
    });
    return groups;
  }

  function formatInspectionOptionLabel(rep, dict) {
    const riskName = dict.result.riskNames[rep.riskLevel] || rep.riskLevel;
    return `${rep.checkDate} — ${rep.score}/18 (${riskName})`;
  }

  function renderComparisonSection() {
    const dict = t();
    const groups = groupReportsBySpot(getSavedReports()).filter((g) => g.inspections.length >= 2);

    if (!state.compareOpen || groups.length === 0) {
      comparisonSection.hidden = true;
      state.compareOpen = false;
      return;
    }

    comparisonSection.hidden = false;

    if (!state.compareSpotKey || !groups.some((g) => g.key === state.compareSpotKey)) {
      state.compareSpotKey = groups[0].key;
    }

    compareSpotSelect.innerHTML = "";
    groups.forEach((g) => {
      const opt = document.createElement("option");
      opt.value = g.key;
      opt.textContent = g.name;
      opt.selected = g.key === state.compareSpotKey;
      compareSpotSelect.appendChild(opt);
    });

    const activeGroup = groups.find((g) => g.key === state.compareSpotKey) || groups[0];
    // Sort chronological (oldest -> newest) for Before/After dropdowns
    const chrono = [...activeGroup.inspections].sort((a, b) => {
      const d = String(a.checkDate || "").localeCompare(String(b.checkDate || ""));
      if (d !== 0) return d;
      return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    });

    if (!state.compareBeforeId || !chrono.some((r) => r.id === state.compareBeforeId)) {
      state.compareBeforeId = chrono[0].id;
    }
    if (!state.compareAfterId || !chrono.some((r) => r.id === state.compareAfterId)) {
      state.compareAfterId = chrono[chrono.length - 1].id;
    }

    compareBeforeSelect.innerHTML = "";
    compareAfterSelect.innerHTML = "";
    chrono.forEach((rep) => {
      const label = formatInspectionOptionLabel(rep, dict);
      const optB = document.createElement("option");
      optB.value = rep.id;
      optB.textContent = label;
      optB.selected = rep.id === state.compareBeforeId;
      compareBeforeSelect.appendChild(optB);

      const optA = document.createElement("option");
      optA.value = rep.id;
      optA.textContent = label;
      optA.selected = rep.id === state.compareAfterId;
      compareAfterSelect.appendChild(optA);
    });

    const beforeRep = chrono.find((r) => r.id === state.compareBeforeId) || chrono[0];
    const afterRep = chrono.find((r) => r.id === state.compareAfterId) || chrono[chrono.length - 1];

    // Summary box
    const scoreDiff = afterRep.score - beforeRep.score;
    let scoreLine = "";
    let scoreClass = "";
    if (scoreDiff > 0) {
      scoreLine = formatStr(dict.saved.scoreWorse, { diff: scoreDiff, before: beforeRep.score, after: afterRep.score });
      scoreClass = "text-high";
    } else if (scoreDiff < 0) {
      scoreLine = formatStr(dict.saved.scoreBetter, { diff: Math.abs(scoreDiff), before: beforeRep.score, after: afterRep.score });
      scoreClass = "text-low";
    } else {
      scoreLine = formatStr(dict.saved.scoreSame, { before: beforeRep.score, after: afterRep.score });
      scoreClass = "";
    }

    const beforeRiskText = dict.result.riskNames[beforeRep.riskLevel] || beforeRep.riskLevel;
    const afterRiskText = dict.result.riskNames[afterRep.riskLevel] || afterRep.riskLevel;
    const riskLine = formatStr(dict.saved.riskChanged, { before: beforeRiskText, after: afterRiskText });

    compareSummaryBox.innerHTML = "";
    const sumTitle = document.createElement("h3");
    sumTitle.textContent = dict.saved.summaryHeading;
    const sumScoreP = document.createElement("p");
    sumScoreP.className = scoreClass;
    sumScoreP.style.fontWeight = "bold";
    sumScoreP.textContent = scoreLine;
    const sumRiskP = document.createElement("p");
    sumRiskP.textContent = riskLine;
    compareSummaryBox.appendChild(sumTitle);
    compareSummaryBox.appendChild(sumScoreP);
    compareSummaryBox.appendChild(sumRiskP);

    // Side-by-side cards (photos, score, risk level)
    compareSideBySide.innerHTML = "";
    [
      { title: dict.saved.beforeLabel, rep: beforeRep },
      { title: dict.saved.afterLabel, rep: afterRep }
    ].forEach(({ title, rep }) => {
      const col = document.createElement("div");
      col.className = "compare-col-card";

      const h3 = document.createElement("h3");
      h3.textContent = title;

      const meta = document.createElement("p");
      meta.className = "muted-note";
      meta.textContent = `${dict.saved.dateLabel}: ${rep.checkDate} • ${dict.saved.scoreLabel}: ${rep.score}/18`;

      const pill = document.createElement("span");
      pill.className = `risk-pill risk-${rep.riskLevel.toLowerCase()}`;
      pill.textContent = dict.result.riskNames[rep.riskLevel] || rep.riskLevel;

      col.appendChild(h3);
      col.appendChild(meta);
      col.appendChild(pill);

      if (rep.photoDataUrl) {
        const img = document.createElement("img");
        img.className = "compare-photo";
        img.src = rep.photoDataUrl;
        img.alt = `${title} - ${rep.checkDate}`;
        col.appendChild(img);
      } else {
        const noImg = document.createElement("p");
        noImg.className = "muted-note";
        noImg.style.marginTop = "10px";
        noImg.textContent = dict.saved.noPhoto;
        col.appendChild(noImg);
      }

      compareSideBySide.appendChild(col);
    });

    // Answers comparison table
    compareAnswersWrap.innerHTML = "";
    if (!beforeRep.answers || !afterRep.answers) {
      const note = document.createElement("p");
      note.className = "muted-note";
      note.textContent = dict.saved.legacyNoAnswers;
      compareAnswersWrap.appendChild(note);
      return;
    }

    const table = document.createElement("table");
    table.className = "scoring-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    [dict.saved.colQuestion, dict.saved.colBefore, dict.saved.colAfter, dict.saved.colChange].forEach((h) => {
      const th = document.createElement("th");
      th.textContent = h;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    FIELD_ORDER.forEach((field) => {
      const bVal = String(beforeRep.answers[field]);
      const aVal = String(afterRep.answers[field]);
      const bPts = Number(bVal);
      const aPts = Number(aVal);

      const bLabel = (dict.result.options[field] && dict.result.options[field][bVal]) || bVal;
      const aLabel = (dict.result.options[field] && dict.result.options[field][aVal]) || aVal;

      const tr = document.createElement("tr");
      let statusText = dict.saved.statusSame;
      let badgeClass = "diff-same";
      if (aPts > bPts) {
        statusText = dict.saved.statusWorse;
        badgeClass = "diff-worse";
        tr.className = "row-worse";
      } else if (aPts < bPts) {
        statusText = dict.saved.statusBetter;
        badgeClass = "diff-better";
        tr.className = "row-better";
      }

      const tdQ = document.createElement("td");
      tdQ.textContent = dict.result.prompts[field] || field;

      const tdB = document.createElement("td");
      tdB.textContent = `${bLabel} (${bPts})`;

      const tdA = document.createElement("td");
      tdA.textContent = `${aLabel} (${aPts})`;

      const tdC = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `diff-badge ${badgeClass}`;
      badge.textContent = statusText;
      tdC.appendChild(badge);

      tr.appendChild(tdQ);
      tr.appendChild(tdB);
      tr.appendChild(tdA);
      tr.appendChild(tdC);
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    compareAnswersWrap.appendChild(table);
  }

  function renderSavedReports() {
    const dict = t();
    const reports = getSavedReports();
    deleteConfirmBanner.hidden = true;
    state.pendingDeleteId = null;

    savedReportsList.innerHTML = "";
    if (reports.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted-note";
      empty.textContent = dict.saved.emptyText;
      savedReportsList.appendChild(empty);
      state.compareOpen = false;
      renderComparisonSection();
      return;
    }

    const groups = groupReportsBySpot(reports);
    groups.forEach((group) => {
      const spotCard = document.createElement("section");
      spotCard.className = "spot-group";

      const header = document.createElement("div");
      header.className = "spot-group-header";

      const titleWrap = document.createElement("div");
      const spotTitle = document.createElement("h3");
      spotTitle.textContent = group.name;
      const countMeta = document.createElement("div");
      countMeta.className = "saved-item-meta";
      countMeta.textContent = formatStr(dict.saved.inspectionsCount, { count: group.inspections.length });
      titleWrap.appendChild(spotTitle);
      titleWrap.appendChild(countMeta);

      const spotActions = document.createElement("div");
      spotActions.className = "saved-item-actions";

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn btn-secondary btn-small";
      addBtn.textContent = dict.saved.addInspectionBtn;
      addBtn.addEventListener("click", () => {
        form.reset();
        locationInput.value = group.name;
        dateInput.value = getTodayISO();
        clearPhotoSelection();
        formError.hidden = true;
        showPage("check");
      });
      spotActions.appendChild(addBtn);

      if (group.inspections.length >= 2) {
        const cmpBtn = document.createElement("button");
        cmpBtn.type = "button";
        cmpBtn.className = "btn btn-primary btn-small";
        cmpBtn.textContent = dict.saved.compareSpotBtn;
        cmpBtn.addEventListener("click", () => {
          state.compareOpen = true;
          state.compareSpotKey = group.key;
          state.compareBeforeId = null;
          state.compareAfterId = null;
          renderComparisonSection();
          comparisonSection.scrollIntoView({ behavior: "auto", block: "nearest" });
        });
        spotActions.appendChild(cmpBtn);
      }

      header.appendChild(titleWrap);
      header.appendChild(spotActions);
      spotCard.appendChild(header);

      if (group.inspections.length < 2) {
        const hint = document.createElement("p");
        hint.className = "muted-note";
        hint.style.marginBottom = "10px";
        hint.textContent = dict.saved.needTwoNote;
        spotCard.appendChild(hint);
      }

      const listWrap = document.createElement("div");
      listWrap.className = "spot-inspections";

      group.inspections.forEach((report) => {
        const item = document.createElement("article");
        item.className = "saved-item";

        const info = document.createElement("div");
        info.className = "saved-item-info";

        const meta = document.createElement("div");
        meta.className = "saved-item-meta";
        meta.textContent = `${dict.saved.dateLabel}: ${report.checkDate} • ${dict.saved.scoreLabel}: ${report.score}/18`;
        info.appendChild(meta);

        const actions = document.createElement("div");
        actions.className = "saved-item-actions";

        const pill = document.createElement("span");
        pill.className = `risk-pill risk-${report.riskLevel.toLowerCase()}`;
        pill.textContent = dict.result.riskNames[report.riskLevel] || report.riskLevel;

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "btn btn-secondary btn-small";
        viewBtn.textContent = dict.saved.viewBtn;
        viewBtn.addEventListener("click", () => {
          renderResult(report, true);
          showPage("result");
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger btn-small";
        delBtn.textContent = dict.saved.deleteBtn;
        delBtn.addEventListener("click", () => {
          state.pendingDeleteId = report.id;
          deleteConfirmText.textContent = formatStr(dict.saved.deleteConfirmText, {
            location: report.locationName,
            date: report.checkDate
          });
          deleteConfirmBanner.hidden = false;
          deleteConfirmBanner.scrollIntoView({ behavior: "auto", block: "nearest" });
        });

        actions.appendChild(pill);
        actions.appendChild(viewBtn);
        actions.appendChild(delBtn);

        item.appendChild(info);
        item.appendChild(actions);
        listWrap.appendChild(item);
      });

      spotCard.appendChild(listWrap);
      savedReportsList.appendChild(spotCard);
    });

    renderComparisonSection();
  }

  // Event listeners
  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setLanguage(btn.dataset.lang);
    });
  });

  navToggle.addEventListener("click", () => {
    const expanded = mainNav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(expanded));
  });

  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      showPage(link.dataset.nav);
    });
  });

  document.querySelector(".brand").addEventListener("click", (e) => {
    e.preventDefault();
    showPage("home");
  });

  document.getElementById("btn-start-check").addEventListener("click", () => {
    showPage("check");
  });

  document.getElementById("btn-saved-new-check").addEventListener("click", () => {
    showPage("check");
  });

  photoInput.addEventListener("change", async () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) {
      clearPhotoSelection();
      return;
    }

    try {
      const compressed = await compressImageFile(file);
      state.compressedPhotoDataUrl = compressed;
      photoPreviewImg.src = compressed;
      state.photoApproxKb = Math.round((compressed.length * 3) / 4 / 1024);
      photoInfoText.textContent = formatStr(t().check.photoCompressedInfo, { kb: state.photoApproxKb });
      photoPreviewWrap.hidden = false;
      runPhotoAiCheck(photoPreviewImg);
    } catch (err) {
      clearPhotoSelection();
      formError.textContent = err.message || t().check.errPhoto;
      formError.hidden = false;
    }
  });

  btnRemovePhoto.addEventListener("click", clearPhotoSelection);

  if (tmModelFilesInput) {
    tmModelFilesInput.addEventListener("change", async () => {
      const files = Array.from(tmModelFilesInput.files || []);
      const modelFile = files.find((f) => f.name.toLowerCase() === "model.json");
      const metaFile = files.find((f) => f.name.toLowerCase() === "metadata.json");
      const weightsFile = files.find((f) => f.name.toLowerCase().endsWith(".bin"));

      if (!modelFile || !metaFile || !weightsFile) {
        state.aiPhotoOutcome = { type: "bad_files" };
        renderAiPhotoBox();
        return;
      }

      if (!window.tmImage || typeof window.tmImage.loadFromFiles !== "function") {
        state.aiPhotoOutcome = { type: "error" };
        renderAiPhotoBox();
        return;
      }

      try {
        state.aiPhotoOutcome = { type: "checking" };
        renderAiPhotoBox();
        state.tmModel = await window.tmImage.loadFromFiles(modelFile, weightsFile, metaFile);
        state.tmModelMissing = false;
        if (state.compressedPhotoDataUrl) {
          await runPhotoAiCheck(photoPreviewImg);
        }
      } catch {
        state.aiPhotoOutcome = { type: "error" };
        renderAiPhotoBox();
      }
    });
  }

  btnUseGps.addEventListener("click", () => {
    const dict = t();
    if (!navigator.geolocation) {
      coordsStatus.textContent = dict.check.gpsUnsupported;
      return;
    }
    coordsStatus.textContent = dict.check.gpsLocating;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickerCoords(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        coordsStatus.textContent = dict.check.gpsError;
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  btnClearCoords.addEventListener("click", clearPickerCoords);

  document.getElementById("btn-reset-form").addEventListener("click", () => {
    setTimeout(() => {
      dateInput.value = getTodayISO();
      clearPhotoSelection();
      clearPickerCoords();
      formError.hidden = true;
    }, 0);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    formError.hidden = true;

    const outcome = calculateAssessment();
    if (outcome.error) {
      formError.textContent = outcome.error;
      formError.hidden = false;
      formError.scrollIntoView({ behavior: "auto", block: "nearest" });
      return;
    }

    renderResult(outcome.report, false);
    showPage("result");
  });

  btnSaveReport.addEventListener("click", () => {
    if (!state.currentReport) return;
    const dict = t();

    const reports = getSavedReports();
    const alreadySaved = reports.some((r) => r.id === state.currentReport.id);
    if (alreadySaved) {
      saveStatusMsg.textContent = dict.result.alreadySavedMsg;
      saveStatusMsg.className = "alert-box alert-success";
      saveStatusMsg.hidden = false;
      return;
    }

    const updated = [state.currentReport, ...reports];
    const result = persistReports(updated);
    if (result.ok) {
      saveStatusMsg.textContent = dict.result.savedSuccessMsg;
      saveStatusMsg.className = "alert-box alert-success";
      saveStatusMsg.hidden = false;
      btnSaveReport.disabled = true;
      btnSaveReport.textContent = dict.result.savedBtn;
    } else {
      saveStatusMsg.textContent = result.message;
      saveStatusMsg.className = "alert-box alert-error";
      saveStatusMsg.hidden = false;
    }
  });

  btnPrintReport.addEventListener("click", () => {
    document.body.classList.remove("printing-letter");
    window.print();
  });

  btnCreateLetter.addEventListener("click", () => {
    if (!state.currentReport) return;
    if (!state.letterOpen || !state.letterEdited) {
      const draft = buildComplaintLetterText(state.currentReport);
      letterTextarea.value = draft;
      letterPrintView.textContent = draft;
      state.letterEdited = false;
    }
    state.letterOpen = true;
    letterCopyMsg.hidden = true;
    letterSection.hidden = false;
    letterSection.scrollIntoView({ behavior: "auto", block: "nearest" });
  });

  letterTextarea.addEventListener("input", () => {
    state.letterEdited = true;
    letterPrintView.textContent = letterTextarea.value;
  });

  btnCopyLetter.addEventListener("click", async () => {
    const dict = t();
    const text = letterTextarea.value;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        letterTextarea.focus();
        letterTextarea.select();
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
    }

    letterCopyMsg.textContent = copied ? dict.letter.copiedMsg : dict.letter.copyFailMsg;
    letterCopyMsg.className = copied ? "alert-box alert-success no-print" : "alert-box alert-error no-print";
    letterCopyMsg.hidden = false;
  });

  btnPrintLetter.addEventListener("click", () => {
    letterPrintView.textContent = letterTextarea.value;
    document.body.classList.add("printing-letter");
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing-letter");
    }, 300);
  });

  btnCloseLetter.addEventListener("click", () => {
    state.letterOpen = false;
    letterSection.hidden = true;
  });

  btnNewCheck.addEventListener("click", () => {
    form.reset();
    dateInput.value = getTodayISO();
    clearPhotoSelection();
    clearPickerCoords();
    formError.hidden = true;
    showPage("check");
  });

  btnBackSaved.addEventListener("click", () => {
    showPage("saved");
  });

  btnConfirmDelete.addEventListener("click", () => {
    if (!state.pendingDeleteId) return;
    const reports = getSavedReports().filter((r) => r.id !== state.pendingDeleteId);
    persistReports(reports);
    renderSavedReports();
  });

  btnCancelDelete.addEventListener("click", () => {
    state.pendingDeleteId = null;
    deleteConfirmBanner.hidden = true;
  });

  btnCloseCompare.addEventListener("click", () => {
    state.compareOpen = false;
    comparisonSection.hidden = true;
  });

  compareSpotSelect.addEventListener("change", () => {
    state.compareSpotKey = compareSpotSelect.value;
    state.compareBeforeId = null;
    state.compareAfterId = null;
    renderComparisonSection();
  });

  compareBeforeSelect.addEventListener("change", () => {
    state.compareBeforeId = compareBeforeSelect.value;
    renderComparisonSection();
  });

  compareAfterSelect.addEventListener("change", () => {
    state.compareAfterId = compareAfterSelect.value;
    renderComparisonSection();
  });

  window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-letter");
  });

  window.addEventListener("hashchange", () => {
    const hashKey = window.location.hash.replace(/^#/, "");
    if (ROUTES[hashKey]) {
      if (hashKey === "result" && !state.currentReport) {
        showPage("check");
      } else {
        showPage(hashKey);
      }
    }
  });

  // Initialize
  dateInput.value = getTodayISO();
  setLanguage(getSavedLanguage());

  const initialHash = window.location.hash.replace(/^#/, "");
  if (ROUTES[initialHash] && initialHash !== "result") {
    showPage(initialHash);
  } else {
    showPage("home");
  }
})();
