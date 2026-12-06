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
    <a href="https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js">
      <img src="https://img.shields.io/badge/Tampermonkey-一鍵安裝腳本-2b8a3e?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="One-Click Install Tampermonkey Script" />
    </a>
    <a href="https://github.com/chouhsinyo/threads-report-block-pro/actions/workflows/test.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/chouhsinyo/threads-report-block-pro/test.yml?style=for-the-badge&label=CI%20Tests" alt="CI Status" />
    </a>
  </p>
</div>

---

<a id="繁體中文"></a>
## 繁體中文

全新設計的 Threads 網頁版檢舉與封鎖輔助工作台（`v2.2.0`），單一原始碼同時支援 **Chrome / Edge Manifest V3 瀏覽器擴充功能** 與 **Tampermonkey 使用者腳本**。

> 本專案基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（MIT License）全面重構並獨立維護。

### 立即下載與安裝

#### 方式 A：瀏覽器擴充功能（免裝 Tampermonkey，支援 Chrome / Edge / Brave）

- **直接下載最新版擴充功能套件（ZIP）**：  
  👉 **[下載 threads-report-block-pro-extension.zip（最新版本）](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)**
- **查看所有歷史版本**：  
  👉 **[GitHub Releases 發布頁面](https://github.com/chouhsinyo/threads-report-block-pro/releases)**
- **商店上架版**：本套件已完整符合 Manifest V3 與 Chrome Web Store 審核規範（待上架後將在此補上商店「加到 Chrome」一鍵安裝連結；上架步驟詳見 [STORE_LISTING.md](./STORE_LISTING.md)）。

**下載 ZIP 後 30 秒載入方式**：
1. 點上方連結下載 `threads-report-block-pro-extension.zip` 並解壓縮成一個資料夾。
2. 瀏覽器網址列輸入 `chrome://extensions`（Edge 請輸入 `edge://extensions`）。
3. 打開右上角 **「開發人員模式」** → 點擊 **「載入未封裝項目」** → 選擇剛解壓縮的資料夾即完成安裝。
4. 打開 <https://www.threads.com/>，右下角就會出現浮動工作台；點擊瀏覽器右上角擴充功能圖示可**隨時一鍵開關啟用／停用**（免重整頁面，圖示自動顯示 `OFF` / `AUTO` 徽章）。

#### 方式 B：Tampermonkey 使用者腳本（點連結直接一鍵安裝與自動更新）

1. 安裝瀏覽器外掛 [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)（Chrome 138+ 請先到 `chrome://extensions` 開啟「開發人員模式」）。
2. 點擊下方連結，Tampermonkey 會自動彈出安裝視窗並啟用自動更新：  
   👉 **[點此一鍵安裝 threads-report-block-pro.user.js](https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js)**

> 若你先前安裝過原版 `Threads 檢舉＋封鎖小幫手`，建議先停用或移除原版，以免畫面上同時出現兩個面板。

---

### 核心特色與高成功率設計（目標 90%+）

1. **一鍵開關與零干擾模式**
   - **主開關即時切換（跨分頁同步，免重新整理）**：點瀏覽器工具列圖示切換總開關，或點浮動面板右上角 `⏻` 按鈕（Tampermonkey 亦可從外掛選單「切換啟用／停用」操作）。
   - **停用即完全隱身**：關閉後立即隱藏所有 Threads 分頁的浮動面板、停止自動模式、停用全域快捷鍵與背景偵測（零 CPU 佔用），工具列圖示會顯示灰色 `OFF` 徽章；重新開啟即刻恢復。

2. **高成功率自動化引擎**
   - **信心分數 4 層選單定位**：綜合「粉絲同行最右側」、「`aria-label` 更多標籤」、「3 圓點 SVG 幾何特徵」評分定位 `⋯` 按鈕，並明確排除 IG 連結、通知鈴鐺與分享鈕，徹底防誤點。
   - **狀態機檢舉精靈**：動態辨識最上層 Dialog 畫面，自動適應 Meta A/B Test（跳過中間頁、守則說明頁、radio＋下一步、成功頁直接封鎖捷徑），並自動過濾零寬字元與標點差異。
   - **自動重試與封鎖驗證**：單次暫時性失敗自動清理殘留視窗並以合成事件重試；封鎖後嚴格驗證頂部出現「解除封鎖 / Unblock」，絕不掃描貼文內容避免誤判。
   - **高效能零卡頓**：先以廉價純文字預篩再檢查可見度，搭配 Chrome 原生 Navigation API 做到 0ms SPA 換頁偵測。

3. **全新 Shadow DOM 雙形態工作台**
   - **徹底樣式隔離**：整個 UI 封裝於 Shadow DOM 內，Threads 改版樣式不會跑版，也不會被 DOM 查詢誤掃自身按鈕。
   - **雙形態切換**：收合變身超迷你**懸浮膠囊**（顯示進度＋自動模式呼吸燈）；展開為 **4 分頁工作台（操作 / 佇列 / 風控 / 日誌）**，支援拖曳與視窗縮放自動防跑版。
   - **即時步驟追蹤器與成功率徽章**：即時顯示 `1.開選單 → 2.檢舉 → 3.封鎖 → 4.驗證` 狀態與累計成功率。
   - **逐步確認紅框高亮**：每一步以脈衝紅框標示目標元素，按 `Enter` 確認、`Esc` 取消；清空按鈕採內嵌兩段式確認，不再被原生對話框阻擋。
   - **完整佇列管理與備份**：一鍵剪貼簿貼上、拖放 `.txt`/`.csv` 匯入、即時搜尋篩選、依備註自動匹配檢舉理由、失敗一鍵重試、CSV 匯出（含 UTF-8 BOM 與公式注入防護）、完整設定 JSON 匯出／還原。

4. **多層風控與防誤傷機制**
   - **隨機冷卻與抖動（Jitter）**：預設每筆 8～14 秒隨機冷卻（強制下限 `>= 5` 秒），點擊間隔隨機浮動。
   - **限流即時熔斷＋連續失敗熔斷＋每小時上限**：偵測到 Threads 限流提示或連敗達門檻立刻停止；擴充功能工具列 Popup 亦提供**一鍵緊急停止全部 Threads 分頁**。
   - **白名單＋本人帳號自動保護**：自動偵測登入者本人主頁鎖定操作，主頁亦可一鍵「＋白名單」；繁中／簡中／英文三語介面全面支援。

### 快捷鍵

| 快捷鍵 | 功能 |
|---|---|
| `J` | 跳到佇列下一個待處理帳號 |
| `K` | 略過目前帳號並跳下一個 |
| `R` | 手動執行「檢舉＋封鎖」（非自動模式） |
| `B` | 手動執行「只封鎖」（非自動模式） |
| `Enter` | 逐步模式：確認點擊紅框高亮按鈕 |
| `Esc` | 取消逐步確認 / 停止抓粉絲 / 立即停止自動模式 |

---

<a id="english"></a>
## English

**Threads Report & Block Pro** (`v2.2.0`) is a redesigned, high-reliability moderation workbench for Threads web (`threads.com` / `threads.net`). A single codebase builds both a **Manifest V3 Chrome/Edge Extension** and a **Tampermonkey Userscript**.

> Forked & independently rewritten from [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) under the MIT License.

### Download & Installation

#### Option A: Browser Extension (Chrome / Edge / Brave — No Tampermonkey Needed)

- **Direct Download Latest Extension ZIP**:  
  👉 **[Download threads-report-block-pro-extension.zip (Latest)](https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip)**
- **All Releases**:  
  👉 **[GitHub Releases](https://github.com/chouhsinyo/threads-report-block-pro/releases)**
- **Web Store Ready**: Built strictly for Manifest V3 (`storage` permission only, zero remote code, full [PRIVACY.md](./PRIVACY.md) and [STORE_LISTING.md](./STORE_LISTING.md) included). Once published on the Chrome Web Store / Edge Add-ons, the 1-click store link will be linked here.

**Load in 30 seconds (Unpacked)**:
1. Download and unzip `threads-report-block-pro-extension.zip`.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Visit <https://www.threads.com/> — the floating workbench appears in the bottom-right corner; click the toolbar icon anytime to **toggle the extension ON/OFF instantly** (no page reload needed, with live `OFF` / `AUTO` toolbar badge).

#### Option B: Tampermonkey Userscript (1-Click Install & Auto-Update)

1. Install [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) (Chrome 138+ requires enabling Developer mode in `chrome://extensions`).
2. Click the direct install link below:  
   👉 **[1-Click Install threads-report-block-pro.user.js](https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js)**

---

### Key Features

1. **Instant Master ON/OFF Switch (Zero-Interference Mode)**
   - **1-Click Global Toggle**: Flip the master switch in the Extension Toolbar Popup, click the `⏻` power button in the floating dock header, or use the Tampermonkey menu command — syncs across all open Threads tabs immediately with zero page reload.
   - **Clean Standby**: When disabled, hides the floating workbench across all tabs, stops auto mode, disables global shortcuts and background polling (zero CPU usage), and shows a gray `OFF` badge on the toolbar icon.

2. **90%+ Reliability Automation Engine**
   - **Confidence-Scored 4-Layer Menu Locator**: Combines followers-row alignment, `aria-label` ("More") matching, and 3-dot SVG geometry while explicitly excluding Instagram links, notification bells, and share icons.
   - **State-Machine Report Wizard**: Dynamically inspects the active dialog to handle Meta A/B variations (skipped steps, guidelines confirmation pages, radio + Next flows, and direct block shortcuts on the thank-you screen) across **Traditional Chinese, Simplified Chinese, and English**.
   - **Auto-Retry & Strict Verification**: Automatically dismisses stuck overlays and retries transient UI delays; verifies the profile header switches to **Unblock** (never false-positives on bio/post text).
   - **Zero-Lag SPA Tracking**: Pre-filters DOM nodes via cheap `textContent` checks before layout queries and hooks Chrome's native `Navigation API` for instant route updates.

3. **Redesigned Shadow DOM Workbench UI**
   - **Complete Style & DOM Isolation**: Mounted inside Shadow DOM so Threads' StyleX styles never break the UI and page queries never match panel buttons.
   - **Dual Mode**: Collapses into a compact floating pill (progress + auto pulse indicator) and expands into a draggable **4-tab glassmorphic workbench (`Control / Queue / Risk / Logs`)**.
   - **Live Stepper & Success-Rate Badge**: Real-time stage indicator (`Menu → Report → Block → Verify`) and live accuracy percentage.
   - **Visual Step Confirmation**: Highlights target buttons on Threads with a pulsing red outline (`Enter` to confirm, `Esc` to cancel); inline two-click clear confirmation with zero native `confirm()` popups.
   - **Queue Management & Backups**: 1-click clipboard import, `.txt`/`.csv` drag-and-drop, live search/filter, optional auto-reason matching from notes, 1-click retry failed, CSV export (UTF-8 BOM + spreadsheet formula-injection protection), and full JSON backup export/restore.

4. **Account Safety & Anti-Mistake Guards**
   - **Randomized Cooldown & Jitter**: Default 8–14s random cooldown (hard floor `>= 5s`) plus randomized click intervals.
   - **Rate-Limit Circuit Breaker & Hourly Cap**: Immediately halts auto mode on rate-limit alerts or consecutive failures; includes a **cross-tab Emergency Stop button** in the Extension Toolbar Popup.
   - **Whitelist & Own-Profile Auto-Lock**: Automatically detects and locks your own profile (`Edit profile` / logged-in handle) plus 1-click "+Whitelist" protection.
   - **100% Local & Private**: Zero telemetry or external requests — see [PRIVACY.md](./PRIVACY.md).

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `J` | Jump to next pending account in queue |
| `K` | Mark current account as skipped and move to next |
| `R` | Run **Report + Block** on current profile (manual mode) |
| `B` | Run **Block Only** on current profile (manual mode) |
| `Enter` | Step mode: confirm clicking the highlighted element |
| `Esc` | Cancel step prompt / stop follower grab / immediately stop auto mode |

---

## Development, Build & Tests / 開發、打包與測試

Zero external dependencies (Node.js `>= 18`; cross-platform packaging on Linux, macOS, and Windows PowerShell):

```bash
# Sync single source of truth to extension/content.js & build dist/*.zip
npm run build:ext

# Build + syntax lint + run full Node native unit test suite
npm run check
```

## License / 授權

MIT License — Based on [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block) (Copyright © 2026 davidberger1210), redesigned and maintained by `chouhsinyo` (Copyright © 2026).
