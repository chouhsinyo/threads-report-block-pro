# 程式碼審查報告與修正紀錄 / Code Review Report & Fix Log (`v2.2.3`)

**繁體中文** · [English](#english)

---

<a id="繁體中文"></a>
## 繁體中文

### 審查總結（審查基準：`v2.2.2` / `a15c3d9`）

本次全面審查針對核心邏輯、XSS／CSV 防護與執行編排層進行檢視：
- **優點**：核心解析、正規化、XSS 跳脫、CSV 公式注入防護與狀態機邏輯架構清晰且有單元測試覆蓋。
- **風險集中點**：尚未測試的**執行編排層（Orchestration）**、**跨分頁同步**與 **CI 產物驗證**，共發現 **3 項 High** 與 **6 項 Medium** 問題。
- **修正進度**：9 項問題已於 commit `914e91d` 全數修正，並補齊單元測試與 CI 同步檢查，打包發佈為 **`v2.2.3`**。

---

### High 嚴重度修正（3 項）

| # | 問題描述 | 原本風險 | 修正內容 |
|---|---|---|---|
| **H1** | **重試會重送檢舉** | 檢舉成功後若封鎖驗證失敗，重試迴圈會從頭再跑一次檢舉精靈（預設 `autoRetries=1`，預設設定下即會觸發）。 | 在 `run()` 追蹤 `alreadyReported` 並傳入 `executeSingleAttempt()` 的 `onReported` 回呼；檢舉精靈完成後即標記，後續重試僅執行 `doBlock()`，絕不重複送出檢舉。 |
| **H2** | **多分頁同時跑自動模式** | `auto` 透過 `storage` 跨分頁共用，但 `busy` 僅存在各自記憶體，導致多個分頁同時執行甚至重複操作同一個帳號。 | 於核心層新增跨分頁互斥鎖 `autoLock`（`tryAcquireTabLock` / `isTabLockHeldByOther`，TTL 90 秒、每 15 秒續約，並於 `finally`、`pagehide`、`beforeunload` 釋放）；`run()` 與自動輪詢皆檢查鎖定狀態。 |
| **H3** | **失敗不計冷卻與每小時上限** | 自動模式失敗時呼叫 `recordDone()` 未開啟冷卻與計數，1.5 秒後立即跳下一個帳號；遇 Threads 改版或介面語言不支援時會連續快速重擊。 | 自動模式與手動模式失敗皆更新 `lastAction`、`nextCooldownMs` 與 `actionTimestamps`（`{ updateCooldown: true, countAction: true }`），確保失敗後同樣受隨機冷卻與每小時上限保護。 |

---

### Medium 嚴重度修正（6 項）

| # | 問題描述 | 原本風險 | 修正內容 |
|---|---|---|---|
| **M1** | **停用／`Esc` 不會中止進行中的點擊** | 停用擴充或按 `Esc` 只改狀態旗標，正在進行的 `sleep`、`waitFor` 與 `smartClick` 仍會繼續執行完畢。 | 新增 `activeRunController`、`abortActiveRun()` 與 `checkAborted()`，將 `sleep` 改為可即時中斷的 Promise，並於 `smartClick()` 與 `waitFor()` 每輪檢查中止狀態；停用、按 `Esc`、停止自動模式或 SPA 換頁皆立即中斷。 |
| **M2** | **單鍵 `r`/`b` 不經確認直接執行** | 瀏覽頁面時誤按單鍵 `r` 或 `b` 就會立刻送出檢舉或封鎖。 | 改為 **2.5 秒內連按兩次確認**機制（首次按下顯示提醒，再按一次才執行；按 `Esc` 或換頁自動解除）。 |
| **M3** | **匯入只含白名單的備份會清空佇列和紀錄** | `parseBackupJson()` 直接以 `migrateState(payload)` 覆蓋整個狀態，未提供 `queue`/`done` 的局部備份會把既有佇列（例如 2 筆 → 0 筆）與紀錄全部清空。 | 改寫 `parseBackupJson()`，僅覆寫備份 JSON 中實際有提供的欄位，未提供的 `queue`、`done` 與既有設定完整保留，同時一律關閉 `auto` 與清除 `autoLock`。 |
| **M4** | **`onChanged` 套用自身較舊的寫入回音** | `chrome.storage.onChanged` 條件包含 `remote.auto === false` 且未區分寫入來源，導致本分頁較舊的非同步寫入回音蓋掉較新的本地狀態。 | 每次寫入皆標記 `lastWriterTabId` 與單調遞增 `updatedAt`，由核心純函式 `shouldApplyRemoteState()` 過濾本分頁回音，且僅套用 `updatedAt` 嚴格較新的遠端變更。 |
| **M5** | **storage 寫入失敗完全靜默** | `chrome.storage.local.set` 未檢查 `chrome.runtime.lastError`，且 `catch {}` 吞掉所有錯誤。 | 在 `writeStoredState()` 補上 `chrome.runtime.lastError` 回呼檢查與 `GM_setValue`/`localStorage` 例外捕捉，統一由 `onStorageWriteError()` 記錄 `console.warn` 並顯示節流錯誤提示。 |
| **M6** | **CI 先跑 build 抓不到產物不同步** | CI 直接執行 `npm run check`（內含 `build:ext`）會先覆寫 `extension/content.js`，導致忘記提交同步產物的 PR 也能通過 CI。 | `scripts/build-extension.js` 新增 `--check` 唯讀檢查模式、`package.json` 新增 `npm run check:sync`，並在 `.github/workflows/test.yml` 先跑 `npm run check:sync` 再執行建置與測試。 |

---

### 驗證過程

1. **同步檢查驗證**：於執行 `build:ext` 前先跑 `npm run check:sync`，確認成功攔截 `extension/content.js` 不同步（exit code 1）。
2. **建置、語法檢查與單元測試**：執行 `npm run check`：
   - 產出 `extension/content.js`、`extension/manifest.json`（`2.2.3`）與 `dist/*.zip`。
   - 全部 5 份 JS 通過 `node --check`。
   - 新增 3 組單元測試（局部白名單匯入保留佇列與紀錄、跨分頁 `autoLock` 互斥與 TTL 過期接手、`shouldApplyRemoteState` 過濾自身回音與舊快照），**24/24 項測試全數通過**。
3. **產物同步複驗**：建置後執行 `npm run check:sync`，回報 `Sync check passed for v2.2.3`。

---

<a id="english"></a>
## English

### Review Summary (Audited Baseline: `v2.2.2` / `a15c3d9`)

A comprehensive code review evaluated the core logic, XSS/CSV sanitization, and execution orchestration layer:
- **Strengths**: Core parsing, normalization, XSS escaping, CSV formula-injection defense, and report-wizard state machine logic are solid and well-tested.
- **Risk Concentration**: Untested **execution orchestration**, **cross-tab storage synchronization**, and **CI artifact verification** exposed **3 High** and **6 Medium** issues.
- **Resolution**: All 9 issues were fixed in commit `914e91d`, backed by new unit tests and CI sync verification, and released as **`v2.2.3`**.

---

### High Severity Fixes (3)

| # | Issue | Previous Risk | Fix Applied |
|---|---|---|---|
| **H1** | **Retries re-submitted reports** | If reporting succeeded but block verification failed, the retry loop re-ran the report wizard from scratch (triggered under default `autoRetries=1`). | Track `alreadyReported` across retries in `run()` and pass `onReported` into `executeSingleAttempt()`. Once reporting succeeds, subsequent retries only re-run `doBlock()`. |
| **H2** | **Multi-tab concurrent Auto Mode** | `auto` was shared across tabs via storage while `busy` was tab-local, allowing multiple tabs to act simultaneously or target the same handle. | Added a cross-tab mutex `autoLock` (`tryAcquireTabLock` / `isTabLockHeldByOther`, 90s TTL, 15s heartbeat, released in `finally`, `pagehide`, and `beforeunload`). Checked in both `run()` and the auto-polling loop. |
| **H3** | **Failures skipped cooldown & hourly cap** | Auto-mode failures called `recordDone()` without updating cooldown or hourly timestamps, advancing after 1.5s and risking rapid-fire retries on Threads UI changes or unsupported locales. | Both auto-mode and manual failures now update `lastAction`, `nextCooldownMs`, and `actionTimestamps` (`{ updateCooldown: true, countAction: true }`). |

---

### Medium Severity Fixes (6)

| # | Issue | Previous Risk | Fix Applied |
|---|---|---|---|
| **M1** | **Disable / `Esc` did not abort in-flight clicks** | Disabling or pressing `Esc` flipped flags without interrupting active `sleep`, `waitFor`, or `smartClick` steps. | Added `activeRunController`, `abortActiveRun()`, and `checkAborted()`; made `sleep()` abort-aware and guarded `smartClick()` and `waitFor()`. Disable, `Esc`, stopping Auto Mode, and SPA navigation now abort immediately. |
| **M2** | **Single-key `r`/`b` triggered immediate report/block** | Accidental single keypresses on `r` or `b` immediately executed irreversible actions. | Added a **2.5-second double-press confirmation** guard for `r` and `b` (first press arms with a warning toast; `Esc` or route change disarms). |
| **M3** | **Whitelist-only backup import wiped queue & records** | `parseBackupJson()` spread `migrateState(payload)` over current state, resetting omitted `queue` (e.g. `2 → 0`) and `done` to empty defaults. | Updated `parseBackupJson()` to overwrite only keys explicitly present in the backup payload while preserving existing `queue`, `done`, and omitted settings (and always resetting `auto: false, autoLock: null`). |
| **M4** | **`onChanged` re-applied stale self-write echoes** | `chrome.storage.onChanged` checked `remote.auto === false` without tracking the writer tab, allowing stale asynchronous write echoes to overwrite newer local state. | Stamped every write with `lastWriterTabId` and strictly monotonic `updatedAt`; added `shouldApplyRemoteState()` to ignore self-echoes and accept only strictly newer remote timestamps. |
| **M5** | **Silent storage write failures** | `chrome.storage.local.set` ignored `chrome.runtime.lastError` and `catch {}` swallowed exceptions silently. | Added `chrome.runtime.lastError` callback checking and exception handling across `GM_setValue`, `chrome.storage.local.set`, and `localStorage.setItem` via `onStorageWriteError()` (`console.warn` + throttled UI error toast). |
| **M6** | **CI ran build first and missed out-of-sync artifacts** | Running `npm run check` (which runs `build:ext`) overwrote `extension/content.js` before linting/testing, hiding stale committed artifacts. | Added `--check` mode to `scripts/build-extension.js`, `npm run check:sync` in `package.json`, and a pre-build `npm run check:sync` step in `.github/workflows/test.yml`. |

---

### Verification

1. **Pre-build Sync Check**: Ran `npm run check:sync` before building and verified it exited non-zero on out-of-sync `extension/content.js`.
2. **Build, Lint & Unit Tests**: Ran `npm run check` — built `v2.2.3` artifacts, passed `node --check` on all scripts, and passed **24/24** Node native tests (including new regression tests for partial backup import, cross-tab `autoLock` contention/expiry, and stale remote echo filtering).
3. **Post-build Sync Check**: Ran `npm run check:sync` — `Sync check passed for v2.2.3`.
