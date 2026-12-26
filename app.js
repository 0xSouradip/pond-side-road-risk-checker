(() => {
  "use strict";

  const STORAGE_KEY = "pond_side_road_reports_v1";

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

  const MAX_SCORE = 19;
  const FIELD_ORDER = ["distance", "slope", "cracks", "washout", "protection", "rain", "vehicles", "pavement"];

  const PROMPTS = {
    distance: "Road edge to water",
    slope: "Bank slope",
    cracks: "Cracks or sinking",
    washout: "Soil washed away at bank bottom",
    protection: "Bank protection",
    rain: "Recent heavy rain",
    vehicles: "Heavy vehicles use the road",
    pavement: "Pavement type"
  };

  const OPTIONS = {
    distance: { "0": "Over 3 m", "2": "1 to 3 m", "3": "Under 1 m" },
    slope: { "0": "Gentle", "2": "Medium", "3": "Steep" },
    cracks: { "0": "None", "2": "Thin cracks", "4": "Wide cracks or sinking" },
    washout: { "0": "No", "3": "Yes" },
    protection: { "0": "Good", "1": "Damaged", "2": "None" },
    rain: { "0": "No", "2": "Yes" },
    vehicles: { "0": "No", "1": "Yes" },
    pavement: { "0": "Rigid (Concrete)", "1": "Flexible (Bitumen / Gravel)" }
  };

  const SUGGESTED_ACTIONS = {
    Low: "No immediate emergency signs were scored, but keep monitoring the road edge after heavy rain or rising pond water. If you notice any new cracks or soil movement, inform the local Panchayat or municipality.",
    Medium: "Moderate risk factors are present. Warn regular road users to keep heavy vehicles away from the pond-side edge, document the area with photos, and report the condition to the local Panchayat or municipality for bank stabilization.",
    High: "High risk of road edge cracking or collapse. Keep people and heavy vehicles away from the damaged pond-side edge, place a visible warning marker if safe to do so, and report the site immediately to the local Panchayat or municipality."
  };

  const state = {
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
  const leafProgressText = document.getElementById("leaf-progress-text");
  const leafMarkers = Array.from(document.querySelectorAll(".leaf-marker"));
  const illusLow = document.getElementById("illus-low");
  const illusMedium = document.getElementById("illus-medium");
  const illusHigh = document.getElementById("illus-high");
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

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function updateCoordsDisplay() {
    if (state.selectedCoords) {
      const latStr = state.selectedCoords.lat.toFixed(5);
      const lngStr = state.selectedCoords.lng.toFixed(5);
      coordsStatus.textContent = `Selected coordinates: ${latStr}, ${lngStr}`;
      btnClearCoords.hidden = false;
    } else {
      coordsStatus.textContent = "No map pin selected.";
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
    if (!spotsMapEl) return;

    const groups = groupReportsBySpot(getSavedReports());
    const mappedSpots = [];

    groups.forEach((g) => {
      const latest = g.inspections[0];
      if (!latest) return;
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
      mapStatusNote.textContent = "No saved reports have a map location yet. Add a pin in Check Road to see spots here.";
    } else {
      mapStatusNote.textContent = `Showing ${mappedSpots.length} mapped spot(s).`;
    }

    if (!window.L) {
      mapStatusNote.textContent = "Map tiles could not load (check your internet connection).";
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
      const labelText = `${report.locationName} (${report.riskLevel} ${report.score}/${MAX_SCORE})`;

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
        message: isQuota
          ? "Browser storage is full. Please delete older saved reports or remove the photo before saving."
          : "Could not save report to browser storage."
      };
    }
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not process the selected photo."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Could not process the selected photo."));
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
            reject(new Error("Could not process the selected photo."));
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
    if (!outcome) return "";
    if (outcome.type === "checking") return "Checking photo with Teachable Machine model...";
    if (outcome.type === "missing") return "Teachable Machine model files are missing (expected model/model.json, model/metadata.json, and weights.bin). No AI result shown.";
    if (outcome.type === "bad_files") return "Please select all 3 files together: model.json, metadata.json, and weights.bin.";
    if (outcome.type === "error") return "Could not run the Teachable Machine model in this browser. No AI result shown.";
    if (outcome.type === "crack") return `Possible crack (${outcome.pct}% confidence)`;
    if (outcome.type === "no_crack") return `No crack detected (${outcome.pct}% confidence)`;
    if (outcome.type === "not_sure") return `Not sure (${outcome.pct}% confidence)`;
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

    const candidates = ["./model/", "./tm-my-image-model/", "./"];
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

  function buildReasons(report) {
    if (!report.answers) {
      return report.reasons || [];
    }

    const reasons = [];
    for (const field of FIELD_ORDER) {
      if (report.answers[field] === undefined) continue;
      const val = String(report.answers[field]);
      const pts = Number(val);
      if (pts > 0) {
        const promptText = PROMPTS[field] || field;
        const optText = (OPTIONS[field] && OPTIONS[field][val]) || val;
        const unit = pts === 1 ? "point" : "points";
        reasons.push(`${promptText}: ${optText} (+${pts} ${unit})`);
      }
    }

    if (String(report.answers.cracks) === "4" && report.score <= 10) {
      reasons.push("Automatic High Risk rule: wide cracks or sinking were reported.");
    }

    if (reasons.length === 0) {
      reasons.push("No risk factors added points in this observation.");
    }
    return reasons;
  }

  function buildComplaintLetterText(report) {
    const reasons = buildReasons(report);
    const problemsList = reasons.map((r) => `- ${r}`).join("\n");

    return `To,
[Recipient Name / Designation, e.g., Panchayat Pradhan / Municipal Engineer]
[Gram Panchayat / Municipality Office Name]
[Block / District]

Date: ${report.checkDate}

Subject: Request for urgent inspection and repair of pond-side road at ${report.locationName} (${report.riskLevel} Risk)

Respected Sir/Madam,

I am writing to draw your attention to the condition of the pond-side road at ${report.locationName}, observed on ${report.checkDate}.

During a visual road-edge check, the site was rated as ${report.riskLevel} Risk (Score: ${report.score}/${MAX_SCORE}). The following problems were observed:
${problemsList}

If not inspected and stabilized in time, the road edge may crack further or collapse into the pond, putting pedestrians and vehicles at risk.

I kindly request the concerned engineering/Panchayat team to inspect the site at the earliest and take necessary protective measures.

Yours faithfully,

[Your Name]
[Village / Ward / Address]
[Phone Number]`;
  }

  function calculateAssessment() {
    const locationName = locationInput.value.trim();
    const checkDate = dateInput.value;

    if (!locationName) {
      return { error: "Please enter a location name." };
    }
    if (!checkDate) {
      return { error: "Please select a date." };
    }

    let score = 0;
    const answers = {};

    for (const field of FIELD_ORDER) {
      const selected = getSelectedOption(field);
      if (!selected) {
        return { error: `Please answer: ${PROMPTS[field]}.` };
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
      suggestedAction: SUGGESTED_ACTIONS[riskLevel],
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
    report.reasons = buildReasons(report);

    return { report };
  }

  function renderResult(report, isSavedView) {
    state.currentReport = report;
    state.viewingSavedId = isSavedView ? report.id : null;

    resultMeta.textContent =
      typeof report.lat === "number" && typeof report.lng === "number"
        ? `${report.locationName} • ${report.checkDate} • ${report.lat.toFixed(5)}, ${report.lng.toFixed(5)}`
        : `${report.locationName} • ${report.checkDate}`;
    resultScore.textContent = `${report.score} / ${MAX_SCORE}`;

    const levelLower = report.riskLevel.toLowerCase();
    resultRiskBadge.textContent = `${report.riskLevel.toUpperCase()} RISK`;
    resultRiskBadge.className = `risk-badge risk-${levelLower}`;

    resultLevelText.textContent = report.riskLevel;
    resultLevelText.className = `score-value text-${levelLower}`;

    if (illusLow && illusMedium && illusHigh) {
      illusLow.hidden = report.riskLevel !== "Low";
      illusMedium.hidden = report.riskLevel !== "Medium";
      illusHigh.hidden = report.riskLevel !== "High";
    }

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

    const reasons = buildReasons(report);
    resultReasons.innerHTML = "";
    reasons.forEach((reason) => {
      const li = document.createElement("li");
      li.textContent = reason;
      resultReasons.appendChild(li);
    });

    resultAction.textContent = SUGGESTED_ACTIONS[report.riskLevel] || report.suggestedAction;

    saveStatusMsg.hidden = true;
    saveStatusMsg.textContent = "";
    saveStatusMsg.className = "alert-box";
    state.letterOpen = false;
    state.letterEdited = false;
    letterSection.hidden = true;
    letterCopyMsg.hidden = true;
    letterTextarea.value = "";
    letterPrintView.textContent = "";

    if (isSavedView) {
      btnSaveReport.hidden = true;
      btnBackSaved.hidden = false;
    } else {
      btnSaveReport.hidden = false;
      const alreadySaved = getSavedReports().some((r) => r.id === report.id);
      btnSaveReport.disabled = alreadySaved;
      btnSaveReport.textContent = alreadySaved ? "Saved" : "Save Report";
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

  function formatInspectionOptionLabel(rep) {
    return `${rep.checkDate} — ${rep.score}/${MAX_SCORE} (${rep.riskLevel})`;
  }

  function renderComparisonSection() {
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
      const label = formatInspectionOptionLabel(rep);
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

    const scoreDiff = afterRep.score - beforeRep.score;
    let scoreLine = "";
    let scoreClass = "";
    if (scoreDiff > 0) {
      scoreLine = `Score increased by +${scoreDiff} (${beforeRep.score}/${MAX_SCORE} → ${afterRep.score}/${MAX_SCORE}) — Worse`;
      scoreClass = "text-high";
    } else if (scoreDiff < 0) {
      scoreLine = `Score decreased by -${Math.abs(scoreDiff)} (${beforeRep.score}/${MAX_SCORE} → ${afterRep.score}/${MAX_SCORE}) — Better`;
      scoreClass = "text-low";
    } else {
      scoreLine = `Score unchanged (${beforeRep.score}/${MAX_SCORE} → ${afterRep.score}/${MAX_SCORE})`;
    }

    compareSummaryBox.innerHTML = "";
    const sumTitle = document.createElement("h3");
    sumTitle.textContent = "Change Summary";
    const sumScoreP = document.createElement("p");
    sumScoreP.className = scoreClass;
    sumScoreP.style.fontWeight = "bold";
    sumScoreP.textContent = scoreLine;
    const sumRiskP = document.createElement("p");
    sumRiskP.textContent = `Risk level: ${beforeRep.riskLevel} → ${afterRep.riskLevel}`;
    compareSummaryBox.appendChild(sumTitle);
    compareSummaryBox.appendChild(sumScoreP);
    compareSummaryBox.appendChild(sumRiskP);

    compareSideBySide.innerHTML = "";
    [
      { title: "Before (Inspection 1)", rep: beforeRep },
      { title: "After (Inspection 2)", rep: afterRep }
    ].forEach(({ title, rep }) => {
      const col = document.createElement("div");
      col.className = "compare-col-card";

      const h3 = document.createElement("h3");
      h3.textContent = title;

      const meta = document.createElement("p");
      meta.className = "muted-note";
      meta.textContent = `Date: ${rep.checkDate} • Score: ${rep.score}/${MAX_SCORE}`;

      const pill = document.createElement("span");
      pill.className = `risk-pill risk-${rep.riskLevel.toLowerCase()}`;
      pill.textContent = rep.riskLevel;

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
        noImg.textContent = "No photo attached";
        col.appendChild(noImg);
      }

      compareSideBySide.appendChild(col);
    });

    compareAnswersWrap.innerHTML = "";
    if (!beforeRep.answers || !afterRep.answers) {
      const note = document.createElement("p");
      note.className = "muted-note";
      note.textContent = "Per-question details were not stored for this older report.";
      compareAnswersWrap.appendChild(note);
      return;
    }

    const table = document.createElement("table");
    table.className = "scoring-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    ["Observation", "Before", "After", "Change"].forEach((h) => {
      const th = document.createElement("th");
      th.textContent = h;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    FIELD_ORDER.forEach((field) => {
      const hasB = beforeRep.answers[field] !== undefined;
      const hasA = afterRep.answers[field] !== undefined;
      const bVal = hasB ? String(beforeRep.answers[field]) : null;
      const aVal = hasA ? String(afterRep.answers[field]) : null;
      const bPts = hasB ? Number(bVal) : null;
      const aPts = hasA ? Number(aVal) : null;

      const bLabel = hasB ? ((OPTIONS[field] && OPTIONS[field][bVal]) || bVal) : "Not recorded";
      const aLabel = hasA ? ((OPTIONS[field] && OPTIONS[field][aVal]) || aVal) : "Not recorded";

      const tr = document.createElement("tr");
      let statusText = "Same";
      let badgeClass = "diff-same";
      if (hasB && hasA) {
        if (aPts > bPts) {
          statusText = "Worse";
          badgeClass = "diff-worse";
          tr.className = "row-worse";
        } else if (aPts < bPts) {
          statusText = "Better";
          badgeClass = "diff-better";
          tr.className = "row-better";
        }
      } else {
        statusText = "N/A";
      }

      const tdQ = document.createElement("td");
      tdQ.textContent = PROMPTS[field] || field;

      const tdB = document.createElement("td");
      tdB.textContent = hasB ? `${bLabel} (${bPts})` : bLabel;

      const tdA = document.createElement("td");
      tdA.textContent = hasA ? `${aLabel} (${aPts})` : aLabel;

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
    const reports = getSavedReports();
    deleteConfirmBanner.hidden = true;
    state.pendingDeleteId = null;

    savedReportsList.innerHTML = "";
    if (reports.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted-note";
      empty.textContent = "No saved reports yet. Check a road and click Save Report to store it here.";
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
      countMeta.textContent = `${group.inspections.length} inspection(s)`;
      titleWrap.appendChild(spotTitle);
      titleWrap.appendChild(countMeta);

      const spotActions = document.createElement("div");
      spotActions.className = "saved-item-actions";

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn btn-secondary btn-small";
      addBtn.textContent = "+ Add Inspection";
      addBtn.addEventListener("click", () => {
        form.reset();
        locationInput.value = group.name;
        dateInput.value = getTodayISO();
        clearPhotoSelection();
        clearPickerCoords();
        updateLeafProgress();
        formError.hidden = true;
        showPage("check");
      });
      spotActions.appendChild(addBtn);

      if (group.inspections.length >= 2) {
        const cmpBtn = document.createElement("button");
        cmpBtn.type = "button";
        cmpBtn.className = "btn btn-primary btn-small";
        cmpBtn.textContent = "Before & After Monsoon";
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
        hint.textContent = "Add at least 2 dated inspections for this spot to compare Before and After Monsoon.";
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
        meta.textContent = `Date: ${report.checkDate} • Score: ${report.score}/${MAX_SCORE}`;
        info.appendChild(meta);

        const actions = document.createElement("div");
        actions.className = "saved-item-actions";

        const pill = document.createElement("span");
        pill.className = `risk-pill risk-${report.riskLevel.toLowerCase()}`;
        pill.textContent = report.riskLevel;

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "btn btn-secondary btn-small";
        viewBtn.textContent = "View";
        viewBtn.addEventListener("click", () => {
          renderResult(report, true);
          showPage("result");
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger btn-small";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          state.pendingDeleteId = report.id;
          deleteConfirmText.textContent = `Delete saved report for "${report.locationName}" (${report.checkDate})? This cannot be undone.`;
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
      photoInfoText.textContent = `Compressed preview (~${state.photoApproxKb} KB).`;
      photoPreviewWrap.hidden = false;
      runPhotoAiCheck(photoPreviewImg);
    } catch (err) {
      clearPhotoSelection();
      formError.textContent = err.message || "Could not process the selected photo.";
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
    if (!navigator.geolocation) {
      coordsStatus.textContent = "Geolocation is not supported in this browser.";
      return;
    }
    coordsStatus.textContent = "Getting your current location...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickerCoords(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        coordsStatus.textContent = "Could not get your location. You can tap on the map or leave it blank.";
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
      updateLeafProgress();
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

    const reports = getSavedReports();
    const alreadySaved = reports.some((r) => r.id === state.currentReport.id);
    if (alreadySaved) {
      saveStatusMsg.textContent = "This report is already saved.";
      saveStatusMsg.className = "alert-box alert-success";
      saveStatusMsg.hidden = false;
      return;
    }

    const updated = [state.currentReport, ...reports];
    const result = persistReports(updated);
    if (result.ok) {
      saveStatusMsg.textContent = "Report saved to Saved Reports on this device.";
      saveStatusMsg.className = "alert-box alert-success";
      saveStatusMsg.hidden = false;
      btnSaveReport.disabled = true;
      btnSaveReport.textContent = "Saved";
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

    letterCopyMsg.textContent = copied
      ? "Complaint letter copied to clipboard."
      : "Could not copy automatically. Please select the text and copy it manually.";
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
    updateLeafProgress();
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

  function updateLeafProgress() {
    if (!leafProgressText || leafMarkers.length === 0) return;
    let answered = 0;
    FIELD_ORDER.forEach((field) => {
      const checked = Boolean(getSelectedOption(field));
      if (checked) answered += 1;
      const marker = leafMarkers.find((el) => el.dataset && el.dataset.q === field);
      if (marker) marker.classList.toggle("filled", checked);
    });
    leafProgressText.textContent = `${answered} / ${FIELD_ORDER.length} answered`;
  }

  function initHeroParallax() {
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const layers = Array.from(document.querySelectorAll(".parallax-layer"));
    if (layers.length === 0) return;

    let ticking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        const raf = typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame : (fn) => fn();
        raf(() => {
          const y = Math.min(window.scrollY || 0, 300);
          layers.forEach((layer) => {
            const speed = Number((layer.dataset && layer.dataset.speed) || 0);
            layer.style.transform = `translate3d(0, ${Math.round(y * speed)}px, 0)`;
          });
          ticking = false;
        });
      },
      { passive: true }
    );
  }

  form.addEventListener("change", (e) => {
    if (e && e.target && e.target.type === "radio") {
      updateLeafProgress();
    }
  });

  // Initialize
  dateInput.value = getTodayISO();
  updateCoordsDisplay();
  updateLeafProgress();
  initHeroParallax();

  const initialHash = window.location.hash.replace(/^#/, "");
  if (ROUTES[initialHash] && initialHash !== "result") {
    showPage(initialHash);
  } else {
    showPage("home");
  }
})();
