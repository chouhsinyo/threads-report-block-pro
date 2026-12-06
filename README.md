<div align="center">
  <img src="./assets/icon.svg" width="72" height="72" alt="Threads Report & Block Pro Icon" />
  <h1>Threads 檢舉＋封鎖小幫手 Pro<br/><sub>Threads Report & Block Pro</sub></h1>
  <p>
    <strong>繁體中文</strong> · <a href="#english">English</a>
  </p>
  <p>
    <a href="https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip">
      <img src="https://img.shields.io/badge/Chrome%20%2F%20Edge%20擴充功能-下載最新%20ZIP-e03131?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Download Chrome/Edge Extension ZIP" />
    </a>
    <a href="https://github.com/chouhsinyo/threads-report-block-pro/releases">
      <img src="https://img.shields.io/github/v/release/chouhsinyo/threads-report-block-pro?style=for-the-badge&color=2b8a3e&label=Release" alt="Latest Release" />
    </a>
    <a href="https://github.com/chouhsinyo/threads-report-block-pro/actions/workflows/test.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/chouhsinyo/threads-report-block-pro/test.yml?style=for-the-badge&label=CI%20Tests" alt="CI Status" />
    </a>
  </p>
</div>

---

<a id="繁體中文"></a>
## 繁體中文

全新設計的 Threads 網頁版封鎖與檢舉輔助瀏覽器擴充功能（**最新版本：`v2.4.0`**，Manifest V3，適用 Chrome / Edge / Brave，**預設為只封鎖模式**、**支援背景分頁不中斷持續執行**、**萬筆佇列低記憶體分片儲存**，需要時亦可一鍵檢舉＋封鎖）。

> 本專案基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（MIT License）全面重構並獨立維護。

### 📦 最新版本下載（`v2.4.0` — 下載 ZIP 後 30 秒完成安裝）

| 項目 | 下載連結 | 說明 |
|---|---|---|
| **Chrome / Edge / Brave 擴充功能（永遠最新）** | 👉 **[下載 threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | 推薦：直接指向最新 Release ZIP |
| **指定版本 `v2.4.0` 套件** | 👉 **[下載 threads-report-block-pro-v2.4.0.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.4.0/threads-report-block-pro-v2.4.0.zip)** | 4 大效能、記憶體、背景執行與名單防誤封升級 |
| **所有歷史版本 & 審查報告** | 👉 **[GitHub Releases 發布頁面](https://github.com/chouhsinyo/threads-report-block-pro/releases)** ｜ **[審查報告與修正紀錄](./docs/CODE_REVIEW_AND_FIXES.md)** | 含完整中英文審查報告與驗證過程 |

**30 秒載入步驟**：
1. 點上方連結下載 `threads-report-block-pro-extension.zip` 並解壓縮成一個資料夾。
2. 瀏覽器網址列輸入 `chrome://extensions`（Edge 請輸入 `edge://extensions`）。
3. 打開右上角 **「開發人員模式」** → 點擊 **「載入未封裝項目」** → 選擇剛解壓縮的資料夾即完成安裝。
4. 打開 <https://www.threads.com/>，右下角就會出現浮動工作台；點擊瀏覽器右上角擴充功能圖示可**隨時一鍵開關啟用／停用**（免重整頁面，圖示自動顯示 `OFF` / `AUTO` 徽章）。

> 本套件已完全符合 Chrome Web Store / Edge Add-ons 審核規範（僅需 `storage` 單一權限、零遠端程式碼），上架參考文件見 [STORE_LISTING.md](./STORE_LISTING.md) 與 [PRIVACY.md](./PRIVACY.md)。

---

### 🚀 `v2.4.0` 效能、記憶體、背景執行與名單防誤封重大升級

完整中英文審查報告與技術細節請見 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**：

- **匯入名單防英文句子誤判為帳號**：修復 `parseList()` 裸帳號解析漏洞——不再把 `This is spam`、`Accounts to block:`、`Accounts:`、`Note: ...`、CSV 表頭（`handle,url,note,...`）或網域／檔名（`example.com`、`list.csv`）誤抽成 `@this`、`@accounts` 而開自動封鎖誤封無辜帳號；明確帶 `@` 或網址仍 100% 保留。
- **消除每 550ms 全頁掃描捲動卡頓（O(N) → O(1)）**：主頁偵測改以單次頂部 `TreeWalker`（上限 450 節點）取代 4～5 次全頁 `querySelectorAll('span,div')` 與整頁 `main.textContent` 拼接，並於閒置穩定狀態加入快速短路；即使主頁已載入 1,000+ 則貼文也能絲滑捲動。
- **背景分頁持續執行再強化（Service Worker 計時＋`MutationObserver`＋跨跳頁防丟棄）**：`waitFor()` 與主頁就緒偵測改由 `MutationObserver` 即時喚醒（DOM 一出現立刻反應，零輪詢延遲），搭配 Service Worker `TRB_TICK` 心跳計時與跨跳頁 8 秒緩衝 `autoDiscardable: false` 保護，切走分頁超過 5 分鐘也不會因 Chrome 節流或記憶體節省模式中斷。
- **1 萬筆佇列記憶體暴降（v3 分片儲存＋零全量重建）**：將單一巨型儲存 key 拆分為 `trb_pro_meta_v3`（< 3KB，內含 `statsCache`）、`trb_pro_queue_v3`（自動封鎖期間 0 次寫入）與 32 個 `trb_pro_done_b00..31` 雜湊分桶；單筆完成僅增量寫入 `< 25KB`（不再每次整包重建 10,000 筆資料），並自動遷移清除舊版巨型 key。

---

### 核心特色與高成功率設計（目標 90%+）

1. **預設只封鎖模式＋一鍵開關＋背景分頁持續執行**
   - **安全預設只封鎖、免逐步彈窗**：主按鈕與自動連續模式預設皆為**「只封鎖（不送檢舉）」**且**預設關閉逐步確認**，流暢操作同時避免未查證即送檢舉造成誤傷；確認違規時仍可一鍵點擊「檢舉＋封鎖」或開啟逐步高亮確認。
   - **背景分頁不中斷**：開啟自動連續模式後可直接切去處理其他工作分頁，由 MV3 Service Worker 心跳驅動計時、跳頁與跨分頁鎖續約，搭配 `MutationObserver` 即時偵測與跨跳頁 `autoDiscardable: false` 防記憶體回收；無任務時自動斷開連線（零背景耗電）。
   - **主開關即時切換（跨分頁同步，免重新整理）**：點瀏覽器工具列擴充功能圖示切換總開關，或點浮動面板右上角 `⏻` 按鈕即可停用；停用後立即隱藏面板、停用快捷鍵並顯示灰色 `OFF` 徽章。

2. **高成功率自動化引擎**
   - **信心分數 4 層選單定位**：綜合「粉絲同行最右側」、「`aria-label` 更多標籤」、「3 圓點 SVG 幾何特徵」評分定位 `⋯` 按鈕，並明確排除 IG 連結、通知鈴鐺與分享鈕，徹底防誤點。
   - **狀態機檢舉精靈**：動態辨識最上層 Dialog 畫面，自動適應 Meta A/B Test（跳過中間頁、守則說明頁、radio＋下一步、帶 `@帳號` 後綴選單、成功頁直接封鎖捷徑），並自動過濾零寬字元與標點差異。
   - **自動重試與封鎖驗證**：單次暫時性失敗自動清理殘留視窗並以合成事件重試（若檢舉已完成僅重試封鎖，絕不重複檢舉）；封鎖後嚴格驗證頂部出現「解除封鎖 / Unblock」，絕不掃描貼文內容避免誤判。
   - **高效能零卡頓**：O(1) 頂部 `TreeWalker` 單次掃描、`MutationObserver` 即時喚醒、v3 32 桶分片儲存與 Chrome 原生 Navigation API 0ms 換頁偵測。

3. **全新 Shadow DOM 雙形態工作台**
   - **徹底樣式隔離**：整個 UI 封裝於 Shadow DOM 內，Threads 改版樣式不會跑版，也不會被 DOM 查詢誤掃自身按鈕。
   - **雙形態切換**：收合變身超迷你**懸浮膠囊**（顯示進度＋自動模式呼吸燈）；展開為 **4 分頁工作台（操作 / 佇列 / 風控 / 日誌）**，支援拖曳與視窗縮放自動防跑版。
   - **即時步驟追蹤器與成功率徽章**：即時顯示 `1.開選單 → 2.檢舉 → 3.封鎖 → 4.驗證` 狀態與累計成功率。
   - **逐步確認紅框高亮**：開啟逐步模式後每一步以脈衝紅框標示目標元素，按 `Enter` 確認、`Esc` 取消；清空按鈕採內嵌兩段式確認，不再被原生對話框阻擋。
   - **完整佇列管理與備份**：一鍵剪貼簿貼上、拖放 `.txt`/`.csv` 匯入（防英文句子與 CSV 表頭誤判）、即時搜尋篩選、依備註自動匹配檢舉理由、失敗一鍵重試、CSV 匯出（含 UTF-8 BOM 與公式注入防護）、完整／局部設定 JSON 匯出與還原。

4. **多層風控與防誤傷機制**
   - **隨機冷卻與抖動（Jitter）**：預設每筆 8～14 秒隨機冷卻（強制下限 `>= 5` 秒），點擊間隔隨機浮動，成功與失敗皆計入冷卻與每小時次數。
   - **跨分頁 CAS 互斥鎖＋限流熔斷＋連續失敗熔斷**：多分頁不會同時執行；偵測到 Threads 限流提示或連敗達門檻立刻停止；擴充功能工具列 Popup 亦提供**一鍵緊急停止全部 Threads 分頁**並顯示即時處理對象。
   - **白名單＋本人帳號自動保護**：自動偵測登入者本人主頁鎖定操作，主頁亦可一鍵「＋白名單」；繁中／簡中／英文三語介面全面支援。

### 快捷鍵

| 快捷鍵 | 功能 |
|---|---|
| `B`（連按兩次） | 2.5 秒內連按兩次確認執行「只封鎖」（防誤觸，非自動模式） |
| `R`（連按兩次） | 2.5 秒內連按兩次確認執行「檢舉＋封鎖」（防誤觸，非自動模式） |
| `J` | 跳到佇列下一個待處理帳號 |
| `K` | 略過目前帳號並跳下一個 |
| `Enter` | 逐步模式：確認點擊紅框高亮按鈕 |
| `Esc` | 立即中止進行中的點擊 / 取消逐步確認 / 停止抓粉絲 / 停止自動模式 |

---

<a id="english"></a>
## English

**Threads Report & Block Pro** (**Latest: `v2.4.0`**) is a redesigned, high-reliability Manifest V3 browser extension for Threads web (`threads.com` / `threads.net`), compatible with Chrome, Edge, and Brave. **Defaults safely to Block-Only mode** (step confirmation OFF by default), **keeps running uninterrupted in background tabs**, and uses **v3 sharded low-memory storage** for 10,000+ account queues.

> Forked & independently rewritten from [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) under the MIT License.

### 📦 Latest Download (`v2.4.0` — 30-Second Unpacked ZIP Setup)

| Package | Direct Download | Notes |
|---|---|---|
| **Chrome / Edge / Brave Extension (Always Latest)** | 👉 **[Download threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | Recommended: always points to the latest release ZIP |
| **Pinned `v2.4.0` Extension ZIP** | 👉 **[Download threads-report-block-pro-v2.4.0.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.4.0/threads-report-block-pro-v2.4.0.zip)** | 4 major fixes: safe list parser, O(1) DOM scan, MutationObserver background engine & sharded storage |
| **All Releases & Audit Report** | 👉 **[GitHub Releases](https://github.com/chouhsinyo/threads-report-block-pro/releases)** · **[Code Review & Fix Log](./docs/CODE_REVIEW_AND_FIXES.md)** | Full bilingual review report & verification details |

**30-Second Steps**:
1. Download and unzip `threads-report-block-pro-extension.zip` into a folder.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted folder.
4. Visit <https://www.threads.com/> — the floating workbench appears in the bottom-right corner; click the toolbar icon anytime to **toggle the extension ON/OFF instantly** (no page reload required, with live `OFF` / `AUTO` toolbar badge).

> Built strictly for Manifest V3 (`storage` permission only, zero remote code). See [STORE_LISTING.md](./STORE_LISTING.md) and [PRIVACY.md](./PRIVACY.md) for Chrome Web Store / Edge Add-ons publishing details.

---

### 🚀 `v2.4.0` Performance, Memory, Background & Safety Highlights

See the full bilingual technical write-up and verification details in 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**:

- **No More Misblocking English Sentences**: Hardened `parseList()` so lines like `This is spam`, `Accounts to block:`, `Accounts:`, `Note: ...`, CSV headers (`handle,url,note,...`), domains (`example.com`), and filenames (`list.csv`) are never misparsed as `@this` or `@accounts`, while explicit `@handle` / URLs and structured bare handles (`bot_999 note`) keep working seamlessly.
- **Eliminated 550ms Full-Page Scan Jank (O(N) → O(1))**: Replaced repeated full-page `querySelectorAll('span,div')` and full `main.textContent` scans with a single capped top-header `TreeWalker` (`<= 450` nodes) plus an idle short-circuit — keeping scrolling silky smooth even with 1,000+ loaded posts.
- **Upgraded Background Execution (Service Worker Ticks + `MutationObserver` + Cross-Nav Discard Protection)**: `waitFor()` and profile-ready detection now react instantly via `MutationObserver`, backed by MV3 Service Worker `TRB_TICK` timing and an 8-second cross-navigation `autoDiscardable: false` grace window so Chrome Memory Saver never drops active background tabs.
- **Slashed 10k-Queue Memory Footprint (v3 Sharded Storage)**: Split monolithic state into tiny `trb_pro_meta_v3` (< 3KB, with `statsCache` for instant Popup opening), cold `trb_pro_queue_v3` (zero writes during Auto Mode), and 32 hashed `trb_pro_done_b00..31` buckets — reducing per-account persistence from full 10k-item rebuilds to a single `< 25KB` incremental bucket write with automatic legacy migration.

---

### Key Features

1. **Block-Only by Default + Background-Tab Execution + 1-Click Master Switch**
   - **Safe Block-Only Default (Step Mode OFF)**: Both the primary action button and Auto Mode default to **Block Only (no report sent)** with step-by-step confirmation disabled for smooth operation; you can still click **Report + Block** or enable visual step confirmation anytime.
   - **Works in Background Tabs**: Switch to other tabs freely while Auto Mode processes your queue — driven by MV3 Service Worker ticks, `MutationObserver` instant element detection, and cross-navigation `autoDiscardable: false` Memory Saver protection, disconnecting immediately when idle.
   - **1-Click Global Toggle**: Flip the master switch in the Extension Toolbar Popup or click the `⏻` power button in the floating dock header — syncs across all open Threads tabs immediately with zero page reload and shows a live `OFF` / `AUTO` badge.

2. **90%+ Reliability Automation Engine**
   - **Confidence-Scored 4-Layer Menu Locator**: Combines followers-row alignment, `aria-label` ("More") matching, and 3-dot SVG geometry while explicitly excluding Instagram links, notification bells, and share icons.
   - **State-Machine Report Wizard**: Dynamically inspects the active dialog to handle Meta A/B variations (skipped steps, guidelines confirmation pages, radio + Next flows, handle-suffixed menu items, and direct block shortcuts on the thank-you screen) across **Traditional Chinese, Simplified Chinese, and English**.
   - **Auto-Retry & Strict Verification**: Automatically dismisses stuck overlays and retries transient UI delays without re-submitting already completed reports; verifies the profile header switches to **Unblock** (never false-positives on bio/post text).
   - **Zero-Lag Performance & Low Memory**: O(1) top-header `TreeWalker` scanning, `MutationObserver` element detection, v3 32-bucket sharded storage, and Chrome's native `Navigation API` for instant route updates.

3. **Redesigned Shadow DOM Workbench UI**
   - **Complete Style & DOM Isolation**: Mounted inside Shadow DOM so Threads' StyleX styles never break the UI and page queries never match panel buttons.
   - **Dual Mode**: Collapses into a compact floating pill (progress + auto pulse indicator) and expands into a draggable **4-tab glassmorphic workbench (`Control / Queue / Risk / Logs`)**.
   - **Live Stepper & Success-Rate Badge**: Real-time stage indicator (`Menu → Report → Block → Verify`) and live accuracy percentage.
   - **Optional Visual Step Confirmation**: Highlights target buttons on Threads with a pulsing red outline (`Enter` to confirm, `Esc` to cancel); inline two-click clear confirmation with zero native `confirm()` popups.
   - **Queue Management & Backups**: 1-click clipboard import, `.txt`/`.csv` drag-and-drop (safe against English prose & CSV headers), live search/filter, optional auto-reason matching from notes, 1-click retry failed, CSV export (UTF-8 BOM + spreadsheet formula-injection protection), and full/partial JSON backup export & restore.

4. **Account Safety & Anti-Mistake Guards**
   - **Randomized Cooldown & Jitter**: Default 8–14s random cooldown (hard floor `>= 5s`) plus randomized click intervals, enforced on both successful and failed attempts.
   - **Cross-Tab CAS Mutex, Rate-Limit Circuit Breaker & Hourly Cap**: Prevents multi-tab collisions; immediately halts auto mode on rate-limit alerts or consecutive failures; includes a **cross-tab Emergency Stop button** with live status in the Extension Toolbar Popup.
   - **Whitelist & Own-Profile Auto-Lock**: Automatically detects and locks your own profile (`Edit profile` / logged-in handle) plus 1-click "+Whitelist" protection.
   - **100% Local & Private**: Zero telemetry or external requests — see [PRIVACY.md](./PRIVACY.md).

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `B` (press twice) | Press twice within 2.5s to confirm **Block Only** (anti-mistake guard, manual mode) |
| `R` (press twice) | Press twice within 2.5s to confirm **Report + Block** (anti-mistake guard, manual mode) |
| `J` | Jump to next pending account in queue |
| `K` | Mark current account as skipped and move to next |
| `Enter` | Step mode: confirm clicking the highlighted element |
| `Esc` | Immediately abort in-flight click / cancel step prompt / stop follower grab / stop auto mode |

---

## Development, Build & Tests / 開發、打包與測試

Zero external dependencies (Node.js `>= 18`; cross-platform packaging on Linux, macOS, and Windows PowerShell):

```bash
# Verify committed extension artifacts match userscript
npm run check:sync

# Sync extension/content.js & package dist/*.zip
npm run build:ext

# Build + syntax lint + run full Node native unit test suite
npm run check
```

## License / 授權

MIT License — Based on [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) (Copyright © 2026 davidberger1210), redesigned and maintained by `chouhsinyo` (Copyright © 2026).
