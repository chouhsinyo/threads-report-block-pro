# 程式碼審查報告與修正紀錄 / Code Review Report & Fix Log (`v2.4.2`)

**繁體中文** · [English](#english)

---

<a id="繁體中文"></a>
## 繁體中文

### 第五輪細節修正（`v2.4.2`，基準：`v2.4.1` / `304c796`）

全數解決上一輪剩餘的 **2 項 Medium** 問題（M1、M2）：

| # | 嚴重度 | 問題描述 | `v2.4.2` 修正內容 |
|---|---|---|---|
| **M1** | **Medium** | `Spammer 洗版`、`test 洗版`（首字大寫或常用字＋中文備註）仍被靜默丟掉，且匯入時無「略過 N 行」提示。 | 精準區分「純 ASCII 英文句子／冒號標題（如 `Note: 這是名單`）」與「空白分隔＋中文備註（如 `Spammer 洗版`、`test 洗版`）」；新增 `parseListWithStats()`，匯入時若有任何非帳號行被略過，於狀態列與日誌主動顯示 `略過 N 行非帳號（若誤略過請加 @）`。 |
| **M2** | **Medium** | 選單尚未出現時，`openProfileMenu()` 退回對整個 `document` 呼叫 `findByTexts()`，每次觸發仍會整頁掃描 `span,div` 葉節點。 | `findByTexts()` 預設禁止對整個 `document`/`body` 執行全頁葉節點掃描；新增 `findMenuActionItem()` 僅檢查已開啟的 `menu`/`dialog`、`[role="menuitem"]` 與掛載在 `body` 末尾且不包含 `main` 的獨立 Portal 浮層，選單未出現時完全不碰千篇貼文主樹（< 0.2ms）。 |

---

### 第四輪回歸與邊界條件審查（`v2.4.1`，基準：`v2.4.0` / `174eb0e`）

針對 `v2.4.0` 進行嚴格邊界檢查，全數修正 **2 項 High** 與 **5 項 Medium** 問題（N1～N6＋R3）：

| # | 嚴重度 | 問題描述 | `v2.4.1` 修正內容 |
|---|---|---|---|
| **N1** | **High** | `scanProfileHeader(450)` 與 `collectProfileMenuCandidates()` 僅掃 `main` 前 450 個節點（含 SVG `path`/`g`），深層 DOM 可能漏判追蹤鈕導致連敗熔斷。 | 改為雙階段掃描：階段 1 直接掃描 `main` 前 80 個 `button,[role="button"],[role="link"]`（完全不受 SVG／div 層數影響）；階段 2 僅在需要粉絲列或無按鈕時以 `FILTER_REJECT` 跳過整棵 `<svg>` 子樹的 `TreeWalker`（上限 2,500 非 SVG 節點＋頂部高度抽樣早停）。 |
| **N2** | **High** | Tampermonkey 版 32 個 `done` 分桶未掛跨分頁監聽，寫入時整桶覆蓋會洗掉他頁紀錄。 | 為全部 32 個分桶註冊 `GM_addValueChangeListener`，且寫入前同步讀取最新分桶並以 `mergeDoneBucket()` 合併後寫回。 |
| **N3** | **Medium** | `spammer 洗版` 被過度過濾；`user1, user2, user3` 只抓第一個。 | 允許「純小寫英文非標題詞＋非 ASCII 備註（如中文）」；新增 `parseBareMultiHandleLine()` 支援逗號／分號／頓號分隔多帳號，同時排除 CSV 表頭與常見 2 詞英文短語（`hello, world`）。 |
| **N4** | **Medium** | Chrome 版雙分頁併發寫入同一分桶可能互相覆蓋。 | 新增串列化的 `persistIncrementalDoneBuckets()`：寫入單一分桶前先非同步讀取該桶最新值，與本地增量變更透過 `mergeDoneBucket()` 合併後再寫回。 |
| **N5** | **Medium** | `waitFor()` 的 `MutationObserver` 無時間節流，每次 DOM 變動皆觸發掃描。 | 加入 80ms leading+trailing 時間節流（含 `pendingTimers` 背景喚醒與 `cleanup()` 清理），高頻 DOM 變動下最多每 80ms 評估一次。 |
| **N6** | **Medium** | 舊資料遷移尚未確認新 key 寫入成功即刪除舊 key，寫入失敗會遺失資料。 | `writeStorageEntries(entries, onComplete)` 改為確認全部寫入成功（無 `chrome.runtime.lastError`／例外）才回呼 `onComplete(true)`，僅在成功時呼叫 `removeLegacyStorageKeys()`。 |
| **R3** | **Medium** | 手動打開不在佇列中的已停權／不存在帳號仍會被自動記錄並導走。 | 將 `pState === 'not_found'` 自動跳過移至 `if (!state.auto) return;` 與 `isHandleInQueue(h)` 檢查之後，手動瀏覽絕不自動導走。 |

---

### 第三輪深度效能、記憶體與防誤封審查（`v2.4.0`，基準：`v2.3.0` / `647c9ad`）

針對真實高負載場景（千篇貼文個人主頁、萬筆封鎖佇列、長時間背景分頁執行與自由格式名單貼上）逐項驗證並全數修正 **4 項關鍵問題**：

| # | 問題分類 | 驗證結果與根因 | `v2.4.0` 修正內容 |
|---|---|---|---|
| **P1** | **匯入名單將英文句子誤判為帳號（嚴重誤封風險）** | **確認存在**：`parseList()` 的裸帳號 fallback 允許任何英數字單字加空白／冒號後綴，導致 `This is spam` → `@this`、`Accounts to block:` → `@accounts`、CSV 表頭 `handle,url,note,...` → `@handle`。 | 新增 `isLikelyBareHandle()`：結尾冒號標題、純英文字母加尾隨文字（英文句子／標題／CSV 表頭）、常見副檔名與網域、版本號與日期一律拒絕；明確 `@handle` / URL 與具 `_`/`.`/數字特徵之裸帳號（`dave_plain 備註`）與單行純帳號皆保留。 |
| **P2** | **每 550ms 全頁掃描導致千篇貼文主頁捲動卡頓** | **確認存在**：`detectPageState()` 每次呼叫會對整個 `main` 跑 2～3 次 `querySelectorAll('span,div')`＋整頁 `main.textContent` 串接，`collectProfileMenuCandidates()` 亦掃描全部貼文按鈕。 | 新增 O(1) `scanProfileHeader(450)` 使用 `TreeWalker` 單次掃描頂部 Header、`getMainTopText(1800)` 截斷文字、關閉對 `main` 的全頁葉節點掃描，並於 `autoTick()` 加入閒置穩定短路與 `render(knownPageState)` 複用，千篇貼文下掃描從 ~50ms 降至 ~1ms（閒置 ~0ms）。 |
| **P3** | **背景分頁執行穩定度強化** | **部分已解，仍缺元素監聽與跨跳頁保護**：`v2.3.0` 已加入 SW 心跳與 `autoDiscardable: false`，但 `waitFor()` 仍為輪詢且跳頁瞬間 `onDisconnect` 會短暫恢復 `autoDiscardable: true`。 | `waitFor()` 升級為 **`MutationObserver` 即時元素偵測＋`TRB_TICK` 心跳超時備援**；新增頁面級輕量 `MutationObserver` 即時喚醒 `loading → ready`；`background.js` 改為跨跳頁 8 秒緩衝維持 `autoDiscardable: false` 直到自動模式停止或分頁關閉。 |
| **P4** | **萬筆佇列記憶體爆炸（單筆處理 60～100MB）** | **確認存在**：所有資料塞在單一 `trb_pro_state_v2`，每次鎖取得／心跳／`recordDone()`／釋放鎖皆重跑 `migrateState()` 與整包序列化；`getDoneEntry()` 亦對每筆新建暫時物件。 | 儲存升級為 **v3 分片架構**：`trb_pro_meta_v3`（< 3KB，內含 `statsCache`）、`trb_pro_queue_v3`（自動模式 0 寫入）與 **32 個 `trb_pro_done_b00..31` 雜湊分桶**（自動遷移並清除舊版巨型 key）；`saveState()` 零全量重建、僅寫變更分片；新增 `parseDoneEntryValue()`、`queueHandleSet` O(1) 索引、單次零拷貝 `pickNextHandle()` 與 `renderQueueList()` 前 150 筆早停。 |

---

### 第二輪深度審查與背景分頁執行升級（`v2.3.0`，基準：`v2.2.3` / `db411f3`）

在 `v2.2.3` 發佈後進行二次全面審查，發現 **1 項 Critical 回歸問題**、**6 項穩定性改進**，並同步實作**背景分頁不中斷持續執行**架構（零額外權限，維持 `storage` 單一權限）。

#### 1. 背景分頁持續執行架構（免切換分頁）
- **痛點**：Chrome 對背景分頁的 `setTimeout` / `setInterval` 會在 5 分鐘後節流至每分鐘最多 1 次，且 Chrome Memory Saver 可能自動休眠回收背景分頁，導致使用者切去其他分頁後自動模式幾乎停擺。
- **解方**：
  1. **`extension/background.js` 心跳中樞**：建立 `chrome.runtime.onConnect` 長連線 Port（`trb-bg-keepalive`），僅在有活躍任務（自動模式／執行中／抓粉絲）時每 `400ms` 發送 `TRB_TICK`，完全不需新增任何 Manifest 權限；任務結束即自動斷開並停止計時（閒置零耗電）。
  2. **防分頁休眠回收**：連線期間自動呼叫 `chrome.tabs.update(tabId, { autoDiscardable: false })` 防止 Chrome Memory Saver 回收執行中的 Threads 分頁，結束或斷線時自動恢復 `true`。
  3. **心跳驅動雙軌計時與零延遲重連**：`sleep()`、`grabSleep()`、`pendingJump` 跳頁延遲與 `autoLock` 心跳續約皆同步由 `TRB_TICK` 驅動；每 15 秒回傳 `TRB_KEEPALIVE_PING` 重置 MV3 Service Worker 30 秒閒置逾時；5 分鐘 Port 正常回收時以 microtask 0ms 立即重連（避免背景分頁 `setTimeout` 被節流 60 秒）。
  4. **背景載入耐心與即時回前景刷新**：背景分頁受網路降權時自動放寬主頁載入等待上限至 18 秒（前景 10 秒），並在 `visibilitychange` 切回前景時立即執行 `autoTick()` 與重繪。

#### 2. 審查發現與修正清單（7 項）

| # | 嚴重度 | 問題描述 | 修正內容 |
|---|---|---|---|
| **R1** | **Critical** | **Popup 總開關與緊急停止在活躍分頁失效（`v2.2.3` 回歸）**：`v2.2.3` 新增 `shouldApplyRemoteState()` 過濾自身 `lastWriterTabId`，但 `extension/popup.js` 仍使用 `...cur` 保留活躍分頁的 `lastWriterTabId`，導致正在執行自動模式的 Threads 分頁把 Popup 的停用／緊急停止當成自身回音而忽略。 | `extension/popup.js` 新增 `buildPopupStatePatch()`，寫入時明確標記 `lastWriterTabId: 'popup'`、單調遞增 `updatedAt`，停用或緊急停止時同步清除 `autoLock: null`；補上 `chrome.runtime.lastError` 錯誤提示，並於 Popup 新增失敗計數與即時鎖定對象顯示。 |
| **R2** | **High** | **跨分頁鎖同時搶跑競態**：兩分頁同時讀取舊記憶體 `state.autoLock` 並寫入 `chrome.storage.local` 可能同時進入 `run()`。 | `run()` 改為先非同步讀取最新 `chrome.storage.local`（`readFreshStoredState()`），寫鎖後等待 70～140ms 進行樂觀 CAS 二次複驗，若已被他頁搶先則主動退讓。 |
| **R3** | **High** | **自動失敗延遲跳頁被中止時拋出未捕捉 Promise 例外**：`catch (e)` 內 `await sleep(1500)` 在使用者停用或按 `Esc` 時 reject 未被捕捉。 | 將 `catch` 內的 1.5 秒延遲包入獨立 `try/catch`，並確認未中止且仍處於自動模式才跳下一頁。 |
| **R4** | **Medium** | **Meta A/B 選單文案與私密帳號相容性**：部分帳號選單顯示 `封鎖 @handle` / `Block @handle` / `檢舉 @handle`，或私密帳號按鈕顯示 `已要求` / `已提出要求` / `已送出要求`。 | 新增 `matchBlockActionText()`、`matchReportActionText()` 支援精確與帶 `@handle` 後綴格式，同時嚴格排除 `解除封鎖`/`Unblock`；擴充 `followActionPattern` 涵蓋繁簡私密帳號已要求文案。 |
| **R5** | **Medium** | **抓粉絲中止延遲與換頁殘留**：`grabFollowers()` 使用原始 `setTimeout` 等待 1.1～1.75 秒，按 `Esc`、停用或換頁需等完整輪迴才能停下。 | 改用可即時喚醒的 `grabSleep()` 與 `abortGrabWait()`，且迴圈條件檢查 `state.enabled && currentHandle() === target`，按 `Esc`、停用或 SPA 換頁即刻中止。 |
| **R6** | **Medium** | **單筆結算連環多次寫入 storage**：`recordDone()` 後緊接修改 `consecutiveFailures` 與 `addLog()`，單次結算最多觸發 3～4 次 `chrome.storage.local.set`。 | 將 `incrementFailure`、`logText`、`logLevel` 整合進 `recordDone()` 與 `setAuto()` 單次原子 `saveState()` 寫入，大幅減少跨分頁事件噪音。 |
| **R7** | **Low** | **README 殘留油猴連結與 `STORE_LISTING.md` 版本過舊**。 | 依規範統一 `README.md` 僅提供 30 秒 ZIP 下載載入流程、補齊 `v2.3.0` 中英文說明與 `STORE_LISTING.md` 版本同步，並補上 `popup.js` 與 Meta A/B 匹配的單元測試（27/27 全數通過）。 |

---

### 第一輪審查紀錄（`v2.2.3`，基準：`v2.2.2` / `a15c3d9`）

本次全面審查針對核心邏輯、XSS／CSV 防護與執行編排層進行檢視：
- **優點**：核心解析、正規化、XSS 跳脫、CSV 公式注入防護與狀態機邏輯架構清晰且有單元測試覆蓋。
- **風險集中點**：尚未測試的**執行編排層（Orchestration）**、**跨分頁同步**與 **CI 產物驗證**，共發現 **3 項 High** 與 **6 項 Medium** 問題。
- **修正進度**：9 項問題已於 commit `914e91d` 全數修正，並補齊單元測試與 CI 同步檢查，打包發佈為 **`v2.2.3`**。

#### High 嚴重度修正（3 項）

| # | 問題描述 | 原本風險 | 修正內容 |
|---|---|---|---|
| **H1** | **重試會重送檢舉** | 檢舉成功後若封鎖驗證失敗，重試迴圈會從頭再跑一次檢舉精靈（預設 `autoRetries=1`，預設設定下即會觸發）。 | 在 `run()` 追蹤 `alreadyReported` 並傳入 `executeSingleAttempt()` 的 `onReported` 回呼；檢舉精靈完成後即標記，後續重試僅執行 `doBlock()`，絕不重複送出檢舉。 |
| **H2** | **多分頁同時跑自動模式** | `auto` 透過 `storage` 跨分頁共用，但 `busy` 僅存在各自記憶體，導致多個分頁同時執行甚至重複操作同一個帳號。 | 於核心層新增跨分頁互斥鎖 `autoLock`（`tryAcquireTabLock` / `isTabLockHeldByOther`，TTL 90 秒、每 15 秒續約，並於 `finally`、`pagehide`、`beforeunload` 釋放）；`run()` 與自動輪詢皆檢查鎖定狀態。 |
| **H3** | **失敗不計冷卻與每小時上限** | 自動模式失敗時呼叫 `recordDone()` 未開啟冷卻與計數，1.5 秒後立即跳下一個帳號；遇 Threads 改版或介面語言不支援時會連續快速重擊。 | 自動模式與手動模式失敗皆更新 `lastAction`、`nextCooldownMs` 與 `actionTimestamps`（`{ updateCooldown: true, countAction: true }`），確保失敗後同樣受隨機冷卻與每小時上限保護。 |

#### Medium 嚴重度修正（6 項）

| # | 問題描述 | 原本風險 | 修正內容 |
|---|---|---|---|
| **M1** | **停用／`Esc` 不會中止進行中的點擊** | 停用擴充或按 `Esc` 只改狀態旗標，正在進行的 `sleep`、`waitFor` 與 `smartClick` 仍會繼續執行完畢。 | 新增 `activeRunController`、`abortActiveRun()` 與 `checkAborted()`，將 `sleep` 改為可即時中斷的 Promise，並於 `smartClick()` 與 `waitFor()` 每輪檢查中止狀態；停用、按 `Esc`、停止自動模式或 SPA 換頁皆立即中斷。 |
| **M2** | **單鍵 `r`/`b` 不經確認直接執行** | 瀏覽頁面時誤按單鍵 `r` 或 `b` 就會立刻送出檢舉或封鎖。 | 改為 **2.5 秒內連按兩次確認**機制（首次按下顯示提醒，再按一次才執行；按 `Esc` 或換頁自動解除）。 |
| **M3** | **匯入只含白名單的備份會清空佇列和紀錄** | `parseBackupJson()` 直接以 `migrateState(payload)` 覆蓋整個狀態，未提供 `queue`/`done` 的局部備份會把既有佇列（例如 2 筆 → 0 筆）與紀錄全部清空。 | 改寫 `parseBackupJson()`，僅覆寫備份 JSON 中實際有提供的欄位，未提供的 `queue`、`done` 與既有設定完整保留，同時一律關閉 `auto` 與清除 `autoLock`。 |
| **M4** | **`onChanged` 套用自身較舊的寫入回音** | `chrome.storage.onChanged` 條件包含 `remote.auto === false` 且未區分寫入來源，導致本分頁較舊的非同步寫入回音蓋掉較新的本地狀態。 | 每次寫入皆標記 `lastWriterTabId` 與單調遞增 `updatedAt`，由核心純函式 `shouldApplyRemoteState()` 過濾本分頁回音，且僅套用 `updatedAt` 嚴格較新的遠端變更。 |
| **M5** | **storage 寫入失敗完全靜默** | `chrome.storage.local.set` 未檢查 `chrome.runtime.lastError`，且 `catch {}` 吞掉所有錯誤。 | 在 `writeStoredState()` 補上 `chrome.runtime.lastError` 回呼檢查與 `GM_setValue`/`localStorage` 例外捕捉，統一由 `onStorageWriteError()` 記錄 `console.warn` 並顯示節流錯誤提示。 |
| **M6** | **CI 先跑 build 抓不到產物不同步** | CI 直接執行 `npm run check`（內含 `build:ext`）會先覆寫 `extension/content.js`，導致忘記提交同步產物的 PR 也能通過 CI。 | `scripts/build-extension.js` 新增 `--check` 唯讀檢查模式、`package.json` 新增 `npm run check:sync`，並在 `.github/workflows/test.yml` 先跑 `npm run check:sync` 再執行建置與測試。 |

---

<a id="english"></a>
## English

### Round 5 Polish (`v2.4.2`, Audited Baseline: `v2.4.1` / `304c796`)

Resolved both remaining **Medium** items (M1 & M2):

| # | Severity | Issue | `v2.4.2` Fix Applied |
|---|---|---|---|
| **M1** | **Medium** | Capitalized or common-word handles with Chinese notes (`Spammer 洗版`, `test 洗版`) were silently dropped with no skipped-line feedback on import. | Narrowed heading rejection to colon-delimited labels (`Note: ...`, `List：...`) while accepting space-separated bare handles with non-ASCII notes (`Spammer 洗版`, `test 洗版`); added `parseListWithStats()` and surfaced explicit skipped-line counts during import. |
| **M2** | **Medium** | While waiting for the profile menu to appear, `openProfileMenu()` fell back to whole-document `findByTexts()` leaf scans (`span,div`) across 1,000+ posts. | Disabled whole-document leaf fallbacks by default in `findByTexts()` and added `findMenuActionItem()` scoped strictly to active `menu`/`dialog`, `[role="menuitem"]`, and independent `body` portal overlays outside `main` (< 0.2ms per probe). |

---

### Round 4 Edge-Case & Concurrency Hardening (`v2.4.1`, Audited Baseline: `v2.4.0` / `174eb0e`)

Resolved **2 High** and **5 Medium** edge-case & regression findings (N1–N6 + R3):

| # | Severity | Issue | `v2.4.1` Fix Applied |
|---|---|---|---|
| **N1** | **High** | `scanProfileHeader(450)` and `collectProfileMenuCandidates()` counted SVG `path`/`g` nodes toward a 450-node cap, risking missed Follow buttons on deep React headers. | Replaced with a two-stage scan: Stage 1 inspects the first 80 `button,[role="button"],[role="link"]` nodes directly; Stage 2 runs an SVG-skipping `TreeWalker` (`FILTER_REJECT` on `<svg>`, up to 2,500 non-SVG nodes with viewport-height early stop) only when needed. |
| **N2** | **High** | Tampermonkey lacked cross-tab listeners on the 32 `done` buckets and overwrote entire buckets from stale memory. | Registered `GM_addValueChangeListener` across all 32 buckets and merged fresh `GM_getValue` state via `mergeDoneBucket()` before writing. |
| **N3** | **Medium** | `spammer 洗版` (lowercase handle + CJK note) was dropped; `user1, user2, user3` parsed only the first handle. | Restored lowercase handle + non-ASCII note parsing while keeping heading/sentence guards; added `parseBareMultiHandleLine()` for comma/semicolon-separated handles while filtering CSV headers and English phrases (`hello, world`). |
| **N4** | **Medium** | Concurrent Chrome tabs updating the same bucket could clobber each other. | Added serialized `persistIncrementalDoneBuckets()` performing Read-Modify-Write with `mergeDoneBucket()` on target buckets before writing. |
| **N5** | **Medium** | `waitFor()`'s `MutationObserver` lacked time throttling, rescanning on every DOM mutation. | Added 80ms leading+trailing throttling integrated with `pendingTimers` and `cleanup()`. |
| **N6** | **Medium** | Legacy migration deleted old keys before confirming new sharded writes succeeded. | Updated `writeStorageEntries(entries, onComplete)` so `removeLegacyStorageKeys()` runs only after `onComplete(true)` confirms zero errors. |
| **R3** | **Medium** | Manually visiting an out-of-queue suspended/not-found profile still auto-recorded and redirected away. | Moved `not_found` auto-skip strictly behind `state.auto && isHandleInQueue(h)`. |

---

### Round 3 Performance, Memory & Safety Audit (`v2.4.0`, Audited Baseline: `v2.3.0` / `647c9ad`)

Verified and fixed **4 high-impact production issues** under heavy workloads (1,000-post profiles, 10,000-item queues, long background sessions, and freeform list imports):

| # | Area | Confirmed Root Cause | `v2.4.0` Fix Applied |
|---|---|---|---|
| **P1** | **English sentences misparsed as handles** | `parseList()` bare-handle fallback matched any leading word + whitespace/colon (`This is spam` → `@this`, `Accounts to block:` → `@accounts`, CSV headers → `@handle`), risking false blocks in Auto Mode. | Added `isLikelyBareHandle()` rejecting trailing-colon headings, pure-alpha words followed by prose/CSV fields, domains/filenames, versions, and dates while preserving explicit `@handle`/URLs, structured bare handles (`bot_999 note`), and single-token lines. |
| **P2** | **550ms full-page scan jank on 1,000-post profiles** | `detectPageState()` triggered multiple full-`main` `querySelectorAll('span,div')` traversals and concatenated `main.textContent`; `collectProfileMenuCandidates()` scanned thousands of post buttons. | Added O(1) capped `scanProfileHeader(450)` (`TreeWalker`), bounded `getMainTopText(1800)`, disabled full-`main` leaf scans, reused `knownPageState` in `render()`, and added an idle short-circuit in `autoTick()`. |
| **P3** | **Background execution hardening** | `v2.3.0` added SW ticks and `autoDiscardable: false`, but `waitFor()` still polled and brief navigation disconnects reset `autoDiscardable` to `true`. | Upgraded `waitFor()` to **`MutationObserver` instant element detection + `TRB_TICK` timeout**, added a lightweight page `MutationObserver` for `loading → ready` wakeups, and added an 8s cross-navigation `autoDiscardable: false` grace window in `extension/background.js`. |
| **P4** | **10k-queue memory spikes (60–100MB/account)** | Monolithic `trb_pro_state_v2` caused full 10k-item `migrateState()` rebuilds and full serialization on every lock/heartbeat/`recordDone()`; `getDoneEntry()` allocated temporary objects per lookup. | Migrated to **v3 sharded storage**: `trb_pro_meta_v3` (< 3KB with `statsCache`), cold `trb_pro_queue_v3` (0 writes in Auto Mode), and **32 hashed `trb_pro_done_b00..31` buckets** with automatic legacy cleanup; zero-allocation `parseDoneEntryValue()`, O(1) `queueHandleSet`, zero-copy `pickNextHandle()`, and single-pass top-150 `renderQueueList()`. |

---

### Round 2 Deep Audit & Background-Tab Execution Upgrade (`v2.3.0`, Audited Baseline: `v2.2.3` / `db411f3`)

A follow-up audit of `v2.2.3` uncovered **1 Critical regression** and **6 reliability improvements**, shipped alongside **uninterrupted background-tab execution** with zero additional Manifest permissions (`storage` only).

#### 1. Uninterrupted Background-Tab Execution Architecture
- **Problem**: Chromium throttles `setTimeout`/`setInterval` in hidden tabs to once per minute after 5 minutes, and Chrome Memory Saver may discard idle background tabs, stalling Auto Mode when the user switches away.
- **Solution**:
  1. **MV3 Service Worker Tick Hub (`extension/background.js`)**: Maintains a `trb-bg-keepalive` Port only while work is active (`state.auto || busy || grabbingFans`), pumping `TRB_TICK` every `400ms` with zero extra permissions and stopping completely when idle.
  2. **Tab Discard Protection**: Calls `chrome.tabs.update(tabId, { autoDiscardable: false })` while active and restores `true` on disconnect so Chrome Memory Saver won't unload the active Threads tab.
  3. **Tick-Driven Timers & Zero-Delay Port Reconnect**: `sleep()`, `grabSleep()`, `pendingJump`, and `autoLock` renewal are all flushed on `TRB_TICK`. Content scripts send an inbound `TRB_KEEPALIVE_PING` every 15s to reset the MV3 Service Worker 30s idle timer, and reconnect via microtask (`0ms`) on Chrome's 5-minute port recycle (never delayed by 60s background `setTimeout` throttling).
  4. **Background Load Patience**: Extends profile load wait to 18s when `document.hidden === true` (10s in foreground) and triggers an immediate `autoTick()` + render on `visibilitychange`.

#### 2. Audit Findings & Fixes (7)

| # | Severity | Issue | Fix Applied |
|---|---|---|---|
| **R1** | **Critical** | **Popup Master Switch & Emergency Stop ignored by active tab (`v2.2.3` regression)**: `shouldApplyRemoteState()` filtered self-echoes by `lastWriterTabId`, but `extension/popup.js` spread `...cur` keeping the active tab's `lastWriterTabId`, causing the running tab to discard Popup writes. | Added `buildPopupStatePatch()` in `extension/popup.js` stamping `lastWriterTabId: 'popup'`, strictly monotonic `updatedAt`, and `autoLock: null` on disable/stop; added `chrome.runtime.lastError` handling plus failure count and live locked `@handle` display. |
| **R2** | **High** | **Cross-tab lock acquisition race**: Two tabs reading stale in-memory `state.autoLock` could enter `run()` simultaneously. | Read fresh `chrome.storage.local` (`readFreshStoredState()`) before locking and perform an optimistic 70–140ms post-write CAS verification, yielding cleanly if another tab won. |
| **R3** | **High** | **Unhandled rejection on aborted failure jump**: `await sleep(1500)` inside `run()`'s `catch` block rejected unhandled if the user aborted during the delay. | Wrapped the 1.5s post-failure jump delay in its own `try/catch` and verified the run was not aborted before calling `next()`. |
| **R4** | **Medium** | **Meta A/B handle-suffixed menus & private accounts**: Some locales/experiments show `Block @handle` / `封鎖 @handle` / `Report @handle`, and private accounts show `已要求` / `已提出要求` / `已送出要求`. | Added `matchBlockActionText()` and `matchReportActionText()` supporting exact and `@handle`-suffixed labels while excluding `Unblock`/`解除封鎖`; expanded `followActionPattern` for private-account requested states. |
| **R5** | **Medium** | **Delayed follower-grab abort**: `grabFollowers()` waited on raw `setTimeout`, delaying stop on `Esc`, disable, or navigation. | Switched to immediately cancellable `grabSleep()` + `abortGrabWait()` and checked `state.enabled && currentHandle() === target` each loop iteration. |
| **R6** | **Medium** | **Redundant back-to-back storage writes**: Completing or failing a handle triggered 3–4 separate `saveState()` writes. | Batched `incrementFailure`, `logText`, and `logLevel` into atomic `recordDone()` and `setAuto()` writes. |
| **R7** | **Low** | **Doc drift & regression coverage**: Cleaned `README.md` to strictly feature the 30-second ZIP setup, synced `STORE_LISTING.md` to `v2.3.0`, and added direct unit tests for `popup.js` and A/B matchers (27/27 passing). |

---

### Round 1 Audit Log (`v2.2.3`, Audited Baseline: `v2.2.2` / `a15c3d9`)

A comprehensive code review evaluated the core logic, XSS/CSV sanitization, and execution orchestration layer:
- **Strengths**: Core parsing, normalization, XSS escaping, CSV formula-injection defense, and report-wizard state machine logic are solid and well-tested.
- **Risk Concentration**: Untested **execution orchestration**, **cross-tab storage synchronization**, and **CI artifact verification** exposed **3 High** and **6 Medium** issues.
- **Resolution**: All 9 issues were fixed in commit `914e91d`, backed by new unit tests and CI sync verification, and released as **`v2.2.3`**.

#### High Severity Fixes (3)

| # | Issue | Previous Risk | Fix Applied |
|---|---|---|---|
| **H1** | **Retries re-submitted reports** | If reporting succeeded but block verification failed, the retry loop re-ran the report wizard from scratch (triggered under default `autoRetries=1`). | Track `alreadyReported` across retries in `run()` and pass `onReported` into `executeSingleAttempt()`. Once reporting succeeds, subsequent retries only re-run `doBlock()`. |
| **H2** | **Multi-tab concurrent Auto Mode** | `auto` was shared across tabs via storage while `busy` was tab-local, allowing multiple tabs to act simultaneously or target the same handle. | Added a cross-tab mutex `autoLock` (`tryAcquireTabLock` / `isTabLockHeldByOther`, 90s TTL, 15s heartbeat, released in `finally`, `pagehide`, and `beforeunload`). Checked in both `run()` and the auto-polling loop. |
| **H3** | **Failures skipped cooldown & hourly cap** | Auto-mode failures called `recordDone()` without updating cooldown or hourly timestamps, advancing after 1.5s and risking rapid-fire retries on Threads UI changes or unsupported locales. | Both auto-mode and manual failures now update `lastAction`, `nextCooldownMs`, and `actionTimestamps` (`{ updateCooldown: true, countAction: true }`). |

#### Medium Severity Fixes (6)

| # | Issue | Previous Risk | Fix Applied |
|---|---|---|---|
| **M1** | **Disable / `Esc` did not abort in-flight clicks** | Disabling or pressing `Esc` flipped flags without interrupting active `sleep`, `waitFor`, or `smartClick` steps. | Added `activeRunController`, `abortActiveRun()`, and `checkAborted()`; made `sleep()` abort-aware and guarded `smartClick()` and `waitFor()`. Disable, `Esc`, stopping Auto Mode, and SPA navigation now abort immediately. |
| **M2** | **Single-key `r`/`b` triggered immediate report/block** | Accidental single keypresses on `r` or `b` immediately executed irreversible actions. | Added a **2.5-second double-press confirmation** guard for `r` and `b` (first press arms with a warning toast; `Esc` or route change disarms). |
| **M3** | **Whitelist-only backup import wiped queue & records** | `parseBackupJson()` spread `migrateState(payload)` over current state, resetting omitted `queue` (e.g. `2 → 0`) and `done` to empty defaults. | Updated `parseBackupJson()` to overwrite only keys explicitly present in the backup payload while preserving existing `queue`, `done`, and omitted settings (and always resetting `auto: false, autoLock: null`). |
| **M4** | **`onChanged` re-applied stale self-write echoes** | `chrome.storage.onChanged` checked `remote.auto === false` without tracking the writer tab, allowing stale asynchronous write echoes to overwrite newer local state. | Stamped every write with `lastWriterTabId` and strictly monotonic `updatedAt`; added `shouldApplyRemoteState()` to ignore self-echoes and accept only strictly newer remote timestamps. |
| **M5** | **Silent storage write failures** | `chrome.storage.local.set` ignored `chrome.runtime.lastError` and `catch {}` swallowed exceptions silently. | Added `chrome.runtime.lastError` callback checking and exception handling across `GM_setValue`, `chrome.storage.local.set`, and `localStorage.setItem` via `onStorageWriteError()` (`console.warn` + throttled UI error toast). |
| **M6** | **CI ran build first and missed out-of-sync artifacts** | Running `npm run check` (which runs `build:ext`) overwrote `extension/content.js` before linting/testing, hiding stale committed artifacts. | Added `--check` mode to `scripts/build-extension.js`, `npm run check:sync` in `package.json`, and a pre-build `npm run check:sync` step in `.github/workflows/test.yml`. |
