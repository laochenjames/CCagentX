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
  const PERSONA_SHORT = {
    money: "💰赚钱",
    invest: "📈交易",
    learn: "🧠认知",
    custom: "✏️自定义",
  };
  const PERSONA_ORDER = ["money", "invest", "learn", "custom"];
  let globalPersona = "money";
  let switchPersonas = [...PERSONA_ORDER];

  // ===== 自动过滤状态 =====
  const LENS_LETTER = { money: "M", invest: "I", learn: "L", custom: "C" };
  const LETTER_LENS = { M: "money", I: "invest", L: "learn", C: "custom" };
  const LETTER_ICON = { M: "💰", I: "📈", L: "🧠", C: "✏️" };
  const FILTER_DWELL_MS = 1000;
  const FILTER_BATCH_MAX = 12;
  const FILTER_FLUSH_MS = 300;
  const FILTER_WATCHDOG_MS = 30000;
  const LIBRARY_FLUSH_MS = 2000;
  let autoFilter = false;
  let captureMode = "dwell"; // "dwell" | "all"
  let filterEpoch = 0;
  let filterPausedUntil = 0;
  let filterFlushTimer = 0;
  let filterRestartTimer = 0;
  let filterInFlight = false;
  let libFlushTimer = 0;
  const filterState = new WeakMap();
  const dwellTimers = new WeakMap();
  const viewStats = new WeakMap();
  const visibleArticles = new Set();
  const filterMemo = new Map();
  const filterQueue = [];
  const libPending = new Map();

  function getOrInitViewStat(article) {
    let vs = viewStats.get(article);
    if (!vs) {
      vs = { visibleMs: 0, enterAt: 0, engaged: false, firstSeenAt: Date.now() };
      viewStats.set(article, vs);
    }
    return vs;
  }

  function currentVisibleMs(vs) {
    if (!vs) return 0;
    const extra = vs.enterAt && document.visibilityState === "visible" ? Math.max(0, Date.now() - vs.enterAt) : 0;
    return Math.round((vs.visibleMs || 0) + extra);
  }

  function flushLibraryUpsert() {
    clearTimeout(libFlushTimer);
    libFlushTimer = 0;
    if (!libPending.size) return;
    const items = [...libPending.values()];
    libPending.clear();
    try {
      chrome.runtime.sendMessage({ type: "CCAGENT_LIBRARY_UPSERT", items });
    } catch (_) {}
  }

  function queueLibraryUpsert(article, st) {
    if (!st || st.state !== "hit" || !st.id || !st.hits) return;
    const vs = getOrInitViewStat(article);
    const prev = libPending.get(st.id);
    const td = prev ? null : extractTweet(article);
    const userEl = !prev ? article.querySelector('[data-testid="User-Name"]') : null;
    const author = prev
      ? prev.author
      : (userEl ? userEl.innerText.replace(/\n+/g, " ").trim().slice(0, 80) : "");
    libPending.set(st.id, {
      id: st.id,
      url: (td && td.url) || (prev && prev.url) || "",
      author,
      text: (td && td.formatted) || (prev && prev.text) || "",
      images: (td && td.images) || (prev && prev.images) || [],
      hits: st.hits,
      reason: st.reason || "",
      firstSeenAt: vs.firstSeenAt || Date.now(),
      visibleMs: Math.max((prev && prev.visibleMs) || 0, currentVisibleMs(vs)),
      engaged: Boolean((prev && prev.engaged) || vs.engaged),
      captureMode,
    });
    if (!libFlushTimer) libFlushTimer = setTimeout(flushLibraryUpsert, LIBRARY_FLUSH_MS);
  }

  function isDetailMainArticle(article) {
    const pageMatch = /\/status\/(\d+)/.exec(location.pathname);
    if (!pageMatch) return false;
    const tm = article.querySelector("time");
    const link = tm && tm.closest("a");
    const artMatch = link && /\/status\/(\d+)/.exec(link.href || "");
    return Boolean(artMatch && artMatch[1] === pageMatch[1]);
  }

  const filterObserver = new IntersectionObserver((entries) => {
    if (!autoFilter || captureMode !== "all") return;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const article = e.target;
      const st = filterState.get(article);
      if (st && st.state !== "idle") continue;
      onEnterFilterZone(article);
    }
  }, { rootMargin: "300px 0px 1500px 0px", threshold: 0 });

  const viewObserver = new IntersectionObserver((entries) => {
    const now = Date.now();
    const docVisible = document.visibilityState === "visible";
    const vh = window.innerHeight || 0;
    for (const e of entries) {
      const article = e.target;
      const vs = getOrInitViewStat(article);
      const isVisible =
        e.isIntersecting &&
        (e.intersectionRatio >= 0.35 ||
          e.intersectionRect.height >= Math.min(e.boundingClientRect.height * 0.5, vh * 0.4));
      if (isVisible) {
        if (!visibleArticles.has(article)) {
          visibleArticles.add(article);
          if (docVisible && !vs.enterAt) vs.enterAt = now;
          if (autoFilter && captureMode === "dwell") {
            const st = filterState.get(article);
            if ((!st || st.state === "idle") && !dwellTimers.has(article)) {
              dwellTimers.set(article, setTimeout(() => {
                dwellTimers.delete(article);
                onEnterFilterZone(article);
              }, FILTER_DWELL_MS));
            }
          }
        }
      } else {
        if (visibleArticles.has(article)) {
          visibleArticles.delete(article);
        }
        const dt = dwellTimers.get(article);
        if (dt) { clearTimeout(dt); dwellTimers.delete(article); }
        if (vs.enterAt) {
          vs.visibleMs += Math.max(0, now - vs.enterAt);
          vs.enterAt = 0;
          const st = filterState.get(article);
          if (st && st.state === "hit") queueLibraryUpsert(article, st);
        }
      }
    }
  }, { threshold: Array.from({ length: 21 }, (_, i) => Number((i * 0.05).toFixed(2))) });

  document.addEventListener("visibilitychange", () => {
    const now = Date.now();
    if (document.visibilityState === "hidden") {
      visibleArticles.forEach((article) => {
        const vs = viewStats.get(article);
        if (vs && vs.enterAt) {
          vs.visibleMs += Math.max(0, now - vs.enterAt);
          vs.enterAt = 0;
          const st = filterState.get(article);
          if (st && st.state === "hit") queueLibraryUpsert(article, st);
        }
      });
      flushLibraryUpsert();
    } else {
      visibleArticles.forEach((article) => {
        const vs = viewStats.get(article);
        if (vs && !vs.enterAt) vs.enterAt = now;
      });
    }
  });

  function normalizeSwitchList(list) {
    if (!Array.isArray(list)) return [...PERSONA_ORDER];
    const clean = list.filter((p) => PERSONA_SHORT[p]);
    return clean.length ? clean : [...PERSONA_ORDER];
  }

  function syncAllPersonaBadges() {
    const label = `${PERSONA_SHORT[globalPersona] || PERSONA_SHORT.money} ⇄`;
    document.querySelectorAll(".cc-persona-switch").forEach((el) => {
      el.textContent = label;
    });
  }

  try {
    chrome.storage.local.get(["ccLensPersona", "ccSwitchPersonas", "ccGenOpts"]).then((d) => {
      const opts = (d && d.ccGenOpts) || {};
      autoFilter = Boolean(opts.auto_filter);
      captureMode = opts.capture_mode === "all" ? "all" : "dwell";
      if (autoFilter) restartFilter();
      if (d && d.ccSwitchPersonas) {
        switchPersonas = normalizeSwitchList(d.ccSwitchPersonas);
      }
      if (d && d.ccLensPersona && PERSONA_SHORT[d.ccLensPersona]) {
        globalPersona = d.ccLensPersona;
      }
      syncAllPersonaBadges();
    }).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes.ccGenOpts) {
        const nextOpts = changes.ccGenOpts.newValue || {};
        const nextAuto = Boolean(nextOpts.auto_filter);
        const nextCapture = nextOpts.capture_mode === "all" ? "all" : "dwell";
        if (nextCapture !== captureMode) {
          captureMode = nextCapture;
          if (autoFilter) scheduleRestartFilter();
        }
        if (nextAuto !== autoFilter) {
          autoFilter = nextAuto;
          scheduleRestartFilter();
        }
      }
      if ((changes.ccSwitchPersonas || changes.ccLensCustom || changes.ccLensQualifiers) && autoFilter) scheduleRestartFilter();
      if (changes.ccSwitchPersonas) {
        switchPersonas = normalizeSwitchList(changes.ccSwitchPersonas.newValue);
      }
      if (changes.ccLensPersona && changes.ccLensPersona.newValue) {
        const next = changes.ccLensPersona.newValue;
        if (PERSONA_SHORT[next]) {
          globalPersona = next;
          syncAllPersonaBadges();
        }
      }
    });
  } catch (_) {}

  // ===== 自动过滤：驻留触发 → 批量请求 → 按钮状态 =====
  function injectFilterStyles() {
    // CC 按钮保持静态外观，不注入过滤状态样式
  }

  function tweetIdOf(url, text) {
    const m = /\/status\/(\d+)/.exec(url || "");
    if (m) return m[1];
    let h = 5381;
    const s = String(text || "").slice(0, 200);
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return "t" + (h >>> 0).toString(36);
  }

  function buildFilterText(article) {
    const textEls = article.querySelectorAll('[data-testid="tweetText"]');
    const text = textEls[0] ? textEls[0].innerText.trim() : "";
    const quote = textEls.length > 1 ? textEls[1].innerText.trim() : "";
    const userEl = article.querySelector('[data-testid="User-Name"]');
    const author = userEl ? userEl.innerText.replace(/\n+/g, " ").trim().slice(0, 40) : "";
    const media = [];
    if (article.querySelector('[data-testid="tweetPhoto"]')) media.push("有图");
    if (article.querySelector('[data-testid="videoPlayer"]')) media.push("有视频");
    const parts = [];
    if (author) parts.push(`作者：${author}`);
    parts.push(text.slice(0, 280) || "（无正文）");
    if (quote && quote !== text) parts.push(`【引用】${quote.slice(0, 140)}`);
    if (media.length) parts.push(`[${media.join("、")}]`);
    return {
      text: parts.join("\n"),
      author,
      snippet: (text || quote || "").replace(/\s+/g, " ").trim().slice(0, 32),
      bodyLen: text.length,
      hasQuote: Boolean(quote),
      hasMedia: media.length > 0,
    };
  }

  let pendingFilterLogs = [];
  let pendingReplySkipCount = 0;
  let filterLogTimer = 0;
  function scheduleFilterLogFlush() {
    if (!filterLogTimer) {
      filterLogTimer = setTimeout(() => {
        filterLogTimer = 0;
        const batch = pendingFilterLogs.splice(0, 50);
        const replySkips = pendingReplySkipCount;
        pendingReplySkipCount = 0;
        if (!batch.length && !replySkips) return;
        try {
          chrome.runtime.sendMessage(
            { type: "CCAGENT_FILTER_LOG", entries: batch, localSkipCount: replySkips },
            () => { void chrome.runtime.lastError; }
          );
        } catch (_) {}
        if (pendingFilterLogs.length > 0 || pendingReplySkipCount > 0) {
          scheduleFilterLogFlush();
        }
      }, 1500);
    }
  }
  function queueFilterLog(entry) {
    pendingFilterLogs.push(entry);
    scheduleFilterLogFlush();
  }
  function queueReplySkipStat() {
    pendingReplySkipCount += 1;
    scheduleFilterLogFlush();
  }

  // 本地规则：零 token。只处理最明确的情况，其余交给模型。
  function localVerdict(info) {
    if (!info.bodyLen && !info.hasQuote) return { hits: "?", reason: "无文字，需自己看" };
    if (info.bodyLen < 6 && !info.hasQuote && !info.hasMedia) return { hits: "0", reason: "内容太短" };
    return null;
  }

  function applyFilterVisual(article) {
    const btn = article.querySelector(".cc-main-btn");
    if (!btn) return;
    delete btn.dataset.ccf;
    btn.textContent = "CC";
    btn.title = "什么值得看 · 一键分析";
  }

  function finishFilter(article, r) {
    const st = filterState.get(article) || { id: "" };
    st.hits = r.hits;
    st.reason = r.reason || "";
    st.state = r.hits === "0" ? "miss" : r.hits === "?" ? "unk" : "hit";
    filterState.set(article, st);
    applyFilterVisual(article);
    if (st.state === "hit") queueLibraryUpsert(article, st);
  }

  // 回复不做自动过滤：推文详情页里的回复（主推文放行以便显示命中状态），
  // 以及时间线/个人主页里带「回复 @」标记的推文。其他界面语言的标记暂未覆盖。
  function isReplyArticle(article) {
    const pageMatch = /\/status\/(\d+)/.exec(location.pathname);
    if (pageMatch) {
      const tm = article.querySelector("time");
      const link = tm && tm.closest("a");
      const artMatch = link && /\/status\/(\d+)/.exec(link.href || "");
      if (artMatch && artMatch[1] === pageMatch[1]) return false;
      return true;
    }
    const head = (article.innerText || "").slice(0, 300);
    return /(^|\n)\s*(Replying to|回复)\s*@/i.test(head);
  }

  function onEnterFilterZone(article) {
    if (!autoFilter || !document.contains(article)) return;
    const old = filterState.get(article);
    if (old && old.state !== "idle") return;
    if (isReplyArticle(article)) {
      filterState.set(article, { id: "", state: "skip", hits: "", reason: "" });
      applyFilterVisual(article);
      queueReplySkipStat();
      return;
    }
    const info = buildFilterText(article);
    const tm = article.querySelector("time");
    const link = tm && tm.closest("a");
    const id = tweetIdOf(link ? link.href : "", info.text);
    filterState.set(article, { id, state: "pending", hits: "", reason: "" });

    const memo = filterMemo.get(id);
    if (memo) { finishFilter(article, memo); return; }
    const lv = localVerdict(info);
    if (lv) {
      filterMemo.set(id, lv);
      finishFilter(article, lv);
      const localRes = lv.hits === "?" ? "本地跳过(无文字)" : "本地跳过(过短)";
      queueFilterLog({ id, author: info.author, snippet: info.snippet, result: localRes });
      return;
    }
    applyFilterVisual(article);
    if (Date.now() < filterPausedUntil) {
      finishFilter(article, { hits: "?", reason: "过滤暂不可用" });
      return;
    }
    filterQueue.push({ article, id, text: info.text, author: info.author, snippet: info.snippet });
    if (!filterInFlight) {
      if (filterQueue.length >= FILTER_BATCH_MAX) flushFilter();
      else if (!filterFlushTimer) filterFlushTimer = setTimeout(flushFilter, FILTER_FLUSH_MS);
    }
  }

  function flushFilter() {
    clearTimeout(filterFlushTimer);
    filterFlushTimer = 0;
    if (filterInFlight || !filterQueue.length) return;
    if (Date.now() < filterPausedUntil) {
      filterQueue.splice(0).forEach((b) =>
        finishFilter(b.article, { hits: "?", reason: "过滤暂不可用" })
      );
      return;
    }
    filterInFlight = true;
    const vh = window.innerHeight || 800;
    const dist = (a) => {
      if (!document.contains(a)) return 1e9;
      const r = a.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - vh / 2);
    };
    filterQueue.sort((x, y) => dist(x.article) - dist(y.article));
    const batch = filterQueue.splice(0, FILTER_BATCH_MAX);
    const byId = new Map();
    batch.forEach((b) => {
      if (!byId.has(b.id)) byId.set(b.id, { text: b.text, author: b.author || "", snippet: b.snippet || "", articles: [] });
      byId.get(b.id).articles.push(b.article);
    });
    const items = [...byId.entries()].map(([id, v]) => ({ id, text: v.text, author: v.author, snippet: v.snippet }));
    const epoch = filterEpoch;
    let settled = false;
    let watchdog = 0;
    const settle = (res, errMsg) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      if (epoch !== filterEpoch) return;
      filterInFlight = false;
      const results = (res && res.results) || {};
      byId.forEach((v, id) => {
        const r = results[id];
        if (r) {
          filterMemo.set(id, r);
          v.articles.forEach((a) => finishFilter(a, r));
        } else {
          v.articles.forEach((a) => finishFilter(a, { hits: "?", reason: errMsg ? errMsg.slice(0, 30) : "" }));
        }
      });
      if (errMsg) {
        filterPausedUntil = Date.now() + (res && res.capped ? 30 * 60 * 1000 : 60 * 1000);
      }
      if (filterQueue.length && !filterFlushTimer) filterFlushTimer = setTimeout(flushFilter, 300);
    };
    watchdog = setTimeout(() => settle(null, "超时"), FILTER_WATCHDOG_MS);
    try {
      chrome.runtime.sendMessage({ type: "CCAGENT_FILTER_BATCH", items }, (res) => {
        const lastErr = chrome.runtime.lastError;
        if (lastErr || !res) settle(null, (lastErr && lastErr.message) || "过滤失败");
        else if (!res.ok) settle(res, res.error || "过滤失败");
        else settle(res, "");
      });
    } catch (err) {
      settle(null, "过滤失败");
    }
  }

  function restartFilter() {
    filterEpoch++;
    filterInFlight = false;
    clearTimeout(filterFlushTimer);
    filterFlushTimer = 0;
    filterQueue.length = 0;
    filterMemo.clear();
    filterPausedUntil = 0;
    document.querySelectorAll('article[data-testid="tweet"]').forEach((article) => {
      const dt = dwellTimers.get(article);
      if (dt) { clearTimeout(dt); dwellTimers.delete(article); }
      filterState.delete(article);
      applyFilterVisual(article);
      filterObserver.unobserve(article);
      if (autoFilter && article.getAttribute(BTN_ATTR)) {
        if (isDetailMainArticle(article)) {
          const vs = getOrInitViewStat(article);
          vs.engaged = true;
          onEnterFilterZone(article);
        } else if (captureMode === "all") {
          filterObserver.observe(article);
        } else if (visibleArticles.has(article)) {
          dwellTimers.set(article, setTimeout(() => {
            dwellTimers.delete(article);
            onEnterFilterZone(article);
          }, FILTER_DWELL_MS));
        }
      }
    });
  }

  function scheduleRestartFilter() {
    clearTimeout(filterRestartTimer);
    filterRestartTimer = setTimeout(restartFilter, 1500);
  }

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
      .cc-lens-body a {
        color: #c2410c;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .cc-lens-card.cc-dark .cc-lens-body a {
        color: #fb923c;
      }
      .cc-lens-notice {
        margin-bottom: 6px;
        padding: 4px 8px;
        border-radius: 6px;
        background: rgba(194, 65, 12, 0.08);
        color: #9a3412;
        font-size: 11.5px;
      }
      .cc-lens-card.cc-dark .cc-lens-notice {
        background: rgba(251, 146, 60, 0.14);
        color: #fdba74;
      }
      .cc-lens-pre {
        margin-bottom: 8px;
        padding: 4px 8px;
        border-radius: 6px;
        background: rgba(194, 65, 12, 0.07);
        color: #9a3412;
        font-size: 12px;
        line-height: 1.4;
      }
      .cc-lens-card.cc-dark .cc-lens-pre {
        background: rgba(251, 146, 60, 0.12);
        color: #fdba74;
      }
      .cc-lens-mini-btn.active {
        background: #c2410c;
        border-color: #c2410c;
        color: #ffffff;
        opacity: 1;
      }
      .cc-lens-err {
        color: #dc2626;
        font-size: 12.5px;
      }
      .cc-lens-card.cc-dark .cc-lens-err {
        color: #f87171;
      }
      .cc-lens-cursor {
        display: inline-block;
        width: 2px;
        height: 13px;
        margin-left: 3px;
        vertical-align: -2px;
        background: #c2410c;
        animation: cc-blink 0.9s steps(2, start) infinite;
      }
      .cc-lens-card.cc-dark .cc-lens-cursor {
        background: #fb923c;
      }
      @keyframes cc-blink {
        0%, 100% { opacity: 1; }
        50% { opacity: 0; }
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
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
        const cleanUrl = url.replace(/&amp;/g, "&");
        return `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      });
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

  function openInlineCard(article, tweetData, opts) {
    opts = opts || {};
    let autoPick = Boolean(opts.prejudged && opts.initialPersona);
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
    let currentDepth = "fast";
    let lastMarkdown = "";
    let reqSeq = 0;
    let activePort = null;

    const closeActivePort = () => {
      if (activePort) {
        try { activePort.disconnect(); } catch (_) {}
        activePort = null;
      }
    };
    card._ccCleanup = closeActivePort;

    card.innerHTML = `
      <div class="cc-lens-head">
        <div class="cc-lens-pills">
          ${PERSONAS.map((p) => `<button class="cc-lens-pill" data-p="${p.id}" type="button">${p.label}</button>`).join("")}
        </div>
        <div class="cc-lens-tools">
          <button class="cc-lens-mini-btn cc-btn-deep" type="button" title="强制联网深挖核实与一手来源">🔍 深挖</button>
          <button class="cc-lens-mini-btn cc-btn-regen cc-lens-hidden" type="button" title="重新生成">↻</button>
          <button class="cc-lens-mini-btn cc-btn-copy cc-lens-hidden" type="button">复制</button>
          <button class="cc-lens-mini-btn cc-btn-close" type="button" title="收起">×</button>
        </div>
      </div>
      <div class="cc-lens-custom-row cc-lens-hidden">
        <input type="text" class="cc-custom-input" placeholder="我是谁 / 我想要什么（如：独立开发者，想找 AI 副业方向）">
        <button class="cc-lens-mini-btn cc-btn-custom-go" type="button">确定</button>
      </div>
      <div class="cc-lens-pre cc-lens-hidden"></div>
      <div class="cc-lens-content"></div>
    `;

    const preEl = card.querySelector(".cc-lens-pre");
    const contentEl = card.querySelector(".cc-lens-content");
    const deepBtn = card.querySelector(".cc-btn-deep");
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
      const letter = LENS_LETTER[pid];
      if (opts.prejudged && opts.preHits && letter && opts.preHits.includes(letter)) {
        const icon = LETTER_ICON[letter] || "";
        preEl.textContent = `预判：相关性命中（未核实）· ${icon}${opts.preReason ? " " + opts.preReason : ""}`;
        preEl.classList.remove("cc-lens-hidden");
      } else {
        preEl.classList.add("cc-lens-hidden");
      }
    };

    const setDepthState = (d) => {
      currentDepth = d === "deep" ? "deep" : "fast";
      deepBtn.classList.toggle("active", currentDepth === "deep");
    };

    const runAnalyze = (pid, customText, force, depth) => {
      closeActivePort();
      const seq = ++reqSeq;
      const targetDepth = depth === "deep" ? "deep" : "fast";
      setDepthState(targetDepth);
      const pLabel = PERSONA_MAP[pid] || pid;
      const loadingTip = targetDepth === "deep"
        ? `正在以「${escapeHtml(pLabel)}」视角深挖核实…`
        : `正在以「${escapeHtml(pLabel)}」视角拆解…`;
      copyBtn.classList.add("cc-lens-hidden");
      regenBtn.classList.add("cc-lens-hidden");
      contentEl.innerHTML = `
        <div class="cc-lens-loading">
          <div class="cc-lens-loading-text"><span class="cc-lens-dot"></span>${loadingTip}</div>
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
        depth: targetDepth,
        force: Boolean(force),
      };
      if (customText !== undefined) msg.custom_persona = customText;
      if (autoPick) {
        // 预过滤已确认有用：首次展开跳过「先判断」，且不改写用户的默认视角
        if (pid === opts.initialPersona) {
          msg.prejudged = true;
          msg.no_persist = true;
          if (opts.preReason) msg.pre_reason = opts.preReason;
        }
        autoPick = false;
      }

      let port;
      try {
        port = chrome.runtime.connect({ name: "cc-lens-stream" });
      } catch (err) {
        contentEl.innerHTML = `<div class="cc-lens-err">通信失败：${escapeHtml((err && err.message) || "请刷新页面后重试")}</div>`;
        return;
      }
      activePort = port;

      let streamText = "";
      let bodyEl = null;
      let rafId = 0;
      let finished = false;

      const renderStream = () => {
        rafId = 0;
        if (seq !== reqSeq || finished) return;
        if (!bodyEl) {
          contentEl.innerHTML = '<div class="cc-lens-body"></div>';
          bodyEl = contentEl.querySelector(".cc-lens-body");
        }
        const nearBottom = bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight < 36;
        bodyEl.innerHTML = `${renderSimpleMarkdown(streamText)}<span class="cc-lens-cursor"></span>`;
        if (nearBottom) bodyEl.scrollTop = bodyEl.scrollHeight;
      };

      port.onMessage.addListener((res) => {
        if (seq !== reqSeq || !res) return;
        if (res.type === "delta" && typeof res.text === "string" && res.text) {
          streamText += res.text;
          if (!rafId) rafId = requestAnimationFrame(renderStream);
          return;
        }
        if (res.type === "done") {
          finished = true;
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          if (res.persona_id) setActivePill(res.persona_id);
          if (res.depth) setDepthState(res.depth);
          if (res.custom_persona !== undefined) {
            currentCustom = res.custom_persona;
            if (!customInput.value) customInput.value = currentCustom;
          }
          lastMarkdown = res.markdown || streamText || "";
          const noticeHtml = res.notice ? `<div class="cc-lens-notice">${escapeHtml(res.notice)}</div>` : "";
          contentEl.innerHTML = `${noticeHtml}<div class="cc-lens-body">${renderSimpleMarkdown(lastMarkdown)}</div>`;
          copyBtn.classList.remove("cc-lens-hidden");
          regenBtn.classList.remove("cc-lens-hidden");
          closeActivePort();
          return;
        }
        if (res.type === "error") {
          finished = true;
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          contentEl.innerHTML = `<div class="cc-lens-err">${escapeHtml(res.error || "分析失败，请点右上角插件图标检查 API 配置")}</div>`;
          closeActivePort();
        }
      });

      port.onDisconnect.addListener(() => {
        if (activePort === port) activePort = null;
        if (seq !== reqSeq || finished) return;
        finished = true;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (streamText) {
          lastMarkdown = streamText;
          contentEl.innerHTML = `<div class="cc-lens-body">${renderSimpleMarkdown(lastMarkdown)}</div>`;
          copyBtn.classList.remove("cc-lens-hidden");
          regenBtn.classList.remove("cc-lens-hidden");
        } else {
          const errMsg = chrome.runtime.lastError && chrome.runtime.lastError.message;
          contentEl.innerHTML = `<div class="cc-lens-err">连接中断${errMsg ? "：" + escapeHtml(errMsg) : "，请重试"}</div>`;
        }
      });

      port.postMessage(msg);
    };

    deepBtn.addEventListener("click", () => {
      if (currentPersona === "custom" && !customInput.value.trim()) {
        customInput.focus();
        return;
      }
      runAnalyze(currentPersona, currentPersona === "custom" ? customInput.value.trim() : undefined, false, "deep");
    });

    regenBtn.addEventListener("click", () => {
      runAnalyze(currentPersona, currentPersona === "custom" ? customInput.value.trim() : undefined, true, currentDepth);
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
      closeActivePort();
      card.remove();
    });

    chrome.storage.local.get(["ccLensPersona", "ccLensCustom"]).then((stored) => {
      const pid = opts.initialPersona || stored.ccLensPersona || "money";
      currentCustom = stored.ccLensCustom || "";
      customInput.value = currentCustom;
      setActivePill(pid);
      runAnalyze(pid, pid === "custom" ? currentCustom : undefined);
    }).catch(() => {
      const p0 = opts.initialPersona && opts.initialPersona !== "custom" ? opts.initialPersona : "money";
      setActivePill(p0);
      runAnalyze(p0);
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
      wrap.style.cssText = "display:inline-flex;align-items:center;gap:3px;margin-left:6px;min-width:0;max-width:100%;";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cc-main-btn";
      btn.textContent = "CC";
      btn.title = "什么值得看 · 一键分析";
      btn.style.cssText =
        "border:1px solid rgba(154,52,18,0.35);background:rgba(250,247,242,0.92);" +
        "color:#9a3412;font-size:11px;font-weight:700;border-radius:999px;" +
        "padding:2px 8px;cursor:pointer;line-height:1.4;transition:all .15s;flex-shrink:0;";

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
          if (typeof existing._ccCleanup === "function") existing._ccCleanup();
          existing.remove();
          return;
        }
        const tweetData = extractTweet(article);
        if (!tweetData.formatted) return;
        const st = filterState.get(article);
        let cardOpts = {};
        if (autoFilter && st && st.state === "hit") {
          const letters = st.hits.split("").filter((l) => LETTER_LENS[l]);
          const pick = letters.includes(LENS_LETTER[globalPersona]) ? LENS_LETTER[globalPersona] : letters[0];
          if (pick) {
            cardOpts = {
              initialPersona: LETTER_LENS[pick],
              prejudged: true,
              preReason: st.reason || "",
              preHits: st.hits || "",
            };
          }
        } else if (autoFilter && st && st.state === "miss") {
          // 用户点开了被判为不值得看的推文：记一条反馈，用来事后校准提示词
          try {
            chrome.runtime.sendMessage({
              type: "CCAGENT_FILTER_FEEDBACK",
              item: { id: st.id, reason: st.reason, snippet: tweetData.formatted.slice(0, 160) },
            });
          } catch (_) {}
        }
        openInlineCard(article, tweetData, cardOpts);
      });

      const switchBtn = document.createElement("button");
      switchBtn.type = "button";
      switchBtn.className = "cc-persona-switch";
      switchBtn.textContent = `${PERSONA_SHORT[globalPersona] || PERSONA_SHORT.money} ⇄`;
      switchBtn.title = "点击在自选视角间切换（可在插件设置中自定义）";
      switchBtn.style.cssText =
        "border:1px dashed rgba(113,118,123,0.45);background:rgba(113,118,123,0.08);" +
        "color:rgb(113,118,123);font-size:10.5px;font-weight:500;border-radius:6px;" +
        "padding:2px 6px;cursor:pointer;line-height:1.4;transition:all .15s;white-space:nowrap;flex-shrink:0;";

      switchBtn.addEventListener("mouseenter", () => {
        switchBtn.style.borderColor = "#c2410c";
        switchBtn.style.color = "#c2410c";
        switchBtn.style.background = "rgba(194,65,12,0.08)";
      });
      switchBtn.addEventListener("mouseleave", () => {
        switchBtn.style.borderColor = "rgba(113,118,123,0.45)";
        switchBtn.style.color = "rgb(113,118,123)";
        switchBtn.style.background = "rgba(113,118,123,0.08)";
      });

      switchBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const list = switchPersonas.length ? switchPersonas : PERSONA_ORDER;
        const idx = list.indexOf(globalPersona);
        globalPersona = list[(idx + 1) % list.length];
        syncAllPersonaBadges();
        try { chrome.storage.local.set({ ccLensPersona: globalPersona }); } catch (_) {}
      });

      wrap.appendChild(btn);
      wrap.appendChild(switchBtn);
      bar.appendChild(wrap);
      viewObserver.observe(article);
      article.addEventListener("click", (e) => {
        if (e.target && e.target.closest && e.target.closest(".cc-persona-switch")) return;
        const vs = getOrInitViewStat(article);
        if (!vs.engaged) {
          vs.engaged = true;
          const st = filterState.get(article);
          if (st && st.state === "hit") {
            queueLibraryUpsert(article, st);
          } else if (autoFilter && captureMode === "dwell" && (!st || st.state === "idle")) {
            const dt = dwellTimers.get(article);
            if (dt) { clearTimeout(dt); dwellTimers.delete(article); }
            onEnterFilterZone(article);
          }
        }
      }, true);
      if (autoFilter) {
        const tm = article.querySelector("time");
        const link = tm && tm.closest("a");
        const m = link && /\/status\/(\d+)/.exec(link.href || "");
        const memo = m ? filterMemo.get(m[1]) : null;
        if (memo && !isReplyArticle(article)) {
          filterState.set(article, { id: m[1], state: "pending", hits: "", reason: "" });
          finishFilter(article, memo);
        } else if (isDetailMainArticle(article)) {
          const vs = getOrInitViewStat(article);
          vs.engaged = true;
          onEnterFilterZone(article);
        } else if (captureMode === "all") {
          filterObserver.observe(article);
        }
      }
    });
  }

  injectFilterStyles();
  injectButtons();
  const observer = new MutationObserver(() => injectButtons());
  observer.observe(document.body, { childList: true, subtree: true });
})();
