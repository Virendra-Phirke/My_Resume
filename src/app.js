/**
 * Main Resume Builder application controller.
 */

import { RESUME_FORMATS } from "../resume-formats/registry.js";
import { analyzeJobDescription, extractAtsReadingOrder } from "./analyzer.js";
import { buildCoverLetterPrompt, buildTailoringPrompt } from "./ai-prompt.js";
import { diffProfiles } from "./diff.js";
import {
  exportWordHtmlFallback,
  generateDocxBlob,
  loadDocxLib
} from "./docx-export.js";
import { renderFormEditor } from "./form-editor.js";
import { evaluateCountryCompliance, lint } from "./lint.js";
import { getPageSpec } from "./page-metrics.js";
import { renderResume } from "./renderer.js";
import { createProfileStore } from "./storage.js";
import { ROLE_PRESETS } from "./templates.js";
import {
  decodeSharePayload,
  encodeSharePayload,
  formatResumeJSON,
  isObj,
  normalizeResumeUrls,
  parseJsonRelaxed,
  str
} from "./utils.js";

const $ = (id) => document.getElementById(id);

const DEFAULT_JSON = $("default-data").textContent.trim();
const input = $("json-input");
const statusEl = $("status");
const resumeEl = $("resume");
const formatSelect = $("resume-format");
const profileSelect = $("profile-select");
const densitySelect = $("density-select");
const fontScaleSelect = $("font-scale-select");
const fontFamilySelect = $("font-family-select");
const accentColorInput = $("accent-color-input");
const accentResetBtn = $("accent-reset-btn");
const atsToggleBtn = $("ats-mode-btn");
const germanyControls = $("germany-controls");
const germanLangBtn = $("german-lang-btn");
const germanSigBtn = $("german-sig-btn");
const formPane = $("pane-form");
const analyzerPane = $("pane-analyzer");

const store = createProfileStore(DEFAULT_JSON);

let activeFormatId = "original";
let activeDensity = "standard";
let activeFontScale = 100;
let activeFontFamily = "default";
let activeAccentColor = "";
let activeExportMode = "visual";
let activeGermanLang = "en";
let showGermanSignature = false;
let activePageSpec = getPageSpec("original");
let current = null;
let lastPages = 1;
let errPos = null;
let lastJdText = "";
let promptMode = "resume";

/* ---------------- Notifications & Status ---------------- */
function setStatus(msg, kind) {
  statusEl.textContent = msg || "";
  statusEl.className = kind || "";
}

function setPill(kind, text) {
  $("pill").className = "pill " + (kind || "");
  $("pill-text").textContent = text;
}

function toast(msg, kind) {
  const n = document.createElement("div");
  n.className = "toast" + (kind ? " " + kind : "");
  n.textContent = msg;
  $("toasts").appendChild(n);
  setTimeout(() => {
    n.style.transition = "opacity .25s";
    n.style.opacity = "0";
    setTimeout(() => n.remove(), 260);
  }, kind === "error" ? 4500 : 2600);
}

function updateCounter() {
  const v = input.value;
  const lines = v ? v.split("\n").length : 0;
  $("counter").textContent = lines + " lines · " + v.length.toLocaleString() + " chars";
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {}
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (_) {}
  ta.remove();
  return ok;
}

/* ---------------- Country Format, Density & Export Mode ---------------- */
function updateGermanyControlsVisibility() {
  const isDE = activeFormatId === "germany";
  germanyControls.hidden = !isDE;
  germanLangBtn.textContent = activeGermanLang === "de" ? "DE" : "EN";
  germanLangBtn.classList.toggle("active", activeGermanLang === "de");
  germanSigBtn.classList.toggle("active", showGermanSignature);
}

function applyVisualPreferences() {
  resumeEl.dataset.density = activeDensity;
  densitySelect.value = activeDensity;
  fontScaleSelect.value = String(activeFontScale);
  fontFamilySelect.value = activeFontFamily;
  if (activeFontFamily && activeFontFamily !== "default") {
    resumeEl.dataset.font = activeFontFamily;
  } else {
    delete resumeEl.dataset.font;
  }
  document.documentElement.style.setProperty("--resume-font-scale", String(activeFontScale / 100));
  if (activeAccentColor) {
    resumeEl.dataset.customAccent = "true";
    document.documentElement.style.setProperty("--resume-custom-ink", activeAccentColor);
    accentColorInput.value = activeAccentColor;
    accentResetBtn.hidden = false;
  } else {
    delete resumeEl.dataset.customAccent;
    document.documentElement.style.removeProperty("--resume-custom-ink");
    accentColorInput.value = "#1F3864";
    accentResetBtn.hidden = true;
  }
  document.documentElement.setAttribute("data-export-mode", activeExportMode);
  atsToggleBtn.classList.toggle("active", activeExportMode === "ats");
  atsToggleBtn.setAttribute("aria-pressed", String(activeExportMode === "ats"));
  $("ats-mode-label").textContent = activeExportMode === "ats" ? "ATS Clean" : "Visual";
  updateGermanyControlsVisibility();
}

function setActiveFormat(id, { persist = true, rerender = true } = {}) {
  const spec = getPageSpec(id);
  activeFormatId = spec.id;
  activePageSpec = spec;

  document.documentElement.style.setProperty("--resume-page-width", spec.width);
  document.documentElement.style.setProperty("--resume-page-height", spec.height);
  document.documentElement.style.setProperty("--resume-page-padding", spec.margins);
  resumeEl.dataset.resumeFormat = spec.id;

  let pageRule = $("dynamic-page-rule");
  if (!pageRule) {
    pageRule = document.createElement("style");
    pageRule.id = "dynamic-page-rule";
    document.head.appendChild(pageRule);
  }
  pageRule.textContent = "@page { size: " + spec.size + " portrait; margin: 0; }";
  formatSelect.value = spec.id;
  updateGermanyControlsVisibility();

  if (persist) {
    store.updateActive({ formatId: spec.id });
    refreshProfileSelect();
  }
  if (rerender && current) {
    doRender(current);
    fit();
    refreshAnalyzerPane();
  }
}

Object.values(RESUME_FORMATS).forEach((profile) => {
  const option = document.createElement("option");
  option.value = profile.id;
  option.textContent = profile.label + " — " + profile.documentName;
  formatSelect.appendChild(option);
});

formatSelect.addEventListener("change", () => {
  try {
    setActiveFormat(formatSelect.value);
    toast(
      "Applied " +
        (RESUME_FORMATS[activeFormatId]?.label || "original") +
        " resume format."
    );
  } catch (err) {
    toast("Could not apply format: " + err.message, "error");
    setActiveFormat("original");
  }
});

densitySelect.addEventListener("change", () => {
  activeDensity = densitySelect.value;
  store.updateActive({ density: activeDensity });
  applyVisualPreferences();
  if (current) {
    recomputePages();
    fit();
    refreshAnalyzerPane();
  }
});

fontScaleSelect.addEventListener("change", () => {
  activeFontScale = Number(fontScaleSelect.value) || 100;
  store.updateActive({ fontScale: activeFontScale });
  applyVisualPreferences();
  if (current) {
    recomputePages();
    fit();
    refreshAnalyzerPane();
  }
});

fontFamilySelect.addEventListener("change", () => {
  activeFontFamily = fontFamilySelect.value || "default";
  store.updateActive({ fontFamily: activeFontFamily });
  applyVisualPreferences();
  if (current) {
    recomputePages();
    fit();
  }
});

accentColorInput.addEventListener("input", () => {
  activeAccentColor = accentColorInput.value;
  store.updateActive({ accentColor: activeAccentColor });
  applyVisualPreferences();
});

accentResetBtn.addEventListener("click", () => {
  activeAccentColor = "";
  store.updateActive({ accentColor: "" });
  applyVisualPreferences();
  toast("Restored country default accent color");
});

atsToggleBtn.addEventListener("click", () => {
  activeExportMode = activeExportMode === "ats" ? "visual" : "ats";
  store.updateActive({ exportMode: activeExportMode });
  applyVisualPreferences();
  if (current) {
    recomputePages();
    fit();
    refreshAnalyzerPane();
  }
  toast(
    activeExportMode === "ats"
      ? "ATS Clean mode enabled — photos & decorative banners suppressed."
      : "Visual mode enabled — full styling & photo restored."
  );
});

germanLangBtn.addEventListener("click", () => {
  activeGermanLang = activeGermanLang === "de" ? "en" : "de";
  store.updateActive({ germanLang: activeGermanLang });
  updateGermanyControlsVisibility();
  if (current) {
    doRender(current);
    fit();
  }
});

germanSigBtn.addEventListener("click", () => {
  showGermanSignature = !showGermanSignature;
  store.updateActive({ showGermanSignature });
  updateGermanyControlsVisibility();
  if (current) {
    doRender(current);
    fit();
  }
});

/* ---------------- Photo Upload (Memory Only) ---------------- */
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
let photoBlobUrl = null;
let photoCrop = "circle";

function clearPhoto() {
  if (photoBlobUrl) URL.revokeObjectURL(photoBlobUrl);
  photoBlobUrl = null;
  $("photo-file").value = "";
  $("photo-remove-btn").hidden = true;
  $("photo-crop").hidden = true;
  if (current) {
    doRender(current);
    refreshAnalyzerPane();
  }
}

async function setPhotoBlob(blob) {
  if (!blob || !["image/jpeg", "image/png", "image/webp"].includes(blob.type)) {
    throw new Error("Use a JPG, PNG, or WebP image.");
  }
  if (blob.size > PHOTO_MAX_BYTES) {
    throw new Error("Image must be 5 MB or smaller.");
  }
  const probeUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = probeUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Invalid image file."));
    });
    if (
      image.naturalWidth < 80 ||
      image.naturalHeight < 80 ||
      image.naturalWidth > 6000 ||
      image.naturalHeight > 6000
    ) {
      throw new Error("Image dimensions must be between 80 and 6000 pixels.");
    }
  } catch (error) {
    URL.revokeObjectURL(probeUrl);
    throw error;
  }
  if (photoBlobUrl) URL.revokeObjectURL(photoBlobUrl);
  photoBlobUrl = probeUrl;
  $("photo-remove-btn").hidden = false;
  $("photo-crop").hidden = false;
  if (current) {
    doRender(current);
    refreshAnalyzerPane();
  }
  toast("Temporary photo added. It clears when this page is refreshed or closed.");
}

$("photo-upload-btn").addEventListener("click", () => $("photo-file").click());
$("photo-file").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    await setPhotoBlob(file);
  } catch (error) {
    toast(error.message, "error");
  }
});
$("photo-crop").addEventListener("change", () => {
  photoCrop = $("photo-crop").value;
  if (current) doRender(current);
});
$("photo-remove-btn").addEventListener("click", clearPhoto);
$("photo-url-btn").addEventListener("click", async () => {
  const value = prompt("Paste a direct image URL (JPG, PNG, or WebP):");
  if (!value) return;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const privateHost =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "::1" ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:");
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      privateHost
    ) {
      throw new Error("Use a public HTTP or HTTPS image URL.");
    }
    const response = await fetch(url.href, {
      mode: "cors",
      credentials: "omit",
      redirect: "follow"
    });
    if (!response.ok) throw new Error("Image fetch failed (" + response.status + ").");
    const finalUrl = new URL(response.url || url.href);
    if (
      finalUrl.hostname === "localhost" ||
      finalUrl.hostname.endsWith(".local") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(finalUrl.hostname)
    ) {
      throw new Error("Redirect to a local address was blocked.");
    }
    const type = (response.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const length = Number(response.headers.get("content-length") || 0);
    if (!["image/jpeg", "image/png", "image/webp"].includes(type)) {
      throw new Error("URL must return a JPG, PNG, or WebP image.");
    }
    if (length > PHOTO_MAX_BYTES) {
      throw new Error("Image must be 5 MB or smaller.");
    }
    const blob = await response.blob();
    await setPhotoBlob(blob);
  } catch (error) {
    toast(error.message || "The image host must allow browser CORS access.", "error");
  }
});
window.addEventListener("pagehide", () => {
  if (photoBlobUrl) URL.revokeObjectURL(photoBlobUrl);
  photoBlobUrl = null;
});

/* ---------------- Rendering, Linting & Page Count ---------------- */
function doRender(data) {
  renderResume(resumeEl, data, {
    formatId: activeFormatId,
    germanLang: activeGermanLang,
    showGermanSignature,
    photoBlobUrl,
    photoCrop,
    onPhotoClick: () => $("photo-file").click()
  });
}

function recomputePages() {
  const content = resumeEl.querySelector(".content");
  const contentPt = content ? content.offsetHeight * 0.75 : 0;
  const pages = Math.max(1, Math.ceil(contentPt / activePageSpec.printableHeightPt));
  lastPages = pages;
  const warns = current ? lint(current) : [];
  setPill(
    warns.length ? "warn" : "ok",
    pages +
      " page" +
      (pages > 1 ? "s" : "") +
      (warns.length ? " · " + warns.length + " warning" + (warns.length > 1 ? "s" : "") : "")
  );
  return pages;
}

function apply(text, { save = true, syncForm = true, recordSnapshot = true } = {}) {
  let data;
  try {
    const res = parseJsonRelaxed(text);
    data = res.data;
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Top level must be a JSON object { … }");
    }
  } catch (err) {
    const m = /position (\d+)/.exec(err.message);
    errPos = m ? +m[1] : null;
    setStatus(
      "Invalid JSON: " +
        err.message +
        " — showing last valid version." +
        (errPos != null ? " (click to jump to the error)" : ""),
      "error"
    );
    setPill("error", "Invalid JSON");
    return false;
  }

  errPos = null;
  try {
    doRender(data);
  } catch (err) {
    setStatus("Could not render: " + err.message, "error");
    setPill("error", "Render error");
    return false;
  }

  current = data;
  if (recordSnapshot) store.pushSnapshot(text);
  $("undo-btn").disabled = !store.canUndo();

  const warns = lint(data);
  recomputePages();
  setStatus(
    warns.length ? "⚠ " + warns.join("; ") : "✓ Valid JSON — resume updated",
    warns.length ? "warn" : "ok"
  );

  if (save) {
    store.updateActive({ json: text });
  }
  if (syncForm && activeEditorTab === "form") {
    renderFormEditor(formPane, current, handleFormChange);
  }
  if (activeEditorTab === "analyzer") {
    refreshAnalyzerPane();
  }

  fit();
  updateCounter();
  return true;
}

function handleFormChange(updatedData) {
  const formatted = formatResumeJSON(updatedData);
  input.value = formatted;
  apply(formatted, { save: true, syncForm: false });
}

/* ---------------- Editor Sub-Tabs (Form | JSON | ATS & JD) ---------------- */
let activeEditorTab = "json";

function setEditorTab(tab) {
  activeEditorTab = tab;
  ["form", "json", "analyzer"].forEach((t) => {
    $("ed-tab-" + t).setAttribute("aria-selected", String(t === tab));
    $("pane-" + t).classList.toggle("active", t === tab);
  });
  if (tab === "form" && current) {
    renderFormEditor(formPane, current, handleFormChange);
  } else if (tab === "analyzer") {
    refreshAnalyzerPane();
  }
}

$("ed-tab-form").onclick = () => setEditorTab("form");
$("ed-tab-json").onclick = () => setEditorTab("json");
$("ed-tab-analyzer").onclick = () => setEditorTab("analyzer");

/* ---------------- Click-to-Edit Preview Linking ---------------- */
const SECTION_TO_CARD = {
  summary: "summary",
  skills: "skills",
  experience: "experience",
  projects: "projects",
  education: "education",
  certifications: "certs-langs",
  languages: "certs-langs",
  github: "github",
  custom: "custom",
  referees: "intl"
};

function jumpToPreviewSection(secEl) {
  const secName = secEl.dataset.section;

  // Ensure editor is visible (desktop & mobile)
  $("editor").classList.remove("hidden");
  $("toggle-editor").querySelector("span").textContent = "Hide Editor";
  if (window.innerWidth <= 960) setView("edit");

  if (activeEditorTab === "json") {
    const searchKey = secName === "referees" ? '"referees"' : `"${secName}"`;
    const idx = input.value.indexOf(searchKey);
    if (idx >= 0) {
      input.focus();
      input.setSelectionRange(idx, idx + searchKey.length);
      const lineNo = input.value.slice(0, idx).split("\n").length;
      input.scrollTop = Math.max(0, (lineNo - 4) * 20);
      return;
    }
  }

  setEditorTab("form");
  const cardId = SECTION_TO_CARD[secName] || "basics";
  const card = formPane.querySelector(`details.form-card[data-card="${cardId}"]`);
  if (card) {
    card.open = true;
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

resumeEl.addEventListener("click", (e) => {
  if (e.target.closest("a, .profile-avatar-placeholder")) return;
  const secEl = e.target.closest(".r-section-block[data-section]");
  if (secEl) jumpToPreviewSection(secEl);
});

resumeEl.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const secEl = e.target.closest(".r-section-block[data-section]");
  if (!secEl) return;
  e.preventDefault();
  jumpToPreviewSection(secEl);
});

/* ---------------- ATS & JD Analyzer Pane ---------------- */
function refreshAnalyzerPane() {
  if (!current) return;
  const compliance = evaluateCountryCompliance(current, activeFormatId, {
    hasPhoto: Boolean(photoBlobUrl),
    estimatedPages: lastPages,
    exportMode: activeExportMode
  });
  const jdResult = analyzeJobDescription(current, lastJdText);

  const root = document.createElement("div");
  root.className = "analyzer-pane";

  // 1. Country Compliance Box
  const compBox = document.createElement("div");
  compBox.className = "analyzer-box";
  const compH = document.createElement("h3");
  compH.textContent =
    "Country Readiness (" +
    (RESUME_FORMATS[activeFormatId]?.label || "Original A4") +
    ")";
  compBox.appendChild(compH);

  const compList = document.createElement("ul");
  compList.className = "analyzer-list";
  compliance.warn.forEach((msg) => {
    const li = document.createElement("li");
    li.className = "warn";
    li.textContent = "⚠ " + msg;
    compList.appendChild(li);
  });
  compliance.ok.forEach((msg) => {
    const li = document.createElement("li");
    li.className = "ok";
    li.textContent = "✓ " + msg;
    compList.appendChild(li);
  });
  compBox.appendChild(compList);
  root.appendChild(compBox);

  // 2. Bullet Strength Box
  const bBox = document.createElement("div");
  bBox.className = "analyzer-box";
  const bH = document.createElement("h3");
  bH.textContent = "Bullet Impact & Action Verbs";
  bBox.appendChild(bH);
  const bStats = jdResult.bulletStats;
  const bSummary = document.createElement("div");
  bSummary.style.fontSize = "12.5px";
  bSummary.textContent =
    bStats.total === 0
      ? "No experience or project bullets found."
      : `${bStats.actionVerbCount}/${bStats.total} bullets start with a strong action verb · ${bStats.quantifiedCount}/${bStats.total} include quantified metrics.`;
  bBox.appendChild(bSummary);
  root.appendChild(bBox);

  // 3. Job Description Keyword Matcher
  const jdBox = document.createElement("div");
  jdBox.className = "analyzer-box";
  const jdH = document.createElement("h3");
  const jdTitle = document.createElement("span");
  jdTitle.textContent = "Job Description Keyword Matcher";
  jdH.appendChild(jdTitle);
  if (jdResult.hasJD) {
    const badge = document.createElement("span");
    badge.className =
      "badge " + (jdResult.score >= 70 ? "ok" : jdResult.score >= 45 ? "neutral" : "bad");
    badge.textContent = jdResult.score + "% match";
    jdH.appendChild(badge);
  }
  jdBox.appendChild(jdH);

  const ta = document.createElement("textarea");
  ta.className = "jd-textarea";
  ta.placeholder = "Paste a target Job Description here to check ATS keyword coverage…";
  ta.value = lastJdText;
  let jdTimer;
  ta.addEventListener("input", () => {
    lastJdText = ta.value;
    clearTimeout(jdTimer);
    jdTimer = setTimeout(() => {
      const selStart = ta.selectionStart;
      const selEnd = ta.selectionEnd;
      refreshAnalyzerPane();
      const newTa = analyzerPane.querySelector(".jd-textarea");
      if (newTa) {
        newTa.focus();
        newTa.setSelectionRange(selStart, selEnd);
      }
    }, 350);
  });
  jdBox.appendChild(ta);

  if (jdResult.hasJD) {
    const barTrack = document.createElement("div");
    barTrack.className = "score-bar-track";
    const barFill = document.createElement("div");
    barFill.className = "score-bar-fill";
    barFill.style.width = jdResult.score + "%";
    barTrack.appendChild(barFill);
    jdBox.appendChild(barTrack);

    if (jdResult.missing.length) {
      const missLbl = document.createElement("div");
      missLbl.style.fontSize = "12px";
      missLbl.style.fontWeight = "600";
      missLbl.textContent = `Missing keywords (${jdResult.missing.length}):`;
      jdBox.appendChild(missLbl);
      const chips = document.createElement("div");
      chips.className = "kw-chips";
      jdResult.missing.forEach((kw) => {
        const c = document.createElement("span");
        c.className = "kw-chip miss";
        c.textContent = kw;
        chips.appendChild(c);
      });
      jdBox.appendChild(chips);
    }

    if (jdResult.matched.length) {
      const hitLbl = document.createElement("div");
      hitLbl.style.fontSize = "12px";
      hitLbl.style.fontWeight = "600";
      hitLbl.textContent = `Matched keywords (${jdResult.matched.length}):`;
      jdBox.appendChild(hitLbl);
      const chips = document.createElement("div");
      chips.className = "kw-chips";
      jdResult.matched.forEach((kw) => {
        const c = document.createElement("span");
        c.className = "kw-chip hit";
        c.textContent = kw;
        chips.appendChild(c);
      });
      jdBox.appendChild(chips);
    }
  }

  root.appendChild(jdBox);

  // 4. ATS Plain-Text Reading Order Preview
  const atsBox = document.createElement("div");
  atsBox.className = "analyzer-box";
  const atsH = document.createElement("h3");
  atsH.textContent = "ATS Plain-Text Extraction Order";
  atsBox.appendChild(atsH);
  const pre = document.createElement("pre");
  pre.className = "ats-preview-pre";
  pre.textContent = extractAtsReadingOrder(current, activeFormatId);
  atsBox.appendChild(pre);
  root.appendChild(atsBox);

  analyzerPane.replaceChildren(root);
}

/* ---------------- Multi-Profile Management ---------------- */
function refreshProfileSelect() {
  const active = store.getActiveProfile();
  const list = store.listProfiles();
  profileSelect.replaceChildren();
  list.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    profileSelect.appendChild(opt);
  });
  if (active) profileSelect.value = active.id;
}

function loadProfileIntoEditor(profile) {
  if (!profile) return;
  activeDensity = profile.density || "standard";
  activeFontScale = Number(profile.fontScale) || 100;
  activeFontFamily = profile.fontFamily || "default";
  activeAccentColor = profile.accentColor || "";
  activeExportMode = profile.exportMode || "visual";
  activeGermanLang = profile.germanLang || "en";
  showGermanSignature = Boolean(profile.showGermanSignature);
  setActiveFormat(profile.formatId || "original", { persist: false, rerender: false });
  applyVisualPreferences();
  input.value = profile.json;
  if (!apply(profile.json, { save: false, recordSnapshot: true })) {
    input.value = DEFAULT_JSON;
    apply(DEFAULT_JSON, { save: false, recordSnapshot: true });
  }
  refreshProfileSelect();
}

profileSelect.addEventListener("change", () => {
  const target = store.switchProfile(profileSelect.value);
  loadProfileIntoEditor(target);
  toast("Switched to profile “" + target.name + "”");
});

$("profile-new-btn").onclick = () => {
  closeMenus();
  const name = prompt("Name for the new resume profile:", "Tailored Role");
  if (!name) return;
  const created = store.createProfile(name, { copyCurrent: true });
  loadProfileIntoEditor(created);
  toast("Created profile “" + created.name + "”");
};

const presetModal = $("preset-modal");
const presetList = $("preset-list");

function openPresetPicker() {
  closeMenus();
  presetList.replaceChildren();
  ROLE_PRESETS.forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-card";
    const strong = document.createElement("strong");
    strong.textContent = preset.label;
    const small = document.createElement("small");
    small.textContent = preset.description;
    btn.append(strong, small);
    btn.onclick = () => {
      const created = store.createProfile(preset.label, { copyCurrent: false });
      store.updateActive({ json: formatResumeJSON(preset.data) });
      loadProfileIntoEditor(store.getActiveProfile());
      presetModal.close();
      toast(`Created profile from “${preset.label}” preset.`);
    };
    presetList.appendChild(btn);
  });
  presetModal.showModal();
}

$("profile-preset-btn").onclick = openPresetPicker;
$("preset-close-btn").onclick = () => presetModal.close();
$("preset-cancel-btn").onclick = () => presetModal.close();
presetModal.addEventListener("click", (e) => {
  if (e.target === presetModal) presetModal.close();
});

/* ---------------- Compare Profiles Modal ---------------- */
const compareModal = $("compare-modal");
const compareSelect = $("compare-base-select");
const compareResults = $("compare-results");

function renderProfileComparison() {
  if (!current) return;
  const baseId = compareSelect.value;
  let baseData = {};
  if (baseId === "__default__") {
    baseData = parseJsonRelaxed(DEFAULT_JSON).data;
  } else {
    const prof = store.getProfileById(baseId);
    try {
      baseData = prof ? parseJsonRelaxed(prof.json).data : {};
    } catch (_) {
      baseData = {};
    }
  }
  const { identical, changes } = diffProfiles(baseData, current);
  compareResults.replaceChildren();
  if (identical) {
    const msg = document.createElement("div");
    msg.className = "compare-item";
    msg.textContent = "No content differences found between these two versions.";
    compareResults.appendChild(msg);
    return;
  }
  changes.forEach((ch) => {
    const item = document.createElement("div");
    item.className = "compare-item " + ch.kind;
    const title = document.createElement("strong");
    title.textContent = ch.section + ": ";
    item.append(title, document.createTextNode(ch.detail));
    compareResults.appendChild(item);
  });
}

$("profile-compare-btn").onclick = () => {
  closeMenus();
  const active = store.getActiveProfile();
  compareSelect.replaceChildren();
  store.listProfiles().forEach((p) => {
    if (active && p.id === active.id) return;
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    compareSelect.appendChild(opt);
  });
  const defOpt = document.createElement("option");
  defOpt.value = "__default__";
  defOpt.textContent = "Original Default Template";
  compareSelect.appendChild(defOpt);
  renderProfileComparison();
  compareModal.showModal();
};

compareSelect.addEventListener("change", renderProfileComparison);
$("compare-close-btn").onclick = () => compareModal.close();
$("compare-done-btn").onclick = () => compareModal.close();
compareModal.addEventListener("click", (e) => {
  if (e.target === compareModal) compareModal.close();
});

$("profile-rename-btn").onclick = () => {
  const active = store.getActiveProfile();
  const name = prompt("Rename current profile:", active ? active.name : "");
  if (!name) return;
  const updated = store.renameProfile(active.id, name);
  if (updated) {
    refreshProfileSelect();
    toast("Renamed profile to “" + updated.name + "”");
  }
};

$("profile-delete-btn").onclick = () => {
  closeMenus();
  const active = store.getActiveProfile();
  if (store.listProfiles().length <= 1) {
    return toast("At least one resume profile must remain.", "warn");
  }
  if (!confirm(`Delete profile “${active.name}”?`)) return;
  if (store.deleteProfile(active.id)) {
    loadProfileIntoEditor(store.getActiveProfile());
    toast("Profile deleted.");
  }
};

$("backup-export-btn").onclick = () => {
  closeMenus();
  const json = store.exportAllBackup();
  const blob = new Blob([json], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "resume-builder-backup.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Exported all profiles backup.");
};

$("backup-import-btn").onclick = () => {
  closeMenus();
  $("backup-file-input").click();
};

$("backup-file-input").onchange = (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const { importedCount, activeProfile } = store.importBackup(String(r.result));
      loadProfileIntoEditor(activeProfile);
      toast(`Imported ${importedCount} profile(s) from backup.`);
    } catch (err) {
      toast("Backup import failed: " + err.message, "error");
    }
  };
  r.readAsText(f);
};

/* ---------------- Editor Actions & Shortcuts ---------------- */
let inputTimer;
input.addEventListener("input", () => {
  updateCounter();
  clearTimeout(inputTimer);
  inputTimer = setTimeout(() => apply(input.value), 300);
});

input.addEventListener("paste", (e) => {
  const pasted = e.clipboardData && e.clipboardData.getData("text");
  if (!pasted || !pasted.includes("```")) return;
  const replacingAll =
    input.selectionStart === 0 && input.selectionEnd === input.value.length;
  if (!replacingAll && input.value.trim() !== "") return;
  try {
    const formatted = formatResumeJSON(pasted);
    e.preventDefault();
    input.value = formatted;
    apply(formatted);
    toast("Stripped markdown code fences and formatted pasted JSON.");
  } catch (_) {}
});

$("undo-btn").onclick = () => {
  const prev = store.undoSnapshot();
  if (!prev) return;
  input.value = prev;
  apply(prev, { save: true, recordSnapshot: false });
  toast("Reverted to previous snapshot");
};

$("format-btn").onclick = () => {
  try {
    const formatted = formatResumeJSON(input.value);
    input.value = formatted;
    apply(formatted);
    toast("JSON formatted & validated successfully");
  } catch (e) {
    toast("Invalid JSON: " + e.message, "error");
  }
};

$("copy-btn").onclick = async () => {
  closeMenus();
  const ok = await copyText(input.value);
  toast(
    ok ? "JSON copied to clipboard" : "Copy failed — select text and press Ctrl/Cmd+C.",
    ok ? "" : "error"
  );
};

$("share-link-btn").onclick = async () => {
  closeMenus();
  if (!current) return toast("Fix JSON errors before creating a share link.", "error");
  try {
    const encoded = encodeSharePayload({
      formatId: activeFormatId,
      density: activeDensity,
      fontScale: activeFontScale,
      fontFamily: activeFontFamily,
      accentColor: activeAccentColor,
      data: current
    });
    const shareUrl = location.origin + location.pathname + "#r=" + encoded;
    const ok = await copyText(shareUrl);
    if (!ok) return toast("Could not copy share URL.", "error");
    toast(
      shareUrl.length > 8000
        ? "Share link copied (large resume — some browsers/apps may truncate long URLs)."
        : "Shareable draft link copied to clipboard!"
    );
  } catch (err) {
    toast("Could not encode share link: " + err.message, "error");
  }
};

$("fix-urls-btn").onclick = () => {
  closeMenus();
  if (!current) return toast("Fix JSON errors first.", "error");
  const { data, fixedCount } = normalizeResumeUrls(current);
  if (!fixedCount) return toast("All resume URLs already include a valid protocol.");
  const formatted = formatResumeJSON(data);
  input.value = formatted;
  apply(formatted);
  toast(`Added https:// to ${fixedCount} URL field(s).`);
};

/* ---------------- AI Prompt Modal ---------------- */
const promptModal = $("prompt-modal");
const promptJdInput = $("prompt-jd-input");
const promptOutput = $("prompt-output");

function updatePromptModalText() {
  const fn = promptMode === "cover" ? buildCoverLetterPrompt : buildTailoringPrompt;
  promptOutput.value = fn({
    formatId: activeFormatId,
    currentJson: input.value,
    jobDescription: promptJdInput.value
  });
}

function setPromptMode(mode) {
  promptMode = mode;
  $("prompt-mode-resume").setAttribute("aria-selected", String(mode === "resume"));
  $("prompt-mode-cover").setAttribute("aria-selected", String(mode === "cover"));
  updatePromptModalText();
}

$("prompt-mode-resume").onclick = () => setPromptMode("resume");
$("prompt-mode-cover").onclick = () => setPromptMode("cover");

$("prompt-btn").onclick = () => {
  promptJdInput.value = lastJdText;
  setPromptMode(promptMode);
  promptModal.showModal();
};
promptJdInput.addEventListener("input", () => {
  lastJdText = promptJdInput.value;
  updatePromptModalText();
});
$("prompt-copy-btn").onclick = async () => {
  const ok = await copyText(promptOutput.value);
  toast(
    ok
      ? "Country-tailored AI prompt copied! Paste into ChatGPT / Claude / Gemini, then paste returned JSON here."
      : "Could not access clipboard.",
    ok ? "" : "error"
  );
  if (ok) promptModal.close();
};
$("prompt-close-btn").onclick = () => promptModal.close();
$("prompt-cancel-btn").onclick = () => promptModal.close();
promptModal.addEventListener("click", (e) => {
  if (e.target === promptModal) promptModal.close();
});

$("reset-btn").onclick = () => {
  closeMenus();
  if (!confirm("Reset the current profile to the original default content? Your edits will be lost.")) {
    return;
  }
  const reset = store.resetActiveToDefault();
  input.value = reset.json;
  apply(reset.json, { save: false });
  toast("Resume reset to the original template");
};

$("save-btn").onclick = () => {
  closeMenus();
  const blob = new Blob([input.value], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "resume.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Saved resume.json");
};

$("load-btn").onclick = () => {
  closeMenus();
  $("file-input").click();
};

function loadFile(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    input.value = String(r.result);
    apply(input.value);
    toast("Loaded " + f.name);
  };
  r.readAsText(f);
}

$("file-input").onchange = (e) => {
  loadFile(e.target.files[0]);
  e.target.value = "";
};

$("toggle-editor").onclick = () => {
  const ed = $("editor");
  const hidden = ed.classList.toggle("hidden");
  $("toggle-editor").querySelector("span").textContent = hidden ? "Show Editor" : "Hide Editor";
  fit();
};

/* ---------------- Preview Zoom + Accurate Page-Break Guides ---------------- */
let zoomMode = "fit";
let zoomVal = 1;

function drawGuides() {
  const g = $("guides");
  g.replaceChildren();
  const content = resumeEl.querySelector(".content");
  if (!content) return;
  const contentPt = content.offsetHeight * 0.75;
  const printableH = activePageSpec.printableHeightPt;
  const topMargin = activePageSpec.marginsPt[0];
  const pages = Math.max(1, Math.ceil(contentPt / printableH));
  for (let k = 1; k < pages; k++) {
    const line = document.createElement("div");
    line.className = "guide";
    line.style.top = topMargin + k * printableH + "pt";
    const lbl = document.createElement("span");
    lbl.textContent = "Page " + (k + 1);
    line.appendChild(lbl);
    g.appendChild(line);
  }
}

function fit() {
  const box = $("preview-fit");
  box.style.zoom = 1;
  const ws = $("workspace");
  const cs = getComputedStyle(ws);
  const inner = ws.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ed = $("editor");
  const side =
    ed.classList.contains("hidden") || getComputedStyle(ed).display === "none"
      ? 0
      : ed.offsetWidth + 20;
  const room = Math.max(260, inner - side);
  const w = resumeEl.offsetWidth || 794;
  const fitScale = Math.min(1, room / w);
  zoomVal = zoomMode === "fit" ? fitScale : zoomVal;
  box.style.zoom = zoomVal;
  $("zoom-label").textContent = Math.round(zoomVal * 100) + "%";
  drawGuides();
}

function setZoom(v) {
  zoomMode = "manual";
  zoomVal = Math.min(1.6, Math.max(0.4, v));
  fit();
}

$("zoom-in").onclick = () => setZoom(zoomVal + 0.1);
$("zoom-out").onclick = () => setZoom(zoomVal - 0.1);
$("zoom-fit").onclick = () => {
  zoomMode = "fit";
  fit();
};
window.addEventListener("resize", fit);

/* ---------------- Print & Word (.docx) Export ---------------- */
const baseDocName = () =>
  (str(current && current.name).trim().replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") ||
    "Resume") +
  (activeFormatId === "original" ? "" : "_" + activeFormatId.toUpperCase());
const fileName = (ext = "pdf") => baseDocName() + "_Resume." + ext;

let printThemeState = null;
function prepareLightExport() {
  printThemeState = document.documentElement.getAttribute("data-theme");
  document.documentElement.setAttribute("data-theme", "light");
  document.documentElement.style.colorScheme = "light";
}
function cleanupLightExport() {
  if (printThemeState) {
    document.documentElement.setAttribute("data-theme", printThemeState);
  }
  document.documentElement.style.colorScheme = "";
  printThemeState = null;
}
window.addEventListener("beforeprint", prepareLightExport);
window.addEventListener("afterprint", cleanupLightExport);

function openPrintDialog() {
  const old = document.title;
  document.title = baseDocName() + "_Resume";
  prepareLightExport();
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      document.title = old;
      cleanupLightExport();
    }, 500);
  }, 50);
}
$("print-btn").onclick = openPrintDialog;

(window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(() => loadDocxLib(), {
  timeout: 4000
});

async function handleWordExport() {
  const btn = $("word-btn");
  const lbl = $("word-label");
  btn.disabled = true;
  const oldText = lbl.textContent;
  lbl.textContent = "Generating (.docx)…";

  try {
    const docxLib = await loadDocxLib();
    if (!docxLib) {
      exportWordHtmlFallback(resumeEl, current, activeFormatId, fileName, activeFontFamily);
      toast("Word document (.doc) downloaded — ready for manual edits in Word or Google Docs");
      return;
    }

    const blob = await generateDocxBlob(docxLib, current, {
      formatId: activeFormatId,
      germanLang: activeGermanLang,
      fontFamily: activeFontFamily
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName("docx");
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Word document (.docx) downloaded — ready for manual edits in Word or Google Docs");
  } catch (err) {
    toast("Docx generation failed, falling back to Word .doc: " + err.message, "warn");
    exportWordHtmlFallback(resumeEl, current, activeFormatId, fileName, activeFontFamily);
  } finally {
    btn.disabled = false;
    lbl.textContent = oldText;
  }
}
$("word-btn").onclick = handleWordExport;

/* ---------------- UI Behaviours & Modals ---------------- */
const guideModal = $("guide-modal");
const guideDynamic = $("guide-dynamic");
let guideSelectedId = "us";

function renderCountryGuideDetails(countryId) {
  if (!guideDynamic) return;
  const profiles = Object.values(RESUME_FORMATS);
  const selected =
    RESUME_FORMATS[countryId] || RESUME_FORMATS[activeFormatId] || profiles[0];
  guideSelectedId = selected.id;

  const root = document.createElement("div");
  root.style.display = "flex";
  root.style.flexDirection = "column";
  root.style.gap = "10px";

  const tabs = document.createElement("div");
  tabs.className = "guide-tabs";
  profiles.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn sm" + (p.id === selected.id ? " active" : "");
    btn.textContent = `${p.flag} ${p.label}`;
    btn.onclick = () => renderCountryGuideDetails(p.id);
    tabs.appendChild(btn);
  });
  root.appendChild(tabs);

  const g = selected.guidance || {};
  const card = document.createElement("div");
  card.className = "guide-detail-card";

  const head = document.createElement("div");
  head.className = "guide-detail-head";
  const titleWrap = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = `${selected.flag} ${selected.label} — ${selected.documentName} (${selected.page.size}, ${g.length || ""})`;
  const meta = document.createElement("div");
  meta.style.fontSize = "12px";
  meta.style.color = "var(--muted)";
  meta.textContent = `Spelling: ${g.spellingConvention || "English"} · Dates: ${g.dateFormat || "Month YYYY"} · Order: ${selected.sections.order.join(" → ")}`;
  titleWrap.append(title, meta);

  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.className = "btn sm primary";
  applyBtn.textContent =
    activeFormatId === selected.id ? "Currently Active" : `Apply ${selected.label} Format`;
  applyBtn.disabled = activeFormatId === selected.id;
  applyBtn.onclick = () => {
    setActiveFormat(selected.id);
    toast(`Applied ${selected.label} resume format.`);
    guideModal.close();
  };
  head.append(titleWrap, applyBtn);
  card.appendChild(head);

  const grid = document.createElement("div");
  grid.className = "guide-detail-grid";

  const makeListCol = (headingText, items) => {
    const col = document.createElement("div");
    const h = document.createElement("strong");
    h.textContent = headingText;
    const ul = document.createElement("ul");
    (items || []).slice(0, 5).forEach((txt) => {
      const li = document.createElement("li");
      li.textContent = txt;
      ul.appendChild(li);
    });
    col.append(h, ul);
    return col;
  };

  grid.append(
    makeListCol("Generally Include", g.includeByDefault),
    makeListCol("Generally Omit", g.generallyOmit),
    makeListCol("Bullet & Editorial Style", g.bulletStyle),
    makeListCol("Key Notes", g.notes)
  );
  card.appendChild(grid);
  root.appendChild(card);

  guideDynamic.replaceChildren(root);
}

if (guideModal && $("guide-btn")) {
  $("guide-btn").onclick = () => {
    renderCountryGuideDetails(
      activeFormatId === "original" ? "india" : activeFormatId
    );
    guideModal.showModal();
  };
  $("guide-close-btn").onclick = () => guideModal.close();
  $("guide-got-it-btn").onclick = () => guideModal.close();
  guideModal.addEventListener("click", (e) => {
    if (e.target === guideModal) guideModal.close();
  });
}

function closeMenus() {
  document.querySelectorAll("details.menu[open]").forEach((d) => d.removeAttribute("open"));
}
document.addEventListener("click", (e) => {
  if (!e.target.closest("details.menu")) closeMenus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenus();
});
document.querySelectorAll("details.menu").forEach((d) =>
  d.addEventListener("toggle", () => {
    if (d.open) {
      document
        .querySelectorAll("details.menu[open]")
        .forEach((o) => o !== d && o.removeAttribute("open"));
    }
  })
);

const THEME_KEY = "resume-theme";
function setTheme(t) {
  if (t) document.documentElement.setAttribute("data-theme", t);
  $("theme-icon").setAttribute("href", t === "dark" ? "#i-sun" : "#i-moon");
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch (_) {}
}
(function () {
  let t = null;
  try {
    t = localStorage.getItem(THEME_KEY);
  } catch (_) {}
  if (t !== "light" && t !== "dark") {
    t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  setTheme(t);
})();
$("theme-btn").onclick = () =>
  setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");

function setView(v) {
  $("workspace").dataset.view = v;
  $("tab-edit").setAttribute("aria-selected", v === "edit");
  $("tab-preview").setAttribute("aria-selected", v === "preview");
  fit();
}
$("tab-edit").onclick = () => setView("edit");
$("tab-preview").onclick = () => setView("preview");

input.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    const s0 = input.selectionStart;
    const e0 = input.selectionEnd;
    input.setRangeText("  ", s0, e0, "end");
    input.dispatchEvent(new Event("input"));
  }
});

statusEl.addEventListener("click", () => {
  if (errPos == null) return;
  input.focus();
  input.setSelectionRange(errPos, Math.min(errPos + 1, input.value.length));
  const lineNo = input.value.slice(0, errPos).split("\n").length;
  input.scrollTop = Math.max(0, (lineNo - 4) * 20);
});

const editorEl = $("editor");
let dragDepth = 0;
document.addEventListener("dragenter", (e) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) {
    e.preventDefault();
    dragDepth++;
    editorEl.classList.add("dragging");
  }
});
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) {
    e.preventDefault();
  }
});
document.addEventListener("dragleave", () => {
  dragDepth--;
  if (dragDepth <= 0) {
    dragDepth = 0;
    editorEl.classList.remove("dragging");
  }
});
document.addEventListener("drop", (e) => {
  dragDepth = 0;
  editorEl.classList.remove("dragging");
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  loadFile(e.dataTransfer.files[0]);
});

const TEMPLATES = {
  experience: {
    role: "Job Title",
    company: "Company",
    location: "City",
    dates: "Jan 2024 – Present",
    bullets: ["Achievement or responsibility with a measurable result."]
  },
  projects: {
    title: "Project Name — short description",
    link: "",
    url: "",
    tech: "Tool A · Tool B",
    bullets: ["What you built and the outcome."]
  },
  education: {
    degree: "Degree",
    year: "2026",
    institution: "Institution, City",
    gradeLabel: "cgpa:",
    grade: ""
  },
  certifications: "Certification name",
  languages: { name: "English", level: "Fluent" },
  github: {
    link: "github.com/username",
    url: "https://github.com/username",
    text: "One sentence about your profile."
  },
  custom: { heading: "ACHIEVEMENTS", bullets: ["Achievement one."] }
};

document.querySelectorAll("[data-add]").forEach((btn) =>
  btn.addEventListener("click", () => {
    closeMenus();
    let d;
    try {
      d = parseJsonRelaxed(input.value).data;
    } catch (_) {
      return toast("Fix the JSON error first, then add a section.", "error");
    }
    if (!isObj(d)) return toast("Top level must be a JSON object.", "error");
    const k = btn.dataset.add;
    const tpl = JSON.parse(JSON.stringify(TEMPLATES[k]));
    if (k === "github") {
      if (d.github) return toast("GitHub section already exists.");
      d.github = tpl;
    } else {
      if (!Array.isArray(d[k])) d[k] = [];
      d[k].push(tpl);
    }
    input.value = formatResumeJSON(d);
    apply(input.value);
    const idx = input.value.lastIndexOf(k === "custom" ? '"heading"' : '"' + k + '"');
    if (idx >= 0) {
      input.focus();
      input.setSelectionRange(idx, idx);
      input.scrollTop = Math.max(
        0,
        (input.value.slice(0, idx).split("\n").length - 3) * 20
      );
    }
    toast("Added “" + k + "” — edit the placeholder text.");
  })
);

document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "s") {
    e.preventDefault();
    $("word-btn").click();
  } else if (k === "p") {
    e.preventDefault();
    $("print-btn").click();
  }
});

/* ---------------- Init ---------------- */
function importShareHashIfPresent() {
  if (!location.hash || !location.hash.startsWith("#r=")) return false;
  try {
    const payload = decodeSharePayload(location.hash.slice(3));
    if (!payload || !isObj(payload.data)) return false;
    const name = (str(payload.data.name).trim() || "Shared") + " (Shared)";
    const created = store.createProfile(name, { copyCurrent: false });
    store.updateActive({
      json: formatResumeJSON(payload.data),
      formatId: payload.formatId || "original",
      density: payload.density || "standard",
      fontScale: Number(payload.fontScale) || 100,
      fontFamily: payload.fontFamily || "default",
      accentColor: payload.accentColor || ""
    });
    history.replaceState(null, "", location.pathname + location.search);
    loadProfileIntoEditor(store.getActiveProfile());
    toast(`Imported shared resume into new profile “${created.name}”.`);
    return true;
  } catch (_) {
    toast("Could not decode shared resume link.", "warn");
    return false;
  }
}

if (!importShareHashIfPresent()) {
  loadProfileIntoEditor(store.getActiveProfile());
}
if (store.hasNewerDefaultTemplate()) {
  toast("Updated default template available via ⋯ → Reset to original (your edits were preserved).");
}
updateCounter();
if (window.innerWidth <= 960) setView("preview");
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
fit();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
