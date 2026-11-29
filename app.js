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

  const DEFAULT_MODEL = "gemini-3.8-flash";

  // Ephemeral in-memory session connection only — never persisted to localStorage or disk
  const sessionConn = {
    connected: false,
    geminiApiKey: "",
    geminiModel: DEFAULT_MODEL,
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

  function getEl(id) {
    return document.getElementById(id);
  }

  function setPdfDrawerOpen(force) {
    const nextOpen = typeof force === "boolean" ? force : !state.pdfOpen;
    state.pdfOpen = nextOpen;
    const drawer = getEl("pdfDrawer");
    const backdrop = getEl("pdfDrawerBackdrop");
    const toggleBtn = getEl("pdfRailToggleBtn");
    if (drawer) drawer.classList.toggle("closed", !nextOpen);
    if (backdrop) backdrop.classList.toggle("hidden", !nextOpen);
    if (toggleBtn) {
      toggleBtn.classList.toggle("active", nextOpen);
      toggleBtn.setAttribute("aria-expanded", String(nextOpen));
    }
  }

  function getSelectedModelId() {
    const sel = getEl("geminiModelSelect");
    const custom = getEl("customModelInput");
    if (sel && sel.value === "custom") {
      return ((custom && custom.value) || DEFAULT_MODEL).trim();
    }
    return ((sel && sel.value) || DEFAULT_MODEL).trim();
  }

  function wipeMemoryConnection() {
    sessionConn.connected = false;
    sessionConn.geminiApiKey = "";
    sessionConn.externalCheckUrl = "";
  }

  function updateApiStatusBadge() {
    const pill = getEl("apiStatusPill");
    const midBtn = getEl("headerConnectApiBtn");
    const isConnected = Boolean(sessionConn.connected && sessionConn.geminiApiKey);
    if (pill) {
      if (isConnected) {
        pill.textContent = sessionConn.externalCheckUrl
          ? "Connected (Memory + Ext)"
          : "Connected (Memory)";
        pill.classList.add("connected");
      } else {
        pill.textContent = "API: Disconnected";
        pill.classList.remove("connected");
      }
    }
    if (midBtn) {
      midBtn.textContent = isConnected ? "API Connected" : "Connect API";
      midBtn.classList.toggle("connected", isConnected);
    }
  }

  function connectSessionApi() {
    const keyInput = getEl("geminiApiKeyInput");
    const extInput = getEl("externalCheckUrlInput");
    const statusBox = getEl("connectionTestResult");
    const key = keyInput ? keyInput.value.trim() : "";
    if (!key) {
      if (statusBox) {
        statusBox.classList.remove("hidden");
        statusBox.textContent = "Enter an API key in the box first to connect.";
      }
      return;
    }
    sessionConn.geminiApiKey = key;
    sessionConn.geminiModel = getSelectedModelId();
    sessionConn.externalCheckUrl = extInput ? extInput.value.trim() : "";
    sessionConn.connected = true;
    updateApiStatusBadge();
    pushLog("api_connection", "connected", `In-memory session connected (${sessionConn.geminiModel}; no storage)`);
    closeSettingsModal();
  }

  function disconnectSessionApi() {
    wipeMemoryConnection();
    const keyInput = getEl("geminiApiKeyInput");
    const extInput = getEl("externalCheckUrlInput");
    const statusBox = getEl("connectionTestResult");
    if (keyInput) keyInput.value = "";
    if (extInput) extInput.value = "";
    updateApiStatusBadge();
    pushLog("api_connection", "disconnected", "Disconnected and wiped key from session memory");
    if (statusBox) {
      statusBox.classList.remove("hidden");
      statusBox.textContent = "Disconnected. Key wiped from memory.";
    }
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function makeId() {
    return (window.crypto && typeof window.crypto.randomUUID === "function")
      ? window.crypto.randomUUID()
      : String(Date.now() + Math.random());
  }

  function pushInsight(title, body, page = state.currentPage) {
    state.items.push({
      id: makeId(),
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
      id: makeId(),
      kind: "log",
      title: `${toolName} • ${status}`,
      body: detail,
      page,
      timestamp: nowTime()
    });
    renderFeed();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderFeed() {
    const feed = getEl("streamFeed");
    if (!feed) return;
    const filtered = state.items.filter((item) => {
      if (state.filter === "insights") return item.kind === "insight";
      if (state.filter === "logs") return item.kind === "log";
      return true;
    });

    if (!filtered.length) {
      feed.innerHTML = `
        <div class="entry-card">
          <div class="entry-meta"><span class="entry-tag">Ready</span><span>Page ${state.currentPage}</span></div>
          <div class="entry-body">Tap <strong>Connect API</strong> in the header, use <strong>Voice</strong> or prompts below, and tap the <strong>PDF</strong> icon on the right side bar anytime to open or hide the document drawer.</div>
        </div>
      `;
      return;
    }

    feed.innerHTML = filtered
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

    feed.scrollTop = feed.scrollHeight;
  }

  function switchView(viewName) {
    state.view = viewName;
    const isWorkspace = viewName === "workspace";
    const overview = getEl("overviewScreen");
    const workspace = getEl("workspaceScreen");
    const openBtn = getEl("openAppBtn");
    const backBtn = getEl("backOverviewBtn");

    if (overview) overview.classList.toggle("hidden", isWorkspace);
    if (workspace) workspace.classList.toggle("hidden", !isWorkspace);
    if (openBtn) openBtn.classList.toggle("hidden", isWorkspace);
    if (backBtn) backBtn.classList.toggle("hidden", !isWorkspace);

    closeDropdown();
    if (!isWorkspace) {
      setPdfDrawerOpen(false);
    } else {
      renderPage(state.currentPage);
      renderFeed();
    }
  }

  function toggleDropdown(force) {
    const menu = getEl("toolsDropdownMenu");
    const btn = getEl("toolsMenuBtn");
    if (!menu) return;
    const isOpen = typeof force === "boolean" ? force : !menu.classList.contains("open");
    menu.classList.toggle("open", isOpen);
    if (btn) btn.setAttribute("aria-expanded", String(isOpen));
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

    const counter = getEl("pageCounterText");
    const badge = getEl("activePageBadge");
    const titleEl = getEl("docTitleLabel");
    const prevBtn = getEl("prevPageBtn");
    const nextBtn = getEl("nextPageBtn");
    const canvas = getEl("pdfCanvas");
    const stage = getEl("pageTextStage");

    if (counter) counter.textContent = `${state.currentPage} / ${total}`;
    if (badge) badge.textContent = `Page ${state.currentPage}`;
    if (titleEl) titleEl.textContent = state.docTitle;
    if (prevBtn) prevBtn.disabled = state.currentPage <= 1;
    if (nextBtn) nextBtn.disabled = state.currentPage >= total;

    if (state.pdfDoc && canvas) {
      try {
        const pdfPage = await state.pdfDoc.getPage(state.currentPage);
        const viewport = pdfPage.getViewport({ scale: 1.15 });
        const ctx = canvas.getContext("2d");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.classList.remove("hidden");
        await pdfPage.render({ canvasContext: ctx, viewport }).promise;

        const textContent = await pdfPage.getTextContent();
        const extracted = textContent.items.map((i) => i.str).join(" ").trim();
        state.pages[state.currentPage - 1] = extracted || `[Page ${state.currentPage} rendered — no text layer detected]`;
      } catch (err) {
        canvas.classList.add("hidden");
        pushLog("render_pdf_page", "warn", `Canvas render fallback on page ${state.currentPage}: ${err.message}`);
      }
    } else if (canvas) {
      canvas.classList.add("hidden");
    }

    if (stage) stage.textContent = getActivePageText();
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
    const cleaned = rawText
      .replace(/[^\x20-\x7E\n\r\t]/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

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
          `Numbers found: ${numbers.join(", ") || "None"}\nExternal API (${res.status}): ${JSON.stringify(data, null, 2)}`
        );
        speak(`Checked ${numbers.length} numbers on page ${state.currentPage} via external API.`);
        return;
      } catch (err) {
        pushLog("check_numbers_api", "fallback_local", `External API error: ${err.message}`);
      }
    }

    const summary = numbers.length
      ? `Numbers detected on Page ${state.currentPage}: ${numbers.join(", ")}\nTotal numeric tokens: ${numbers.length}.`
      : `No numeric values detected on Page ${state.currentPage}.`;

    pushLog("check_numbers_api", "ok_local", `Verified ${numbers.length} token(s) deterministically on page ${state.currentPage}`);
    pushInsight(`Check Numbers / API (Page ${state.currentPage})`, summary);
    speak(`Found ${numbers.length} numbers on page ${state.currentPage}.`);
  }

  async function callGemini(instruction, modeLabel) {
    const apiKey = sessionConn.connected ? sessionConn.geminiApiKey.trim() : "";
    const pageText = getActivePageText();

    if (!apiKey) {
      const preview = pageText.split("\n").slice(0, 4).join(" | ");
      pushLog("gemini_generate", "disconnected_local", `API disconnected; returned deterministic page ${state.currentPage} extract.`);
      pushInsight(
        `${modeLabel} (Disconnected — Page ${state.currentPage})`,
        `Query: ${instruction}\n\nActive Page Snippet: ${preview}\n\nTip: Tap Connect API in the header, paste your key, and click Connect for live session calls.`
      );
      return;
    }

    const model = (sessionConn.geminiModel || DEFAULT_MODEL).trim();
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
                  text: `You are an analytical assistant reading Document "${state.docTitle}", Page ${state.currentPage} of ${state.pages.length}.\n\nPAGE CONTENT:\n${pageText}\n\nTASK / USER REQUEST:\n${instruction}\n\nRespond clearly, concisely, and anchored to Page ${state.currentPage}.`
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
        json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("\n").trim() ||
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
    const stopBtn = getEl("stopSpeechBtn");
    utter.onstart = () => stopBtn && stopBtn.classList.remove("hidden");
    utter.onend = () => stopBtn && stopBtn.classList.add("hidden");
    utter.onerror = () => stopBtn && stopBtn.classList.add("hidden");
    window.speechSynthesis.speak(utter);
  }

  function stopSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    const stopBtn = getEl("stopSpeechBtn");
    if (stopBtn) stopBtn.classList.add("hidden");
  }

  function handleVoiceCommand(transcript) {
    const clean = transcript.trim();
    if (!clean) return;
    const promptInput = getEl("promptInput");
    if (promptInput) promptInput.value = clean;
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
    const statusText = getEl("voiceStatusText");
    const voiceBtn = getEl("voiceBtn");
    const voiceBtnLabel = getEl("voiceBtnLabel");

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (statusText) statusText.textContent = "Speech API unavailable — type prompt below";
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
      if (voiceBtn) {
        voiceBtn.classList.add("listening");
        voiceBtn.setAttribute("aria-pressed", "true");
      }
      if (voiceBtnLabel) voiceBtnLabel.textContent = "Listening";
      if (statusText) statusText.textContent = "Speak now...";
      pushLog("voice_input", "listening", `Started voice capture on Page ${state.currentPage}`);
    };

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (statusText) statusText.textContent = `Heard: "${transcript}"`;
      handleVoiceCommand(transcript);
    };

    rec.onerror = (event) => {
      pushLog("voice_input", "error", event.error || "Voice capture error");
      if (statusText) statusText.textContent = `Voice error: ${event.error || "retry"}`;
    };

    rec.onend = () => {
      state.listening = false;
      if (voiceBtn) {
        voiceBtn.classList.remove("listening");
        voiceBtn.setAttribute("aria-pressed", "false");
      }
      if (voiceBtnLabel) voiceBtnLabel.textContent = "Voice";
      if (statusText && !statusText.textContent.startsWith("Heard:")) {
        statusText.textContent = "Ready";
      }
    };

    state.recognition = rec;
    rec.start();
  }

  function openSettingsModal() {
    const keyInput = getEl("geminiApiKeyInput");
    const modelSelect = getEl("geminiModelSelect");
    const customInput = getEl("customModelInput");
    const extInput = getEl("externalCheckUrlInput");
    const resultBox = getEl("connectionTestResult");
    const modal = getEl("settingsModal");

    if (keyInput) keyInput.value = sessionConn.connected ? sessionConn.geminiApiKey : "";
    const presetValues = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
    if (modelSelect) {
      if (presetValues.includes(sessionConn.geminiModel)) {
        modelSelect.value = sessionConn.geminiModel;
        if (customInput) customInput.classList.add("hidden");
      } else {
        modelSelect.value = "custom";
        if (customInput) {
          customInput.value = sessionConn.geminiModel;
          customInput.classList.remove("hidden");
        }
      }
    }
    if (extInput) extInput.value = sessionConn.connected ? sessionConn.externalCheckUrl : "";
    if (resultBox) resultBox.classList.add("hidden");
    if (modal) modal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    const modal = getEl("settingsModal");
    if (modal) modal.classList.add("hidden");
  }

  async function testGeminiKey() {
    const keyInput = getEl("geminiApiKeyInput");
    const resultBox = getEl("connectionTestResult");
    const key = keyInput ? keyInput.value.trim() : "";
    const model = getSelectedModelId();
    if (!resultBox) return;
    resultBox.classList.remove("hidden");
    if (!key) {
      resultBox.textContent = "Enter an API key in the box first to test.";
      return;
    }
    resultBox.textContent = "Testing connection...";
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,
        { headers: { "x-goog-api-key": key } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      resultBox.textContent = `Key valid for ${model}. Click Connect to activate for this session.`;
      pushLog("api_test", "ok", `Verified ${model} (key not stored)`);
    } catch (err) {
      resultBox.textContent = `Test failed: ${err.message}`;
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

  function init() {
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!target) return;

      if (target.closest("#headerConnectApiBtn")) {
        e.preventDefault();
        openSettingsModal();
        return;
      }

      if (target.closest("#openAppBtn") || target.closest("#heroOpenAppBtn")) {
        e.preventDefault();
        switchView("workspace");
        return;
      }

      if (target.closest("#heroSampleLaunchBtn")) {
        e.preventDefault();
        switchView("workspace");
        loadSampleDoc();
        return;
      }

      if (target.closest("#backOverviewBtn") || target.closest("#brandHomeBtn")) {
        e.preventDefault();
        stopSpeech();
        switchView("overview");
        return;
      }

      if (target.closest("#pdfRailToggleBtn")) {
        e.preventDefault();
        setPdfDrawerOpen();
        return;
      }

      if (target.closest("#closePdfDrawerBtn") || target.closest("#pdfDrawerBackdrop")) {
        e.preventDefault();
        setPdfDrawerOpen(false);
        return;
      }

      if (target.closest("#widenPdfBtn")) {
        e.preventDefault();
        state.pdfWide = !state.pdfWide;
        const drawer = getEl("pdfDrawer");
        if (drawer) drawer.classList.toggle("wide", state.pdfWide);
        return;
      }

      if (target.closest("#railUploadBtn")) {
        e.preventDefault();
        const fileIn = getEl("pdfFileInput");
        if (fileIn) fileIn.click();
        return;
      }

      if (target.closest("#voiceBtn")) {
        e.preventDefault();
        toggleVoiceRecognition();
        return;
      }

      if (target.closest("#stopSpeechBtn")) {
        e.preventDefault();
        stopSpeech();
        return;
      }

      if (target.closest("#toolsMenuBtn")) {
        e.preventDefault();
        e.stopPropagation();
        toggleDropdown();
        return;
      }

      const menuBtn = target.closest("#toolsDropdownMenu [data-action]");
      if (menuBtn) {
        e.preventDefault();
        const action = menuBtn.getAttribute("data-action");
        closeDropdown();

        if (action === "toggle-pdf") setPdfDrawerOpen();
        else if (action === "upload-pdf") {
          const fileIn = getEl("pdfFileInput");
          if (fileIn) fileIn.click();
        } else if (action === "load-sample") loadSampleDoc();
        else if (action === "check-numbers") runCheckNumbersApi();
        else if (action === "api-settings") openSettingsModal();
        else if (action === "export-json") exportSessionJson();
        else if (action === "clear-feed") {
          state.items = [];
          renderFeed();
        }
        return;
      }

      if (target.closest("#prevPageBtn")) {
        e.preventDefault();
        renderPage(state.currentPage - 1);
        return;
      }

      if (target.closest("#nextPageBtn")) {
        e.preventDefault();
        renderPage(state.currentPage + 1);
        return;
      }

      const filterTab = target.closest(".filter-tab");
      if (filterTab) {
        e.preventDefault();
        document.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
        filterTab.classList.add("active");
        state.filter = filterTab.getAttribute("data-filter") || "all";
        renderFeed();
        return;
      }

      const jumpBtn = target.closest("[data-jump-page]");
      if (jumpBtn) {
        e.preventDefault();
        const p = parseInt(jumpBtn.getAttribute("data-jump-page"), 10);
        if (!Number.isNaN(p)) renderPage(p);
        return;
      }

      if (target.closest("#closeSettingsBtn")) {
        e.preventDefault();
        closeSettingsModal();
        return;
      }

      if (target.closest("#testApiBtn")) {
        e.preventDefault();
        testGeminiKey();
        return;
      }

      if (target.closest("#disconnectApiBtn")) {
        e.preventDefault();
        disconnectSessionApi();
        return;
      }

      if (target.closest("#connectApiBtn")) {
        e.preventDefault();
        connectSessionApi();
        return;
      }

      const dropdownMenu = getEl("toolsDropdownMenu");
      if (dropdownMenu && !dropdownMenu.contains(target)) {
        closeDropdown();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.pdfOpen) setPdfDrawerOpen(false);
        closeDropdown();
      }
    });

    const pdfFileInput = getEl("pdfFileInput");
    if (pdfFileInput) {
      pdfFileInput.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (file) handleFileUpload(file);
        e.target.value = "";
      });
    }

    const promptForm = getEl("promptForm");
    if (promptForm) {
      promptForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const promptInput = getEl("promptInput");
        const q = promptInput ? promptInput.value.trim() : "";
        if (!q) return;
        if (promptInput) promptInput.value = "";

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
    }

    const modelSelect = getEl("geminiModelSelect");
    if (modelSelect) {
      modelSelect.addEventListener("change", () => {
        const customInput = getEl("customModelInput");
        if (customInput) customInput.classList.toggle("hidden", modelSelect.value !== "custom");
      });
    }

    window.addEventListener("pagehide", () => {
      wipeMemoryConnection();
    });

    updateApiStatusBadge();
    switchView("overview");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
