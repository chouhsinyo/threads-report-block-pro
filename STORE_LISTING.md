# 擴充功能商店上架指南（Chrome Web Store / Edge Add-ons）

本專案已完整符合 **Manifest V3** 規範，單一原始碼同時產出 Tampermonkey 腳本與瀏覽器擴充功能套件。

## 一、取得上架用 ZIP 套件

### 方式 1：直接下載最新 GitHub Release 上架包（免本機建置）
**<https://github.com/chouhsinyo/threads-report-block-pro/releases/latest/download/threads-report-block-pro-extension.zip>**

### 方式 2：本機打包（支援 Linux / macOS / Windows PowerShell）
```bash
npm run build:ext
```
完成後會在 `dist/` 產出：
- `dist/threads-report-block-pro-v2.2.2.zip`
- `dist/threads-report-block-pro-extension.zip`

## 二、Chrome Web Store 商店表單建議填寫內容

- **名稱 / Name**：`Threads 檢舉＋封鎖小幫手 Pro`（英文：`Threads Report & Block Pro`）
- **簡短說明（中文，132 字內）**：
  > Threads 網頁版檢舉＋封鎖輔助工作台：Shadow DOM 隔離介面、狀態機高成功率流程、白名單與本人保護、風控熔斷、隨機冷卻、失敗重試與多語系支援。
- **Short Description (English, ≤132 chars)**：
  > Personal moderation workbench for Threads web: state-machine report/block flow, whitelist & self protection, jitter cooldown, CSV export.
- **類別 / Category**：生產力工具（Productivity）
- **隱私權政策網址 / Privacy Policy URL**：
  `https://github.com/chouhsinyo/threads-report-block-pro/blob/main/PRIVACY.md`
- **首頁網址 / Homepage URL**：
  `https://github.com/chouhsinyo/threads-report-block-pro`

### 單一用途說明（Single Purpose Description）
- **中文**：輔助使用者在 Threads 網頁版（threads.com / threads.net）個人主頁上，透過可控且具防誤傷機制的浮動工作台，簡化原本需多次手動點擊的檢舉與封鎖選單操作並管理個人待處理名單。
- **English**：Provides a user-controlled floating moderation dock on Threads web (`threads.com` / `threads.net`) to streamline repetitive report-and-block menu clicks, manage a local review queue, and protect whitelisted accounts.

### 權限理由（Permission Justification）
- **`storage`**：
  > Used strictly to persist the user's own local queue, processing status, whitelist, cooldown settings, and panel UI preferences in `chrome.storage.local` and sync state across open Threads tabs. No data is ever transmitted externally.
- **Content Script Host Matches（`threads.com`、`threads.net`）**：
  > Required only to render the isolated Shadow DOM moderation panel on Threads web pages and perform user-initiated report/block menu interactions on profile pages. No other websites are accessed.
- **Remote Code（遠端程式碼）**：勾選 **No, I am not using remote code**（所有 JS/HTML/PNG 皆完整打包於 ZIP 內）。

### 隱私權實務（Privacy Practices）
- 勾選：**不收集或使用任何使用者資料**（All data remains strictly local in `chrome.storage.local`）。

## 三、上架審核通過後更新一鍵安裝連結

商店審核通過取得 `https://chromewebstore.google.com/detail/...` 連結後，直接更新 `README.md` 頂部的 Chrome Web Store 按鈕連結即可讓使用者一鍵「加到 Chrome」。
