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

全新設計的 Threads 網頁版封鎖與檢舉輔助瀏覽器擴充功能（**最新版本：`v2.2.3`**，Manifest V3，適用 Chrome / Edge / Brave，**預設為只封鎖模式**，需要時亦可一鍵檢舉＋封鎖）。

> 本專案基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（MIT License）全面重構並獨立維護。

### 📦 最新版本下載（`v2.2.3` — 30 秒完成安裝）

| 項目 | 下載連結 | 說明 |
|---|---|---|
| **Chrome / Edge / Brave 擴充功能（永遠最新）** | 👉 **[下載 threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | 推薦：直接指向最新 Release ZIP |
| **指定版本 `v2.2.3` 套件** | 👉 **[下載 threads-report-block-pro-v2.2.3.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.2.3/threads-report-block-pro-v2.2.3.zip)** | 含完整安全審查與穩定性修正（9 項） |
| **Tampermonkey 油猴腳本** | 👉 **[安裝 threads-report-block-pro.user.js](https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js)** | 單檔安裝，支援自動更新 |
| **所有歷史版本 & 更新紀錄** | 👉 **[GitHub Releases 發布頁面](https://github.com/chouhsinyo/threads-report-block-pro/releases)** ｜ **[審查報告與修正紀錄](./docs/CODE_REVIEW_AND_FIXES.md)** | 含完整中英文審查報告與驗證過程 |

**載入步驟**：
1. 點上方連結下載 `threads-report-block-pro-extension.zip` 並解壓縮成一個資料夾。
2. 瀏覽器網址列輸入 `chrome://extensions`（Edge 請輸入 `edge://extensions`）。
3. 打開右上角 **「開發人員模式」** → 點擊 **「載入未封裝項目」** → 選擇剛解壓縮的資料夾即完成安裝。
4. 打開 <https://www.threads.com/>，右下角就會出現浮動工作台；點擊瀏覽器右上角擴充功能圖示可**隨時一鍵開關啟用／停用**（免重整頁面，圖示自動顯示 `OFF` / `AUTO` 徽章）。

> 本套件已完全符合 Chrome Web Store / Edge Add-ons 審核規範，上架參考文件見 [STORE_LISTING.md](./STORE_LISTING.md) 與 [PRIVACY.md](./PRIVACY.md)。

---

### 🛡️ `v2.2.3` 程式碼審查與可靠性強化摘要

完整中英文審查報告、改動過程與驗證結果請見 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**：

- **重試不再重送檢舉**：檢舉成功後若封鎖驗證失敗，重試僅重跑封鎖流程，絕不重複送出檢舉。
- **跨分頁自動模式互斥鎖**：新增跨分頁 `autoLock`（90 秒 TTL＋心跳續約＋離頁釋放），杜絕多分頁同時搶跑或重複操作同一帳號。
- **失敗計入冷卻與每小時上限**：失敗時同樣更新冷卻時間與每小時次數，避免 Threads 改版或語言不支援時連續快速操作。
- **即時中止與防誤觸**：停用擴充、`Esc` 或換頁會立即中斷進行中的點擊與等待；單鍵 `R`/`B` 改為 **2.5 秒內連按兩次確認**。
- **備份與同步強化**：局部白名單備份不再清空既有佇列與紀錄；`storage.onChanged` 過濾自身較舊寫入回音；儲存寫入失敗主動提示；CI 先跑 `npm run check:sync` 檢查產物同步。

---

### 核心特色與高成功率設計（目標 90%+）

1. **預設只封鎖模式＋一鍵開關零干擾**
   - **安全預設只封鎖**：主按鈕與自動連續模式預設皆為**「只封鎖（不送檢舉）」**，避免未查證即送出檢舉造成誤傷或觸發平台檢舉風控；確認違規時仍可一鍵點擊「檢舉＋封鎖」或取消勾選自動只封鎖。
   - **主開關即時切換（跨分頁同步，免重新整理）**：點瀏覽器工具列擴充功能圖示切換總開關，或點浮動面板右上角 `⏻` 按鈕即可停用。
   - **停用即完全隱身**：關閉後立即隱藏所有 Threads 分頁的浮動面板、停止自動模式、停用全域快捷鍵與背景偵測（零 CPU 佔用），工具列圖示顯示灰色 `OFF` 徽章；重新開啟即刻恢復。

2. **高成功率自動化引擎**
   - **信心分數 4 層選單定位**：綜合「粉絲同行最右側」、「`aria-label` 更多標籤」、「3 圓點 SVG 幾何特徵」評分定位 `⋯` 按鈕，並明確排除 IG 連結、通知鈴鐺與分享鈕，徹底防誤點。
   - **狀態機檢舉精靈**：動態辨識最上層 Dialog 畫面，自動適應 Meta A/B Test（跳過中間頁、守則說明頁、radio＋下一步、成功頁直接封鎖捷徑），並自動過濾零寬字元與標點差異。
   - **自動重試與封鎖驗證**：單次暫時性失敗自動清理殘留視窗並以合成事件重試（若檢舉已完成僅重試封鎖）；封鎖後嚴格驗證頂部出現「解除封鎖 / Unblock」，絕不掃描貼文內容避免誤判。
   - **高效能零卡頓**：先以廉價純文字預篩再檢查可見度，搭配 Chrome 原生 Navigation API 做到 0ms SPA 換頁偵測。

3. **全新 Shadow DOM 雙形態工作台**
   - **徹底樣式隔離**：整個 UI 封裝於 Shadow DOM 內，Threads 改版樣式不會跑版，也不會被 DOM 查詢誤掃自身按鈕。
   - **雙形態切換**：收合變身超迷你**懸浮膠囊**（顯示進度＋自動模式呼吸燈）；展開為 **4 分頁工作台（操作 / 佇列 / 風控 / 日誌）**，支援拖曳與視窗縮放自動防跑版。
   - **即時步驟追蹤器與成功率徽章**：即時顯示 `1.開選單 → 2.檢舉 → 3.封鎖 → 4.驗證` 狀態與累計成功率。
   - **逐步確認紅框高亮**：每一步以脈衝紅框標示目標元素，按 `Enter` 確認、`Esc` 取消；清空按鈕採內嵌兩段式確認，不再被原生對話框阻擋。
   - **完整佇列管理與備份**：一鍵剪貼簿貼上、拖放 `.txt`/`.csv` 匯入、即時搜尋篩選、依備註自動匹配檢舉理由、失敗一鍵重試、CSV 匯出（含 UTF-8 BOM 與公式注入防護）、完整／局部設定 JSON 匯出與還原。

4. **多層風控與防誤傷機制**
   - **隨機冷卻與抖動（Jitter）**：預設每筆 8～14 秒隨機冷卻（強制下限 `>= 5` 秒），點擊間隔隨機浮動，成功與失敗皆計入冷卻與每小時次數。
   - **跨分頁互斥鎖＋限流熔斷＋連續失敗熔斷**：多分頁不會同時執行；偵測到 Threads 限流提示或連敗達門檻立刻停止；擴充功能工具列 Popup 亦提供**一鍵緊急停止全部 Threads 分頁**。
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

**Threads Report & Block Pro** (**Latest: `v2.2.3`**) is a redesigned, high-reliability Manifest V3 browser extension for Threads web (`threads.com` / `threads.net`), compatible with Chrome, Edge, and Brave. **Defaults safely to Block-Only mode**, with optional one-click Report + Block when needed.

> Forked & independently rewritten from [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) under the MIT License.

### 📦 Latest Download (`v2.2.3` — 30-Second Unpacked Setup)

| Package | Direct Download | Notes |
|---|---|---|
| **Chrome / Edge / Brave Extension (Always Latest)** | 👉 **[Download threads-report-block-pro-extension.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)** | Recommended: always points to the latest release ZIP |
| **Pinned `v2.2.3` Extension ZIP** | 👉 **[Download threads-report-block-pro-v2.2.3.zip](https://github.com/chouhsinyo/threads-report-block-pro/releases/download/v2.2.3/threads-report-block-pro-v2.2.3.zip)** | Includes all 9 code-review reliability & safety fixes |
| **Tampermonkey Userscript** | 👉 **[Install threads-report-block-pro.user.js](https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js)** | Single-file install with auto-update |
| **All Releases & Review Log** | 👉 **[GitHub Releases](https://github.com/chouhsinyo/threads-report-block-pro/releases)** · **[Code Review & Fix Log](./docs/CODE_REVIEW_AND_FIXES.md)** | Full bilingual review report & verification details |

**Steps**:
1. Download and unzip `threads-report-block-pro-extension.zip` into a folder.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted folder.
4. Visit <https://www.threads.com/> — the floating workbench appears in the bottom-right corner; click the toolbar icon anytime to **toggle the extension ON/OFF instantly** (no page reload required, with live `OFF` / `AUTO` toolbar badge).

> Built strictly for Manifest V3 (`storage` permission only, zero remote code). See [STORE_LISTING.md](./STORE_LISTING.md) and [PRIVACY.md](./PRIVACY.md) for Chrome Web Store / Edge Add-ons publishing details.

---

### 🛡️ `v2.2.3` Code Review & Hardening Summary

See the full bilingual audit report, change log, and test verification in 👉 **[docs/CODE_REVIEW_AND_FIXES.md](./docs/CODE_REVIEW_AND_FIXES.md)**:

- **No duplicate reports on retry**: Once the report wizard succeeds, any subsequent retry only re-attempts blocking/verification.
- **Cross-tab Auto Mode mutex**: Added a 90s TTL cross-tab `autoLock` (with 15s heartbeat & clean release on `finally`/`pagehide`/`beforeunload`) so multiple tabs never collide.
- **Failure cooldown & hourly cap**: Both auto-mode and manual failures now count toward cooldowns and hourly safety limits.
- **Instant abort & double-press hotkeys**: Disabling, `Esc`, or SPA navigation immediately aborts in-flight clicks/waits; `R`/`B` now require a **double-press within 2.5s** to confirm.
- **Safer backups, storage & CI**: Whitelist-only backup imports preserve existing queues and records; `storage.onChanged` filters stale self-write echoes; storage write errors surface clearly; CI verifies artifact sync (`npm run check:sync`) before building.

---

### Key Features

1. **Block-Only by Default + Instant Master ON/OFF Switch**
   - **Safe Block-Only Default**: Both the primary action button and Auto Mode default to **Block Only (no report sent)** to prevent accidental false reports; you can still click **Report + Block** anytime or toggle Auto Mode to include reporting.
   - **1-Click Global Toggle**: Flip the master switch in the Extension Toolbar Popup or click the `⏻` power button in the floating dock header — syncs across all open Threads tabs immediately with zero page reload.
   - **Clean Standby**: When disabled, hides the floating workbench across all tabs, stops auto mode, disables global shortcuts and background polling (zero CPU usage), and shows a gray `OFF` badge on the toolbar icon.

2. **90%+ Reliability Automation Engine**
   - **Confidence-Scored 4-Layer Menu Locator**: Combines followers-row alignment, `aria-label` ("More") matching, and 3-dot SVG geometry while explicitly excluding Instagram links, notification bells, and share icons.
   - **State-Machine Report Wizard**: Dynamically inspects the active dialog to handle Meta A/B variations (skipped steps, guidelines confirmation pages, radio + Next flows, and direct block shortcuts on the thank-you screen) across **Traditional Chinese, Simplified Chinese, and English**.
   - **Auto-Retry & Strict Verification**: Automatically dismisses stuck overlays and retries transient UI delays without re-submitting already completed reports; verifies the profile header switches to **Unblock** (never false-positives on bio/post text).
   - **Zero-Lag SPA Tracking**: Pre-filters DOM nodes via cheap `textContent` checks before layout queries and hooks Chrome's native `Navigation API` for instant route updates.

3. **Redesigned Shadow DOM Workbench UI**
   - **Complete Style & DOM Isolation**: Mounted inside Shadow DOM so Threads' StyleX styles never break the UI and page queries never match panel buttons.
   - **Dual Mode**: Collapses into a compact floating pill (progress + auto pulse indicator) and expands into a draggable **4-tab glassmorphic workbench (`Control / Queue / Risk / Logs`)**.
   - **Live Stepper & Success-Rate Badge**: Real-time stage indicator (`Menu → Report → Block → Verify`) and live accuracy percentage.
   - **Visual Step Confirmation**: Highlights target buttons on Threads with a pulsing red outline (`Enter` to confirm, `Esc` to cancel); inline two-click clear confirmation with zero native `confirm()` popups.
   - **Queue Management & Backups**: 1-click clipboard import, `.txt`/`.csv` drag-and-drop, live search/filter, optional auto-reason matching from notes, 1-click retry failed, CSV export (UTF-8 BOM + spreadsheet formula-injection protection), and full/partial JSON backup export & restore.

4. **Account Safety & Anti-Mistake Guards**
   - **Randomized Cooldown & Jitter**: Default 8–14s random cooldown (hard floor `>= 5s`) plus randomized click intervals, enforced on both successful and failed attempts.
   - **Cross-Tab Mutex, Rate-Limit Circuit Breaker & Hourly Cap**: Prevents multi-tab collisions; immediately halts auto mode on rate-limit alerts or consecutive failures; includes a **cross-tab Emergency Stop button** in the Extension Toolbar Popup.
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
