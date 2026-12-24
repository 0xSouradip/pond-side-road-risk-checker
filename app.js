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
    "how-it-works": "page-how-it-works",
    about: "page-about"
  };

  const FIELD_ORDER = ["distance", "slope", "cracks", "washout", "protection", "rain", "vehicles"];

  const state = {
    lang: "en",
    currentReport: null,
    viewingSavedId: null,
    pendingDeleteId: null,
    compressedPhotoDataUrl: null,
    photoApproxKb: null,
    letterOpen: false,
    letterEdited: false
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
    }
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

  function clearPhotoSelection() {
    state.compressedPhotoDataUrl = null;
    state.photoApproxKb = null;
    photoInput.value = "";
    photoPreviewImg.removeAttribute("src");
    photoPreviewWrap.hidden = true;
    photoInfoText.textContent = "";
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
      createdAt: new Date().toISOString()
    };
    report.reasons = buildLocalizedReasons(report);

    return { report };
  }

  function renderResult(report, isSavedView, keepLetterState = false) {
    const dict = t();
    state.currentReport = report;
    state.viewingSavedId = isSavedView ? report.id : null;

    resultMeta.textContent = `${report.locationName} • ${report.checkDate}`;
    resultScore.textContent = `${report.score} / 18`;

    const levelLower = report.riskLevel.toLowerCase();
    resultRiskBadge.textContent = dict.result.riskBadges[report.riskLevel] || `${report.riskLevel.toUpperCase()} RISK`;
    resultRiskBadge.className = `risk-badge risk-${levelLower}`;

    resultLevelText.textContent = dict.result.riskNames[report.riskLevel] || report.riskLevel;
    resultLevelText.className = `score-value text-${levelLower}`;

    if (report.photoDataUrl) {
      resultPhotoImg.src = report.photoDataUrl;
      resultPhotoWrap.hidden = false;
    } else {
      resultPhotoImg.removeAttribute("src");
      resultPhotoWrap.hidden = true;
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
      return;
    }

    reports.forEach((report) => {
      const item = document.createElement("article");
      item.className = "saved-item";

      const info = document.createElement("div");
      info.className = "saved-item-info";

      const title = document.createElement("h3");
      title.textContent = report.locationName;

      const meta = document.createElement("div");
      meta.className = "saved-item-meta";
      meta.textContent = `${dict.saved.dateLabel}: ${report.checkDate} • ${dict.saved.scoreLabel}: ${report.score}/18`;

      info.appendChild(title);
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
      savedReportsList.appendChild(item);
    });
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
    } catch (err) {
      clearPhotoSelection();
      formError.textContent = err.message || t().check.errPhoto;
      formError.hidden = false;
    }
  });

  btnRemovePhoto.addEventListener("click", clearPhotoSelection);

  document.getElementById("btn-reset-form").addEventListener("click", () => {
    setTimeout(() => {
      dateInput.value = getTodayISO();
      clearPhotoSelection();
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
