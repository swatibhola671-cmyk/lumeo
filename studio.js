// Lumeo — studio page logic
// Handles mode switching, the generation form, talking to the backend
// (/api/generate + /api/status), and a local generation history.

(function () {
  const HISTORY_KEY = "lumeo-history";
  const POLL_INTERVAL_MS = 3000;
  const MAX_WAIT_MS = 6 * 60 * 1000; // 6 minutes — video jobs can take a while

  const state = {
    mode: "image",
    referenceImage: null, // data URL string, or null
    config: null,
  };

  // ---- DOM references --------------------------------------------------
  const form = document.getElementById("generate-form");
  const promptEl = document.getElementById("prompt");
  const charCount = document.getElementById("char-count");
  const modeTabs = document.querySelectorAll(".mode-tabs button");
  const aspectGroup = document.getElementById("aspect-group");
  const durationField = document.getElementById("duration-field");
  const durationGroup = document.getElementById("duration-group");
  const uploadBox = document.getElementById("upload-box");
  const referenceLabel = document.getElementById("reference-label");
  const generateBtn = document.getElementById("generate-btn");
  const outputStage = document.getElementById("output-stage");
  const resultExtra = document.getElementById("result-extra");
  const clearBtn = document.getElementById("clear-btn");
  const historyGrid = document.getElementById("history-grid");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const configAlert = document.getElementById("config-alert");
  const modelLabel = document.getElementById("model-label");

  const EMPTY_STAGE_HTML = `
    <div class="output-empty" id="output-empty">
      <div class="frame" aria-hidden="true"></div>
      <h3>Nothing generated yet</h3>
      <p>Write a prompt, choose your settings, and select Generate. Your result will appear here.</p>
    </div>
  `;

  init();

  // -----------------------------------------------------------------------
  async function init() {
    // Prefill the prompt if the landing page passed one via ?prompt=
    const params = new URLSearchParams(window.location.search);
    const promptParam = params.get("prompt");
    if (promptParam) {
      promptEl.value = promptParam;
    }
    updateCharCount();

    // Check whether the server has a Replicate token configured.
    try {
      const res = await fetch("/api/config");
      const data = await res.json();
      state.config = data;
      if (!data.ready) configAlert.hidden = false;
      updateModelLabel();
    } catch {
      configAlert.hidden = false;
      configAlert.innerHTML =
        "<strong>Heads up —</strong> could not reach the server. Make sure the Node server is running (<code>npm start</code>).";
    }

    renderHistory();
    bindEvents();
  }

  // -----------------------------------------------------------------------
  function bindEvents() {
    promptEl.addEventListener("input", updateCharCount);

    modeTabs.forEach((btn) => {
      btn.addEventListener("click", () => setMode(btn.dataset.mode));
    });

    aspectGroup.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (chip) setActiveChip(aspectGroup, chip);
    });

    durationGroup.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (chip) setActiveChip(durationGroup, chip);
    });

    bindUploadInput();

    uploadBox.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadBox.style.borderColor = "var(--accent)";
    });
    uploadBox.addEventListener("dragleave", () => {
      uploadBox.style.borderColor = "";
    });
    uploadBox.addEventListener("drop", (e) => {
      e.preventDefault();
      uploadBox.style.borderColor = "";
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) readReferenceFile(file);
    });

    form.addEventListener("submit", handleSubmit);
    clearBtn.addEventListener("click", resetOutput);

    clearHistoryBtn.addEventListener("click", () => {
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
    });
  }

  function bindUploadInput() {
    const input = document.getElementById("reference-image");
    if (input) {
      input.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) readReferenceFile(file);
      });
    }
  }

  // -----------------------------------------------------------------------
  // Mode switching (image <-> video)
  // -----------------------------------------------------------------------
  function setMode(mode) {
    state.mode = mode;

    modeTabs.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    durationField.hidden = mode !== "video";

    // 4:3 / 3:4 are image-only aspect ratios
    const hideForVideo = ["4:3", "3:4"];
    aspectGroup.querySelectorAll(".chip").forEach((chip) => {
      chip.hidden = mode === "video" && hideForVideo.includes(chip.dataset.value);
    });
    const activeAspect = aspectGroup.querySelector(".chip.active");
    if (activeAspect && activeAspect.hidden) {
      const fallback = aspectGroup.querySelector(".chip:not([hidden])");
      if (fallback) setActiveChip(aspectGroup, fallback);
    }

    referenceLabel.textContent =
      mode === "video" ? "Animate this image (optional)" : "Reference image (optional)";

    if (!state.referenceImage) {
      const labelSpan = uploadBox.querySelector("#upload-label");
      if (labelSpan) {
        labelSpan.textContent =
          mode === "video" ? "Upload an image to animate it" : "Click to upload, or drop an image";
      }
    }

    updateModelLabel();
  }

  function updateModelLabel() {
    if (!state.config) return;
    const model = state.mode === "image" ? state.config.imageModel : state.config.videoModel;
    modelLabel.textContent = `Model: ${model}`;
  }

  // -----------------------------------------------------------------------
  // Chip groups
  // -----------------------------------------------------------------------
  function setActiveChip(group, chip) {
    group.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
  }

  function getActiveChipValue(group) {
    const active = group.querySelector(".chip.active");
    return active ? active.dataset.value : null;
  }

  // -----------------------------------------------------------------------
  // Reference image upload
  // -----------------------------------------------------------------------
  function readReferenceFile(file) {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.referenceImage = reader.result;
      renderUploadPreview();
    };
    reader.readAsDataURL(file);
  }

  function renderUploadPreview() {
    if (!state.referenceImage) {
      uploadBox.classList.remove("has-image");
      const placeholder =
        state.mode === "video" ? "Upload an image to animate it" : "Click to upload, or drop an image";
      uploadBox.innerHTML = `
        <span id="upload-label">${placeholder}</span>
        <input type="file" id="reference-image" accept="image/png, image/jpeg, image/webp" />
      `;
      bindUploadInput();
      return;
    }

    uploadBox.classList.add("has-image");
    uploadBox.innerHTML = `
      <img src="${state.referenceImage}" alt="Reference image preview" />
      <button type="button" class="upload-box__remove" aria-label="Remove reference image">✕</button>
    `;
    uploadBox.querySelector(".upload-box__remove").addEventListener("click", (e) => {
      e.stopPropagation();
      state.referenceImage = null;
      renderUploadPreview();
    });
  }

  // -----------------------------------------------------------------------
  // Generation flow
  // -----------------------------------------------------------------------
  async function handleSubmit(e) {
    e.preventDefault();

    const prompt = promptEl.value.trim();
    if (!prompt) return;

    const options = {};
    const aspect = getActiveChipValue(aspectGroup);
    if (aspect) options.aspectRatio = aspect;

    if (state.mode === "video") {
      const duration = getActiveChipValue(durationGroup);
      if (duration) options.duration = Number(duration);
    }

    if (state.referenceImage) {
      options.image = state.referenceImage;
    }

    setLoading(true);
    showLoader();

    try {
      const startRes = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: state.mode, prompt, options }),
      });
      const startData = await startRes.json();
      if (!startRes.ok) throw new Error(startData.error || "Could not start generation.");

      const output = await pollStatus(startData.id);
      showResult(output, { prompt, type: state.mode });
      addToHistory({ id: startData.id, type: state.mode, prompt, output, timestamp: Date.now() });
    } catch (err) {
      showError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function pollStatus(id) {
    const startedAt = Date.now();

    return new Promise((resolve, reject) => {
      const tick = async () => {
        try {
          const res = await fetch(`/api/status/${id}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Could not check generation status.");

          if (data.status === "succeeded") return resolve(data.output);
          if (data.status === "failed" || data.status === "canceled") {
            return reject(new Error(data.error || `Generation ${data.status}.`));
          }

          if (Date.now() - startedAt > MAX_WAIT_MS) {
            return reject(new Error("This is taking longer than expected. Please try again."));
          }

          updateLoaderStatus(data.status, Date.now() - startedAt);
          setTimeout(tick, POLL_INTERVAL_MS);
        } catch (err) {
          reject(err);
        }
      };
      tick();
    });
  }

  // -----------------------------------------------------------------------
  // Rendering: loading, result, error, empty
  // -----------------------------------------------------------------------
  function showLoader() {
    outputStage.innerHTML = `
      <div class="loader">
        <div class="loader__spinner" aria-hidden="true"></div>
        <p class="loader__status" id="loader-status">starting…</p>
      </div>
    `;
    resultExtra.innerHTML = "";
  }

  function updateLoaderStatus(status, elapsedMs) {
    const el = document.getElementById("loader-status");
    if (!el) return;
    const seconds = Math.round(elapsedMs / 1000);
    el.textContent = `${status}… ${seconds}s`;
  }

  function showResult(output, { prompt, type }) {
    const url = getOutputUrl(output);
    if (!url) {
      showError("The model finished but didn't return a usable result.");
      return;
    }

    outputStage.innerHTML =
      type === "video"
        ? `<video src="${url}" controls autoplay loop muted playsinline></video>`
        : `<img src="${url}" alt="${escapeHtml(prompt)}" />`;

    resultExtra.innerHTML = `
      <div class="result-actions">
        <a class="btn btn--primary btn--sm" href="${url}" download target="_blank" rel="noopener">Download</a>
        <a class="btn btn--ghost btn--sm" href="${url}" target="_blank" rel="noopener">Open original</a>
      </div>
      <p class="result-meta">${escapeHtml(prompt)}</p>
    `;
  }

  function showError(message) {
    outputStage.innerHTML = `
      <div class="output-empty">
        <div class="alert" style="text-align: left;">
          <strong>Generation failed —</strong> ${escapeHtml(message)}
        </div>
      </div>
    `;
    resultExtra.innerHTML = "";
  }

  function resetOutput() {
    outputStage.innerHTML = EMPTY_STAGE_HTML;
    resultExtra.innerHTML = "";
  }

  function setLoading(isLoading) {
    generateBtn.disabled = isLoading;
    generateBtn.textContent = isLoading ? "Generating…" : "Generate";
  }

  // -----------------------------------------------------------------------
  // History (stored in this browser only)
  // -----------------------------------------------------------------------
  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
      return [];
    }
  }

  function addToHistory(entry) {
    const history = getHistory();
    history.unshift(entry);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 24)));
    renderHistory();
  }

  function renderHistory() {
    const history = getHistory();

    if (history.length === 0) {
      historyGrid.innerHTML =
        '<p class="history-empty">Your generations will appear here — stored only in this browser.</p>';
      return;
    }

    historyGrid.innerHTML = "";
    history.forEach((item) => {
      const url = getOutputUrl(item.output);
      if (!url) return;

      const el = document.createElement("div");
      el.className = "history-item";
      el.title = item.prompt;
      el.innerHTML =
        item.type === "video"
          ? `<video src="${url}" muted loop playsinline></video>`
          : `<img src="${url}" alt="${escapeHtml(item.prompt)}" loading="lazy" />`;

      el.addEventListener("click", () => {
        if (item.type !== state.mode) setMode(item.type);
        promptEl.value = item.prompt;
        updateCharCount();
        showResult(item.output, { prompt: item.prompt, type: item.type });
      });

      historyGrid.appendChild(el);
    });
  }

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------
  function getOutputUrl(output) {
    if (!output) return null;
    if (typeof output === "string") return output;
    if (Array.isArray(output)) return output[output.length - 1] || null;
    if (typeof output === "object") {
      const value = Object.values(output).find((v) => typeof v === "string");
      return value || null;
    }
    return null;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function updateCharCount() {
    charCount.textContent = String(promptEl.value.length);
  }
})();
