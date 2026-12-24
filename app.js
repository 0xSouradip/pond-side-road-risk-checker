(() => {
  "use strict";

  const STORAGE_KEY = "pond_side_road_reports_v1";

  const ROUTES = {
    home: "page-home",
    check: "page-check",
    result: "page-result",
    saved: "page-saved",
    "how-it-works": "page-how-it-works",
    about: "page-about"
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
    compressedPhotoDataUrl: null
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
  const btnNewCheck = document.getElementById("btn-new-check");
  const btnBackSaved = document.getElementById("btn-back-saved");

  const savedReportsList = document.getElementById("saved-reports-list");
  const deleteConfirmBanner = document.getElementById("delete-confirm-banner");
  const deleteConfirmText = document.getElementById("delete-confirm-text");
  const btnConfirmDelete = document.getElementById("btn-confirm-delete");
  const btnCancelDelete = document.getElementById("btn-cancel-delete");

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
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
            reject(new Error("Image compression is unavailable in this browser."));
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
    photoInput.value = "";
    photoPreviewImg.removeAttribute("src");
    photoPreviewWrap.hidden = true;
    photoInfoText.textContent = "";
  }

  function getSelectedOption(name) {
    return form.querySelector(`input[name="${name}"]:checked`);
  }

  function calculateAssessment() {
    const locationName = locationInput.value.trim();
    const checkDate = dateInput.value;

    const fields = [
      { name: "distance", prompt: "Road edge to water" },
      { name: "slope", prompt: "Bank slope" },
      { name: "cracks", prompt: "Cracks or sinking" },
      { name: "washout", prompt: "Soil washed away at bank bottom" },
      { name: "protection", prompt: "Bank protection" },
      { name: "rain", prompt: "Recent heavy rain" },
      { name: "vehicles", prompt: "Heavy vehicles use the road" }
    ];

    if (!locationName) {
      return { error: "Please enter a location name." };
    }
    if (!checkDate) {
      return { error: "Please select a date." };
    }

    let score = 0;
    const reasons = [];
    let wideCracksOverride = false;

    for (const field of fields) {
      const selected = getSelectedOption(field.name);
      if (!selected) {
        return { error: `Please answer: ${field.prompt}.` };
      }

      const pts = Number(selected.value);
      const label = selected.dataset.label || "";
      score += pts;

      if (pts > 0) {
        reasons.push(`${field.prompt}: ${label} (+${pts} ${pts === 1 ? "point" : "points"})`);
      }

      if (field.name === "cracks" && label === "Wide cracks or sinking") {
        wideCracksOverride = true;
      }
    }

    let riskLevel = "Low";
    if (wideCracksOverride) {
      riskLevel = "High";
      if (score <= 10) {
        reasons.push("Automatic High Risk rule: wide cracks or sinking were reported.");
      }
    } else if (score >= 11) {
      riskLevel = "High";
    } else if (score >= 6) {
      riskLevel = "Medium";
    }

    if (reasons.length === 0) {
      reasons.push("No risk factors added points in this observation.");
    }

    return {
      report: {
        id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        locationName,
        checkDate,
        score,
        riskLevel,
        reasons,
        suggestedAction: SUGGESTED_ACTIONS[riskLevel],
        photoDataUrl: state.compressedPhotoDataUrl || null,
        createdAt: new Date().toISOString()
      }
    };
  }

  function renderResult(report, isSavedView) {
    state.currentReport = report;
    state.viewingSavedId = isSavedView ? report.id : null;

    resultMeta.textContent = `${report.locationName} • ${report.checkDate}`;
    resultScore.textContent = `${report.score} / 18`;

    const levelLower = report.riskLevel.toLowerCase();
    resultRiskBadge.textContent = `${report.riskLevel.toUpperCase()} RISK`;
    resultRiskBadge.className = `risk-badge risk-${levelLower}`;

    resultLevelText.textContent = report.riskLevel;
    resultLevelText.className = `score-value text-${levelLower}`;

    if (report.photoDataUrl) {
      resultPhotoImg.src = report.photoDataUrl;
      resultPhotoWrap.hidden = false;
    } else {
      resultPhotoImg.removeAttribute("src");
      resultPhotoWrap.hidden = true;
    }

    resultReasons.innerHTML = "";
    report.reasons.forEach((reason) => {
      const li = document.createElement("li");
      li.textContent = reason;
      resultReasons.appendChild(li);
    });

    resultAction.textContent = report.suggestedAction;

    saveStatusMsg.hidden = true;
    saveStatusMsg.textContent = "";
    saveStatusMsg.className = "alert-box";

    if (isSavedView) {
      btnSaveReport.hidden = true;
      btnBackSaved.hidden = false;
    } else {
      btnSaveReport.hidden = false;
      btnSaveReport.disabled = false;
      btnSaveReport.textContent = "Save Report";
      btnBackSaved.hidden = true;
    }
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
      meta.textContent = `Date: ${report.checkDate} • Score: ${report.score}/18`;

      info.appendChild(title);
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
      savedReportsList.appendChild(item);
    });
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
      const approxKb = Math.round((compressed.length * 3) / 4 / 1024);
      photoInfoText.textContent = `Compressed preview (~${approxKb} KB).`;
      photoPreviewWrap.hidden = false;
    } catch (err) {
      clearPhotoSelection();
      formError.textContent = err.message || "Could not process the selected photo.";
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
    window.print();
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
  const initialHash = window.location.hash.replace(/^#/, "");
  if (ROUTES[initialHash] && initialHash !== "result") {
    showPage(initialHash);
  } else {
    showPage("home");
  }
})();
