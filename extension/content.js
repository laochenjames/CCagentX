(function () {
  const BTN_ATTR = "data-ccagent-injected";
  const PERSONAS = [
    { id: "money", label: "💰 赚钱" },
    { id: "invest", label: "📈 交易" },
    { id: "learn", label: "🧠 认知" },
    { id: "custom", label: "✏️ 自定义" },
  ];
  const PERSONA_MAP = {
    money: "💰 赚钱/变现",
    invest: "📈 投资/交易",
    learn: "🧠 长知识/认知",
    custom: "✏️ 自定义",
  };

  function isDarkPage() {
    try {
      const bg = getComputedStyle(document.body).backgroundColor || "";
      const m = bg.match(/\d+/g);
      if (m && m.length >= 3) {
        const lum = 0.299 * Number(m[0]) + 0.587 * Number(m[1]) + 0.114 * Number(m[2]);
        return lum < 128;
      }
    } catch (_) {}
    return false;
  }

  function injectStyles() {
    if (document.getElementById("cc-lens-inline-style")) return;
    const style = document.createElement("style");
    style.id = "cc-lens-inline-style";
    style.textContent = `
      .cc-lens-card {
        margin: 10px 0 4px;
        padding: 12px 14px;
        border-radius: 14px;
        border: 1px solid rgba(154, 52, 18, 0.22);
        background: #faf7f2;
        color: #1f1b16;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13.5px;
        line-height: 1.65;
        cursor: default;
        box-shadow: 0 2px 10px rgba(31, 27, 22, 0.06);
      }
      .cc-lens-card.cc-dark {
        background: #16181c;
        color: #e7e9ea;
        border-color: rgba(234, 88, 12, 0.35);
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.35);
      }
      .cc-lens-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding-bottom: 8px;
        margin-bottom: 8px;
        border-bottom: 1px solid rgba(128, 128, 128, 0.18);
      }
      .cc-lens-pills {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .cc-lens-pill {
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid rgba(128, 128, 128, 0.28);
        background: transparent;
        color: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .cc-lens-pill:hover {
        border-color: #c2410c;
      }
      .cc-lens-pill.active {
        background: #c2410c;
        border-color: #c2410c;
        color: #ffffff;
      }
      .cc-lens-tools {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .cc-lens-mini-btn {
        padding: 2px 8px;
        border-radius: 6px;
        border: 1px solid rgba(128, 128, 128, 0.28);
        background: transparent;
        color: inherit;
        font-size: 11.5px;
        cursor: pointer;
        opacity: 0.85;
      }
      .cc-lens-mini-btn:hover {
        opacity: 1;
        border-color: #c2410c;
      }
      .cc-lens-custom-row {
        display: flex;
        gap: 6px;
        margin-bottom: 8px;
      }
      .cc-lens-custom-row input {
        flex: 1;
        padding: 5px 9px;
        border-radius: 8px;
        border: 1px solid rgba(128, 128, 128, 0.3);
        background: rgba(128, 128, 128, 0.08);
        color: inherit;
        font-size: 12px;
        outline: none;
      }
      .cc-lens-custom-row input:focus {
        border-color: #c2410c;
      }
      .cc-lens-loading {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 4px 0;
      }
      .cc-lens-loading-text {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        color: #c2410c;
        font-weight: 600;
      }
      .cc-lens-card.cc-dark .cc-lens-loading-text {
        color: #fb923c;
      }
      .cc-lens-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
        animation: cc-pulse 1.1s ease-in-out infinite;
      }
      .cc-lens-shimmer {
        height: 10px;
        border-radius: 6px;
        background: linear-gradient(90deg, rgba(194,65,12,0.08) 25%, rgba(194,65,12,0.22) 50%, rgba(194,65,12,0.08) 75%);
        background-size: 200% 100%;
        animation: cc-shimmer 1.4s ease-in-out infinite;
      }
      .cc-lens-shimmer.short { width: 68%; }
      @keyframes cc-pulse {
        0%, 100% { transform: scale(0.8); opacity: 0.45; }
        50% { transform: scale(1.2); opacity: 1; }
      }
      @keyframes cc-shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
      .cc-lens-body {
        max-height: 240px;
        overflow-y: auto;
        padding-right: 6px;
        scrollbar-width: thin;
      }
      .cc-lens-body::-webkit-scrollbar {
        width: 5px;
      }
      .cc-lens-body::-webkit-scrollbar-thumb {
        background: rgba(128, 128, 128, 0.35);
        border-radius: 999px;
      }
      .cc-lens-body h4 {
        margin: 10px 0 4px;
        font-size: 14px;
        font-weight: 700;
      }
      .cc-lens-body h4:first-child { margin-top: 0; }
      .cc-lens-body p { margin: 0 0 7px; }
      .cc-lens-body ul, .cc-lens-body ol {
        margin: 0 0 7px;
        padding-left: 18px;
      }
      .cc-lens-body li { margin-bottom: 3px; }
      .cc-lens-body blockquote {
        margin: 6px 0;
        padding: 5px 10px;
        border-left: 3px solid #c2410c;
        background: rgba(194, 65, 12, 0.06);
        border-radius: 0 6px 6px 0;
      }
      .cc-lens-body code {
        padding: 1px 4px;
        border-radius: 4px;
        background: rgba(128, 128, 128, 0.14);
        font-size: 12px;
      }
      .cc-lens-err {
        color: #dc2626;
        font-size: 12.5px;
      }
      .cc-lens-card.cc-dark .cc-lens-err {
        color: #f87171;
      }
      .cc-lens-hidden { display: none !important; }
    `;
    document.head.appendChild(style);
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSimpleMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inUl = false;
    let inOl = false;
    const closeLists = () => {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (inOl) { out.push("</ol>"); inOl = false; }
    };
    const inlineFmt = (raw) => {
      let s = escapeHtml(raw);
      s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
      s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      return s;
    };
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) { closeLists(); continue; }
      if (/^#{1,4}\s+/.test(line)) {
        closeLists();
        out.push(`<h4>${inlineFmt(line.replace(/^#{1,4}\s+/, ""))}</h4>`);
        continue;
      }
      if (/^>\s*/.test(line)) {
        closeLists();
        out.push(`<blockquote>${inlineFmt(line.replace(/^>\s*/, ""))}</blockquote>`);
        continue;
      }
      if (/^[-*•]\s+/.test(line)) {
        if (inOl) { out.push("</ol>"); inOl = false; }
        if (!inUl) { out.push("<ul>"); inUl = true; }
        out.push(`<li>${inlineFmt(line.replace(/^[-*•]\s+/, ""))}</li>`);
        continue;
      }
      if (/^\d+\.\s+/.test(line)) {
        if (inUl) { out.push("</ul>"); inUl = false; }
        if (!inOl) { out.push("<ol>"); inOl = true; }
        out.push(`<li>${inlineFmt(line.replace(/^\d+\.\s+/, ""))}</li>`);
        continue;
      }
      closeLists();
      out.push(`<p>${inlineFmt(line)}</p>`);
    }
    closeLists();
    return out.join("");
  }

  function extractTweet(article) {
    const textEls = article.querySelectorAll('[data-testid="tweetText"]');
    const text = textEls[0] ? textEls[0].innerText.trim() : "";
    const quoteText = textEls.length > 1 ? textEls[1].innerText.trim() : "";
    const userEl = article.querySelector('[data-testid="User-Name"]');
    const author = userEl ? userEl.innerText.replace(/\n+/g, " ").trim() : "";
    const timeLink = article.querySelector("time") && article.querySelector("time").closest("a");
    const url = timeLink ? timeLink.href : window.location.href;
    const images = [];
    const seen = new Set();
    article.querySelectorAll('[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media/"]').forEach((img) => {
      if (images.length >= 2) return;
      let src = (img.getAttribute("src") || "").trim();
      if (!src.startsWith("https://pbs.twimg.com/media/")) return;
      src = src.replace(/([?&]name=)(orig|large|4096x4096|small)/i, "$1medium");
      if (!seen.has(src)) {
        seen.add(src);
        images.push(src);
      }
    });
    const parts = [];
    if (author) parts.push(`作者：${author}`);
    if (text) parts.push(text);
    if (quoteText && quoteText !== text) parts.push(`【引用推文】\n${quoteText}`);
    if (url) parts.push(`链接：${url}`);
    return { formatted: parts.join("\n\n"), url, images };
  }

  function openInlineCard(article, tweetData) {
    injectStyles();
    let card = article.querySelector(".cc-lens-card");
    if (!card) {
      card = document.createElement("div");
      card.className = "cc-lens-card" + (isDarkPage() ? " cc-dark" : "");
      card.addEventListener("click", (e) => e.stopPropagation());
      const bar = article.querySelector('[role="group"]');
      if (bar && bar.parentNode) {
        bar.parentNode.insertBefore(card, bar.nextSibling);
      } else {
        article.appendChild(card);
      }
    }

    let currentPersona = "money";
    let currentCustom = "";
    let lastMarkdown = "";
    let reqSeq = 0;

    card.innerHTML = `
      <div class="cc-lens-head">
        <div class="cc-lens-pills">
          ${PERSONAS.map((p) => `<button class="cc-lens-pill" data-p="${p.id}" type="button">${p.label}</button>`).join("")}
        </div>
        <div class="cc-lens-tools">
          <button class="cc-lens-mini-btn cc-btn-regen cc-lens-hidden" type="button" title="重新生成">↻</button>
          <button class="cc-lens-mini-btn cc-btn-copy cc-lens-hidden" type="button">复制</button>
          <button class="cc-lens-mini-btn cc-btn-close" type="button" title="收起">×</button>
        </div>
      </div>
      <div class="cc-lens-custom-row cc-lens-hidden">
        <input type="text" class="cc-custom-input" placeholder="我是谁 / 我想要什么（如：独立开发者，想找 AI 副业方向）">
        <button class="cc-lens-mini-btn cc-btn-custom-go" type="button">确定</button>
      </div>
      <div class="cc-lens-content"></div>
    `;

    const contentEl = card.querySelector(".cc-lens-content");
    const regenBtn = card.querySelector(".cc-btn-regen");
    const copyBtn = card.querySelector(".cc-btn-copy");
    const closeBtn = card.querySelector(".cc-btn-close");
    const customRow = card.querySelector(".cc-lens-custom-row");
    const customInput = card.querySelector(".cc-custom-input");
    const customGo = card.querySelector(".cc-btn-custom-go");

    const setActivePill = (pid) => {
      currentPersona = pid;
      card.querySelectorAll(".cc-lens-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.p === pid);
      });
      customRow.classList.toggle("cc-lens-hidden", pid !== "custom");
    };

    const runAnalyze = (pid, customText, force) => {
      const seq = ++reqSeq;
      const pLabel = PERSONA_MAP[pid] || pid;
      copyBtn.classList.add("cc-lens-hidden");
      regenBtn.classList.add("cc-lens-hidden");
      contentEl.innerHTML = `
        <div class="cc-lens-loading">
          <div class="cc-lens-loading-text"><span class="cc-lens-dot"></span>正在以「${escapeHtml(pLabel)}」视角拆解…</div>
          <div class="cc-lens-shimmer"></div>
          <div class="cc-lens-shimmer short"></div>
        </div>
      `;
      const msg = {
        type: "CCAGENT_LENS_ANALYZE",
        text: tweetData.formatted,
        url: tweetData.url || "",
        images: tweetData.images,
        persona_id: pid,
        force: Boolean(force),
      };
      if (customText !== undefined) msg.custom_persona = customText;
      chrome.runtime.sendMessage(msg, (res) => {
        if (seq !== reqSeq) return;
        if (chrome.runtime.lastError) {
          contentEl.innerHTML = `<div class="cc-lens-err">通信失败：${escapeHtml(chrome.runtime.lastError.message)}</div>`;
          return;
        }
        if (!res || !res.ok) {
          contentEl.innerHTML = `<div class="cc-lens-err">${escapeHtml((res && res.error) || "分析失败，请点右上角插件图标检查 API 配置")}</div>`;
          return;
        }
        if (res.persona_id) setActivePill(res.persona_id);
        if (res.custom_persona !== undefined) {
          currentCustom = res.custom_persona;
          if (!customInput.value) customInput.value = currentCustom;
        }
        lastMarkdown = res.markdown || "";
        contentEl.innerHTML = `<div class="cc-lens-body">${renderSimpleMarkdown(lastMarkdown)}</div>`;
        copyBtn.classList.remove("cc-lens-hidden");
        regenBtn.classList.remove("cc-lens-hidden");
      });
    };

    regenBtn.addEventListener("click", () => {
      runAnalyze(currentPersona, currentPersona === "custom" ? customInput.value.trim() : undefined, true);
    });

    card.querySelectorAll(".cc-lens-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.p;
        setActivePill(pid);
        if (pid === "custom" && !customInput.value.trim()) {
          customInput.focus();
          return;
        }
        runAnalyze(pid, pid === "custom" ? customInput.value.trim() : undefined);
      });
    });

    customGo.addEventListener("click", () => {
      const val = customInput.value.trim();
      if (!val) { customInput.focus(); return; }
      currentCustom = val;
      runAnalyze("custom", val);
    });

    customInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        customGo.click();
      }
    });

    copyBtn.addEventListener("click", async () => {
      if (!lastMarkdown) return;
      try {
        await navigator.clipboard.writeText(lastMarkdown);
        copyBtn.textContent = "已复制";
        setTimeout(() => { copyBtn.textContent = "复制"; }, 1400);
      } catch (_) {}
    });

    closeBtn.addEventListener("click", () => {
      card.remove();
    });

    chrome.storage.local.get(["ccLensPersona", "ccLensCustom"]).then((stored) => {
      const pid = stored.ccLensPersona || "money";
      currentCustom = stored.ccLensCustom || "";
      customInput.value = currentCustom;
      setActivePill(pid);
      runAnalyze(pid, pid === "custom" ? currentCustom : undefined);
    }).catch(() => {
      setActivePill("money");
      runAnalyze("money");
    });
  }

  function injectButtons() {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    articles.forEach((article) => {
      if (article.getAttribute(BTN_ATTR)) return;
      const bar = article.querySelector('[role="group"]');
      if (!bar) return;
      article.setAttribute(BTN_ATTR, "1");

      const wrap = document.createElement("div");
      wrap.style.cssText = "display:inline-flex;align-items:center;margin-left:6px;";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "CC";
      btn.title = "对我有什么用 · 一键分析";
      btn.style.cssText =
        "border:1px solid rgba(154,52,18,0.35);background:rgba(250,247,242,0.92);" +
        "color:#9a3412;font-size:11px;font-weight:700;border-radius:999px;" +
        "padding:2px 8px;cursor:pointer;line-height:1.4;transition:all .15s;";

      btn.addEventListener("mouseenter", () => {
        btn.style.background = "#9a3412";
        btn.style.color = "#fff";
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.background = "rgba(250,247,242,0.92)";
        btn.style.color = "#9a3412";
      });

      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const existing = article.querySelector(".cc-lens-card");
        if (existing) {
          existing.remove();
          return;
        }
        const tweetData = extractTweet(article);
        if (!tweetData.formatted) return;
        openInlineCard(article, tweetData);
      });

      wrap.appendChild(btn);
      bar.appendChild(wrap);
    });
  }

  injectButtons();
  const observer = new MutationObserver(() => injectButtons());
  observer.observe(document.body, { childList: true, subtree: true });
})();
