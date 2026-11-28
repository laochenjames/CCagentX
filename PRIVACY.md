# Privacy Policy — CCagentX

Last updated: 2026-11-29

## English

### 1. Overview
CCagentX is a 100% client-side, open-source browser extension for X (Twitter). It does **not** operate any backend server, does **not** collect telemetry or analytics, and does **not** sell or share user data with any third party.

### 2. Data Accessed & Processed
When you explicitly click the `CC` button on a tweet on `x.com` or `twitter.com`, the extension reads:
- The tweet text, author display name, quoted tweet text (if present), tweet URL, and up to 2 attached image URLs (`pbs.twimg.com/media/`).
- Your chosen analysis perspective (e.g., Money, Investing, Learning, or your custom 1-line persona).

### 3. Direct Transmission to Your Chosen AI Provider
CCagentX has **no intermediary server**. Your browser sends the tweet content directly to the AI provider you explicitly configure in the extension's Settings:
- **xAI Grok** (`https://api.x.ai` and `https://auth.x.ai` for optional OAuth sign-in)
- **Google Gemini** (`https://generativelanguage.googleapis.com`)
- **DeepSeek** (`https://api.deepseek.com`)

Data sent to your chosen provider is governed by that provider's own privacy policy.

### 4. Local Storage & Deletion
- Your API key / OAuth token, selected perspective, custom persona, and analysis cache/history (up to 50 items) are stored **exclusively on your device** via `chrome.storage.local`.
- You can clear all cached history at any time via **Popup → 历史 → 清空历史**, log out of Grok OAuth via **设置 → 退出**, or remove all local data by uninstalling the extension.

### 5. Contact
For questions or privacy requests, please open an issue at: https://github.com/laochenjames/CCagentX/issues

---

## 中文说明

1. **无中转服务器**：CCagentX 是 100% 纯本地开源扩展，不运营任何后端服务器，不收集任何埋点、统计或个人身份数据。
2. **仅在点击时读取**：仅当你主动点击某条推文上的 `CC` 按钮时，扩展才会读取该推文的文本、作者名、引用推文、推文链接及最多 2 张配图，并由你的浏览器**直接发送**至你在「设置」中自行绑定的官方模型接口（xAI Grok / Google Gemini / DeepSeek）。
3. **本地存储与随时删除**：你的 API Key、OAuth 令牌、默认视角及分析历史（最多 50 条）仅保存在本机浏览器的 `chrome.storage.local` 中。你可以随时在弹窗中点击「清空历史」或「退出」，或卸载扩展彻底清除所有本地数据。
