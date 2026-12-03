# Privacy Policy — CCagentX

Last updated: 2026-12-01

## English

### 1. Overview
CCagentX is a 100% client-side, open-source browser extension for X (Twitter). It does **not** operate any backend server, does **not** collect telemetry or analytics, and does **not** sell or share user data with any third party.

### 2. Data Accessed & Processed
When you explicitly click the `CC` button on a tweet on `x.com` or `twitter.com`, the extension reads:
- The tweet text, author display name, quoted tweet text (if present), tweet URL, and up to 2 attached image URLs (`pbs.twimg.com/media/`).
- Your chosen analysis perspective (e.g., Money, Investing, Learning, or your custom 1-line persona).

**Optional "Auto filter & Library" (off by default).** If you turn it on in Settings, evaluated tweets (including both matched and unmatched tweets) are batched and sent (text only: author name, up to 280 characters of tweet text, up to 140 characters of quoted text, and a note whether media is attached; no images, no URLs) to your chosen AI provider to judge relevance:
- **Dwell / Click mode (default):** only tweets you dwell on for ~1 second or open in a detail view are sent.
- **All mode (optional):** tweets entering the viewport or pre-render zone below it are sent.

Matched tweets (up to 1,500 characters of tweet text per item, author, link, local viewing duration, fast analysis, and deep-dive results up to ~4,000 characters per item) are stored persistently in your local Library (up to 500 items), and their text is automatically sent again (without clicking `CC`) to your configured AI provider for background fast-mode analysis (up to a configurable daily cap, default 100 items/day). A configurable daily filter cap (default 1,500 tweets) applies. When off, nothing is read or sent unless you click `CC`.

### 3. Direct Transmission to Your Chosen AI Provider
CCagentX has **no intermediary server**. Your browser sends the tweet content directly to the AI provider you explicitly configure in the extension's Settings:
- **xAI Grok** (`https://api.x.ai` and `https://auth.x.ai` for optional OAuth sign-in)
- **Google Gemini** (`https://generativelanguage.googleapis.com`)
- **DeepSeek** (`https://api.deepseek.com`)

Data sent to your chosen provider is governed by that provider's own privacy policy.

### 4. Local Storage & Deletion
- Your API key / OAuth token, selected perspective, custom persona, analysis cache (`ccLensCache`, up to 80 items), analysis history (`ccLensHistory`, up to 50 items), local Library of matched tweets and analysis results (`ccLibrary`, up to 500 items, up to 1,500 characters of tweet text per item), auto-filter cache (`ccFilterCache`, up to 800 entries), filter feedback log (`ccFilterFeedback`, up to 100 entries, storing tweet ID, filter reason, and a text snippet up to 160 characters), and filter decision log (`ccFilterLog`, up to 1,000 recent entries, storing author name and ~30 characters of tweet text; clearable in Settings) are stored **exclusively on your device** via `chrome.storage.local`.
- You can clear all cached history via **Popup → 历史 → 清空历史**, clear the Library via **收录库 → 清空库**, log out of Grok OAuth via **设置 → 退出**, or remove all local data by uninstalling the extension.

### 5. Contact
For questions or privacy requests, please open an issue at: https://github.com/laochenjames/CCagentX/issues

---

## 中文说明

1. **无中转服务器**：CCagentX 是 100% 纯本地开源扩展，不运营任何后端服务器，不收集任何埋点、统计或个人身份数据。
2. **默认仅在点击时读取**：仅当你主动点击某条推文上的 `CC` 按钮时，扩展才会读取该推文的文本、作者名、引用推文、推文链接及最多 2 张配图，并由你的浏览器**直接发送**至你在「设置」中自行绑定的官方模型接口（xAI Grok / Google Gemini / DeepSeek）。
   **可选的「自动过滤与收录库」（默认关闭）**：在设置中手动开启后，所有被判断的推文（包括未命中的推文）会批量发送（仅文字：作者名、最多 280 字正文、最多 140 字引用文字、是否带图/视频的标记；不含图片和链接）给你绑定的模型厂商（xAI Grok / Google Gemini / DeepSeek），每日上限默认 1500 条（可在设置中调整）。其中默认「停留或点进去」模式仅发送你停留约 1 秒或点开的推文；可选「全域」模式会发送进入视口及下方预渲染区的推文。命中的推文文字（单条正文最多 1500 字）、快速分析及深挖结果（单条深挖最多约 4000 字）会在本机收录库（`chrome.storage.local`）中长期保存（最多 500 条），且命中推文的文字会在无需点击的情况下被再次发给你配置的模型服务做后台自动分析（每日上限默认 100 条，可在设置中调整）；不上传到开发者服务器，可随时在收录库页面点击「清空库」清除。关闭时不会读取或发送任何未点击的推文。
3. **本地存储与随时删除**：你的 API Key、OAuth 令牌、默认视角、分析缓存（`ccLensCache`，最多 80 条）、分析历史（`ccLensHistory`，最多 50 条）、收录库（`ccLibrary`，最多 500 条）、自动过滤缓存（`ccFilterCache`，最多 800 条）、过滤反馈日志（`ccFilterFeedback`，最多 100 条，含推文 ID、原因及最多 160 字正文片段）以及判断日志（`ccFilterLog`，最近 1000 条，含作者名与正文前约 30 字）仅保存在本机浏览器的 `chrome.storage.local` 中。你可以随时在弹窗中点击「清空历史」「清空日志」或「退出」，在收录库页面点击「清空库」，或卸载扩展彻底清除所有本地数据。
