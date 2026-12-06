# 擴充功能商店上架指南（Chrome Web Store / Edge Add-ons）

本專案已完整符合 **Manifest V3** 規範，單一原始碼同時產出 Tampermonkey 腳本與瀏覽器擴充功能套件。

## 一、產生上架用 ZIP 套件

在專案根目錄執行：

```bash
npm run build:ext
```

執行完成後會在 `dist/` 目錄產生可直接上傳商店後台的 ZIP 檔：
`dist/threads-report-block-pro-v2.0.0.zip`

> GitHub Actions 也會在每次推送到 `main` 時自動打包並在 Actions Run 頁面提供 `extension-zip` 下載，不需本機環境也能取得最新上架檔。

## 二、Chrome Web Store 商店表單建議填寫內容

- **名稱**：`Threads 檢舉＋封鎖小幫手 Pro`
- **簡短說明（132 字內）**：
  > 在 Threads 網頁版提供檢舉＋封鎖輔助工作台：狀態機高成功率流程、白名單保護、風控熔斷、隨機冷卻、失敗重試、CSV 匯出與多語系介面。
- **類別**：生產力工具（Productivity）
- **隱私權政策網址**：
  `https://github.com/chouhsinyo/threads-report-block-pro/blob/main/PRIVACY.md`
- **首頁網址**：
  `https://github.com/chouhsinyo/threads-report-block-pro`

### 單一用途說明（Single Purpose Description）
> 輔助使用者在 Threads 網頁版（threads.com / threads.net）個人主頁上，透過可控且具防誤傷機制的浮動工作台，簡化原本需多次手動點擊的檢舉與封鎖選單操作並管理個人待處理名單。

### 權限理由（Permission Justification）
- **`storage`**：
  > 僅用於在本機瀏覽器儲存使用者自行輸入的名單佇列、處理進度、白名單與介面偏好設定（如面板位置與冷卻間隔），並於多個 Threads 分頁間同步狀態，不會傳送資料至任何外部伺服器。
- **Host / Content Script 網域（`threads.com`、`threads.net`）**：
  > 僅於 Threads 網頁版顯示浮動操作工作台並在使用者主動操作時協助點擊頁面上的檢舉／封鎖選單，不存取其他任何網站。
- **遠端程式碼（Remote Code）**：勾選 **「否，我沒有使用遠端託管的程式碼」**（所有 JS/HTML/圖示皆完整打包於擴充功能內）。

### 隱私權實務（Privacy Practices）
- 勾選：**不收集或使用任何使用者資料**（所有資料僅存本機 `chrome.storage.local`）。

## 三、本機免商店搶先載入測試（開發者載入）

1. 開啟 Chrome 網址列輸入 `chrome://extensions`（Edge 為 `edge://extensions`）。
2. 開啟右上角「開發人員模式」。
3. 點擊「載入未封裝項目」，選擇本專案內的 `extension/` 資料夾即可立即使用。
