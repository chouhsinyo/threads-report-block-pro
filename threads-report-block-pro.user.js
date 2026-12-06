// ==UserScript==
// @name         Threads 檢舉＋封鎖小幫手 Pro
// @namespace    chouhsinyo/threads-report-block-pro
// @version      1.0.0
// @description  在 Threads 個人主頁一鍵走完「檢舉＋封鎖」選單；支援名單佇列、白名單保護、失敗重試、風控熔斷、隨機抖動與多語系介面。
// @downloadURL  https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js
// @updateURL    https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js
// @match        https://www.threads.com/*
// @match        https://www.threads.net/*
// @match        https://threads.com/*
// @match        https://threads.net/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.0.0';
  const STORAGE_KEY = 'state_v2';
  const LEGACY_STORAGE_KEY = 'state';
  const MIN_COOLDOWN_SEC = 5;
  const DEFAULT_COOLDOWN_MIN_SEC = 8;
  const DEFAULT_COOLDOWN_MAX_SEC = 14;
  const DEFAULT_MAX_FAILURES = 3;
  const DEFAULT_MAX_GRAB_FOLLOWERS = 200;

  // =========================================================================
  // 1. 多語系檢舉理由與介面文案字典（繁中 / 簡中 / 英文）
  // =========================================================================
  const REASONS = [
    {
      id: 'age',
      label: '可能未滿最低年齡限制',
      directOnFirstPage: true,
      fuzzyPattern: /年齡|年龄|minimum age|under.*age|younger than/i,
      matchers: [
        '可能未滿最低年齡限制',
        '可能未满最低年龄限制',
        'It may be under the minimum age',
        'May be under the minimum age',
      ],
      infoHeaders: [
        '關於檢舉未滿最低年齡限制的用戶',
        '关于举报未满最低年龄限制的用户',
        'About reporting accounts that may be under the minimum age',
      ],
    },
    {
      id: 'bot',
      label: '這是機器人程式或假帳號',
      directOnFirstPage: false,
      matchers: [
        '這是機器人程式或假帳號',
        '这是机器人程序或虚假账户',
        '这是机器人或虚假账号',
        "It's a bot or fake account",
        'Bot or fake account',
        'Fake account',
      ],
    },
    {
      id: 'spam',
      label: '這是垃圾訊息',
      directOnFirstPage: false,
      matchers: [
        '這是垃圾訊息',
        '这是垃圾信息',
        '这是垃圾内容',
        "It's spam",
        'Spam',
      ],
    },
    {
      id: 'hate',
      label: '仇恨言論或象徵符號',
      directOnFirstPage: false,
      matchers: [
        '仇恨言論或象徵符號',
        '仇恨言论或象征符号',
        '仇恨言论或标志',
        'Hate speech or symbols',
      ],
    },
    {
      id: 'bullying',
      label: '霸凌或騷擾',
      directOnFirstPage: false,
      matchers: [
        '霸凌或騷擾',
        '霸凌或骚扰',
        'Bullying or harassment',
      ],
    },
    {
      id: 'scam',
      label: '詐騙或詐欺',
      directOnFirstPage: false,
      matchers: [
        '詐騙或詐欺',
        '诈骗或欺诈',
        'Scam or fraud',
      ],
    },
  ];

  const UI_TEXT = {
    followersPattern: /位粉絲|位追蹤者|位粉丝|位关注者|\bfollowers?\b/i,
    moreAriaPattern: /更多|更多選項|更多选项|more/i,
    report: ['檢舉', '举报', 'Report'],
    block: ['封鎖', '拉黑', '屏蔽', 'Block'],
    unblock: ['解除封鎖', '取消拉黑', '取消屏蔽', 'Unblock'],
    reportProfile: [
      '檢舉個人檔案',
      '舉報個人檔案',
      '举报个人主页',
      '举报个人资料',
      'Report profile',
      'Report account',
    ],
    shouldntBeOnThreads: [
      '該帳號發佈的內容不應該顯示在 Threads 上。',
      '該帳號發佈的內容不應該顯示在 Threads 上',
      '該帳號發布的內容不應該顯示在 Threads 上。',
      '該帳號發布的內容不應該顯示在 Threads 上',
      '该账户发布的内容不应该显示在 Threads 上。',
      '该账户发布的内容不应该显示在 Threads 上',
      '该账号发布的内容不应该显示在 Threads 上。',
      '该账号发布的内容不应该显示在 Threads 上',
      "It's posting content that shouldn't be on Threads.",
      "It's posting content that shouldn't be on Threads",
    ],
    submitReport: ['提交檢舉', '提交举报', 'Submit report'],
    reportSuccess: [
      '謝謝你的意見回饋',
      '謝謝你檢舉這個個人檔案',
      '感謝你的意見回饋',
      '感谢你的反馈',
      '感谢你举报此个人主页',
      '感谢你举报该个人资料',
      'Thanks for letting us know',
      'Thanks for reporting this profile',
      'Thank you for reporting this profile',
    ],
    done: ['完成', '關閉', '关闭', 'Done', 'Close'],
    notFound: [
      '頁面真的走丟了',
      '頁面無法顯示',
      '找不到此頁面',
      '该页面不可用',
      '页面走丢了',
      "Sorry, this page isn't available",
      "This page isn't available",
      'Page not found',
    ],
    rateLimit: [
      '請稍後再試',
      '暫時限制',
      '操作過於頻繁',
      '尝试次数过多',
      '请稍后再试',
      '操作过于频繁',
      'Try again later',
      'temporarily restricted',
      'limit how often',
    ],
  };

  // =========================================================================
  // 2. 純邏輯工具函式（零 DOM 依賴，完整單元測試覆蓋）
  // =========================================================================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeHandle(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim().replace(/^@+/, '').replace(/\.+$/, '').toLowerCase();
    if (!s || s.length > 30) return '';
    if (!/^[a-z0-9._]+$/.test(s)) return '';
    if (/^\.|\.\./.test(s)) return '';
    return s;
  }

  function resolveReason(value) {
    if (!value) return REASONS[0];
    const found = REASONS.find(
      (r) => r.id === value || r.label === value || r.matchers.includes(value)
    );
    return found || REASONS[0];
  }

  function matchTextAgainst(text, candidates) {
    const clean = String(text ?? '').trim();
    if (!clean) return false;
    const lower = clean.toLowerCase();
    for (const c of candidates) {
      if (c instanceof RegExp) {
        if (c.test(clean)) return true;
      } else if (lower === String(c).trim().toLowerCase()) {
        return true;
      }
    }
    return false;
  }

  function extractNoteAfterMatch(line, endIdx, isUrlMatch) {
    let tail = line.slice(endIdx);
    if (isUrlMatch) {
      // 只移除緊接在 handle 後面的 URL 路徑 / query / hash，不誤吃全形標點後的中文備註
      tail = tail.replace(/^(?:\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*|\?[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*|#[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*)/, '');
    }
    return tail.replace(/^[\s:：\-—|,，]+/, '').trim();
  }

  // 解析貼上的名單：支援完整網址、@handle、一行多個、純帳號名（嚴格排除雜訊與 Email）
  function parseList(text) {
    if (typeof text !== 'string' || !text.trim()) return [];
    const seen = new Set();
    const out = [];

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const matches = [];
      // 1) 擷取 @handle（確保前面不是英數/點/底線/連字號，排除 email 如 foo@bar.com）
      const atRe = /@([A-Za-z0-9._]{1,30})/g;
      let m;
      while ((m = atRe.exec(line)) !== null) {
        const prev = m.index > 0 ? line[m.index - 1] : '';
        if (prev && /[A-Za-z0-9._+-]/.test(prev)) continue;
        const isUrl = /threads\.(?:com|net)\/$/i.test(line.slice(0, m.index));
        matches.push({ raw: m[1], end: m.index + m[0].length, isUrl });
      }

      // 2) 若整行沒有 @、不含 :// 也不是 mailto:，才嘗試當「純帳號名（可接空白與備註）」解析
      if (!matches.length && !line.includes('://') && !line.includes('@') && !/^mailto:/i.test(line)) {
        // 排除純數字編號（如 "1. 標題"）、日期（"2026/11/01"）或純標點（"---"）
        const bare = line.match(/^([A-Za-z0-9_][A-Za-z0-9._]{1,29})(?:(?:\s+|[:：\-—|,，])(.*))?$/);
        if (bare) {
          const candidate = bare[1];
          const isNumericListPrefix = /^\d+\.$/.test(candidate);
          const isPureNumberWithDateSlash = /^\d+$/.test(candidate) && /^\s*\//.test(line.slice(candidate.length));
          if (!isNumericListPrefix && !isPureNumberWithDateSlash) {
            matches.push({ raw: candidate, end: candidate.length, isUrl: false });
          }
        }
      }

      for (const item of matches) {
        const handle = normalizeHandle(item.raw);
        if (!handle || seen.has(handle)) continue;
        seen.add(handle);
        const note = matches.length === 1 ? extractNoteAfterMatch(line, item.end, item.isUrl) : '';
        out.push({ handle, note });
      }
    }

    return out;
  }

  function parseWhitelist(text) {
    if (typeof text !== 'string' || !text.trim()) return [];
    const normalized = text.replace(/[,，;；]+/g, '\n');
    const seen = new Set();
    const out = [];
    for (const item of parseList(normalized)) {
      if (!seen.has(item.handle)) {
        seen.add(item.handle);
        out.push(item.handle);
      }
    }
    return out;
  }

  function isWhitelisted(handle, whitelist) {
    const h = normalizeHandle(handle);
    if (!h || !Array.isArray(whitelist)) return false;
    return whitelist.includes(h);
  }

  function defaultState() {
    return {
      version: 2,
      queue: [],
      done: {},
      whitelist: [],
      reason: REASONS[0].id,
      stepMode: true,
      auto: false,
      autoBlockOnly: false,
      cooldownMinSec: DEFAULT_COOLDOWN_MIN_SEC,
      cooldownMaxSec: DEFAULT_COOLDOWN_MAX_SEC,
      maxConsecutiveFailures: DEFAULT_MAX_FAILURES,
      maxGrabFollowers: DEFAULT_MAX_GRAB_FOLLOWERS,
      minimized: false,
      panelPos: null,
      lastAction: 0,
      nextCooldownMs: DEFAULT_COOLDOWN_MIN_SEC * 1000,
      consecutiveFailures: 0,
    };
  }

  function getDoneEntry(doneMap, handle) {
    if (!doneMap || !handle) return null;
    const h = normalizeHandle(handle);
    const raw = doneMap[h] ?? doneMap[handle];
    if (!raw) return null;
    if (typeof raw === 'string') {
      let status = 'done';
      if (raw.startsWith('自動失敗') || raw.startsWith('失敗')) status = 'failed';
      else if (raw.includes('已略過')) status = 'skipped';
      else if (raw.includes('帳號不存在')) status = 'not_found';
      else if (raw.includes('已經封鎖過')) status = 'blocked';
      return { status, text: raw, at: 0 };
    }
    if (typeof raw === 'object' && raw.text) {
      return { status: raw.status || 'done', text: String(raw.text), at: Number(raw.at) || 0 };
    }
    return null;
  }

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function migrateState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;

    const queueSeen = new Set();
    const queue = [];
    if (Array.isArray(raw.queue)) {
      for (const q of raw.queue) {
        if (!q || typeof q.handle !== 'string') continue;
        const handle = normalizeHandle(q.handle);
        if (!handle || queueSeen.has(handle)) continue;
        queueSeen.add(handle);
        queue.push({
          handle,
          note: typeof q.note === 'string' ? q.note : '',
          addedAt: Number(q.addedAt) || 0,
        });
      }
    }

    const done = {};
    if (raw.done && typeof raw.done === 'object') {
      for (const [k, v] of Object.entries(raw.done)) {
        const handle = normalizeHandle(k);
        if (!handle) continue;
        const entry = getDoneEntry({ [handle]: v }, handle);
        if (entry) {
          const prev = done[handle];
          if (!prev || entry.at >= prev.at) done[handle] = entry;
        }
      }
    }

    const whitelist = Array.isArray(raw.whitelist)
      ? [...new Set(raw.whitelist.map(normalizeHandle).filter(Boolean))]
      : [];

    const cooldownMinSec = clampNumber(raw.cooldownMinSec, MIN_COOLDOWN_SEC, 300, base.cooldownMinSec);
    const cooldownMaxSec = clampNumber(raw.cooldownMaxSec, cooldownMinSec, 600, Math.max(cooldownMinSec, base.cooldownMaxSec));

    return {
      ...base,
      version: 2,
      queue,
      done,
      whitelist,
      reason: resolveReason(raw.reason).id,
      stepMode: typeof raw.stepMode === 'boolean' ? raw.stepMode : base.stepMode,
      auto: typeof raw.auto === 'boolean' ? raw.auto : base.auto,
      autoBlockOnly: typeof raw.autoBlockOnly === 'boolean' ? raw.autoBlockOnly : base.autoBlockOnly,
      cooldownMinSec,
      cooldownMaxSec,
      maxConsecutiveFailures: clampNumber(raw.maxConsecutiveFailures, 1, 20, base.maxConsecutiveFailures),
      maxGrabFollowers: clampNumber(raw.maxGrabFollowers, 0, 10000, base.maxGrabFollowers),
      minimized: Boolean(raw.minimized),
      panelPos: raw.panelPos && typeof raw.panelPos === 'object' ? raw.panelPos : null,
      lastAction: Number(raw.lastAction) || 0,
      nextCooldownMs: clampNumber(raw.nextCooldownMs, MIN_COOLDOWN_SEC * 1000, 600000, cooldownMinSec * 1000),
      consecutiveFailures: clampNumber(raw.consecutiveFailures, 0, 100, 0),
    };
  }

  // 多分頁安全合併：保留最新設定，並聯集佇列與較新的處理紀錄
  function mergeState(localState, remoteState) {
    const local = migrateState(localState);
    const remote = migrateState(remoteState);

    const queueMap = new Map();
    for (const q of remote.queue) queueMap.set(q.handle, q);
    for (const q of local.queue) {
      if (!queueMap.has(q.handle)) queueMap.set(q.handle, q);
      else if (q.note && !queueMap.get(q.handle).note) queueMap.set(q.handle, q);
    }

    const done = { ...remote.done };
    for (const [h, entry] of Object.entries(local.done)) {
      if (!done[h] || (entry.at || 0) >= (done[h].at || 0)) {
        done[h] = entry;
      }
    }

    const whitelist = [...new Set([...remote.whitelist, ...local.whitelist])];

    return {
      ...remote,
      ...local,
      queue: [...queueMap.values()],
      done,
      whitelist,
      lastAction: Math.max(local.lastAction || 0, remote.lastAction || 0),
    };
  }

  function enqueueItems(queue, whitelist, incoming, now = Date.now()) {
    const existing = new Set(queue.map((q) => normalizeHandle(q.handle)));
    const wl = new Set((whitelist || []).map(normalizeHandle));
    const nextQueue = [...queue];
    let added = 0;
    let skippedDup = 0;
    let skippedWhitelist = 0;

    for (const item of incoming) {
      const handle = normalizeHandle(item.handle);
      if (!handle) continue;
      if (wl.has(handle)) {
        skippedWhitelist += 1;
        continue;
      }
      if (existing.has(handle)) {
        skippedDup += 1;
        continue;
      }
      existing.add(handle);
      nextQueue.push({ handle, note: item.note || '', addedAt: now });
      added += 1;
    }

    return { queue: nextQueue, added, skippedDup, skippedWhitelist };
  }

  function pickNextHandle(queue, done, whitelist, current) {
    const cur = normalizeHandle(current || '');
    const wl = new Set((whitelist || []).map(normalizeHandle));
    const isTodo = (q) => !wl.has(q.handle) && !getDoneEntry(done, q.handle);

    const remaining = queue.filter(isTodo);
    if (!remaining.length) {
      return { handle: null, remainingCount: 0, isCurrentOnly: false };
    }

    const idx = cur ? queue.findIndex((q) => q.handle === cur) : -1;
    const ordered = idx >= 0
      ? [...queue.slice(idx + 1), ...queue.slice(0, idx + 1)]
      : queue;

    const nextOther = ordered.find((q) => isTodo(q) && q.handle !== cur);
    if (nextOther) {
      return { handle: nextOther.handle, remainingCount: remaining.length, isCurrentOnly: false };
    }

    // 佇列裡只剩下目前這個帳號還沒處理
    return { handle: null, remainingCount: remaining.length, isCurrentOnly: remaining.length === 1 && remaining[0].handle === cur };
  }

  function retryFailed(done) {
    const nextDone = {};
    let retried = 0;
    for (const [h, raw] of Object.entries(done || {})) {
      const entry = getDoneEntry({ [h]: raw }, h);
      if (entry && entry.status === 'failed') {
        retried += 1;
      } else if (entry) {
        nextDone[h] = entry;
      }
    }
    return { done: nextDone, retried };
  }

  function removeFromQueue(queue, handle) {
    const h = normalizeHandle(handle);
    return queue.filter((q) => q.handle !== h);
  }

  function resetHandleDone(done, handle) {
    const h = normalizeHandle(handle);
    const nextDone = { ...done };
    delete nextDone[h];
    return nextDone;
  }

  function computeStats(queue, done, whitelist) {
    const wl = new Set((whitelist || []).map(normalizeHandle));
    let pending = 0;
    let completed = 0;
    let failed = 0;
    let skipped = 0;
    let notFound = 0;
    let blocked = 0;
    let whitelistedInQueue = 0;

    for (const q of queue) {
      if (wl.has(q.handle)) {
        whitelistedInQueue += 1;
        continue;
      }
      const entry = getDoneEntry(done, q.handle);
      if (!entry) {
        pending += 1;
      } else if (entry.status === 'failed') {
        failed += 1;
      } else if (entry.status === 'skipped') {
        skipped += 1;
      } else if (entry.status === 'not_found') {
        notFound += 1;
      } else if (entry.status === 'blocked') {
        blocked += 1;
      } else {
        completed += 1;
      }
    }

    const totalDoneAll = Object.keys(done || {}).length;
    const processedInQueue = queue.length - pending - whitelistedInQueue;
    const effectiveTotal = Math.max(0, queue.length - whitelistedInQueue);

    return {
      totalQueue: queue.length,
      effectiveTotal,
      pending,
      processedInQueue,
      completed,
      blocked,
      skipped,
      notFound,
      failed,
      whitelistedInQueue,
      totalDoneAll,
    };
  }

  function randomBetween(min, max, rng = Math.random) {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    return Math.round(lo + rng() * (hi - lo));
  }

  function computeNextCooldownMs(minSec, maxSec, rng = Math.random) {
    const lo = Math.max(MIN_COOLDOWN_SEC, Number(minSec) || DEFAULT_COOLDOWN_MIN_SEC);
    const hi = Math.max(lo, Number(maxSec) || lo);
    return randomBetween(lo * 1000, hi * 1000, rng);
  }

  function csvCell(val) {
    let s = String(val ?? '');
    // 防 CSV 公式注入（Excel / Google Sheets）
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function exportRecordsCsv(queue, done) {
    const rows = [['handle', 'url', 'note', 'status', 'detail', 'processed_at']];
    const seen = new Set();

    for (const q of queue) {
      seen.add(q.handle);
      const entry = getDoneEntry(done, q.handle);
      rows.push([
        '@' + q.handle,
        `https://www.threads.com/@${q.handle}`,
        q.note || '',
        entry ? entry.status : 'pending',
        entry ? entry.text : '',
        entry && entry.at ? new Date(entry.at).toISOString() : '',
      ]);
    }

    for (const [h, raw] of Object.entries(done || {})) {
      if (seen.has(h)) continue;
      const entry = getDoneEntry({ [h]: raw }, h);
      if (!entry) continue;
      rows.push([
        '@' + h,
        `https://www.threads.com/@${h}`,
        '',
        entry.status,
        entry.text,
        entry.at ? new Date(entry.at).toISOString() : '',
      ]);
    }

    return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  function exportRemainingText(queue, done, whitelist) {
    const wl = new Set((whitelist || []).map(normalizeHandle));
    return queue
      .filter((q) => !wl.has(q.handle) && !getDoneEntry(done, q.handle))
      .map((q) => (q.note ? `https://www.threads.com/@${q.handle} ${q.note}` : `https://www.threads.com/@${q.handle}`))
      .join('\n');
  }

  const __core = {
    VERSION,
    REASONS,
    UI_TEXT,
    MIN_COOLDOWN_SEC,
    escapeHtml,
    normalizeHandle,
    resolveReason,
    matchTextAgainst,
    parseList,
    parseWhitelist,
    isWhitelisted,
    defaultState,
    getDoneEntry,
    migrateState,
    mergeState,
    enqueueItems,
    pickNextHandle,
    retryFailed,
    removeFromQueue,
    resetHandleDone,
    computeStats,
    randomBetween,
    computeNextCooldownMs,
    exportRecordsCsv,
    exportRemainingText,
  };

  // Node 環境下僅匯出純函式供單元測試使用，不執行瀏覽器 DOM 初始化
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = __core;
    return;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.getElementById('trb-panel-root')) return;

  // =========================================================================
  // 3. 儲存層（含舊版遷移與多分頁即時同步）
  // =========================================================================
  function readStoredState() {
    const v2 = GM_getValue(STORAGE_KEY, null);
    if (v2) return migrateState(v2);
    const legacy = GM_getValue(LEGACY_STORAGE_KEY, null);
    if (legacy) {
      const migrated = migrateState(legacy);
      GM_setValue(STORAGE_KEY, migrated);
      return migrated;
    }
    return defaultState();
  }

  let state = readStoredState();

  function saveState(mutator, { replace = false } = {}) {
    if (typeof mutator === 'function') {
      const latest = replace ? state : mergeState(state, readStoredState());
      const next = mutator(latest) || latest;
      state = migrateState(next);
    } else {
      state = migrateState(state);
    }
    GM_setValue(STORAGE_KEY, state);
    return state;
  }

  if (typeof GM_addValueChangeListener === 'function') {
    GM_addValueChangeListener(STORAGE_KEY, (_name, _oldVal, newVal, remote) => {
      if (!remote || !newVal) return;
      state = mergeState(state, newVal);
      // 保留遠端明確關閉的 auto 狀態，避免另一個分頁已按 Esc 停下這邊還繼續跑
      if (newVal.auto === false) state.auto = false;
      render();
    });
  }

  // =========================================================================
  // 4. DOM 工具與頁面偵測
  // =========================================================================
  class RateLimitError extends Error {
    constructor(message) {
      super(message);
      this.name = 'RateLimitError';
    }
  }

  class UserCancelledError extends Error {
    constructor(message = '你取消了操作') {
      super(message);
      this.name = 'UserCancelledError';
    }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const jitterSleep = (minMs = 750, maxMs = 1450) => sleep(randomBetween(minMs, maxMs));

  const currentHandle = () => {
    const m = location.pathname.match(/^\/@([A-Za-z0-9._]+)\/?$/);
    return m ? normalizeHandle(m[1]) : null;
  };

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findByTexts(candidates, selector = '[role="button"],[role="menuitem"],button,[role="link"]') {
    const hits = [...document.querySelectorAll(selector)].filter(
      (e) => !panel.contains(e) && visible(e) && matchTextAgainst(e.innerText, candidates)
    );
    if (hits.length) return hits[hits.length - 1];

    // 備援：找最深葉節點再往上找可點容器
    const leaf = [...document.querySelectorAll('span,div')]
      .filter((e) => !panel.contains(e) && visible(e) && e.children.length === 0 && matchTextAgainst(e.textContent, candidates))
      .pop();
    return leaf ? leaf.closest('[role="button"],[role="menuitem"],button,[tabindex]') || leaf : null;
  }

  function findUnblockButton() {
    return findByTexts(UI_TEXT.unblock, '[role="button"],button');
  }

  function findRateLimitMessage() {
    const dialogs = [...document.querySelectorAll('[role="dialog"],[role="alert"]')].filter(
      (e) => !panel.contains(e) && visible(e)
    );
    for (const box of dialogs) {
      const txt = box.textContent || '';
      if (UI_TEXT.rateLimit.some((kw) => txt.toLowerCase().includes(kw.toLowerCase()))) {
        return txt.trim().slice(0, 100);
      }
    }
    return null;
  }

  function isNotFoundPage() {
    // 用 textContent 避免觸發強制 Reflow
    const main = document.querySelector('main') || document.body;
    const txt = (main?.textContent || '').toLowerCase();
    return UI_TEXT.notFound.some((kw) => txt.includes(kw.toLowerCase()));
  }

  function detectLoggedInHandle() {
    // 嘗試從側欄 / 導覽列的「個人檔案」連結找出登入者本人 handle，抓粉絲時自動排除
    const navLinks = [...document.querySelectorAll('nav a[href^="/@"], header a[href^="/@"]')].filter(
      (a) => !panel.contains(a) && visible(a)
    );
    for (const a of navLinks) {
      const m = (a.getAttribute('href') || '').match(/^\/@([A-Za-z0-9._]+)\/?$/);
      if (m) return normalizeHandle(m[1]);
    }
    return null;
  }

  async function waitFor(fn, timeout = 5000, interval = 200) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const rateMsg = findRateLimitMessage();
      if (rateMsg) throw new RateLimitError(`偵測到 Threads 限流提示：${rateMsg}`);
      const r = fn();
      if (r) return r;
      await sleep(interval);
    }
    return null;
  }

  // 最內層那個含「位粉絲 / followers」的元素
  function followersRow() {
    return [...document.querySelectorAll('span,div')].find(
      (e) =>
        !panel.contains(e) &&
        visible(e) &&
        UI_TEXT.followersPattern.test(e.textContent) &&
        ![...e.children].some((c) => UI_TEXT.followersPattern.test(c.textContent))
    );
  }

  // =========================================================================
  // 5. 逐步模式（內嵌確認條＋目標元素高亮）
  // =========================================================================
  let pendingStepResolve = null;
  let highlightedEl = null;

  function clearStepPrompt(result = false) {
    if (highlightedEl) {
      highlightedEl.classList.remove('trb-highlight');
      highlightedEl = null;
    }
    const bar = panel.querySelector('#trb-step-bar');
    if (bar) bar.style.display = 'none';
    if (pendingStepResolve) {
      const fn = pendingStepResolve;
      pendingStepResolve = null;
      fn(result);
    }
  }

  function askStepConfirmation(label, el) {
    return new Promise((resolve) => {
      clearStepPrompt(false);
      highlightedEl = el;
      el.classList.add('trb-highlight');
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {}

      // 若面板收合中，先展開讓使用者看到確認條
      if (state.minimized) {
        state.minimized = false;
        applyMinimizedState();
      }

      const bar = panel.querySelector('#trb-step-bar');
      const txt = panel.querySelector('#trb-step-label');
      if (txt) txt.textContent = `下一步點擊：「${label}」（已用紅框標示）`;
      if (bar) bar.style.display = 'block';
      pendingStepResolve = resolve;
    });
  }

  async function step(label, el) {
    if (!el) throw new Error(`找不到「${label}」`);
    if (state.stepMode && !state.auto) {
      const ok = await askStepConfirmation(label, el);
      if (!ok) throw new UserCancelledError('你取消了操作');
    }
    el.click();
    await jitterSleep(750, 1450);
  }

  // =========================================================================
  // 6. Threads 頁面操作流程（開選單 / 檢舉 / 封鎖 / 抓名單）
  // =========================================================================
  function grabFromPost() {
    const author = normalizeHandle((location.pathname.match(/^\/@([A-Za-z0-9._]+)\/post\//) || [])[1] || '');
    const text = [...document.querySelectorAll('a[href]')]
      .filter((a) => !panel.contains(a) && /threads\.(com|net)\/@/i.test(a.innerText))
      .map((a) => {
        try { return decodeURIComponent(a.href); } catch { return a.href; }
      })
      .map((h) => (h.match(/threads\.(?:com|net)\/@([A-Za-z0-9._]+)/i) || [])[1])
      .map((h) => normalizeHandle(h || ''))
      .filter((h) => h && h !== author)
      .map((h) => '@' + h)
      .join('\n');
    return parseList(text);
  }

  let stopGrabbing = false;

  async function grabFollowers() {
    const target = currentHandle();
    const selfHandle = detectLoggedInHandle();
    let row = followersRow();
    if (!row) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      row = await waitFor(followersRow, 3000);
    }
    if (!row) throw new Error('找不到「N 位粉絲 / followers」，請確認目前在個人主頁頂部');

    stopGrabbing = false;
    row.click();
    const dlg = await waitFor(
      () => [...document.querySelectorAll('[role="dialog"]')].filter((d) => !panel.contains(d) && visible(d)).pop(),
      5000
    );
    if (!dlg) throw new Error('點了粉絲數但沒跳出粉絲視窗');

    await jitterSleep(1100, 1700);
    const handles = new Set();
    const limit = state.maxGrabFollowers;
    let idle = 0;

    while (idle < 3 && document.contains(dlg) && !stopGrabbing) {
      const before = handles.size;
      for (const a of dlg.querySelectorAll('a[href]')) {
        const href = a.getAttribute('href') || '';
        const m = href.match(/^(?:https:\/\/(?:www\.)?threads\.(?:com|net))?\/@([A-Za-z0-9._]+)\/?$/i);
        if (!m) continue;
        const h = normalizeHandle(m[1]);
        if (!h || h === target || h === selfHandle || isWhitelisted(h, state.whitelist)) continue;
        handles.add(h);
        if (limit > 0 && handles.size >= limit) break;
      }

      if (limit > 0 && handles.size >= limit) {
        msg(`已達設定上限 ${limit} 個，停止抓取`, 'warn');
        break;
      }

      idle = handles.size === before ? idle + 1 : 0;
      msg(`抓粉絲中…已 ${handles.size}${limit > 0 ? ` / ${limit}` : ''} 個（按 Esc 或「停止抓粉絲」可中止）`, 'info');

      const box = [...dlg.querySelectorAll('div')]
        .filter((d) => d.scrollHeight > d.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(d).overflowY))
        .pop();
      if (box) box.scrollTop = box.scrollHeight;
      await jitterSleep(1200, 1900);
    }

    return [...handles].map((handle) => ({ handle, note: `@${target} 的粉絲（未逐一查證）` }));
  }

  async function openProfileMenu() {
    let row = await waitFor(followersRow, 4000);
    if (!row) {
      // 使用者可能往下滑過貼文，先自動捲回頂部再找一次
      window.scrollTo({ top: 0, behavior: 'instant' });
      row = await waitFor(followersRow, 3000);
    }
    if (!row) {
      throw new Error('找不到「N 位粉絲 / followers」，無法定位頭像旁的 ⋯');
    }

    const rr = row.getBoundingClientRect();
    const mid = (rr.top + rr.bottom) / 2;

    // 主策略：與粉絲數同一行、位於右側且帶 SVG 的最右側按鈕
    let btns = [...document.querySelectorAll('[role="button"],button')]
      .filter((b) => {
        if (panel.contains(b) || !visible(b) || !b.querySelector('svg')) return false;
        const r = b.getBoundingClientRect();
        return r.top <= mid + 12 && r.bottom >= mid - 12 && r.left > rr.right;
      })
      .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);

    // 備援策略：若視窗極窄造成折行，尋找粉絲行附近 aria-label 含「更多 / More」的按鈕
    if (!btns.length) {
      btns = [...document.querySelectorAll('[role="button"],button')]
        .filter((b) => {
          if (panel.contains(b) || !visible(b)) return false;
          const label = (b.getAttribute('aria-label') || b.querySelector('svg[aria-label]')?.getAttribute('aria-label') || '').trim();
          if (!UI_TEXT.moreAriaPattern.test(label)) return false;
          const r = b.getBoundingClientRect();
          return Math.abs(r.top - rr.top) < 120;
        })
        .sort((a, b) => Math.abs(a.getBoundingClientRect().top - rr.top) - Math.abs(b.getBoundingClientRect().top - rr.top));
    }

    if (!btns.length) throw new Error('找不到頭像旁的 ⋯ 按鈕');

    btns[0].click();
    const ok = await waitFor(
      () => findByTexts(UI_TEXT.report, '[role="menuitem"]') || findByTexts(UI_TEXT.block, '[role="menuitem"]'),
      3500
    );
    if (ok) return true;

    const items = [...document.querySelectorAll('[role="menuitem"]')]
      .filter((e) => !panel.contains(e) && visible(e))
      .map((e) => e.innerText.trim())
      .filter(Boolean)
      .slice(0, 6)
      .join('、');
    throw new Error(`點了頭像旁的 ⋯，但選單裡沒有檢舉/封鎖。看到：${items || '（沒有選單）'}`);
  }

  async function doReport(reasonId) {
    const reason = resolveReason(reasonId);
    await openProfileMenu();
    await step('檢舉', findByTexts(UI_TEXT.report, '[role="menuitem"]'));
    await step('檢舉個人檔案', await waitFor(() => findByTexts(UI_TEXT.reportProfile)));

    if (reason.directOnFirstPage) {
      const findDirectRow = () => {
        const exact = findByTexts(reason.matchers);
        if (exact) return exact;
        if (!reason.fuzzyPattern) return null;
        return [...document.querySelectorAll('[role="button"],[role="menuitem"],[role="link"],button,[tabindex]')]
          .filter((e) => !panel.contains(e) && visible(e) && reason.fuzzyPattern.test(e.innerText) && e.innerText.length < 60)
          .sort((a, b) => a.innerText.length - b.innerText.length)[0] || null;
      };
      await step(reason.label, await waitFor(findDirectRow));
      if (reason.infoHeaders) {
        await waitFor(() => findByTexts(reason.infoHeaders, 'span,div,h1,h2'), 4000);
      }
      await step('說明頁的「檢舉」（送出）', await waitFor(() => findByTexts(UI_TEXT.report, '[role="button"],button')));
    } else {
      await step('該帳號內容不應顯示在 Threads 上', await waitFor(() => findByTexts(UI_TEXT.shouldntBeOnThreads)));
      await step(reason.label, await waitFor(() => findByTexts(reason.matchers)));

      const findThanks = () => findByTexts(UI_TEXT.reportSuccess, 'span,div,h1,h2');
      const nextEl = await waitFor(() => findThanks() || findByTexts(UI_TEXT.submitReport, '[role="button"],button'), 5000);
      if (nextEl && !findThanks()) {
        await step('提交檢舉（送出）', nextEl);
      }
    }

    const ok = await waitFor(() => findByTexts(UI_TEXT.reportSuccess, 'span,div,h1,h2'), 6000);
    if (!ok) {
      throw new Error('沒看到檢舉成功畫面，可能未送出（已停下，尚未封鎖）。');
    }

    const doneBtn = await waitFor(() => findByTexts(UI_TEXT.done, '[role="button"],button'), 2500);
    if (doneBtn) doneBtn.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await jitterSleep(700, 1200);
  }

  async function doBlock() {
    if (findUnblockButton()) return { status: 'blocked', text: '已經封鎖過' };
    await openProfileMenu();
    await step('封鎖（選單）', findByTexts(UI_TEXT.block, '[role="menuitem"]'));
    await step('封鎖（確認視窗）', await waitFor(() => findByTexts(UI_TEXT.block, '[role="button"],button')));

    // 驗證畫面上確實變成「解除封鎖 / Unblock」，避免限流或網路錯誤時誤報成功
    const verified = await waitFor(findUnblockButton, 5000);
    if (!verified) {
      throw new Error('已點擊封鎖確認，但畫面上未出現「解除封鎖」，請確認是否被限流或失敗');
    }
    return { status: 'done', text: '已封鎖' };
  }

  // =========================================================================
  // 7. 面板 UI（固定外殼＋局部更新＋可拖曳＋不遺失輸入狀態）
  // =========================================================================
  const styleEl = document.createElement('style');
  styleEl.id = 'trb-styles';
  styleEl.textContent = `
    .trb-highlight {
      outline: 3px solid #ff4d4f !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 6px rgba(255, 77, 79, 0.28) !important;
      transition: outline 0.15s ease;
    }
    #trb-panel-root {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 999999;
      width: 310px;
      max-height: 88vh;
      overflow-y: auto;
      background: #1a1b1e;
      color: #f1f3f5;
      border: 1px solid #373a40;
      border-radius: 12px;
      padding: 10px 12px;
      font: 12.5px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
      box-sizing: border-box;
    }
    #trb-panel-root * { box-sizing: border-box; }
    #trb-panel-root button, #trb-panel-root select, #trb-panel-root input, #trb-panel-root textarea {
      font: inherit;
    }
    #trb-panel-root .trb-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: grab;
      user-select: none;
      padding-bottom: 6px;
      border-bottom: 1px solid #2c2e33;
      margin-bottom: 8px;
    }
    #trb-panel-root .trb-header:active { cursor: grabbing; }
    #trb-panel-root .trb-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      margin-left: 4px;
    }
    #trb-panel-root .trb-badge-done { background: #1e4620; color: #8ce99a; }
    #trb-panel-root .trb-badge-fail { background: #5c1919; color: #ffa8a8; }
    #trb-panel-root .trb-badge-skip { background: #343a40; color: #ced4da; }
    #trb-panel-root .trb-badge-wl { background: #183a5c; color: #74c0fc; }
    #trb-panel-root .trb-progress-wrap {
      width: 100%;
      height: 6px;
      background: #2c2e33;
      border-radius: 999px;
      overflow: hidden;
      margin: 4px 0 8px;
    }
    #trb-panel-root .trb-progress-bar {
      height: 100%;
      background: linear-gradient(90deg, #339af0, #51cf66);
      width: 0%;
      transition: width 0.25s ease;
    }
    #trb-panel-root .trb-card {
      background: #25262b;
      border: 1px solid #373a40;
      border-radius: 8px;
      padding: 7px 9px;
      margin-bottom: 8px;
    }
    #trb-panel-root button {
      background: #2c2e33;
      color: #f1f3f5;
      border: 1px solid #495057;
      border-radius: 6px;
      padding: 5px 8px;
      cursor: pointer;
    }
    #trb-panel-root button:hover:not(:disabled) { background: #373a40; }
    #trb-panel-root button:disabled { opacity: 0.45; cursor: not-allowed; }
    #trb-panel-root button.trb-primary { background: #c92a2a; border-color: #e03131; color: #fff; font-weight: 600; }
    #trb-panel-root button.trb-primary:hover:not(:disabled) { background: #e03131; }
    #trb-panel-root button.trb-warn { background: #d9480f; border-color: #f76707; color: #fff; }
    #trb-panel-root button.trb-ok { background: #2b8a3e; border-color: #37b24d; color: #fff; font-weight: 600; }
    #trb-panel-root select, #trb-panel-root textarea, #trb-panel-root input[type="number"] {
      background: #141517;
      color: #f1f3f5;
      border: 1px solid #373a40;
      border-radius: 6px;
      padding: 4px 6px;
    }
    #trb-panel-root .trb-row { display: flex; gap: 6px; align-items: center; }
    #trb-panel-root .trb-check { display: flex; align-items: center; gap: 6px; margin-top: 4px; cursor: pointer; }
    #trb-panel-root #trb-step-bar {
      display: none;
      background: #3d2e00;
      border: 1px solid #fab005;
      border-radius: 8px;
      padding: 7px 8px;
      margin-bottom: 8px;
      color: #fff3bf;
    }
    #trb-panel-root #trb-msg {
      margin-top: 7px;
      min-height: 1.3em;
      font-size: 12px;
      word-break: break-word;
    }
    #trb-panel-root details {
      margin-top: 7px;
      border-top: 1px solid #2c2e33;
      padding-top: 6px;
    }
    #trb-panel-root summary {
      cursor: pointer;
      color: #ced4da;
      font-weight: 600;
      user-select: none;
    }
    #trb-panel-root .trb-q-list {
      max-height: 170px;
      overflow-y: auto;
      margin-top: 6px;
      border: 1px solid #2c2e33;
      border-radius: 6px;
      background: #141517;
    }
    #trb-panel-root .trb-q-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      padding: 4px 6px;
      border-bottom: 1px solid #25262b;
      font-size: 11.5px;
    }
    #trb-panel-root .trb-q-item:last-child { border-bottom: none; }
    #trb-panel-root .trb-q-link {
      color: #74c0fc;
      text-decoration: none;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }
    #trb-panel-root .trb-q-link:hover { text-decoration: underline; }
    #trb-panel-root .trb-mini-btn {
      padding: 1px 5px;
      font-size: 11px;
    }
    #trb-panel-root .trb-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-top: 6px;
    }
  `;
  document.head.appendChild(styleEl);

  const panel = document.createElement('div');
  panel.id = 'trb-panel-root';
  panel.innerHTML = `
    <div class="trb-header" id="trb-drag-handle" title="按住拖曳移動位置；雙擊重置回右下角">
      <div><b>檢舉＋封鎖 Pro</b> <span style="opacity:.55;font-size:11px">v${escapeHtml(VERSION)}</span></div>
      <span style="cursor:pointer;opacity:.75;padding:0 4px" id="trb-min" title="收合／展開">－</span>
    </div>
    <div id="trb-body">
      <div style="display:flex;justify-content:space-between;font-size:11.5px;opacity:.85">
        <span id="trb-stats-text"></span>
        <span id="trb-eta-text"></span>
      </div>
      <div class="trb-progress-wrap"><div class="trb-progress-bar" id="trb-progress-bar"></div></div>

      <div class="trb-card" id="trb-current-card">
        <div id="trb-cur-line1"></div>
        <div id="trb-cur-line2" style="margin-top:2px;font-size:12px"></div>
      </div>

      <div id="trb-step-bar">
        <div id="trb-step-label" style="margin-bottom:6px"></div>
        <div class="trb-row">
          <button id="trb-step-ok" class="trb-ok" style="flex:1">確認點擊 (Enter)</button>
          <button id="trb-step-cancel">取消 (Esc)</button>
        </div>
      </div>

      <select id="trb-reason" style="width:100%;margin-bottom:6px">
        ${REASONS.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.label)}</option>`).join('')}
      </select>

      <button id="trb-grab" style="width:100%;margin-bottom:6px;display:none">抓這篇貼文裡列的帳號</button>
      <button id="trb-fans" style="width:100%;margin-bottom:6px;display:none">抓他的粉絲進佇列</button>
      <button id="trb-fans-stop" class="trb-warn" style="width:100%;margin-bottom:6px;display:none">停止抓粉絲（保留已抓到的）</button>

      <div class="trb-row">
        <button id="trb-rb" class="trb-primary" style="flex:1">檢舉＋封鎖</button>
        <button id="trb-b">只封鎖</button>
        <button id="trb-skip" title="快捷鍵 K：記成已略過，不會再跳回來">略過 K</button>
        <button id="trb-next" title="快捷鍵 J：跳到佇列下一個未處理帳號">下一個 J</button>
      </div>

      <label class="trb-check"><input type="checkbox" id="trb-step"> 逐步模式（高亮目標並確認）</label>
      <label class="trb-check" title="自動依序處理佇列帳號，含隨機冷卻與連續失敗熔斷；Esc 立即停止"><input type="checkbox" id="trb-auto"> 自動連續處理（含隨機冷卻，Esc 停）</label>
      <label class="trb-check" title="自動模式只封鎖，不送出檢舉"><input type="checkbox" id="trb-autob"> 自動模式只封鎖（不檢舉）</label>

      <div id="trb-msg"></div>

      <details id="trb-det-list">
        <summary>貼名單與匯出</summary>
        <textarea id="trb-list" rows="4" style="width:100%;margin-top:6px" placeholder="一行一個：&#10;https://www.threads.com/@xxx 理由&#10;@yyy 備註"></textarea>
        <div class="trb-row" style="margin-top:6px;flex-wrap:wrap">
          <button id="trb-load" style="flex:1">載入（去重＋濾白名單）</button>
          <button id="trb-retry-failed">重試失敗 (0)</button>
        </div>
        <div class="trb-row" style="margin-top:6px;flex-wrap:wrap">
          <button id="trb-export-csv" style="flex:1">匯出 CSV</button>
          <button id="trb-copy-todo" style="flex:1">複製未處理</button>
          <button id="trb-clear">清空進度</button>
        </div>
      </details>

      <details id="trb-det-queue">
        <summary>檢視佇列清單</summary>
        <div class="trb-row" style="margin-top:6px">
          <select id="trb-q-filter" style="flex:1">
            <option value="pending">待處理</option>
            <option value="failed">失敗</option>
            <option value="done">已處理</option>
            <option value="all">全部</option>
          </select>
        </div>
        <div class="trb-q-list" id="trb-q-list"></div>
      </details>

      <details id="trb-det-settings">
        <summary>風控與白名單設定</summary>
        <div class="trb-grid-2">
          <label>冷卻最少(秒)<input type="number" id="trb-cd-min" min="${MIN_COOLDOWN_SEC}" max="300" style="width:100%;margin-top:2px"></label>
          <label>冷卻最多(秒)<input type="number" id="trb-cd-max" min="${MIN_COOLDOWN_SEC}" max="600" style="width:100%;margin-top:2px"></label>
          <label>連續失敗熔斷<input type="number" id="trb-max-fail" min="1" max="20" style="width:100%;margin-top:2px"></label>
          <label>抓粉絲上限(0不限)<input type="number" id="trb-max-fans" min="0" max="10000" style="width:100%;margin-top:2px"></label>
        </div>
        <div style="margin-top:6px">
          <div>白名單（絕不檢舉／封鎖，換行或逗號分隔）</div>
          <textarea id="trb-wl" rows="3" style="width:100%;margin-top:3px" placeholder="@my_account&#10;@friend_account"></textarea>
        </div>
        <div class="trb-row" style="margin-top:6px">
          <button id="trb-save-settings" style="flex:1">儲存設定與白名單</button>
          <button id="trb-copy-debug" title="不含個人帳號資訊">複製除錯資訊</button>
        </div>
      </details>
    </div>
  `;
  document.body.appendChild(panel);

  // 防止在面板輸入框打字／貼上時觸發 Threads 原生快捷鍵
  for (const ev of ['keydown', 'keyup', 'keypress', 'paste', 'input']) {
    panel.addEventListener(ev, (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.stopPropagation();
    });
  }

  // 套用已記憶的面板位置與拖曳功能
  function applyPanelPos() {
    if (state.panelPos && Number.isFinite(state.panelPos.left) && Number.isFinite(state.panelPos.top)) {
      const left = Math.min(Math.max(8, state.panelPos.left), Math.max(8, window.innerWidth - 120));
      const top = Math.min(Math.max(8, state.panelPos.top), Math.max(8, window.innerHeight - 60));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    } else {
      panel.style.left = 'auto';
      panel.style.top = 'auto';
      panel.style.right = '16px';
      panel.style.bottom = '16px';
    }
  }

  function applyMinimizedState() {
    const body = panel.querySelector('#trb-body');
    const minBtn = panel.querySelector('#trb-min');
    if (body) body.style.display = state.minimized ? 'none' : '';
    if (minBtn) minBtn.textContent = state.minimized ? '＋' : '－';
  }

  (function setupDrag() {
    const handle = panel.querySelector('#trb-drag-handle');
    let dragging = false;
    let dx = 0;
    let dy = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.id === 'trb-min') return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      dx = e.clientX - rect.left;
      dy = e.clientY - rect.top;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const left = Math.min(Math.max(8, e.clientX - dx), Math.max(8, window.innerWidth - panel.offsetWidth - 8));
      const top = Math.min(Math.max(8, e.clientY - dy), Math.max(8, window.innerHeight - 50));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    });

    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      const rect = panel.getBoundingClientRect();
      saveState((s) => ({ ...s, panelPos: { left: Math.round(rect.left), top: Math.round(rect.top) } }));
    });

    handle.addEventListener('dblclick', (e) => {
      if (e.target.id === 'trb-min') return;
      saveState((s) => ({ ...s, panelPos: null }));
      applyPanelPos();
      msg('面板位置已重置回右下角', 'info');
    });
  })();

  let busy = false;
  let grabbingFans = false;
  let lastErrorSummary = '';

  const MSG_COLORS = {
    info: '#74c0fc',
    ok: '#8ce99a',
    warn: '#ffd43b',
    err: '#ff8787',
  };

  function msg(text, type = 'info') {
    const el = panel.querySelector('#trb-msg');
    if (!el) return;
    el.style.color = MSG_COLORS[type] || MSG_COLORS.info;
    el.textContent = text;
  }

  function renderQueueList() {
    const det = panel.querySelector('#trb-det-queue');
    if (!det || !det.open) return;
    const filter = panel.querySelector('#trb-q-filter')?.value || 'pending';
    const box = panel.querySelector('#trb-q-list');
    if (!box) return;

    const rows = state.queue.filter((q) => {
      if (isWhitelisted(q.handle, state.whitelist)) return filter === 'all';
      const entry = getDoneEntry(state.done, q.handle);
      if (filter === 'pending') return !entry;
      if (filter === 'failed') return entry && entry.status === 'failed';
      if (filter === 'done') return entry && entry.status !== 'failed';
      return true;
    });

    box.textContent = '';
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:8px;opacity:.6;text-align:center';
      empty.textContent = '此分類目前沒有帳號';
      box.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const q of rows.slice(0, 150)) {
      const row = document.createElement('div');
      row.className = 'trb-q-item';

      const link = document.createElement('a');
      link.className = 'trb-q-link';
      link.href = `/@${q.handle}`;
      const entry = getDoneEntry(state.done, q.handle);
      const statusSuffix = isWhitelisted(q.handle, state.whitelist)
        ? ' [白名單]'
        : entry
          ? ` [${entry.text}]`
          : '';
      link.textContent = `@${q.handle}${statusSuffix}`;
      link.title = q.note ? `${q.handle} — ${q.note}` : q.handle;
      row.appendChild(link);

      if (entry) {
        const retryBtn = document.createElement('button');
        retryBtn.className = 'trb-mini-btn';
        retryBtn.textContent = '重設';
        retryBtn.title = '清除此帳號處理紀錄，重新排入待處理';
        retryBtn.onclick = () => {
          saveState((s) => ({ ...s, done: resetHandleDone(s.done, q.handle) }));
          render();
        };
        row.appendChild(retryBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'trb-mini-btn';
      delBtn.textContent = '×';
      delBtn.title = '從佇列移除';
      delBtn.onclick = () => {
        saveState((s) => ({ ...s, queue: removeFromQueue(s.queue, q.handle) }));
        render();
      };
      row.appendChild(delBtn);

      fragment.appendChild(row);
    }

    if (rows.length > 150) {
      const more = document.createElement('div');
      more.style.cssText = 'padding:6px;opacity:.6;text-align:center;font-size:11px';
      more.textContent = `僅顯示前 150 筆（共 ${rows.length} 筆）`;
      fragment.appendChild(more);
    }

    box.appendChild(fragment);
  }

  function syncSettingsInputs() {
    const det = panel.querySelector('#trb-det-settings');
    // 僅在設定欄未聚焦編輯時回填，避免打斷使用者輸入
    if (det && det.contains(document.activeElement)) return;
    panel.querySelector('#trb-cd-min').value = String(state.cooldownMinSec);
    panel.querySelector('#trb-cd-max').value = String(state.cooldownMaxSec);
    panel.querySelector('#trb-max-fail').value = String(state.maxConsecutiveFailures);
    panel.querySelector('#trb-max-fans').value = String(state.maxGrabFollowers);
    panel.querySelector('#trb-wl').value = state.whitelist.map((h) => '@' + h).join('\n');
  }

  function render() {
    applyPanelPos();
    applyMinimizedState();

    const h = currentHandle();
    const stats = computeStats(state.queue, state.done, state.whitelist);
    const item = h ? state.queue.find((q) => q.handle === h) : null;
    const doneEntry = h ? getDoneEntry(state.done, h) : null;
    const whitelisted = h ? isWhitelisted(h, state.whitelist) : false;

    // 進度與 ETA
    panel.querySelector('#trb-stats-text').textContent =
      `待處理 ${stats.pending} · 完成 ${stats.completed + stats.blocked} · 失敗 ${stats.failed}`;
    const pct = stats.effectiveTotal > 0
      ? Math.round((stats.processedInQueue / stats.effectiveTotal) * 100)
      : 0;
    panel.querySelector('#trb-progress-bar').style.width = `${pct}%`;

    const avgSec = (state.cooldownMinSec + state.cooldownMaxSec) / 2 + 4;
    const etaMin = Math.ceil((stats.pending * avgSec) / 60);
    panel.querySelector('#trb-eta-text').textContent =
      stats.pending > 0 ? `約 ${etaMin} 分` : stats.effectiveTotal > 0 ? '100%' : '';

    // 目前帳號卡片（純 DOM API，零 XSS 風險）
    const line1 = panel.querySelector('#trb-cur-line1');
    const line2 = panel.querySelector('#trb-cur-line2');
    line1.textContent = '';
    line2.textContent = '';

    if (h) {
      const label = document.createElement('span');
      label.textContent = '目前：';
      const bold = document.createElement('b');
      bold.textContent = `@${h}`;
      line1.append(label, bold);

      if (whitelisted) {
        const b = document.createElement('span');
        b.className = 'trb-badge trb-badge-wl';
        b.textContent = '白名單保護';
        line1.appendChild(b);
      } else if (doneEntry) {
        const b = document.createElement('span');
        b.className = `trb-badge ${
          doneEntry.status === 'failed'
            ? 'trb-badge-fail'
            : doneEntry.status === 'done'
              ? 'trb-badge-done'
              : 'trb-badge-skip'
        }`;
        b.textContent = doneEntry.text;
        line1.appendChild(b);
      }

      const noteLabel = document.createElement('span');
      noteLabel.textContent = '理由：';
      const noteVal = document.createElement('span');
      if (item) {
        if (item.note) {
          noteVal.textContent = item.note;
        } else {
          noteVal.style.color = '#ffa94d';
          noteVal.textContent = '未查證';
        }
      } else {
        noteVal.style.opacity = '0.6';
        noteVal.textContent = '不在佇列';
      }
      line2.append(noteLabel, noteVal);
    } else {
      line1.style.opacity = '0.75';
      line1.textContent = '打開某個帳號的主頁才能操作';
      line2.textContent = /\/post\//.test(location.pathname) ? '目前在貼文頁，可抓貼文內附的帳號連結' : '';
    }

    // 控件狀態同步
    panel.querySelector('#trb-reason').value = resolveReason(state.reason).id;
    panel.querySelector('#trb-step').checked = state.stepMode;
    panel.querySelector('#trb-auto').checked = state.auto;
    panel.querySelector('#trb-autob').checked = state.autoBlockOnly;

    const canAct = Boolean(h) && !whitelisted && !busy && !grabbingFans;
    panel.querySelector('#trb-rb').disabled = !canAct;
    panel.querySelector('#trb-b').disabled = !canAct;
    panel.querySelector('#trb-skip').disabled = !h || busy || grabbingFans;

    panel.querySelector('#trb-grab').style.display = /\/post\//.test(location.pathname) ? '' : 'none';
    panel.querySelector('#trb-fans').style.display = h && !grabbingFans ? '' : 'none';
    panel.querySelector('#trb-fans-stop').style.display = grabbingFans ? '' : 'none';

    const retryBtn = panel.querySelector('#trb-retry-failed');
    retryBtn.textContent = `重試失敗 (${stats.failed})`;
    retryBtn.disabled = stats.failed === 0;

    syncSettingsInputs();
    renderQueueList();
  }

  // =========================================================================
  // 8. 互動事件與主要流程控制
  // =========================================================================
  panel.querySelector('#trb-min').onclick = () => {
    saveState((s) => ({ ...s, minimized: !s.minimized }));
    applyMinimizedState();
  };

  panel.querySelector('#trb-step-ok').onclick = () => clearStepPrompt(true);
  panel.querySelector('#trb-step-cancel').onclick = () => clearStepPrompt(false);

  panel.querySelector('#trb-reason').onchange = (e) => {
    saveState((s) => ({ ...s, reason: resolveReason(e.target.value).id }));
  };

  panel.querySelector('#trb-step').onchange = (e) => {
    saveState((s) => ({ ...s, stepMode: e.target.checked }));
  };

  panel.querySelector('#trb-auto').onchange = (e) => setAuto(e.target.checked);

  panel.querySelector('#trb-autob').onchange = (e) => {
    saveState((s) => ({ ...s, autoBlockOnly: e.target.checked }));
    msg(state.autoBlockOnly ? '自動模式改成只封鎖（不送檢舉）' : '自動模式改回檢舉＋封鎖', 'info');
  };

  panel.querySelector('#trb-rb').onclick = () => run(true);
  panel.querySelector('#trb-b').onclick = () => run(false);
  panel.querySelector('#trb-skip').onclick = skip;
  panel.querySelector('#trb-next').onclick = next;

  panel.querySelector('#trb-grab').onclick = () => {
    const grabbed = grabFromPost();
    let res;
    saveState((s) => {
      res = enqueueItems(s.queue, s.whitelist, grabbed);
      return { ...s, queue: res.queue };
    });
    render();
    msg(
      `貼文抓取：新增 ${res.added} 個（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）。僅抓畫面上已展開的連結。`,
      res.added > 0 ? 'ok' : 'info'
    );
  };

  panel.querySelector('#trb-fans').onclick = async () => {
    if (busy || grabbingFans) return;
    grabbingFans = true;
    render();
    try {
      const grabbed = await grabFollowers();
      let res;
      saveState((s) => {
        res = enqueueItems(s.queue, s.whitelist, grabbed);
        return { ...s, queue: res.queue };
      });
      render();
      msg(
        `粉絲新增 ${res.added} 個（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）。粉絲不等於網軍，建議先確認再檢舉。`,
        res.added > 0 ? 'ok' : 'info'
      );
    } catch (e) {
      lastErrorSummary = e.message;
      msg(e.message, 'err');
    } finally {
      grabbingFans = false;
      stopGrabbing = false;
      render();
    }
  };

  panel.querySelector('#trb-fans-stop').onclick = () => {
    stopGrabbing = true;
    msg('正在停止抓粉絲，保留目前已抓到的帳號…', 'warn');
  };

  panel.querySelector('#trb-load').onclick = () => {
    const ta = panel.querySelector('#trb-list');
    let text = ta.value;
    if (!parseList(text).length) {
      text = prompt('把名單貼在這裡（一行一個，或全部擠在一行也可以）：') || '';
    }
    const parsed = parseList(text);
    if (!parsed.length) {
      msg('沒有解析到任何有效帳號', 'warn');
      return;
    }
    let res;
    saveState((s) => {
      res = enqueueItems(s.queue, s.whitelist, parsed);
      return { ...s, queue: res.queue };
    });
    ta.value = '';
    render();
    msg(`新增 ${res.added} 個（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, 'ok');
  };

  panel.querySelector('#trb-retry-failed').onclick = () => {
    let count = 0;
    saveState((s) => {
      const res = retryFailed(s.done);
      count = res.retried;
      return { ...s, done: res.done, consecutiveFailures: 0 };
    });
    render();
    msg(count > 0 ? `已將 ${count} 個失敗帳號重新排回待處理` : '沒有失敗紀錄可重試', 'ok');
  };

  panel.querySelector('#trb-export-csv').onclick = () => {
    const csv = exportRecordsCsv(state.queue, state.done);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `threads-report-block-pro-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    msg('已匯出處理紀錄 CSV', 'ok');
  };

  panel.querySelector('#trb-copy-todo').onclick = async () => {
    const txt = exportRemainingText(state.queue, state.done, state.whitelist);
    if (!txt) {
      msg('目前沒有未處理帳號可複製', 'warn');
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      msg(`已複製 ${txt.split('\n').length} 筆未處理名單到剪貼簿`, 'ok');
    } catch {
      prompt('瀏覽器阻擋自動複製，請手動全選複製：', txt);
    }
  };

  panel.querySelector('#trb-clear').onclick = () => {
    if (!confirm('清空佇列和已處理紀錄？（會保留白名單與風控設定，並關閉自動模式）')) return;
    saveState(
      (s) => ({ ...s, queue: [], done: {}, auto: false, consecutiveFailures: 0 }),
      { replace: true }
    );
    render();
    msg('已清空佇列與紀錄，並關閉自動模式', 'info');
  };

  panel.querySelector('#trb-det-queue').addEventListener('toggle', renderQueueList);
  panel.querySelector('#trb-q-filter').onchange = renderQueueList;

  panel.querySelector('#trb-save-settings').onclick = () => {
    const minSec = clampNumber(panel.querySelector('#trb-cd-min').value, MIN_COOLDOWN_SEC, 300, DEFAULT_COOLDOWN_MIN_SEC);
    const maxSec = clampNumber(panel.querySelector('#trb-cd-max').value, minSec, 600, Math.max(minSec, DEFAULT_COOLDOWN_MAX_SEC));
    const maxFail = clampNumber(panel.querySelector('#trb-max-fail').value, 1, 20, DEFAULT_MAX_FAILURES);
    const maxFans = clampNumber(panel.querySelector('#trb-max-fans').value, 0, 10000, DEFAULT_MAX_GRAB_FOLLOWERS);
    const wl = parseWhitelist(panel.querySelector('#trb-wl').value);

    saveState(
      (s) => ({
        ...s,
        cooldownMinSec: minSec,
        cooldownMaxSec: maxSec,
        maxConsecutiveFailures: maxFail,
        maxGrabFollowers: maxFans,
        whitelist: wl,
      }),
      { replace: true }
    );
    render();
    msg(`設定已儲存（冷卻 ${minSec}–${maxSec} 秒、熔斷 ${maxFail} 次、白名單 ${wl.length} 人）`, 'ok');
  };

  panel.querySelector('#trb-copy-debug').onclick = async () => {
    const pathType = currentHandle()
      ? '/@<handle>'
      : /\/post\//.test(location.pathname)
        ? '/@<handle>/post/<id>'
        : location.pathname;
    const info = {
      version: VERSION,
      lang: document.documentElement.lang || navigator.language,
      pathType,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      hasFollowersRow: Boolean(followersRow()),
      hasUnblockBtn: Boolean(findUnblockButton()),
      isNotFound: isNotFoundPage(),
      stats: computeStats(state.queue, state.done, state.whitelist),
      settings: {
        reason: state.reason,
        cooldown: [state.cooldownMinSec, state.cooldownMaxSec],
        maxConsecutiveFailures: state.maxConsecutiveFailures,
      },
      lastError: lastErrorSummary || null,
    };
    const text = JSON.stringify(info, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      msg('已複製除錯資訊（不含帳號個資）', 'ok');
    } catch {
      prompt('除錯資訊（不含個資）：', text);
    }
  };

  function setAuto(on, reasonMsg) {
    saveState((s) => ({
      ...s,
      auto: on,
      consecutiveFailures: on ? 0 : s.consecutiveFailures,
    }));
    render();
    if (reasonMsg) {
      msg(reasonMsg, on ? 'info' : 'warn');
    } else {
      msg(on ? '自動模式已開啟（含隨機冷卻與熔斷保護，Esc 可立即停）' : '自動模式已停止', 'info');
    }
  }

  function recordDone(handle, status, text, { updateCooldown = false, resetFailures = false } = {}) {
    const h = normalizeHandle(handle);
    saveState((s) => {
      const nextDone = { ...s.done, [h]: { status, text, at: Date.now() } };
      return {
        ...s,
        done: nextDone,
        lastAction: updateCooldown ? Date.now() : s.lastAction,
        nextCooldownMs: updateCooldown
          ? computeNextCooldownMs(s.cooldownMinSec, s.cooldownMaxSec)
          : s.nextCooldownMs,
        consecutiveFailures: resetFailures ? 0 : s.consecutiveFailures,
      };
    });
  }

  async function run(withReport) {
    const h = currentHandle();
    if (busy || grabbingFans || !h) return;

    if (isWhitelisted(h, state.whitelist)) {
      msg(`@${h} 在白名單中，已拒絕操作`, 'warn');
      return;
    }

    // 若畫面上已是「解除封鎖」，直接標記並跳過，不再重複檢舉
    if (findUnblockButton()) {
      recordDone(h, 'blocked', '已經封鎖過', { resetFailures: true });
      render();
      const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
      if (peek.handle) {
        msg('此帳號已經封鎖過，1.2 秒後跳下一個…', 'info');
        await sleep(1200);
        next();
      } else {
        msg('此帳號已經封鎖過', 'info');
      }
      return;
    }

    const cooldownMs = state.nextCooldownMs || state.cooldownMinSec * 1000;
    const wait = state.lastAction + cooldownMs - Date.now();
    if (wait > 0) {
      msg(`冷卻中，${Math.ceil(wait / 1000)} 秒後再按`, 'warn');
      return;
    }

    busy = true;
    render();
    try {
      const reason = resolveReason(state.reason);
      if (withReport) {
        msg(`檢舉中（${reason.label}）…`, 'info');
        await doReport(reason.id);
      }
      msg('封鎖並驗證中…', 'info');
      const blockRes = await doBlock();

      const summary = withReport ? `已檢舉（${reason.label}）＋${blockRes.text}` : blockRes.text;
      recordDone(h, blockRes.status, summary, { updateCooldown: true, resetFailures: true });
      render();

      const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
      if (peek.handle) {
        const delayMs = randomBetween(1200, 2200);
        msg(`完成（下次冷卻 ${Math.round(state.nextCooldownMs / 1000)} 秒），即將跳下一個…`, 'ok');
        await sleep(delayMs);
        next();
      } else {
        if (state.auto) setAuto(false, '佇列已全部處理完成，自動模式已停止');
        else msg('完成（佇列已無其他待處理帳號）', 'ok');
      }
    } catch (e) {
      lastErrorSummary = e.message;
      if (e instanceof UserCancelledError) {
        msg(e.message, 'warn');
      } else if (e instanceof RateLimitError) {
        setAuto(false, `⚠ ${e.message} — 為保護帳號安全，已強制停止自動模式！`);
      } else if (state.auto) {
        recordDone(h, 'failed', `失敗：${e.message}`);
        let failures = 0;
        saveState((s) => {
          failures = (s.consecutiveFailures || 0) + 1;
          return { ...s, consecutiveFailures: failures };
        });
        render();

        if (failures >= state.maxConsecutiveFailures) {
          setAuto(
            false,
            `⚠ 已連續失敗 ${failures} 次（最後錯誤：${e.message}），已觸發熔斷並暫停自動模式！`
          );
        } else {
          msg(`${e.message}（連續失敗 ${failures}/${state.maxConsecutiveFailures}），跳下一個…`, 'err');
          await sleep(1500);
          next();
        }
      } else {
        msg(e.message, 'err');
      }
    } finally {
      clearStepPrompt(false);
      busy = false;
      render();
    }
  }

  function next() {
    const h = currentHandle();
    if (h && !getDoneEntry(state.done, h) && !isWhitelisted(h, state.whitelist) && findUnblockButton()) {
      recordDone(h, 'blocked', '已經封鎖過');
    }

    const picked = pickNextHandle(state.queue, state.done, state.whitelist, h);
    if (!picked.handle) {
      if (picked.isCurrentOnly) {
        msg(`佇列裡只剩目前這個 @${h} 還沒處理`, 'info');
      } else {
        if (state.auto) setAuto(false, '佇列已全部處理完，自動模式已停止');
        else msg('佇列已全部處理完', 'ok');
      }
      return;
    }
    location.href = `/@${picked.handle}`;
  }

  function skip() {
    const h = currentHandle();
    if (busy || grabbingFans || !h) return;
    recordDone(h, 'skipped', '已略過');
    render();
    next();
  }

  // 全域快捷鍵（排除修飾鍵與輸入中狀態）
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;

    if (e.key === 'Escape') {
      if (pendingStepResolve) {
        clearStepPrompt(false);
        return;
      }
      if (grabbingFans) {
        stopGrabbing = true;
        msg('正在停止抓粉絲…', 'warn');
        return;
      }
      if (state.auto) {
        setAuto(false, '已按 Esc 停止自動模式');
        return;
      }
    }

    if (e.key === 'Enter' && pendingStepResolve) {
      e.preventDefault();
      clearStepPrompt(true);
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName))) return;

    const k = e.key.toLowerCase();
    if (k === 'j') next();
    else if (k === 'k') skip();
  });

  // =========================================================================
  // 9. SPA 換頁監聽與主頁就緒偵測（零 innerText Reflow）
  // =========================================================================
  let lastPath = location.pathname;
  let pageEnteredAt = Date.now();
  let skippingNotFound = false;

  function onRouteChange() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    pageEnteredAt = Date.now();
    skippingNotFound = false;
    clearStepPrompt(false);
    state = mergeState(state, readStoredState());
    render();
  }

  // 攔截 SPA history API
  const origPushState = history.pushState;
  history.pushState = function (...args) {
    const ret = origPushState.apply(this, args);
    onRouteChange();
    return ret;
  };
  const origReplaceState = history.replaceState;
  history.replaceState = function (...args) {
    const ret = origReplaceState.apply(this, args);
    onRouteChange();
    return ret;
  };
  window.addEventListener('popstate', onRouteChange);

  // 定期檢查：換頁備援、帳號不存在偵測、自動模式排程
  setInterval(() => {
    onRouteChange();

    const h = currentHandle();
    if (!h || busy || grabbingFans || skippingNotFound) return;

    const elapsed = Date.now() - pageEnteredAt;
    const profileReady = Boolean(followersRow() || findUnblockButton());

    // 帳號不存在檢查（待頁面穩定至少 800ms 且非有效主頁時才判斷）
    if (!profileReady && elapsed >= 800 && !getDoneEntry(state.done, h) && isNotFoundPage()) {
      skippingNotFound = true;
      recordDone(h, 'not_found', '帳號不存在');
      render();
      msg('此帳號已不存在或停權，1.5 秒後跳下一個…', 'warn');
      setTimeout(next, 1500);
      return;
    }

    // 自動模式排程
    if (!state.auto) return;
    if (isWhitelisted(h, state.whitelist)) {
      msg(`@${h} 在白名單中，自動跳過…`, 'info');
      skippingNotFound = true;
      setTimeout(next, 1000);
      return;
    }
    if (getDoneEntry(state.done, h) || !state.queue.some((q) => q.handle === h)) return;

    // 確保頁面載入完成再動作，避免剛跳頁就誤判失敗
    if (!profileReady && elapsed < 6000) {
      msg(`自動模式：等待 @${h} 主頁載入中…（Esc 停）`, 'info');
      return;
    }

    const cooldownMs = state.nextCooldownMs || state.cooldownMinSec * 1000;
    const wait = state.lastAction + cooldownMs - Date.now();
    if (wait > 0) {
      msg(`自動模式：冷卻中，${Math.ceil(wait / 1000)} 秒後處理 @${h}（Esc 停）`, 'info');
      return;
    }

    run(!state.autoBlockOnly);
  }, 600);

  render();
})();
