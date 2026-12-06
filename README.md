# <img src="./assets/icon.svg" width="30" height="30" alt="icon" align="absmiddle" /> Threads 檢舉＋封鎖小幫手 Pro

全新設計的 Threads 網頁版檢舉與封鎖輔助工作台，**單一程式碼同時支援「Chrome / Edge 擴充功能商店一鍵安裝（Manifest V3）」與「Tampermonkey 使用者腳本一鍵安裝」**。

> 本專案基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（MIT License）重構與獨立維護，全面升級穩定性引擎（目標成功率 90%+）、四分頁毛玻璃工作台、風控防護與擴充功能商店支援（`v2.0.0`）。

---

## 核心亮點

### 1. 高成功率引擎（目標 90%+）
- **4 層容錯選單定位＋候選驗證迴圈**：結合「粉絲行右側錨點」、「`aria-label` 更多標籤」、「3 圓點 SVG 特徵」，若點到非目標圖示自動按 `Esc` 關閉並換下一候選，不再因捲動或版面微調失敗。
- **狀態機檢舉精靈（State-Machine Wizard）**：動態辨識最上層 Dialog 畫面狀態，自動適應 Meta A/B test（跳過中間頁、守則說明頁、成功頁直接附帶封鎖捷徑），並內建零寬字元與標點正規化。
- **擬真點擊與自動重試**：派發完整 Pointer/Mouse 互動事件，針對單次 UI 延遲自動清理殘留視窗並重試（預設自動重試 1 次）。
- **頁面就緒偵測＋封鎖結果驗證**：慢網最長耐心等待 10 秒，絕不提前搶跑；封鎖確認後驗證畫面切換為「解除封鎖 / 已封鎖」才記為成功。

### 2. 全新設計 UI / UX（雙形態浮動工作台）
- **雙形態設計**：收合時變成右下角超迷你**懸浮膠囊**（顯示進度與自動模式呼吸燈）；展開為 **4 分頁毛玻璃工作台（操作 / 佇列 / 風控 / 日誌）**，可拖曳並記憶位置與收合狀態。
- **即時步驟追蹤器（Live Stepper）**：執行中即時亮燈顯示 `1.開選單 → 2.檢舉 → 3.封鎖 → 4.驗證` 與即時成功率徽章。
- **逐步確認高亮**：在畫面上用脈衝紅框高亮將點擊的按鈕，面板內直接按 `Enter` 確認或 `Esc` 取消。
- **完整佇列管理**：支援一鍵從剪貼簿貼上、拖放 `.txt`/`.csv` 檔案匯入、搜尋篩選、單筆重設/移除、一鍵重試全部失敗、匯出 CSV（含 UTF-8 BOM 與公式注入防護）、複製待處理名單。
- **依備註自動匹配檢舉理由（選用）**：自動依「詐騙 / 垃圾 / 網軍 / 霸凌 / 仇恨 / 未成年」等備註關鍵字切換對應檢舉理由。

### 3. 風控保護與多語系
- **隨機冷卻與點擊抖動（Jitter）**：預設 8～14 秒隨機冷卻（下限強制 `>= 5` 秒）。
- **限流偵測＋連續失敗熔斷＋每小時上限**：遇到 Threads 限流提示或連續失敗達門檻立即暫停自動模式。
- **白名單保護**：支援主頁一鍵「＋白名單」，全流程防誤傷；抓粉絲自動排除登入者本人。
- **繁中 / 簡中 / 英文三語自動支援**。
- **零資料外傳**：所有資料僅存在本機瀏覽器，詳見 [PRIVACY.md](./PRIVACY.md)。

---

## 安裝方式（二選一）

### 方式 A：瀏覽器擴充功能一鍵安裝（推薦，免裝 Tampermonkey）

- **商店上架版**：可打包 `extension/` 上架 Chrome Web Store / Edge Add-ons，使用者點「加到 Chrome」即可一鍵安裝（詳見 [STORE_LISTING.md](./STORE_LISTING.md)）。
- **本機搶先載入**：
  1. 下載或 clone 本倉庫並執行 `npm run build:ext`（或從 GitHub Actions 下載 `extension-zip` 解壓縮）。
  2. 開啟 `chrome://extensions`（或 `edge://extensions`）→ 打開「開發人員模式」→ 點「載入未封裝項目」→ 選擇 `extension/` 資料夾即可使用。

### 方式 B：Tampermonkey 使用者腳本一鍵安裝

1. 安裝 [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)（Chrome 138+ 請開啟擴充功能頁的「開發人員模式」）。
2. 點擊下方連結自動觸發安裝與日後自動更新：

   **<https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js>**

> 若曾安裝過原版 `Threads 檢舉＋封鎖小幫手`，建議先停用或移除原版，避免重複出現面板。

---

## 快捷鍵

| 快捷鍵 | 功能 |
|---|---|
| `J` | 跳到佇列下一個待處理帳號 |
| `K` | 略過目前帳號並跳下一個 |
| `R` | 手動觸發「檢舉＋封鎖」（非自動模式） |
| `B` | 手動觸發「只封鎖」（非自動模式） |
| `Enter` | 逐步模式：確認點擊高亮元素 |
| `Esc` | 取消逐步確認 / 停止抓粉絲 / 立即停止自動模式 |

---

## 開發、打包與測試

零外部依賴，需要 Node.js `>= 18`：

```bash
# 同步單一原始碼到 extension/content.js 並打包商店用 dist/*.zip
npm run build:ext

# 一次執行打包、語法檢查與完整單元測試
npm run check
```

---

## 授權

MIT License — 基於 [davidberger1210/threads-report-block](https://github.com/davidberger1210/threads-report-block)（Copyright © 2026 davidberger1210）重構並獨立維護（Copyright © 2026 chouhsinyo）。
