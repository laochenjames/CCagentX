(function () {
  const $ = (id) => document.getElementById(id);

  const PERSONA_LABELS = {
    money: "💰 赚钱/变现",
    invest: "📈 投资/交易",
    learn: "🧠 长知识/认知",
    custom: "✏️ 自定义",
  };

  let state = {
    persona: "money",
    customPersona: "",
    byok: { provider: "xai", model: "", api_key: "" },
  };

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

  function fmtTime(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${mi}`;
  }

  function switchTab(tab) {
    const isHist = tab === "history";
    $("tab-history").classList.toggle("active", isHist);
    $("tab-settings").classList.toggle("active", !isHist);
    $("panel-history").classList.toggle("hidden", !isHist);
    $("panel-settings").classList.toggle("hidden", isHist);
  }

  $("tab-history").addEventListener("click", () => switchTab("history"));
  $("tab-settings").addEventListener("click", () => switchTab("settings"));

  function renderHistory(items) {
    const list = $("history-list");
    const arr = Array.isArray(items) ? items : [];
    $("history-count").textContent = `共 ${arr.length} 条记录`;
    list.innerHTML = "";
    if (!arr.length) {
      list.innerHTML = '<div class="pp-empty">暂无分析记录。<br>逛 X 时点推文上的 <strong>CC</strong> 按钮，结果会自动保存在这里。</div>';
      return;
    }
    arr.forEach((item) => {
      const card = document.createElement("div");
      card.className = "pp-hist-item";
      const baseTag = PERSONA_LABELS[item.persona_id] || item.persona_id || "";
      const tag = item.depth === "deep" ? `${baseTag} · 🔍深挖` : baseTag;

      const head = document.createElement("div");
      head.className = "pp-hist-head";
      head.innerHTML = `
        <div class="pp-hist-meta">
          <span class="pp-hist-tag">${escapeHtml(tag)}</span>
          <span>${escapeHtml(fmtTime(item.ts))}</span>
        </div>
        <div class="pp-hist-snippet">${escapeHtml(item.snippet || "（无摘要）")}</div>
      `;

      const detail = document.createElement("div");
      detail.className = "pp-hist-detail hidden";
      detail.innerHTML = `
        <div class="pp-hist-actions">
          <button class="pp-btn pp-copy-btn" type="button">复制</button>
          ${item.url ? `<button class="pp-btn pp-open-btn" type="button">原推文 ↗</button>` : ""}
        </div>
        <div>${renderSimpleMarkdown(item.markdown || "")}</div>
      `;

      head.addEventListener("click", () => {
        detail.classList.toggle("hidden");
      });

      const copyBtn = detail.querySelector(".pp-copy-btn");
      copyBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(item.markdown || "");
          copyBtn.textContent = "已复制";
          setTimeout(() => { copyBtn.textContent = "复制"; }, 1400);
        } catch (_) {}
      });

      const openBtn = detail.querySelector(".pp-open-btn");
      if (openBtn && item.url) {
        openBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          chrome.tabs.create({ url: item.url });
        });
      }

      card.appendChild(head);
      card.appendChild(detail);
      list.appendChild(card);
    });
  }

  $("btn-open-library").addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("library.html") });
  });

  $("btn-clear-history").addEventListener("click", async () => {
    await chrome.storage.local.set({ ccLensHistory: [], ccLensCache: {} });
    renderHistory([]);
  });

  function syncPersonaPills() {
    document.querySelectorAll(".pp-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.persona === state.persona);
    });
    $("cfg-custom-persona").classList.toggle("hidden", state.persona !== "custom");
  }

  document.querySelectorAll(".pp-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.persona = btn.dataset.persona || "money";
      syncPersonaPills();
      chrome.storage.local.set({ ccLensPersona: state.persona });
    });
  });

  $("cfg-custom-persona").addEventListener("input", (e) => {
    state.customPersona = e.target.value || "";
    chrome.storage.local.set({ ccLensCustom: state.customPersona });
  });

  function saveQualifiers() {
    const map = {};
    document.querySelectorAll(".cfg-q").forEach((i) => {
      map[i.dataset.lens] = (i.value || "").trim().slice(0, 60);
    });
    chrome.storage.local.set({ ccLensQualifiers: map });
  }
  document.querySelectorAll(".cfg-q").forEach((i) => i.addEventListener("input", saveQualifiers));

  function getSelectedSwitchPersonas() {
    const vals = [];
    document.querySelectorAll(".cfg-sw-p").forEach((cb) => {
      if (cb.checked) vals.push(cb.value);
    });
    return vals.length ? vals : ["money"];
  }

  document.querySelectorAll(".cfg-sw-p").forEach((cb) => {
    cb.addEventListener("change", () => {
      const checked = document.querySelectorAll(".cfg-sw-p:checked");
      if (!checked.length) {
        cb.checked = true;
        return;
      }
      chrome.storage.local.set({ ccSwitchPersonas: getSelectedSwitchPersonas() });
    });
  });

  $("cfg-auto-filter").addEventListener("change", async () => {
    const { ccGenOpts } = await chrome.storage.local.get("ccGenOpts");
    await chrome.storage.local.set({
      ccGenOpts: { ...(ccGenOpts || {}), auto_filter: Boolean($("cfg-auto-filter").checked) },
    });
  });

  $("cfg-capture-mode").addEventListener("change", async () => {
    const { ccGenOpts } = await chrome.storage.local.get("ccGenOpts");
    await chrome.storage.local.set({
      ccGenOpts: { ...(ccGenOpts || {}), capture_mode: $("cfg-capture-mode").value === "all" ? "all" : "dwell" },
    });
  });

  $("btn-copy-feedback").addEventListener("click", async () => {
    const { ccFilterFeedback } = await chrome.storage.local.get("ccFilterFeedback");
    const arr = Array.isArray(ccFilterFeedback) ? ccFilterFeedback : [];
    if (!arr.length) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(arr, null, 2));
      const btn = $("btn-copy-feedback");
      btn.textContent = "已复制";
      setTimeout(() => { btn.textContent = `复制漏判反馈（${arr.length}）`; }, 1400);
    } catch (_) {}
  });

  $("btn-save-settings").addEventListener("click", async () => {
    const provider = $("cfg-provider").value || "xai";
    const model = ($("cfg-model").value || "").trim();
    const api_key = ($("cfg-key").value || "").trim();
    const capVal = Math.max(50, Math.min(10000, Number($("cfg-filter-cap").value) || 1500));
    const analysisCapVal = Math.max(1, Math.min(5000, Number($("cfg-analysis-cap").value) || 100));
    const genOpts = {
      web_search: Boolean($("cfg-web-search").checked),
      no_thinking: Boolean($("cfg-no-thinking").checked),
      x_video: Boolean($("cfg-x-video").checked),
      auto_filter: Boolean($("cfg-auto-filter").checked),
      capture_mode: $("cfg-capture-mode").value === "all" ? "all" : "dwell",
      filter_model: ($("cfg-filter-model").value || "").trim(),
      filter_daily_cap: capVal,
      analysis_daily_cap: analysisCapVal,
    };
    state.byok = { provider, model, api_key };
    await chrome.storage.local.set({
      ccByok: state.byok,
      ccGenOpts: genOpts,
      ccLensPersona: state.persona,
      ccLensCustom: $("cfg-custom-persona").value || "",
    });
    $("cfg-status").textContent = "已保存";
    setTimeout(() => { $("cfg-status").textContent = ""; }, 1500);
  });

  const GROK_OAUTH = {
    clientId: "b1a00492-073a-47ea-816f-4c329264a828",
    scope: "openid offline_access grok-cli:access api:access",
    deviceEndpoint: "https://auth.x.ai/oauth2/device/code",
    tokenEndpoint: "https://auth.x.ai/oauth2/token",
    revokeEndpoint: "https://auth.x.ai/oauth2/revoke",
  };
  let grokPollTimer = null;

  function renderGrokOAuthStatus(oauthObj) {
    const badge = $("grok-oauth-badge");
    const btnIn = $("btn-grok-oauth-login");
    const btnOut = $("btn-grok-oauth-logout");
    if (oauthObj && oauthObj.accessToken) {
      badge.textContent = "已连接";
      badge.classList.add("connected");
      btnIn.textContent = "重新授权";
      btnOut.classList.remove("hidden");
    } else {
      badge.textContent = "未登录";
      badge.classList.remove("connected");
      btnIn.textContent = "登录 Grok 订阅";
      btnOut.classList.add("hidden");
    }
  }

  async function applyGrokOAuthToken(oauthObj) {
    await chrome.storage.local.set({ ccGrokOAuth: oauthObj });
    state.byok = {
      provider: "xai",
      model: ($("cfg-model").value || "").trim() || "grok-4.3",
      api_key: oauthObj.accessToken,
    };
    await chrome.storage.local.set({ ccByok: state.byok });
    $("cfg-provider").value = "xai";
    $("cfg-model").value = state.byok.model;
    $("cfg-key").value = state.byok.api_key;
    renderGrokOAuthStatus(oauthObj);
  }

  $("btn-grok-oauth-login").addEventListener("click", async () => {
    const codeBox = $("grok-oauth-code");
    const statusEl = $("cfg-status");
    statusEl.textContent = "正在请求授权码…";
    chrome.runtime.sendMessage({ type: "CCAGENT_GROK_OAUTH_START" }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        statusEl.textContent = (res && res.error) || (chrome.runtime.lastError && chrome.runtime.lastError.message) || "发起授权失败";
        return;
      }
      codeBox.textContent = `授权短码：${res.user_code}（请在打开的官方页确认，后台会自动完成连接）`;
      codeBox.classList.remove("hidden");
      statusEl.textContent = "后台轮询授权中…";
    });
  });

  $("btn-grok-oauth-logout").addEventListener("click", async () => {
    if (grokPollTimer) { clearTimeout(grokPollTimer); grokPollTimer = null; }
    const { ccGrokOAuth } = await chrome.storage.local.get("ccGrokOAuth");
    if (ccGrokOAuth && ccGrokOAuth.refreshToken) {
      try {
        await fetch(GROK_OAUTH.revokeEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: GROK_OAUTH.clientId,
            token: ccGrokOAuth.refreshToken,
          }),
        });
      } catch (_) {}
    }
    await chrome.storage.local.remove("ccGrokOAuth");
    if (state.byok && ccGrokOAuth && state.byok.api_key === ccGrokOAuth.accessToken) {
      state.byok = { provider: "xai", model: "", api_key: "" };
      await chrome.storage.local.set({ ccByok: state.byok });
      $("cfg-provider").value = "xai";
      $("cfg-model").value = "";
      $("cfg-key").value = "";
    }
    renderGrokOAuthStatus(null);
    $("grok-oauth-code").classList.add("hidden");
    $("cfg-status").textContent = "已退出";
  });

  async function init() {
    const data = await chrome.storage.local.get([
      "ccByok",
      "ccGenOpts",
      "ccGrokOAuth",
      "ccLensPersona",
      "ccLensCustom",
      "ccSwitchPersonas",
      "ccLensHistory",
      "ccFilterStats",
      "ccFilterFeedback",
      "ccFilterLog",
      "ccLensQualifiers",
      "ccLibrary",
    ]);
    state.persona = data.ccLensPersona || "money";
    state.customPersona = data.ccLensCustom || "";
    state.byok = data.ccByok || { provider: "xai", model: "", api_key: "" };
    const genOpts = data.ccGenOpts || {};
    const swList = Array.isArray(data.ccSwitchPersonas) && data.ccSwitchPersonas.length
      ? data.ccSwitchPersonas
      : ["money", "invest", "learn", "custom"];
    document.querySelectorAll(".cfg-sw-p").forEach((cb) => {
      cb.checked = swList.includes(cb.value);
    });

    $("cfg-provider").value = state.byok.provider || "xai";
    $("cfg-model").value = state.byok.model || "";
    $("cfg-key").value = state.byok.api_key || "";
    $("cfg-custom-persona").value = state.customPersona;
    $("cfg-web-search").checked = genOpts.web_search !== undefined ? Boolean(genOpts.web_search) : false;
    $("cfg-auto-filter").checked = Boolean(genOpts.auto_filter);
    $("cfg-capture-mode").value = genOpts.capture_mode === "all" ? "all" : "dwell";
    $("cfg-filter-model").value = genOpts.filter_model || "";
    const dailyCap = Math.max(50, Math.min(10000, Number(genOpts.filter_daily_cap) || 1500));
    $("cfg-filter-cap").value = String(dailyCap);
    const analysisCap = Math.max(1, Math.min(5000, Number(genOpts.analysis_daily_cap) || 100));
    $("cfg-analysis-cap").value = String(analysisCap);
    const quals = data.ccLensQualifiers && typeof data.ccLensQualifiers === "object" ? data.ccLensQualifiers : {};
    document.querySelectorAll(".cfg-q").forEach((i) => {
      i.value = typeof quals[i.dataset.lens] === "string" ? quals[i.dataset.lens] : "";
    });
    const fs = data.ccFilterStats;
    const todayStr = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    })();
    const isToday = Boolean(fs && fs.date === todayStr);
    const usedToday = isToday ? Number(fs.count) || 0 : 0;
    const avgMs = isToday && Number(fs.avgLatencyMs) > 0 ? fs.avgLatencyMs : 0;
    const latText = avgMs ? ` · 平均延迟 ${(avgMs / 1000).toFixed(1)}s` : "";
    $("filter-stats").textContent = `今日已判断 ${usedToday} / ${dailyCap} 条${latText}`;
    const hitsToday = isToday ? Number(fs.hits) || 0 : 0;
    const unkToday = isToday ? Number(fs.unk) || 0 : 0;
    const missToday = isToday ? Number(fs.miss) || 0 : 0;
    const skipToday = isToday ? Number(fs.localSkip) || 0 : 0;
    const anaOk = isToday ? Number(fs.analysisOk) || 0 : 0;
    const anaFail = isToday ? Number(fs.analysisFail) || 0 : 0;
    const tokIn = isToday ? Number(fs.tokensIn) || 0 : 0;
    const tokOut = isToday ? Number(fs.tokensOut) || 0 : 0;
    const tokText = tokIn || tokOut ? ` · Token ${tokIn}/${tokOut}` : "";
    $("filter-stats-detail").textContent = `命中 ${hitsToday} · ? ${unkToday} · 0 ${missToday} · 跳过 ${skipToday} · 分析 ${anaOk}/${anaFail}${tokText}`;
    if (chrome.storage.session) {
      chrome.storage.session.get("ccBgAuthExpired").then((sd) => {
        const el = $("bg-auth-expired-banner");
        if (el) el.style.display = sd && sd.ccBgAuthExpired ? "block" : "none";
      }).catch(() => {});
    }

    let filterLogCache = Array.isArray(data.ccFilterLog) ? data.ccFilterLog : [];
    const renderFilterLog = () => {
      const q = ($("filter-log-search").value || "").trim().toLowerCase();
      const box = $("filter-log-list");
      const list = q
        ? filterLogCache.filter((x) => String(x.author || "").toLowerCase().includes(q))
        : filterLogCache;
      if (!list.length) {
        box.textContent = q ? "无匹配作者记录" : "暂无判断日志";
        return;
      }
      box.innerHTML = list
        .slice(0, 100)
        .map((x) => {
          const t = x.ts ? new Date(x.ts).toTimeString().slice(0, 8) : "";
          const au = String(x.author || "未知").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
          const sn = String(x.snippet || "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
          const rs = String(x.result || "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
          return `<div style="padding:3px 0;border-bottom:1px solid rgba(120,113,108,0.12);"><b>${rs}</b> · ${au} <span style="color:#78716c;">${t}</span><div style="color:#57534e;">${sn}</div></div>`;
        })
        .join("");
    };
    $("filter-log-search").addEventListener("input", renderFilterLog);
    $("btn-clear-filter-log").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "CCAGENT_FILTER_LOG_CLEAR" }, () => {
        filterLogCache = [];
        renderFilterLog();
      });
    });
    renderFilterLog();
    const lib = Array.isArray(data.ccLibrary) ? data.ccLibrary : [];
    const missedCount = lib.filter((x) => {
      if (x.status === "read" || x.engaged) return false;
      return x.captureMode === "all" ? (Number(x.visibleMs) || 0) < 1500 : true;
    }).length;
    const voted = lib.filter((x) => x.vote === "up" || x.vote === "down");
    const upCount = voted.filter((x) => x.vote === "up").length;
    const upRate = voted.length ? `${Math.round((upCount / voted.length) * 100)}% (${upCount}/${voted.length})` : "—";
    $("lib-metrics").textContent = `收录库：共 ${lib.length} 条 · 未深入/漏看 ${missedCount} · 👍 率 ${upRate}`;
    if (chrome.storage.local.getBytesInUse) {
      chrome.storage.local.getBytesInUse("ccLibrary").then((bytes) => {
        const mb = ((Number(bytes) || 0) / (1024 * 1024)).toFixed(2);
        $("lib-metrics").textContent = `收录库：共 ${lib.length} 条 · 未深入/漏看 ${missedCount} · 👍 率 ${upRate} · 占用 ${mb} MB`;
      }).catch(() => {});
    }
    const fbCount = Array.isArray(data.ccFilterFeedback) ? data.ccFilterFeedback.length : 0;
    $("btn-copy-feedback").textContent = `复制漏判反馈（${fbCount}）`;
    $("cfg-no-thinking").checked = genOpts.no_thinking !== undefined ? Boolean(genOpts.no_thinking) : true;
    $("cfg-x-video").checked = Boolean(genOpts.x_video);
    syncPersonaPills();
    renderGrokOAuthStatus(data.ccGrokOAuth || null);
    renderHistory(data.ccLensHistory || []);
  }

  init();
})();
