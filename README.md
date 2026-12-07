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

全新設計的 Threads 網頁版封鎖與檢舉輔助瀏覽器擴充功能（**最新版本：`v2.6.0`**，Manifest V3，適用 Chrome 111+ / Edge / Brave，**新安裝預設只封鎖**、**獨立小視窗背景穩定執行**、**自動模式動作鎖定**、**萬筆佇列低記憶體分片儲存**，需要時亦可一鍵檢舉＋封鎖）。

> 本專案基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（MIT License）全面重構並獨立維護。

### 📦 最新版本下載（`v2.6.0` — 下載 ZIP 後 30 秒完成安裝）

| 項目 | 下載連結 | 說明 |
|---|---|---|
| **Chrome / Edge / Brave 擴充功能（永遠最新）** | 👉 **[下載 threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | 推薦：直接指向最新 Release ZIP |
| **指定版本 `v2.6.0` 套件** | 👉 **[下載 threads-report-block-pro-v2.6.0.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.6.0/threads-report-block-pro-v2.6.0.zip)** | 獨立不搶焦點工作視窗架構（原生前景渲染防背景失靈）＋DOM 選單偵測盲區全修復 |
| **所有歷史版本 & 審查報告** | 👉 **[GitHub Releases 發布頁面](https://github.com/chouhsinyo/threads-report-block-pro/releases)** ｜ **[審查報告與修正紀錄](./docs/CODE_REVIEW_AND_FIXES.md)** | 含完整中英文審查報告與驗證過程 |

**30 秒載入步驟**：
1. 點上方連結下載 `threads-report-block-pro-extension.zip` 並解壓縮成一個資料夾。
2. 瀏覽器網址列輸入 `chrome://extensions`（Edge 請輸入 `edge://extensions`）。
3. 打開右上角 **「開發人員模式」** → 點擊 **「載入未封裝項目」** → 選擇剛解壓縮的資料夾即完成安裝。
4. 打開 <https://www.threads.com/>，右下角就會出現浮動工作台；點擊瀏覽器右上角擴充功能圖示可**隨時一鍵開關啟用／停用**（免重整頁面，圖示自動顯示 `OFF` / `AUTO` 徽章）。

> 本套件已完全符合 Chrome Web Store / Edge Add-ons 審核規範（僅需 `storage` 單一權限、零遠端程式碼），上架參考文件見 [STORE_LISTING.md](./STORE_LISTING.md) 與 [PRIVACY.md](./PRIVACY.md)。

---

### 🚀 `v2.6.0` 最新更新摘要

完整中英文審查報告與歷史修正請見 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**：

- **獨立背景工作視窗架構＋DOM 選單引擎根治（`v2.6.0`）**：
  - **獨立不搶焦點工作視窗（預設開啟、零新增權限）**：開啟自動模式時由 MV3 Service Worker 開啟專屬小視窗（`focused: false`，可壓在主視窗後方、請勿最小化），該視窗以原生前景管線運作（`document.hidden === false`）徹底告別隱藏分頁渲染凍結，你的主瀏覽器視窗完全不受干擾；跑完佇列、按「停止自動」或關閉小視窗皆自動同步清理。
  - **DOM 選單偵測盲區全修復**：修正 `document.body` 被當成 `<main>` 誤把浮層歸類成「內層/貼文」的問題；新增隱藏分頁對剛新增節點的未排版寬鬆回退搜尋；修正前景偶發 326ms 找不到 `⋯` 按鈕（耐心等待候選就緒）；修正重試開場 `aria-expanded="true"` 被誤關成 `false` 的問題；除錯報告補齊新增節點結構摘要。
- **背景分頁 `aria-expanded=true` 但無浮層根因修復（`v2.5.5`）**：針對實測確認「點擊 ⋯ 已切換 `aria-expanded: false→true` 卻無浮層掛載」的現象，於自動模式背景 boost 期間在 MAIN world 回報可見狀態（`hidden=false`、`visibilityState='visible'`、`hasFocus=true`）並派發一次 `visibilitychange` 喚醒被隱藏暫停的 Comet 元件，同時包裝 `IntersectionObserver.observe()` 補發首次交集回報（記錄於 `hiddenBoost.ioCallbacks`）；`openProfileMenu` 補上 `aria-expanded="true"` 防重複點擊誤關保護與 `aria-controls`/`aria-owns` 直查。
- **背景分頁選單開啟根因修復（`v2.5.4`）**：移除 `page-shim.js` 中會耗盡 Chrome 背景 CPU 配額的 `MessageChannel` 16ms 忙等死迴圈，改由 MV3 Service Worker `TRB_TICK` 心跳跨世界喚醒並一併加速 `requestIdleCallback`；`waitForDomQuiet` 接入心跳計時器不再被節流；`openProfileMenu` 對表頭 ⋯ 按鈕支援 `click → hover 預熱＋合成指標事件 → 鍵盤 Enter` 漸進升級並記錄 `aria-expanded` 變化；`doBlock` 嚴格要求封鎖選單項並等待前一個檢舉視窗完全卸載，根除「找不到封鎖（選單）」誤判。
- **完整跨分頁去識別化除錯報告（`v2.5.3`）**：失敗快照改存跨分頁共享儲存（最多保留最新 10 筆，含重試中途失敗、最終失敗、限流熔斷與抓粉絲失敗），即使在前景首頁或其他分頁複製報告也能拿到背景分頁的 `lastFailure` 與 `recentFailures`；報告升級為 Schema v2，補齊分頁歸屬（`isAutoOwnerTab`）、MV3 背景保活心跳（`bgKeepAlive`）、DOM 快照、風控冷卻與鎖狀態、完整失敗階段／耗時／模式明細，以及最近 25 筆嚴格去識別化日誌（並修正子路徑 `/@<handle>/replies` 遮蔽，零個資外洩）。
- **背景分頁選單診斷與穩定性（`v2.5.2`）**：點 ⋯ 後把 `<main>` 外的浮層選單和貼文串延遲載入的貼文分開比對（失敗訊息不再把貼文誤列成「最後看到」）；候選按鈕被重新渲染時會重抓，並先等主頁 DOM 穩定；失敗訊息列出每次嘗試是前景或背景、shim 是否安裝與加速影格數；除錯報告新增跨跳頁保留的去識別化 `lastFailure` 快照。
- **自動模式只綁定單一分頁＋模式按鈕動態高亮（`v2.5.1`）**：開啟自動模式時綁定該分頁的 `sessionStorage` 分頁識別（跨跳頁保留），你在其他 Threads 分頁正常瀏覽任何主頁、白名單、自己的主頁或按 `Esc` 都完全不會干擾或誤導走；同時移除按鈕「（預設）」字樣，依所選模式動態切換「只封鎖 / 檢舉＋封鎖」紅色高亮，並修正 Node 22 測試時序穩定性。
- **自動模式動作鎖定與背景分頁 rAF 加速（`v2.5.0`）**：開啟自動時快照當下動作、檢舉理由與備註匹配設定至 `autoSession` 並鎖定至停止為止，避免執行中誤切換；同時注入主世界 `page-shim.js` 補強背景分頁 rAF（註：若仍受瀏覽器隱藏分頁繪製節流限制，建議將 Threads 獨立拉出為單獨未最小化視窗執行）。
- **檢舉精靈與選單偵測大幅強化（`v2.4.3`）**：修正合成 `Esc` 誤觸中止自動模式、修正「未滿最低年齡限制」說明頁標題「檢舉」覆蓋底部送出鈕、僅在點擊 `⋯` 後新掛載節點與獨立 Portal 中搜尋選單、徹底排除無標籤鈴鐺鈕誤點。
- **名單匯入零靜默略過＋萬筆佇列低記憶體分片（`v2.4.0`–`v2.4.2`）**：支援中文備註與略過行數提示、O(1) 主頁掃描與 32 桶分片同步。

---

### 核心特色與高成功率設計（目標 90%+）

1. **安全預設只封鎖＋動作鎖定＋一鍵開關**
   - **安全預設只封鎖、免逐步彈窗**：新安裝預設為**「只封鎖（不送檢舉）」**且**預設關閉逐步確認**，流暢操作同時避免未查證即送檢舉造成誤傷；需要時可於面板切換「檢舉＋封鎖」或開啟逐步高亮確認，開啟自動模式後即鎖定選擇直到停止。
   - **背景排程與獨立視窗建議**：由 MV3 Service Worker 心跳驅動冷卻、跳頁與跨分頁鎖續約，搭配 `MutationObserver` 即時偵測與 `autoDiscardable: false` 防記憶體回收；若希望邊做事邊跑佇列，建議將 Threads 獨立成單獨視窗（不最小化）以維持最佳成功率。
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

**Threads Report & Block Pro** (**Latest: `v2.6.0`**) is a redesigned, high-reliability Manifest V3 browser extension for Threads web (`threads.com` / `threads.net`), compatible with Chrome 111+, Edge, and Brave. **Defaults safely to Block-Only mode** (step confirmation OFF by default), **runs auto queues in a dedicated non-focused popup window for foreground-grade reliability**, **locks your chosen action during auto runs**, and uses **v3 sharded low-memory storage** for 10,000+ account queues.

> Forked & independently rewritten from [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) under the MIT License.

### 📦 Latest Download (`v2.6.0` — 30-Second Unpacked ZIP Setup)

| Package | Direct Download | Notes |
|---|---|---|
| **Chrome / Edge / Brave Extension (Always Latest)** | 👉 **[Download threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | Recommended: always points to the latest release ZIP |
| **Pinned `v2.6.0` Extension ZIP** | 👉 **[Download threads-report-block-pro-v2.6.0.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.6.0/threads-report-block-pro-v2.6.0.zip)** | Dedicated non-focused Runner Window architecture (native foreground rendering) + DOM menu detection fixes |
| **All Releases & Audit Report** | 👉 **[GitHub Releases](https://github.com/chouhsinyo/threads-report-block-pro/releases)** · **[Code Review & Fix Log](./docs/CODE_REVIEW_AND_FIXES.md)** | Full bilingual review report & verification details |

**30-Second Steps**:
1. Download and unzip `threads-report-block-pro-extension.zip` into a folder.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted folder.
4. Visit <https://www.threads.com/> — the floating workbench appears in the bottom-right corner; click the toolbar icon anytime to **toggle the extension ON/OFF instantly** (no page reload required, with live `OFF` / `AUTO` toolbar badge).

> Built strictly for Manifest V3 (`storage` permission only, zero remote code). See [STORE_LISTING.md](./STORE_LISTING.md) and [PRIVACY.md](./PRIVACY.md) for Chrome Web Store / Edge Add-ons publishing details.

---

### 🚀 `v2.6.0` Release Highlights

See the full bilingual technical write-up and historical audit log in 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**:

- **Dedicated Runner Window Architecture + DOM Menu Engine Overhaul (`v2.6.0`)**:
  - **Dedicated Non-Focused Runner Window (Default ON, Zero New Permissions)**: Starting Auto Mode launches a compact background popup window (`focused: false`, keep unminimized behind your main window) via the MV3 service worker. Because it is the active tab of its own window, Chrome runs the full native foreground rendering pipeline (`document.hidden === false`) without disturbing your main browser window; completing the queue, clicking Stop, or closing the runner window cleanly syncs and shuts down automatically.
  - **DOM Menu Engine Fixes**: Prevented `document.body` fallback from misclassifying newly added menu portals as in-main feed posts; added an authorized `allowUnlaidOutWhenHidden` fallback scoped strictly to newly added nodes; waited for `collectProfileMenuCandidates().length > 0` to eliminate 326ms false-negative "⋯ button not found" errors; reset lingering `aria-expanded="true"` before retry clicks; added de-identified structure summaries for added DOM nodes in debug reports.
- **Background-Tab `aria-expanded=true` With No Portal Fix (`v2.5.5`)**: Diagnostics confirmed clicks were flipping `aria-expanded: false→true` while Comet still withheld the menu portal in hidden tabs. While hidden-tab boost is active, MAIN-world `page-shim.js` now reports a visible/focused document (`hidden=false`, `visibilityState='visible'`, `hasFocus()=true`), dispatches one `visibilitychange` wakeup, and delivers an initial `IntersectionObserver` entry on `observe()` (tracked in `hiddenBoost.ioCallbacks`). `openProfileMenu` also stops re-clicking buttons that already toggled to `aria-expanded="true"` and checks `aria-controls`/`aria-owns` directly.
- **Background-Tab Menu Reliability Root-Cause Fixes (`v2.5.4`)**: Removed the 16ms `MessageChannel` busy-wait spin-loop in `page-shim.js` that exhausted Chrome's background-tab CPU budget, replaced it with burst-capped flushing plus MV3 `TRB_TICK` cross-world wakeup (`trb-boost-tick`) and `requestIdleCallback` acceleration; wired `waitForDomQuiet` into the heartbeat timer pump; upgraded `openProfileMenu` to escalate `click → hover-prewarmed synthetic pointer/mouse → keyboard Enter` on the primary header `⋯` button while logging `aria-expanded` transitions; required the actual block action in `doBlock` after waiting for any lingering report dialog to unmount.
- **Comprehensive Cross-Tab De-Identified Debug Report (`v2.5.3`)**: Failure snapshots are now persisted in shared cross-tab storage (up to 10 recent entries covering retry attempts, final failures, rate-limit trips, and follower-grab errors), so copying the report from any foreground Threads tab still includes the background tab's `lastFailure` and `recentFailures`. Report schema v2 also adds tab ownership (`isAutoOwnerTab`), MV3 keep-alive tick metrics (`bgKeepAlive`), DOM counts, risk/cooldown/lock summaries, per-failure stage/mode/duration details, and the last 25 strictly sanitized logs (including subpath `/@<handle>/replies` redaction with zero PII).
- **Background-Tab Menu Diagnostics & Robustness (`v2.5.2`)**: After clicking ⋯, portal menus outside `<main>` are matched separately from lazily loaded feed posts (no more post rows shown as "last seen"); stale candidates are re-resolved and the profile DOM is allowed to settle first; failures now list each attempt (foreground/background), shim status and boosted frame count; the debug report adds a de-identified `lastFailure` snapshot that survives profile navigation.
- **Single-Tab Auto Binding & Dynamic Mode Button Highlight (`v2.5.1`)**: Auto Mode now binds to the tab where it was started (via `sessionStorage` tab ID persisted across navigations), so browsing other Threads tabs—including your own profile, whitelisted friends, queued profiles, or pressing `Esc`—never interferes or redirects; also removed the hardcoded `(Default)` button text in favor of dynamic mode highlighting and stabilized the Node 22 `MessageChannel` unit test.
- **Auto-Mode Action Lock & Hidden-Tab rAF Boost (`v2.5.0`)**: Snapshots the chosen action, report reason, and note-matching setting into `autoSession` when Auto Mode starts and locks controls until stopped; injects MAIN-world `page-shim.js` to boost rAF in hidden tabs (for highest reliability while multitasking, keep Threads in its own unminimized window).
- **Hardened Report Wizard & Menu Detection (`v2.4.3`)**: Stopped synthetic `Escape` from self-aborting Auto Mode, fixed report info dialogs where the header `檢舉` shadowed the bottom submit button, scoped `⋯` menu detection to newly added nodes & sibling portals, and excluded unlabeled bell icons.
- **Zero-Drop Queue Import & 32-Bucket Low-Memory Sync (`v2.4.0`–`v2.4.2`)**: CJK note support with skipped-line notices, O(1) header scan, and conflict-free 32-bucket sharding.

---

### Key Features

1. **Block-Only by Default + Action Lock + 1-Click Master Switch**
   - **Safe Block-Only Default (Step Mode OFF)**: Fresh installs default to **Block Only (no report sent)** with step-by-step confirmation disabled for smooth operation; switch to **Report + Block** or enable visual step confirmation anytime, and Auto Mode locks your chosen action until stopped.
   - **Background Scheduling & Dedicated-Window Tip**: Driven by MV3 Service Worker ticks, `MutationObserver` detection, and cross-navigation `autoDiscardable: false` protection; for uninterrupted multitasking without Chrome hidden-tab rendering limits, run Threads in a separate unminimized window.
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
