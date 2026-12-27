const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const themeLabel = themeToggle.querySelector(".theme-label");
const input = document.getElementById("claim-input");
const counter = document.getElementById("char-counter");
const form = document.getElementById("verify-form");
const button = document.getElementById("verify-button");
const formError = document.getElementById("form-error");
const results = document.getElementById("results");
const consoleCard = document.querySelector(".console-card");
const samplePills = [...document.querySelectorAll(".sample-pill")];
const radarItems = [...document.querySelectorAll(".radar-item")];
const telemetry = document.getElementById("telemetry");
const telemetryText = document.getElementById("telemetry-text");
const historyList = document.getElementById("history-list");
const historyCount = document.getElementById("history-count");
const historyNote = document.getElementById("history-note");
const datasetCount = document.getElementById("dataset-count");
const trainingDialog = document.getElementById("training-dialog");
const trainingForm = document.getElementById("training-form");
const trainingText = document.getElementById("training-text");
const trainingSubmit = document.getElementById("training-submit");
const trainingMessage = document.getElementById("training-message");
const auditKey = "veritas-audit-history";
const ambientCanvas = document.getElementById("ambient-canvas");
const ambientContext = ambientCanvas.getContext("2d");
const circumference = 2 * Math.PI * 73;
const telemetrySteps = [
  "[01] EXTRACTING KEY CLAIMS...",
  "[02] CROSS-REFERENCING GLOBAL SOURCES...",
  "[03] COMPUTING CREDIBILITY INDEX...",
];
let telemetryTimer;
let telemetryIndex = 0;
let scoreFrame;
let lastAmbientFrame = 0;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ambientColors = {
  current: { line: [226, 224, 216], accent: [189, 77, 53] },
  target: { line: [226, 224, 216], accent: [189, 77, 53] },
};

function readThemeColor(property) {
  const value = getComputedStyle(root).getPropertyValue(property).trim();
  const match = /^#([\da-f]{6})$/i.exec(value);
  if (!match) return [128, 128, 128];
  const color = Number.parseInt(match[1], 16);
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function updateAmbientPalette() {
  ambientColors.target.line = readThemeColor("--line");
  ambientColors.target.accent = readThemeColor("--accent");
}

function rgba(color, alpha) {
  return `rgba(${color.map(Math.round).join(",")},${alpha})`;
}

function drawAmbientFrame(now) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dark = root.dataset.theme === "dark";
  const blend = reduceMotion ? 1 : .045;
  ["line", "accent"].forEach((key) => {
    ambientColors.current[key] = ambientColors.current[key].map(
      (value, index) => value + (ambientColors.target[key][index] - value) * blend,
    );
  });

  ambientContext.clearRect(0, 0, width, height);
  const gap = 28;
  ambientContext.fillStyle = rgba(ambientColors.current.line, dark ? .58 : .72);
  ambientContext.beginPath();
  for (let x = gap / 2; x < width; x += gap) {
    for (let y = gap / 2; y < height; y += gap) {
      ambientContext.moveTo(x + .8, y);
      ambientContext.arc(x, y, .8, 0, Math.PI * 2);
    }
  }
  ambientContext.fill();

  if (!reduceMotion) {
    const sweepX = ((now * .035) % (width + 180)) - 90;
    const accent = ambientColors.current.accent;
    const glow = ambientContext.createLinearGradient(sweepX - 72, 0, sweepX + 72, 0);
    glow.addColorStop(0, rgba(accent, 0));
    glow.addColorStop(.5, rgba(accent, dark ? .055 : .075));
    glow.addColorStop(1, rgba(accent, 0));
    ambientContext.fillStyle = glow;
    ambientContext.fillRect(sweepX - 72, 0, 144, height);
    ambientContext.fillStyle = rgba(accent, dark ? .48 : .36);
    ambientContext.beginPath();
    for (let x = Math.max(gap / 2, sweepX - 58); x < Math.min(width, sweepX + 58); x += gap) {
      for (let y = gap / 2; y < height; y += gap) {
        const intensity = 1 - Math.abs(x - sweepX) / 58;
        ambientContext.moveTo(x + (.8 + intensity * .7), y);
        ambientContext.arc(x, y, .8 + intensity * .7, 0, Math.PI * 2);
      }
    }
    ambientContext.fill();
  }
}

function resizeAmbientCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  ambientCanvas.width = Math.round(window.innerWidth * ratio);
  ambientCanvas.height = Math.round(window.innerHeight * ratio);
  ambientContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (reduceMotion) drawAmbientFrame(performance.now());
}

function animateAmbient(now) {
  if (now - lastAmbientFrame >= 40) {
    drawAmbientFrame(now);
    lastAmbientFrame = now;
  }
  requestAnimationFrame(animateAmbient);
}

function setTheme(theme) {
  root.dataset.theme = theme;
  const isDark = theme === "dark";
  themeLabel.textContent = isDark ? "DARK" : "LIGHT";
  themeToggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  themeToggle.title = `Switch to ${isDark ? "light" : "dark"} mode`;
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#0D0E11" : "#F7F6F2";
  updateAmbientPalette();
}

const savedTheme = localStorage.getItem("veritas-theme");
setTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : "light");

themeToggle.addEventListener("click", () => {
  const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
  localStorage.setItem("veritas-theme", nextTheme);
});

function updateCounter() {
  counter.firstChild.textContent = input.value.length.toLocaleString();
}

input.addEventListener("input", updateCounter);
samplePills.forEach((pill) => {
  pill.addEventListener("click", () => {
    input.value = pill.dataset.claim;
    updateCounter();
    input.focus();
  });
});

function setLoading(loading) {
  button.disabled = loading;
  button.classList.toggle("is-loading", loading);
  button.querySelector(".button-label").textContent = loading ? "Checking sources…" : "Verify Claim";
  form.setAttribute("aria-busy", String(loading));
  input.disabled = loading;
  samplePills.forEach((pill) => { pill.disabled = loading; });
  radarItems.forEach((item) => { item.disabled = loading; });
  consoleCard.classList.toggle("is-scanning", loading);
  telemetry.hidden = !loading;
  window.clearInterval(telemetryTimer);
  if (loading) {
    telemetryIndex = 0;
    telemetryText.textContent = telemetrySteps[telemetryIndex];
    telemetryTimer = window.setInterval(() => {
      telemetryIndex = (telemetryIndex + 1) % telemetrySteps.length;
      telemetryText.textContent = telemetrySteps[telemetryIndex];
    }, 1450);
  }
}

function verdictDetails(verdict) {
  if (verdict === "MISLEADING CONTEXT") {
    return { title: "Context changes everything.", className: "misleading" };
  }
  if (verdict === "FABRICATED CLAIM") {
    return { title: "The evidence doesn’t support it.", className: "fabricated" };
  }
  return { title: "The record holds up.", className: "authentic" };
}

function animateScore(score) {
  const scoreValue = document.getElementById("score-value");
  const gauge = document.getElementById("gauge-progress");
  const targetOffset = circumference * (1 - score / 100);
  cancelAnimationFrame(scoreFrame);
  gauge.style.strokeDasharray = String(circumference);
  gauge.style.strokeDashoffset = String(circumference);
  scoreValue.textContent = "0";
  if (reduceMotion) {
    gauge.style.strokeDashoffset = String(targetOffset);
    scoreValue.textContent = String(score);
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      gauge.style.strokeDashoffset = String(targetOffset);
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / 1200);
        const eased = 1 - Math.pow(1 - progress, 3);
        scoreValue.textContent = String(Math.round(score * eased));
        if (progress < 1) scoreFrame = requestAnimationFrame(tick);
        else scoreValue.textContent = String(score);
      };
      scoreFrame = requestAnimationFrame(tick);
    });
  });
}

function renderResult(data, options = {}) {
  const score = Math.max(0, Math.min(100, Math.round(data.score)));
  const details = verdictDetails(data.verdict);
  const stamp = document.getElementById("verdict-stamp");
  stamp.textContent = data.verdict;
  stamp.className = `verdict-stamp ${details.className}`;
  document.getElementById("verdict-title").textContent = details.title;
  document.getElementById("summary-text").textContent = data.summary;
  document.getElementById("verdict-time").textContent = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const reasonList = document.getElementById("reason-list");
  reasonList.replaceChildren();
  data.reasons.forEach((reason, index) => {
    const item = document.createElement("li");
    item.style.animationDelay = `${420 + index * 100}ms`;
    const number = document.createElement("span");
    number.className = "reason-number";
    number.textContent = String(index + 1).padStart(2, "0");
    const text = document.createElement("span");
    text.textContent = reason;
    item.append(number, text);
    reasonList.append(item);
  });

  const sourcesList = document.getElementById("sources-list");
  const sourcesEmpty = document.getElementById("sources-empty");
  const sourcesFootnote = document.querySelector(".sources-footnote");
  sourcesList.replaceChildren();
  const safeSources = (Array.isArray(data.sources) ? data.sources : []).filter((source) => {
    try {
      const url = new URL(source.url);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  });
  safeSources.forEach((source, index) => {
    const link = document.createElement("a");
    link.className = "source-link";
    link.style.animationDelay = `${500 + Math.min(index, 5) * 90}ms`;
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const textWrap = document.createElement("span");
    const title = document.createElement("span");
    title.className = "source-title";
    title.textContent = source.title || new URL(source.url).hostname;
    const url = document.createElement("span");
    url.className = "source-url";
    url.textContent = source.url;
    textWrap.append(title, url);
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("class", "external-icon");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M6 3H3v10h10v-3M8 3h5v5M13 3 7 9");
    icon.append(path);
    link.append(textWrap, icon);
    sourcesList.append(link);
  });
  sourcesEmpty.hidden = safeSources.length > 0;
  sourcesFootnote.textContent = "Links open in a new tab. Read each source in context.";
  results.classList.remove("is-revealing");
  results.hidden = false;
  void results.offsetWidth;
  results.classList.add("is-revealing");

  const provenance = document.getElementById("dossier-provenance");
  provenance.textContent = options.provenance || "LIVE VERIFICATION";
  document.getElementById("analysis-stamp").textContent =
    options.analysisLabel || `LIVE SEARCH · ${safeSources.length} SOURCE${safeSources.length === 1 ? "" : "S"}`;
  document.getElementById("verdict-stamp").classList.add("is-stamped");
  animateScore(score);
  results.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function showHistoryMessage(message) {
  historyNote.textContent = message;
  historyNote.hidden = !message;
}

function readAuditHistory() {
  let saved;
  try {
    saved = localStorage.getItem(auditKey);
  } catch (error) {
    showHistoryMessage("Browser storage is unavailable; checks cannot be retained between visits.");
    console.warn("Unable to access local verification history.", error);
    return [];
  }
  if (!saved) return [];
  try {
    const entries = JSON.parse(saved);
    if (!Array.isArray(entries)) throw new TypeError("Audit history must be a list.");
    return entries.filter((entry) =>
      entry && typeof entry.id === "string" && typeof entry.claim === "string" &&
      entry.result && typeof entry.result.score === "number" &&
      typeof entry.result.verdict === "string",
    );
  } catch (error) {
    showHistoryMessage("Saved audit data could not be read. New checks can still be recorded.");
    console.warn("Unable to read local verification history.", error);
    return [];
  }
}

function renderAuditHistory() {
  const entries = readAuditHistory();
  historyCount.textContent = String(entries.length).padStart(2, "0");
  historyList.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "No completed checks yet. Verified claims will appear here.";
    historyList.append(empty);
    return;
  }
  entries.forEach((entry) => {
    const item = document.createElement("button");
    item.className = "history-entry";
    item.type = "button";
    item.dataset.historyId = entry.id;
    const copy = document.createElement("span");
    copy.className = "history-entry-copy";
    const claim = document.createElement("span");
    claim.className = "history-claim";
    claim.textContent = entry.claim;
    const meta = document.createElement("span");
    meta.className = "history-meta";
    const date = new Date(entry.createdAt);
    const dateText = Number.isNaN(date.getTime()) ? "SAVED CHECK" : date.toLocaleString();
    meta.textContent = `${entry.result.verdict} · ${dateText}`;
    copy.append(claim, meta);
    const score = document.createElement("span");
    score.className = "history-score";
    if (entry.result.score < 40) score.classList.add("score-low");
    else if (entry.result.score < 70) score.classList.add("score-mid");
    score.textContent = `${Math.round(entry.result.score)}%`;
    item.append(copy, score);
    historyList.append(item);
  });
}

function saveAuditEntry(claim, result) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    claim,
    createdAt: new Date().toISOString(),
    result: {
      score: result.score,
      verdict: result.verdict,
      summary: result.summary,
      reasons: result.reasons,
      sources: result.sources,
    },
  };
  try {
    const entries = readAuditHistory();
    localStorage.setItem(auditKey, JSON.stringify([entry, ...entries]));
    showHistoryMessage("");
    renderAuditHistory();
  } catch (error) {
    showHistoryMessage("This check is not saved: browser storage is unavailable or full.");
    console.warn("Unable to save verification history.", error);
  }
}

async function readVerificationResponse(response) {
  const responseText = await response.text();
  if (response.status === 405) {
    throw new Error("This server does not allow POST /api/verify. Start this project with `python -m uvicorn main:app --reload`, then refresh the page.");
  }
  if (!responseText.trim()) {
    const kind = response.ok ? "empty response" : "empty error response";
    throw new Error(`Verification service returned an ${kind} (HTTP ${response.status}). Please try again.`);
  }
  let data = null;
  try {
    data = JSON.parse(responseText);
  } catch {
    const kind = response.ok ? "invalid" : "unreadable error";
    throw new Error(`Verification service returned an ${kind} response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "";
    throw new Error(detail || `Verification service returned HTTP ${response.status}. Please try again.`);
  }
  if (!data || typeof data.score !== "number" || typeof data.verdict !== "string" ||
      typeof data.summary !== "string" || !Array.isArray(data.reasons) || !Array.isArray(data.sources)) {
    throw new Error(`Verification service returned an empty or incomplete response (HTTP ${response.status}).`);
  }
  return data;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
    formError.textContent = "Paste a claim or article excerpt to begin.";
    formError.hidden = false;
    input.focus();
    return;
  }
  formError.hidden = true;
  setLoading(true);
  try {
    const response = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = await readVerificationResponse(response);
    renderResult(data, { provenance: "LIVE VERIFICATION" });
    saveAuditEntry(text, data);
  } catch (error) {
    formError.textContent = error instanceof TypeError
      ? "Could not reach the verification server. Check that the backend is running, then try again."
      : error instanceof Error ? error.message : "The claim could not be verified. Please try again.";
    formError.hidden = false;
  } finally {
    setLoading(false);
  }
});

radarItems.forEach((item) => {
  item.addEventListener("click", () => {
    input.value = item.dataset.claim;
    updateCounter();
    formError.hidden = true;
    form.requestSubmit();
  });
});

historyList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-history-id]");
  if (!item) return;
  const entry = readAuditHistory().find((saved) => saved.id === item.dataset.historyId);
  if (!entry) {
    showHistoryMessage("That saved check is no longer available.");
    renderAuditHistory();
    return;
  }
  input.value = entry.claim;
  updateCounter();
  formError.hidden = true;
  renderResult(entry.result, {
    provenance: "SAVED AUDIT · REPLAY",
    analysisLabel: `SAVED RESULT · ${(entry.result.sources || []).length} SOURCE${(entry.result.sources || []).length === 1 ? "" : "S"}`,
  });
});

const benchmarkDialog = document.getElementById("benchmark-dialog");
document.getElementById("benchmark-open").addEventListener("click", async () => {
  benchmarkDialog.showModal();
  await loadBenchmark();
});
document.getElementById("benchmark-close").addEventListener("click", () => benchmarkDialog.close());
document.getElementById("benchmark-done").addEventListener("click", () => benchmarkDialog.close());
benchmarkDialog.addEventListener("click", (event) => {
  if (event.target === benchmarkDialog) benchmarkDialog.close();
});

document.getElementById("training-open").addEventListener("click", () => {
  trainingMessage.hidden = true;
  trainingMessage.classList.remove("is-error");
  trainingDialog.showModal();
  trainingText.focus();
});
document.getElementById("training-close").addEventListener("click", () => trainingDialog.close());
trainingDialog.addEventListener("click", (event) => {
  if (event.target === trainingDialog) trainingDialog.close();
});

function setDatasetCount(count) {
  datasetCount.textContent = `DATASET: ${count} SAMPLE${count === 1 ? "" : "S"}`;
  datasetCount.removeAttribute("title");
}

async function parseApiResponse(response, operation) {
  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`${operation} returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((issue) => issue.msg).filter(Boolean).join(" ")
      : data.detail;
    throw new Error(typeof detail === "string" && detail
      ? detail
      : `${operation} failed with HTTP ${response.status}.`);
  }
  return data;
}

async function refreshDatasetCount() {
  try {
    const response = await fetch("/api/stats");
    const data = await parseApiResponse(response, "Dataset stats");
    if (!Number.isInteger(data.total_samples) || data.total_samples < 0) {
      throw new Error("Dataset stats returned an invalid sample count.");
    }
    setDatasetCount(data.total_samples);
  } catch (error) {
    datasetCount.textContent = "DATASET: UNAVAILABLE";
    datasetCount.title = error instanceof Error ? error.message : "Could not load dataset stats.";
    console.error("Could not load dataset stats.", error);
  }
}

async function loadBenchmark() {
  const metricElements = {
    accuracy: document.getElementById("benchmark-accuracy"),
    precision: document.getElementById("benchmark-precision"),
    recall: document.getElementById("benchmark-recall"),
    f1_score: document.getElementById("benchmark-f1"),
  };
  const matrix = document.getElementById("benchmark-confusion");
  const note = document.getElementById("benchmark-note");
  Object.values(metricElements).forEach((element) => { element.textContent = "CALCULATING"; });
  matrix.textContent = "Calculating local holdout metrics…";
  note.textContent = "Metrics use a reproducible 80/20 stratified split of the current dataset.";
  try {
    const response = await fetch("/api/evaluate");
    const data = await parseApiResponse(response, "Benchmark evaluation");
    const metricValues = Object.keys(metricElements);
    if (!metricValues.every((key) => Number.isFinite(data[key])) ||
        !Array.isArray(data.labels) || !Array.isArray(data.confusion_matrix)) {
      throw new Error("Benchmark evaluation returned incomplete metrics.");
    }
    metricValues.forEach((key) => {
      metricElements[key].textContent = data[key].toFixed(3);
    });
    matrix.textContent = `Labels: ${data.labels.join(" · ")}\n${data.confusion_matrix
      .map((row) => row.join("    "))
      .join("\n")}`;
    note.textContent = `${data.train_samples} train / ${data.test_samples} test examples from ${data.total_samples} labeled samples. Results vary as the dataset changes.`;
  } catch (error) {
    Object.values(metricElements).forEach((element) => { element.textContent = "UNAVAILABLE"; });
    matrix.textContent = "The confusion matrix could not be calculated.";
    note.textContent = error instanceof Error ? error.message : "Could not load benchmark metrics.";
    console.error("Could not load benchmark metrics.", error);
  }
}

trainingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = trainingText.value.trim();
  const label = new FormData(trainingForm).get("training-label");
  trainingMessage.hidden = true;
  trainingMessage.classList.remove("is-error");
  trainingSubmit.disabled = true;
  trainingSubmit.textContent = "Retraining…";
  try {
    const response = await fetch("/api/train", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, label }),
    });
    const data = await parseApiResponse(response, "Training request");
    if (data.status !== "ok" || !Number.isInteger(data.total_samples)) {
      throw new Error("Training service returned an incomplete response.");
    }
    setDatasetCount(data.total_samples);
    trainingMessage.textContent = `Example saved and model retrained on ${data.total_samples} labeled samples.`;
    trainingMessage.hidden = false;
    trainingText.value = "";
  } catch (error) {
    trainingMessage.textContent = error instanceof Error
      ? error.message
      : "Could not add the training example. Please try again.";
    trainingMessage.classList.add("is-error");
    trainingMessage.hidden = false;
  } finally {
    trainingSubmit.disabled = false;
    trainingSubmit.textContent = "Add & Retrain Model";
  }
});

document.querySelectorAll(".spotlight-card").forEach((card) => {
  card.addEventListener("pointermove", (event) => {
    const bounds = card.getBoundingClientRect();
    card.style.setProperty("--pointer-x", `${event.clientX - bounds.left}px`);
    card.style.setProperty("--pointer-y", `${event.clientY - bounds.top}px`);
  });
});

function initializeDashboard() {
  renderAuditHistory();
  refreshDatasetCount();
  animateScore(Number(document.getElementById("score-value").textContent));
  document.querySelectorAll(".signal-track span").forEach((bar, index) => {
    bar.style.setProperty("--signal-delay", `${600 + index * 100}ms`);
  });
  document.querySelector(".sources-footnote").textContent = "Sample citations · Open sources in context.";
  resizeAmbientCanvas();
  window.addEventListener("resize", resizeAmbientCanvas, { passive: true });
  if (!reduceMotion) requestAnimationFrame(animateAmbient);
  document.body.classList.add("is-ready");
}

initializeDashboard();
