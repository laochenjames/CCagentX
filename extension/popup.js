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
      const tag = PERSONA_LABELS[item.persona_id] || item.persona_id || "";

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

  $("btn-save-settings").addEventListener("click", async () => {
    const provider = $("cfg-provider").value || "xai";
    const model = ($("cfg-model").value || "").trim();
    const api_key = ($("cfg-key").value || "").trim();
    const genOpts = {
      web_search: Boolean($("cfg-web-search").checked),
      no_thinking: Boolean($("cfg-no-thinking").checked),
      x_video: Boolean($("cfg-x-video").checked),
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
    if (grokPollTimer) { clearTimeout(grokPollTimer); grokPollTimer = null; }
    const codeBox = $("grok-oauth-code");
    const statusEl = $("cfg-status");
    statusEl.textContent = "正在请求授权码…";
    try {
      const resp = await fetch(GROK_OAUTH.deviceEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: GROK_OAUTH.clientId,
          scope: GROK_OAUTH.scope,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.device_code || !data.user_code) {
        throw new Error(data.error_description || data.error || `HTTP ${resp.status}`);
      }
      const verifyUrl = data.verification_uri_complete || data.verification_uri || "https://auth.x.ai/oauth2/device";
      codeBox.textContent = `授权短码：${data.user_code}（请在打开的官方页确认）`;
      codeBox.classList.remove("hidden");
      statusEl.textContent = "等待确认…";
      chrome.tabs.create({ url: verifyUrl });

      const deadline = Date.now() + (Number(data.expires_in) || 600) * 1000;
      let intervalMs = Math.max(3, Number(data.interval) || 5) * 1000;
      const poll = async () => {
        if (Date.now() > deadline) {
          statusEl.textContent = "授权码已过期";
          return;
        }
        try {
          const tr = await fetch(GROK_OAUTH.tokenEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              grant_type: "urn:ietf:params:oauth:grant-type:device_code",
              client_id: GROK_OAUTH.clientId,
              device_code: data.device_code,
            }),
          });
          const td = await tr.json();
          if (tr.ok && td.access_token) {
            await applyGrokOAuthToken({
              accessToken: td.access_token,
              refreshToken: td.refresh_token || "",
              expiresAt: Date.now() + (Number(td.expires_in) || 3600) * 1000,
            });
            codeBox.classList.add("hidden");
            statusEl.textContent = "✅ 已连接 Grok 订阅";
            return;
          }
          if (td.error === "authorization_pending") {
            grokPollTimer = setTimeout(poll, intervalMs);
            return;
          }
          if (td.error === "slow_down") {
            intervalMs += 3000;
            grokPollTimer = setTimeout(poll, intervalMs);
            return;
          }
          statusEl.textContent = td.error_description || td.error || "授权未完成";
        } catch (_) {
          grokPollTimer = setTimeout(poll, intervalMs);
        }
      };
      grokPollTimer = setTimeout(poll, intervalMs);
    } catch (err) {
      statusEl.textContent = err.message || "授权失败";
    }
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
      "ccLensHistory",
    ]);
    state.persona = data.ccLensPersona || "money";
    state.customPersona = data.ccLensCustom || "";
    state.byok = data.ccByok || { provider: "xai", model: "", api_key: "" };
    const genOpts = data.ccGenOpts || {};

    $("cfg-provider").value = state.byok.provider || "xai";
    $("cfg-model").value = state.byok.model || "";
    $("cfg-key").value = state.byok.api_key || "";
    $("cfg-custom-persona").value = state.customPersona;
    $("cfg-web-search").checked = Boolean(genOpts.web_search);
    $("cfg-no-thinking").checked = Boolean(genOpts.no_thinking);
    $("cfg-x-video").checked = Boolean(genOpts.x_video);
    syncPersonaPills();
    renderGrokOAuthStatus(data.ccGrokOAuth || null);
    renderHistory(data.ccLensHistory || []);
  }

  init();
})();
