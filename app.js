(() => {
  const SAMPLE_PAGES = [
    `PAGE 1 — WHOLESALE & CATERING DISPATCH SUMMARY (Q4)
Vendor: Kankerkhera Supply Hub
Invoice Ref: INV-2026-104
Items Dispatched:
- 150ml Paper Tea Cups: 12,000 units @ Rs 0.42/unit = Rs 5,040
- 3-Compartment Buffet Thalis: 2,500 units @ Rs 4.80/unit = Rs 12,000
- Silver Foil Containers (750ml + Lid): 800 units @ Rs 5.50/unit = Rs 4,400
Subtotal: Rs 21,440 | Advance Received: Rs 10,000 | Pending Balance: Rs 11,440`,

    `PAGE 2 — CREDIT TERMS & RECONCILIATION NOTES
Account Limit: Rs 25,000 maximum credit exposure for wedding & banquet accounts.
Previous Ledger Balance: Rs 2,400 carried forward from October settlement.
Current Order Balance: Rs 11,440.
Combined Outstanding Exposure: Rs 13,840 (within Rs 25,000 limit).
Note: Confirm HSN classification on foil lids before final dispatch sign-off.`,

    `PAGE 3 — QUALITY & SLA CHECKLIST
1. Verify carton count per pallet before loading delivery van.
2. Check moisture seal on paper cup sleeves and lid fit on foil trays.
3. Log any damaged units immediately upon arrival at venue.
4. Target dispatch window: 06:30 AM IST for morning catering slots.`
  ];

  // Ephemeral in-memory session connection only — never persisted to localStorage or disk
  const sessionConn = {
    connected: false,
    geminiApiKey: "",
    geminiModel: "gemini-2.5-flash",
    externalCheckUrl: ""
  };

  const state = {
    view: "overview",
    docTitle: "Sample_Wholesale_Ledger.txt",
    pages: [...SAMPLE_PAGES],
    currentPage: 1,
    pdfDoc: null,
    filter: "all",
    pdfOpen: false,
    pdfWide: false,
    items: [],
    listening: false,
    recognition: null
  };

  const el = {
    overviewScreen: document.getElementById("overviewScreen"),
    workspaceScreen: document.getElementById("workspaceScreen"),
    openAppBtn: document.getElementById("openAppBtn"),
    heroOpenAppBtn: document.getElementById("heroOpenAppBtn"),
    heroSampleLaunchBtn: document.getElementById("heroSampleLaunchBtn"),
    backOverviewBtn: document.getElementById("backOverviewBtn"),
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    apiStatusPill: document.getElementById("apiStatusPill"),

    voiceBtn: document.getElementById("voiceBtn"),
    voiceBtnLabel: document.getElementById("voiceBtnLabel"),
    stopSpeechBtn: document.getElementById("stopSpeechBtn"),
    voiceStatusText: document.getElementById("voiceStatusText"),
    activePageBadge: document.getElementById("activePageBadge"),

    toolsMenuBtn: document.getElementById("toolsMenuBtn"),
    toolsDropdownMenu: document.getElementById("toolsDropdownMenu"),
    pdfFileInput: document.getElementById("pdfFileInput"),

    streamFeed: document.getElementById("streamFeed"),
    promptForm: document.getElementById("promptForm"),
    promptInput: document.getElementById("promptInput"),

    pdfRailToggleBtn: document.getElementById("pdfRailToggleBtn"),
    railUploadBtn: document.getElementById("railUploadBtn"),
    pdfDrawerBackdrop: document.getElementById("pdfDrawerBackdrop"),
    pdfDrawer: document.getElementById("pdfDrawer"),
    closePdfDrawerBtn: document.getElementById("closePdfDrawerBtn"),
    widenPdfBtn: document.getElementById("widenPdfBtn"),

    docTitleLabel: document.getElementById("docTitleLabel"),
    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    pageCounterText: document.getElementById("pageCounterText"),
    pdfCanvas: document.getElementById("pdfCanvas"),
    pageTextStage: document.getElementById("pageTextStage"),

    settingsModal: document.getElementById("settingsModal"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    geminiApiKeyInput: document.getElementById("geminiApiKeyInput"),
    geminiModelSelect: document.getElementById("geminiModelSelect"),
    customModelInput: document.getElementById("customModelInput"),
    externalCheckUrlInput: document.getElementById("externalCheckUrlInput"),
    connectionTestResult: document.getElementById("connectionTestResult"),
    testApiBtn: document.getElementById("testApiBtn"),
    disconnectApiBtn: document.getElementById("disconnectApiBtn"),
    connectApiBtn: document.getElementById("connectApiBtn")
  };

  function setPdfDrawerOpen(force) {
    const nextOpen = typeof force === "boolean" ? force : !state.pdfOpen;
    state.pdfOpen = nextOpen;
    el.pdfDrawer.classList.toggle("closed", !nextOpen);
    el.pdfDrawerBackdrop.classList.toggle("hidden", !nextOpen);
    el.pdfRailToggleBtn.classList.toggle("active", nextOpen);
    el.pdfRailToggleBtn.setAttribute("aria-expanded", String(nextOpen));
  }

  function getSelectedModelId() {
    if (el.geminiModelSelect.value === "custom") {
      return (el.customModelInput.value || "gemini-2.5-flash").trim();
    }
    return (el.geminiModelSelect.value || "gemini-2.5-flash").trim();
  }

  function wipeMemoryConnection() {
    sessionConn.connected = false;
    sessionConn.geminiApiKey = "";
    sessionConn.externalCheckUrl = "";
  }

  function updateApiStatusBadge() {
    if (sessionConn.connected && sessionConn.geminiApiKey) {
      el.apiStatusPill.textContent = sessionConn.externalCheckUrl
        ? "Connected (Memory + Ext)"
        : "Connected (Memory)";
      el.apiStatusPill.classList.add("connected");
    } else {
      el.apiStatusPill.textContent = "API: Disconnected";
      el.apiStatusPill.classList.remove("connected");
    }
  }

  function connectSessionApi() {
    const key = el.geminiApiKeyInput.value.trim();
    if (!key) {
      el.connectionTestResult.classList.remove("hidden");
      el.connectionTestResult.textContent = "Enter an API key in the box first to connect.";
      return;
    }
    sessionConn.geminiApiKey = key;
    sessionConn.geminiModel = getSelectedModelId();
    sessionConn.externalCheckUrl = el.externalCheckUrlInput.value.trim();
    sessionConn.connected = true;
    updateApiStatusBadge();
    pushLog("api_connection", "connected", `In-memory session connected (${sessionConn.geminiModel}; no storage)`);
    closeSettingsModal();
  }

  function disconnectSessionApi() {
    wipeMemoryConnection();
    el.geminiApiKeyInput.value = "";
    el.externalCheckUrlInput.value = "";
    updateApiStatusBadge();
    pushLog("api_connection", "disconnected", "Disconnected and wiped key from session memory");
    el.connectionTestResult.classList.remove("hidden");
    el.connectionTestResult.textContent = "Disconnected. Key wiped from memory.";
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function pushInsight(title, body, page = state.currentPage) {
    state.items.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      kind: "insight",
      title,
      body,
      page,
      timestamp: nowTime()
    });
    renderFeed();
  }

  function pushLog(toolName, status, detail, page = state.currentPage) {
    state.items.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      kind: "log",
      title: `${toolName} • ${status}`,
      body: detail,
      page,
      timestamp: nowTime()
    });
    renderFeed();
  }

  function renderFeed() {
    const filtered = state.items.filter((item) => {
      if (state.filter === "insights") return item.kind === "insight";
      if (state.filter === "logs") return item.kind === "log";
      return true;
    });

    if (!filtered.length) {
      el.streamFeed.innerHTML = `
        <div class="entry-card">
          <div class="entry-meta"><span class="entry-tag">Ready</span><span>Page ${state.currentPage}</span></div>
          <div class="entry-body">Use <strong>Voice</strong>, type a prompt below, or tap the <strong>PDF</strong> icon on the right side bar anytime to open or hide the document drawer.</div>
        </div>
      `;
      return;
    }

    el.streamFeed.innerHTML = filtered
      .map(
        (item) => `
        <article class="entry-card ${item.kind === "log" ? "log-entry" : ""}">
          <div class="entry-meta">
            <span class="entry-tag">${escapeHtml(item.title)}</span>
            <span>
              <button class="page-jump-btn" type="button" data-jump-page="${item.page}">Page ${item.page}</button>
              &middot; ${escapeHtml(item.timestamp)}
            </span>
          </div>
          <div class="entry-body">${escapeHtml(item.body)}</div>
        </article>
      `
      )
      .join("");

    el.streamFeed.scrollTop = el.streamFeed.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function switchView(viewName) {
    state.view = viewName;
    const isWorkspace = viewName === "workspace";
    el.overviewScreen.classList.toggle("hidden", isWorkspace);
    el.workspaceScreen.classList.toggle("hidden", !isWorkspace);
    el.openAppBtn.classList.toggle("hidden", isWorkspace);
    el.backOverviewBtn.classList.toggle("hidden", !isWorkspace);
    closeDropdown();
    if (!isWorkspace) {
      setPdfDrawerOpen(false);
    } else {
      renderPage(state.currentPage);
      renderFeed();
    }
  }

  function toggleDropdown(force) {
    const isOpen = typeof force === "boolean" ? force : !el.toolsDropdownMenu.classList.contains("open");
    el.toolsDropdownMenu.classList.toggle("open", isOpen);
    el.toolsMenuBtn.setAttribute("aria-expanded", String(isOpen));
  }

  function closeDropdown() {
    toggleDropdown(false);
  }

  function getActivePageText() {
    return state.pages[state.currentPage - 1] || "";
  }

  async function renderPage(pageNum) {
    const total = Math.max(1, state.pages.length);
    state.currentPage = Math.min(Math.max(1, pageNum), total);
    el.pageCounterText.textContent = `${state.currentPage} / ${total}`;
    el.activePageBadge.textContent = `Page ${state.currentPage}`;
    el.docTitleLabel.textContent = state.docTitle;
    el.prevPageBtn.disabled = state.currentPage <= 1;
    el.nextPageBtn.disabled = state.currentPage >= total;

    if (state.pdfDoc) {
      try {
        const pdfPage = await state.pdfDoc.getPage(state.currentPage);
        const viewport = pdfPage.getViewport({ scale: 1.15 });
        const ctx = el.pdfCanvas.getContext("2d");
        el.pdfCanvas.width = viewport.width;
        el.pdfCanvas.height = viewport.height;
        el.pdfCanvas.classList.remove("hidden");
        await pdfPage.render({ canvasContext: ctx, viewport }).promise;

        const textContent = await pdfPage.getTextContent();
        const extracted = textContent.items.map((i) => i.str).join(" ").trim();
        state.pages[state.currentPage - 1] = extracted || `[Page ${state.currentPage} rendered — no text layer detected]`;
      } catch (err) {
        el.pdfCanvas.classList.add("hidden");
        pushLog("render_pdf_page", "warn", `Canvas render fallback on page ${state.currentPage}: ${err.message}`);
      }
    } else {
      el.pdfCanvas.classList.add("hidden");
    }

    el.pageTextStage.textContent = getActivePageText();
    pushLog("inspect_page", "ok", `Loaded page ${state.currentPage} of ${total} (${getActivePageText().length} chars)`);
  }

  async function handleFileUpload(file) {
    if (!file) return;
    state.docTitle = file.name;
    state.pdfDoc = null;

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf && window.pdfjsLib) {
      try {
        if (window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        }
        const buf = await file.arrayBuffer();
        const doc = await window.pdfjsLib.getDocument({ data: buf }).promise;
        state.pdfDoc = doc;
        state.pages = new Array(doc.numPages).fill("");
        state.currentPage = 1;
        await renderPage(1);
        setPdfDrawerOpen(true);
        pushInsight("Document Loaded", `Opened PDF "${file.name}" (${doc.numPages} pages).`, 1);
        return;
      } catch (err) {
        pushLog("load_pdf", "fallback", `PDF.js unavailable or error (${err.message}); reading text fallback.`);
      }
    }

    const rawText = await file.text();
    const cleaned = rawText.replace(/[^ -~
	]/g, " ").replace(/
{3,}/g, "

").trim();
    if (!cleaned) {
      state.pages = [`Uploaded file: ${file.name} (${Math.round(file.size / 1024)} KB). Connect Gemini API or upload a text-based PDF/TXT file.`];
    } else {
      const chunkSize = 1400;
      const chunks = [];
      for (let i = 0; i < cleaned.length; i += chunkSize) {
        chunks.push(cleaned.slice(i, i + chunkSize));
      }
      state.pages = chunks;
    }
    state.currentPage = 1;
    await renderPage(1);
    setPdfDrawerOpen(true);
    pushInsight("Document Loaded", `Loaded "${file.name}" into ${state.pages.length} page view(s).`, 1);
  }

  function loadSampleDoc() {
    state.docTitle = "Sample_Wholesale_Ledger.txt";
    state.pdfDoc = null;
    state.pages = [...SAMPLE_PAGES];
    state.currentPage = 1;
    renderPage(1);
    pushInsight("Sample Loaded", "Loaded 3-page Sample_Wholesale_Ledger.txt for testing.", 1);
  }

  function extractNumbersFromText(text) {
    const matches = text.match(/(?:Rs\.?|\$)?\s?\d[\d,]*(?:\.\d+)?%?/g) || [];
    return matches.map((m) => m.trim()).filter(Boolean);
  }

  async function runCheckNumbersApi() {
    const pageText = getActivePageText();
    const numbers = extractNumbersFromText(pageText);
    const endpoint = sessionConn.connected ? sessionConn.externalCheckUrl.trim() : "";

    pushLog(
      "check_numbers_api",
      "started",
      `Extracted ${numbers.length} numeric token(s) on Page ${state.currentPage}${endpoint ? " -> " + endpoint : " (local check)"}`
    );

    if (endpoint) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page: state.currentPage,
            docTitle: state.docTitle,
            numbers,
            pageText
          })
        });
        const data = await res.json().catch(() => ({}));
        pushLog("check_numbers_api", `http_${res.status}`, JSON.stringify(data).slice(0, 300));
        pushInsight(
          `Check Numbers / API (Page ${state.currentPage})`,
          `Numbers found: ${numbers.join(", ") || "None"}
External API (${res.status}): ${JSON.stringify(data, null, 2)}`
        );
        speak(`Checked ${numbers.length} numbers on page ${state.currentPage} via external API.`);
        return;
      } catch (err) {
        pushLog("check_numbers_api", "fallback_local", `External API error: ${err.message}`);
      }
    }

    const summary = numbers.length
      ? `Numbers detected on Page ${state.currentPage}: ${numbers.join(", ")}
Total numeric tokens: ${numbers.length}.`
      : `No numeric values detected on Page ${state.currentPage}.`;

    pushLog("check_numbers_api", "ok_local", `Verified ${numbers.length} token(s) deterministically on page ${state.currentPage}`);
    pushInsight(`Check Numbers / API (Page ${state.currentPage})`, summary);
    speak(`Found ${numbers.length} numbers on page ${state.currentPage}.`);
  }

  async function callGemini(instruction, modeLabel) {
    const apiKey = sessionConn.connected ? sessionConn.geminiApiKey.trim() : "";
    const pageText = getActivePageText();

    if (!apiKey) {
      const preview = pageText.split("
").slice(0, 4).join(" | ");
      pushLog("gemini_generate", "disconnected_local", `API disconnected; returned deterministic page ${state.currentPage} extract.`);
      pushInsight(
        `${modeLabel} (Disconnected — Page ${state.currentPage})`,
        `Query: ${instruction}

Active Page Snippet: ${preview}

Tip: Open Tools -> Connect / Disconnect API, paste your key, and click Connect for live session calls.`
      );
      return;
    }

    const model = (sessionConn.geminiModel || "gemini-2.5-flash").trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    pushLog("gemini_generate", "request", `POST ${model} on Page ${state.currentPage}`);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `You are an analytical assistant reading Document "${state.docTitle}", Page ${state.currentPage} of ${state.pages.length}.

PAGE CONTENT:
${pageText}

TASK / USER REQUEST:
${instruction}

Respond clearly, concisely, and anchored to Page ${state.currentPage}.`
                }
              ]
            }
          ]
        })
      });

      const json = await response.json();
      if (!response.ok) {
        throw new Error(json?.error?.message || `HTTP ${response.status}`);
      }

      const replyText =
        json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("
").trim() ||
        "No text returned by model.";

      pushLog("gemini_generate", "ok", `Received ${replyText.length} chars from ${model}`);
      pushInsight(`${modeLabel} (Page ${state.currentPage})`, replyText);
      speak(replyText.slice(0, 260));
    } catch (err) {
      pushLog("gemini_generate", "error", err.message);
      pushInsight(`API Error (Page ${state.currentPage})`, `Could not reach Gemini API: ${err.message}`);
    }
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.onstart = () => el.stopSpeechBtn.classList.remove("hidden");
    utter.onend = () => el.stopSpeechBtn.classList.add("hidden");
    utter.onerror = () => el.stopSpeechBtn.classList.add("hidden");
    window.speechSynthesis.speak(utter);
  }

  function stopSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    el.stopSpeechBtn.classList.add("hidden");
  }

  function handleVoiceCommand(transcript) {
    const clean = transcript.trim();
    if (!clean) return;
    el.promptInput.value = clean;
    pushInsight("Voice Transcript", `"${clean}"`);

    const lower = clean.toLowerCase();
    const pageMatch = lower.match(/(?:page|pg)\s*(\d+)/);
    if (pageMatch) {
      renderPage(parseInt(pageMatch[1], 10));
      speak(`Moved to page ${state.currentPage}`);
      return;
    }
    if (lower.includes("next page")) {
      renderPage(state.currentPage + 1);
      return;
    }
    if (lower.includes("previous page") || lower.includes("prev page") || lower.includes("back page")) {
      renderPage(state.currentPage - 1);
      return;
    }
    if (lower.includes("check number") || lower.includes("api")) {
      runCheckNumbersApi();
      return;
    }

    callGemini(clean, "Voice Analysis");
  }

  function toggleVoiceRecognition() {
    stopSpeech();

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      el.voiceStatusText.textContent = "Speech API unavailable — type prompt below";
      pushLog("voice_input", "unsupported", "Browser SpeechRecognition not available; use text prompt.");
      return;
    }

    if (state.listening && state.recognition) {
      state.recognition.stop();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      state.listening = true;
      el.voiceBtn.classList.add("listening");
      el.voiceBtn.setAttribute("aria-pressed", "true");
      el.voiceBtnLabel.textContent = "Listening";
      el.voiceStatusText.textContent = "Speak now...";
      pushLog("voice_input", "listening", `Started voice capture on Page ${state.currentPage}`);
    };

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      el.voiceStatusText.textContent = `Heard: "${transcript}"`;
      handleVoiceCommand(transcript);
    };

    rec.onerror = (event) => {
      pushLog("voice_input", "error", event.error || "Voice capture error");
      el.voiceStatusText.textContent = `Voice error: ${event.error || "retry"}`;
    };

    rec.onend = () => {
      state.listening = false;
      el.voiceBtn.classList.remove("listening");
      el.voiceBtn.setAttribute("aria-pressed", "false");
      el.voiceBtnLabel.textContent = "Voice";
      if (!el.voiceStatusText.textContent.startsWith("Heard:")) {
        el.voiceStatusText.textContent = "Ready";
      }
    };

    state.recognition = rec;
    rec.start();
  }

  function openSettingsModal() {
    el.geminiApiKeyInput.value = sessionConn.connected ? sessionConn.geminiApiKey : "";
    const presetValues = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
    if (presetValues.includes(sessionConn.geminiModel)) {
      el.geminiModelSelect.value = sessionConn.geminiModel;
      el.customModelInput.classList.add("hidden");
    } else {
      el.geminiModelSelect.value = "custom";
      el.customModelInput.value = sessionConn.geminiModel;
      el.customModelInput.classList.remove("hidden");
    }
    el.externalCheckUrlInput.value = sessionConn.connected ? sessionConn.externalCheckUrl : "";
    el.connectionTestResult.classList.add("hidden");
    el.settingsModal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add("hidden");
  }

  async function testGeminiKey() {
    const key = el.geminiApiKeyInput.value.trim();
    const model = getSelectedModelId();
    el.connectionTestResult.classList.remove("hidden");
    if (!key) {
      el.connectionTestResult.textContent = "Enter an API key in the box first to test.";
      return;
    }
    el.connectionTestResult.textContent = "Testing connection...";
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,
        { headers: { "x-goog-api-key": key } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      el.connectionTestResult.textContent = `Key valid for ${model}. Click Connect to activate for this session.`;
      pushLog("api_test", "ok", `Verified ${model} (key not stored)`);
    } catch (err) {
      el.connectionTestResult.textContent = `Test failed: ${err.message}`;
      pushLog("api_test", "error", err.message);
    }
  }

  function exportSessionJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      docTitle: state.docTitle,
      currentPage: state.currentPage,
      totalPages: state.pages.length,
      items: state.items
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "docupulse-session.json";
    a.click();
    URL.revokeObjectURL(url);
    pushLog("export_json", "ok", `Exported ${state.items.length} items to docupulse-session.json`);
  }

  function bindEvents() {
    el.openAppBtn.addEventListener("click", () => switchView("workspace"));
    el.heroOpenAppBtn.addEventListener("click", () => switchView("workspace"));
    el.backOverviewBtn.addEventListener("click", () => {
      stopSpeech();
      switchView("overview");
    });
    el.brandHomeBtn.addEventListener("click", () => {
      stopSpeech();
      switchView("overview");
    });
    el.heroSampleLaunchBtn.addEventListener("click", () => {
      switchView("workspace");
      loadSampleDoc();
    });

    // Right sidebar toggle: touch icon once to open, touch again to hide
    el.pdfRailToggleBtn.addEventListener("click", () => setPdfDrawerOpen());
    el.closePdfDrawerBtn.addEventListener("click", () => setPdfDrawerOpen(false));
    el.pdfDrawerBackdrop.addEventListener("click", () => setPdfDrawerOpen(false));
    el.widenPdfBtn.addEventListener("click", () => {
      state.pdfWide = !state.pdfWide;
      el.pdfDrawer.classList.toggle("wide", state.pdfWide);
    });
    el.railUploadBtn.addEventListener("click", () => el.pdfFileInput.click());

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.pdfOpen) setPdfDrawerOpen(false);
        closeDropdown();
      }
    });

    el.voiceBtn.addEventListener("click", toggleVoiceRecognition);
    el.stopSpeechBtn.addEventListener("click", stopSpeech);

    el.toolsMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDropdown();
    });

    document.addEventListener("click", (e) => {
      if (!el.toolsDropdownMenu.contains(e.target) && e.target !== el.toolsMenuBtn) {
        closeDropdown();
      }
    });

    el.toolsDropdownMenu.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      closeDropdown();

      if (action === "toggle-pdf") setPdfDrawerOpen();
      else if (action === "upload-pdf") el.pdfFileInput.click();
      else if (action === "load-sample") loadSampleDoc();
      else if (action === "check-numbers") runCheckNumbersApi();
      else if (action === "api-settings") openSettingsModal();
      else if (action === "export-json") exportSessionJson();
      else if (action === "clear-feed") {
        state.items = [];
        renderFeed();
      }
    });

    el.pdfFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleFileUpload(file);
      e.target.value = "";
    });

    el.prevPageBtn.addEventListener("click", () => renderPage(state.currentPage - 1));
    el.nextPageBtn.addEventListener("click", () => renderPage(state.currentPage + 1));

    document.querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.filter = tab.getAttribute("data-filter") || "all";
        renderFeed();
      });
    });

    el.streamFeed.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump-page]");
      if (!jumpBtn) return;
      const p = parseInt(jumpBtn.getAttribute("data-jump-page"), 10);
      if (!Number.isNaN(p)) {
        renderPage(p);
      }
    });

    el.promptForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = el.promptInput.value.trim();
      if (!q) return;
      el.promptInput.value = "";

      const lower = q.toLowerCase();
      const pageMatch = lower.match(/^(?:go to\s*)?(?:page|pg)\s*(\d+)$/);
      if (pageMatch) {
        renderPage(parseInt(pageMatch[1], 10));
        return;
      }
      if (lower.includes("check number") || lower.includes("api")) {
        runCheckNumbersApi();
        return;
      }
      callGemini(q, "Analysis");
    });

    el.geminiModelSelect.addEventListener("change", () => {
      el.customModelInput.classList.toggle("hidden", el.geminiModelSelect.value !== "custom");
    });

    el.closeSettingsBtn.addEventListener("click", closeSettingsModal);
    el.testApiBtn.addEventListener("click", testGeminiKey);
    el.disconnectApiBtn.addEventListener("click", disconnectSessionApi);
    el.connectApiBtn.addEventListener("click", connectSessionApi);

    window.addEventListener("pagehide", () => {
      wipeMemoryConnection();
    });
  }

  updateApiStatusBadge();
  bindEvents();
  switchView("overview");
})();
