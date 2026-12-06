// ==UserScript==
// @name         Threads 檢舉＋封鎖小幫手 Pro
// @namespace    chouhsinyo/threads-report-block-pro
// @version      2.0.0
// @description  全新設計的 Threads 網頁版檢舉＋封鎖工作台：狀態機檢舉引擎、4 層選單容錯定位、自動重試與驗證（目標成功率 90%+）、白名單、風控熔斷、隨機冷卻與繁簡英多語系支援。
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0Ij48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzFmMjIyOCIvPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzExMTIxNiIvPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJzaGllbGQiIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjZmY2YjZiIi8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjYzkyYTJhIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9InVybCgjYmcpIi8+PHBhdGggZD0iTTMyIDhMNTIgMTZWMzFDNTIgNDQuMiA0My40IDUzLjYgMzIgNTdDMjAuNiA1My42IDEyIDQ0LjIgMTIgMzFWMTZMMzIgOFoiIGZpbGw9InVybCgjc2hpZWxkKSIvPjxjaXJjbGUgY3g9IjMyIiBjeT0iMzEiIHI9IjExIiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iNC4yIi8+PGxpbmUgeDE9IjI0LjUiIHkxPSIzOC41IiB4Mj0iMzkuNSIgeTI9IjIzLjUiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLXdpZHRoPSI0LjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvc3ZnPg==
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

  const VERSION = '2.0.0';
  const STORAGE_KEY = 'trb_pro_state_v2';
  const LEGACY_STORAGE_KEYS = ['state_v2', 'state'];
  const MIN_COOLDOWN_SEC = 5;
  const DEFAULT_COOLDOWN_MIN_SEC = 8;
  const DEFAULT_COOLDOWN_MAX_SEC = 14;
  const DEFAULT_MAX_FAILURES = 3;
  const DEFAULT_MAX_GRAB_FOLLOWERS = 200;
  const DEFAULT_AUTO_RETRIES = 1;
  const DEFAULT_HOURLY_SOFT_LIMIT = 60;
  const MAX_LOGS = 60;

  // =========================================================================
  // 1. 多語系字典（繁中 / 簡中 / 英文）與檢舉理由設定
  // =========================================================================
  const REASONS = [
    {
      id: 'age',
      label: '可能未滿最低年齡限制',
      shortLabel: '未滿年齡',
      directOnFirstPage: true,
      noteKeywords: /未成年|未滿|未满|年齡|年龄|underage|minimum age/i,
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
      shortLabel: '假帳號/機器人',
      directOnFirstPage: false,
      noteKeywords: /機器人|机器人|假帳號|假帐号|網軍|网军|分身|bot|fake/i,
      fuzzyPattern: /機器人|机器人|假帳號|假帐号|虚假账|bot|fake account/i,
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
      shortLabel: '垃圾訊息',
      directOnFirstPage: false,
      noteKeywords: /垃圾|洗版|刷屏|廣告|广告|推銷|spam/i,
      fuzzyPattern: /垃圾訊息|垃圾信息|垃圾内容|\bspam\b/i,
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
      shortLabel: '仇恨言論',
      directOnFirstPage: false,
      noteKeywords: /仇恨|歧視|歧视|種族|种族|hate/i,
      fuzzyPattern: /仇恨言論|仇恨言论|hate speech/i,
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
      shortLabel: '霸凌騷擾',
      directOnFirstPage: false,
      noteKeywords: /霸凌|騷擾|骚扰|謾罵|谩骂|人身攻擊|人身攻击|bully|harass/i,
      fuzzyPattern: /霸凌|騷擾|骚扰|bullying|harassment/i,
      matchers: [
        '霸凌或騷擾',
        '霸凌或骚扰',
        'Bullying or harassment',
      ],
    },
    {
      id: 'scam',
      label: '詐騙或詐欺',
      shortLabel: '詐騙詐欺',
      directOnFirstPage: false,
      noteKeywords: /詐騙|诈骗|詐欺|欺诈|投資群|投资群|飆股|假投資|釣魚|钓鱼|scam|fraud|phish/i,
      fuzzyPattern: /詐騙|诈骗|詐欺|欺诈|scam|fraud/i,
      matchers: [
        '詐騙或詐欺',
        '诈骗或欺诈',
        'Scam or fraud',
      ],
    },
  ];

  const UI_TEXT = {
    followersPattern: /位粉絲|位追蹤者|位粉丝|位关注者|\bfollowers?\b/i,
    followActionPattern: /^(追蹤|追蹤對方|追蹤中|已追蹤|关注|回关|已关注|follow|follow back|following|requested)$/i,
    moreAriaPattern: /更多|更多選項|更多选项|more/i,
    report: ['檢舉', '舉報', '举报', 'Report'],
    block: ['封鎖', '拉黑', '屏蔽', 'Block'],
    unblock: ['解除封鎖', '取消封鎖', '取消拉黑', '取消屏蔽', 'Unblock'],
    blockedNotice: [
      '你已封鎖',
      '已封鎖此帳號',
      '你已拉黑',
      '你已屏蔽',
      'You blocked',
      'is blocked',
    ],
    reportProfile: [
      '檢舉個人檔案',
      '舉報個人檔案',
      '檢舉帳號',
      '举报个人主页',
      '举报个人资料',
      '举报账号',
      'Report profile',
      'Report account',
    ],
    shouldntBeOnThreads: [
      '該帳號發佈的內容不應該顯示在 Threads 上',
      '該帳號發布的內容不應該顯示在 Threads 上',
      '该账户发布的内容不应该显示在 Threads 上',
      '该账号发布的内容不应该显示在 Threads 上',
      "It's posting content that shouldn't be on Threads",
    ],
    submitReport: ['提交檢舉', '送出檢舉', '提交举报', 'Submit report'],
    reportSuccess: [
      '謝謝你的意見回饋',
      '謝謝你檢舉這個個人檔案',
      '感謝你的意見回饋',
      '感謝你檢舉這個個人檔案',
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
      '此個人檔案無法使用',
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
      '你的帳號暫時無法',
      '尝试次数过多',
      '请稍后再试',
      '操作过于频繁',
      'Try again later',
      'temporarily restricted',
      'limit how often',
      'Action Blocked',
    ],
  };

  // =========================================================================
  // 2. 純邏輯核心（零 DOM 依賴，100% 可單元測試）
  // =========================================================================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeUiText(str) {
    return String(str ?? '')
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.。!！]+$/, '')
      .trim();
  }

  function matchUiCandidates(text, candidates, { allowSubstring = false } = {}) {
    const clean = normalizeUiText(text);
    if (!clean) return false;
    const lower = clean.toLowerCase();
    for (const c of candidates) {
      if (c instanceof RegExp) {
        if (c.test(clean)) return true;
      } else {
        const target = normalizeUiText(c).toLowerCase();
        if (!target) continue;
        if (lower === target) return true;
        if (allowSubstring && lower.includes(target)) return true;
      }
    }
    return false;
  }

  function normalizeHandle(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim().replace(/^@+/, '').replace(/\.+$/, '').toLowerCase();
    if (!s || s.length > 30) return '';
    if (!/^[a-z0-9._]+$/.test(s)) return '';
    if (/^\.|\.\./.test(s)) return '';
    return s;
  }

  function resolveReason(value) {
    if (!value) return REASONS[0];
    const norm = normalizeUiText(value).toLowerCase();
    const found = REASONS.find(
      (r) =>
        r.id === value ||
        normalizeUiText(r.label).toLowerCase() === norm ||
        r.matchers.some((m) => normalizeUiText(m).toLowerCase() === norm)
    );
    return found || REASONS[0];
  }

  function inferReasonFromNote(note, fallbackId) {
    const text = String(note ?? '').trim();
    if (!text) return resolveReason(fallbackId).id;
    for (const r of REASONS) {
      if (r.noteKeywords && r.noteKeywords.test(text)) return r.id;
    }
    return resolveReason(fallbackId).id;
  }

  // 狀態機純決策函式：根據目前最上層 Dialog 的可見文字與按鈕決定下一步
  // snapshot = { dialogText: string, buttons: string[], handle?: string }
  function decideReportWizardAction(snapshot, reasonOrId, { wantBlockShortcut = false } = {}) {
    const reason = resolveReason(reasonOrId);
    const dialogText = normalizeUiText(snapshot?.dialogText || '');
    const buttons = Array.isArray(snapshot?.buttons) ? snapshot.buttons : [];

    // 1. 優先偵測限流
    if (UI_TEXT.rateLimit.some((kw) => dialogText.toLowerCase().includes(kw.toLowerCase()))) {
      return { action: 'rate_limit', label: '偵測到限流提示' };
    }

    // 2. 檢舉成功頁
    const isSuccessPage = UI_TEXT.reportSuccess.some((kw) =>
      dialogText.toLowerCase().includes(normalizeUiText(kw).toLowerCase())
    );
    if (isSuccessPage) {
      if (wantBlockShortcut) {
        const blockBtn = buttons.find((b) => {
          const clean = normalizeUiText(b);
          return (
            matchUiCandidates(clean, UI_TEXT.block) ||
            /^(封鎖|拉黑|屏蔽|block)\s+@?[a-z0-9._]+$/i.test(clean)
          );
        });
        if (blockBtn) {
          return { action: 'click_block_shortcut', targetText: blockBtn, label: `成功頁直接封鎖（${blockBtn}）` };
        }
      }
      const doneBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.done));
      return { action: 'success', targetText: doneBtn || null, label: '檢舉成功' };
    }

    // 3. 守則／年齡說明頁的送出按鈕（提交檢舉 / 檢舉）
    const submitBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.submitReport));
    if (submitBtn) {
      return { action: 'click', targetText: submitBtn, label: '提交檢舉' };
    }
    if (
      reason.infoHeaders &&
      reason.infoHeaders.some((hdr) => dialogText.toLowerCase().includes(normalizeUiText(hdr).toLowerCase()))
    ) {
      const reportSubmitBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.report));
      if (reportSubmitBtn) {
        return { action: 'click', targetText: reportSubmitBtn, label: '說明頁「檢舉」（送出）' };
      }
    }

    // 4. 畫面上已直接出現使用者選擇的目標理由（支援跳過中間頁的 A/B test）
    const exactReasonBtn = buttons.find((b) => matchUiCandidates(b, reason.matchers));
    if (exactReasonBtn) {
      return { action: 'click', targetText: exactReasonBtn, label: reason.label };
    }
    if (reason.fuzzyPattern) {
      const fuzzyMatches = buttons
        .filter((b) => reason.fuzzyPattern.test(normalizeUiText(b)) && normalizeUiText(b).length < 70)
        .sort((a, b) => a.length - b.length);
      if (fuzzyMatches.length) {
        return { action: 'click', targetText: fuzzyMatches[0], label: reason.label };
      }
    }

    // 5. 第一層：檢舉個人檔案
    const reportProfileBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.reportProfile));
    if (reportProfileBtn) {
      return { action: 'click', targetText: reportProfileBtn, label: '檢舉個人檔案' };
    }

    // 6. 第二層：該帳號發佈的內容不應該顯示在 Threads 上（非 directOnFirstPage 理由才進這層）
    if (!reason.directOnFirstPage) {
      const shouldntBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.shouldntBeOnThreads));
      if (shouldntBtn) {
        return { action: 'click', targetText: shouldntBtn, label: '內容不應該顯示在 Threads 上' };
      }
    }

    return { action: 'wait', label: '等待頁面切換' };
  }

  function extractNoteAfterMatch(line, endIdx, isUrlMatch) {
    let tail = line.slice(endIdx);
    if (isUrlMatch) {
      tail = tail.replace(
        /^(?:\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*|\?[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*|#[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*)/,
        ''
      );
    }
    return tail.replace(/^[\s:：\-—|,，]+/, '').trim();
  }

  function parseList(text) {
    if (typeof text !== 'string' || !text.trim()) return [];
    const seen = new Set();
    const out = [];

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const matches = [];
      const atRe = /@([A-Za-z0-9._]{1,30})/g;
      let m;
      while ((m = atRe.exec(line)) !== null) {
        const prev = m.index > 0 ? line[m.index - 1] : '';
        if (prev && /[A-Za-z0-9._+-]/.test(prev)) continue;
        const isUrl = /threads\.(?:com|net)\/$/i.test(line.slice(0, m.index));
        matches.push({ raw: m[1], end: m.index + m[0].length, isUrl });
      }

      if (!matches.length && !line.includes('://') && !line.includes('@') && !/^mailto:/i.test(line)) {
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
      autoMatchReason: false,
      stepMode: true,
      auto: false,
      autoBlockOnly: false,
      cooldownMinSec: DEFAULT_COOLDOWN_MIN_SEC,
      cooldownMaxSec: DEFAULT_COOLDOWN_MAX_SEC,
      autoRetries: DEFAULT_AUTO_RETRIES,
      maxConsecutiveFailures: DEFAULT_MAX_FAILURES,
      maxGrabFollowers: DEFAULT_MAX_GRAB_FOLLOWERS,
      hourlySoftLimit: DEFAULT_HOURLY_SOFT_LIMIT,
      actionTimestamps: [],
      activeTab: 'control',
      minimized: false,
      panelPos: null,
      lastAction: 0,
      nextCooldownMs: DEFAULT_COOLDOWN_MIN_SEC * 1000,
      consecutiveFailures: 0,
      logs: [],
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
    const now = Date.now();
    const actionTimestamps = Array.isArray(raw.actionTimestamps)
      ? raw.actionTimestamps.filter((ts) => Number.isFinite(ts) && now - ts < 3600 * 1000).slice(-200)
      : [];
    const logs = Array.isArray(raw.logs) ? raw.logs.slice(-MAX_LOGS) : [];
    const validTabs = ['control', 'queue', 'risk', 'logs'];

    return {
      ...base,
      version: 2,
      queue,
      done,
      whitelist,
      reason: resolveReason(raw.reason).id,
      autoMatchReason: Boolean(raw.autoMatchReason),
      stepMode: typeof raw.stepMode === 'boolean' ? raw.stepMode : base.stepMode,
      auto: typeof raw.auto === 'boolean' ? raw.auto : base.auto,
      autoBlockOnly: typeof raw.autoBlockOnly === 'boolean' ? raw.autoBlockOnly : base.autoBlockOnly,
      cooldownMinSec,
      cooldownMaxSec,
      autoRetries: clampNumber(raw.autoRetries, 0, 3, base.autoRetries),
      maxConsecutiveFailures: clampNumber(raw.maxConsecutiveFailures, 1, 20, base.maxConsecutiveFailures),
      maxGrabFollowers: clampNumber(raw.maxGrabFollowers, 0, 10000, base.maxGrabFollowers),
      hourlySoftLimit: clampNumber(raw.hourlySoftLimit, 0, 500, base.hourlySoftLimit),
      actionTimestamps,
      activeTab: validTabs.includes(raw.activeTab) ? raw.activeTab : base.activeTab,
      minimized: Boolean(raw.minimized),
      panelPos: raw.panelPos && typeof raw.panelPos === 'object' ? raw.panelPos : null,
      lastAction: Number(raw.lastAction) || 0,
      nextCooldownMs: clampNumber(raw.nextCooldownMs, MIN_COOLDOWN_SEC * 1000, 600000, cooldownMinSec * 1000),
      consecutiveFailures: clampNumber(raw.consecutiveFailures, 0, 100, 0),
      logs,
    };
  }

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
    const tsSet = [...new Set([...remote.actionTimestamps, ...local.actionTimestamps])].sort((a, b) => a - b).slice(-200);

    return {
      ...remote,
      ...local,
      queue: [...queueMap.values()],
      done,
      whitelist,
      actionTimestamps: tsSet,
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

  function computeSuccessRate(done) {
    let ok = 0;
    let fail = 0;
    for (const [h, raw] of Object.entries(done || {})) {
      const entry = getDoneEntry({ [h]: raw }, h);
      if (!entry) continue;
      if (entry.status === 'done' || entry.status === 'blocked') ok += 1;
      else if (entry.status === 'failed') fail += 1;
    }
    const attempts = ok + fail;
    return {
      ok,
      fail,
      attempts,
      ratePct: attempts > 0 ? Math.round((ok / attempts) * 100) : null,
    };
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
      if (!entry) pending += 1;
      else if (entry.status === 'failed') failed += 1;
      else if (entry.status === 'skipped') skipped += 1;
      else if (entry.status === 'not_found') notFound += 1;
      else if (entry.status === 'blocked') blocked += 1;
      else completed += 1;
    }

    const totalDoneAll = Object.keys(done || {}).length;
    const processedInQueue = queue.length - pending - whitelistedInQueue;
    const effectiveTotal = Math.max(0, queue.length - whitelistedInQueue);
    const sr = computeSuccessRate(done);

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
      successRatePct: sr.ratePct,
      totalAttempts: sr.attempts,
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
    normalizeUiText,
    matchUiCandidates,
    normalizeHandle,
    resolveReason,
    inferReasonFromNote,
    decideReportWizardAction,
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
    computeSuccessRate,
    computeStats,
    randomBetween,
    computeNextCooldownMs,
    exportRecordsCsv,
    exportRemainingText,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = __core;
    return;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.getElementById('trb-pro-root')) return;

  // =========================================================================
  // 3. 儲存與跨分頁同步層（同時支援 Chrome Extension MV3 與 Tampermonkey）
  // =========================================================================
  const HAS_GM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  const HAS_CHROME_STORAGE =
    typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);

  let extCachedState = null;

  function readStoredState() {
    if (HAS_GM) {
      const cur = GM_getValue(STORAGE_KEY, null);
      if (cur) return migrateState(cur);
      for (const key of LEGACY_STORAGE_KEYS) {
        const old = GM_getValue(key, null);
        if (old) {
          const migrated = migrateState(old);
          GM_setValue(STORAGE_KEY, migrated);
          return migrated;
        }
      }
      return defaultState();
    }
    if (HAS_CHROME_STORAGE) {
      return extCachedState ? migrateState(extCachedState) : defaultState();
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return migrateState(JSON.parse(raw));
    } catch {}
    return defaultState();
  }

  function writeStoredState(nextState) {
    if (HAS_GM) {
      GM_setValue(STORAGE_KEY, nextState);
    } else if (HAS_CHROME_STORAGE) {
      extCachedState = nextState;
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: nextState });
      } catch {}
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch {}
    }
  }

  let state = readStoredState();

  function saveState(mutator, { replace = false } = {}) {
    if (typeof mutator === 'function') {
      const base = replace ? state : mergeState(state, readStoredState());
      const next = mutator(base) || base;
      state = migrateState(next);
    } else {
      state = migrateState(state);
    }
    writeStoredState(state);
    return state;
  }

  function addLog(text, level = 'info') {
    const time = new Date().toTimeString().slice(0, 8);
    saveState((s) => ({
      ...s,
      logs: [...(s.logs || []), { time, level, text }].slice(-MAX_LOGS),
    }));
  }

  if (HAS_GM && typeof GM_addValueChangeListener === 'function') {
    GM_addValueChangeListener(STORAGE_KEY, (_name, _oldVal, newVal, remote) => {
      if (!remote || !newVal) return;
      state = mergeState(state, newVal);
      if (newVal.auto === false) state.auto = false;
      render();
    });
  } else if (HAS_CHROME_STORAGE) {
    // 非同步載入 Chrome Extension 本地儲存狀態
    chrome.storage.local.get([STORAGE_KEY, ...LEGACY_STORAGE_KEYS], (items) => {
      const found = items?.[STORAGE_KEY] || LEGACY_STORAGE_KEYS.map((k) => items?.[k]).find(Boolean);
      if (found) {
        const migrated = migrateState(found);
        extCachedState = migrated;
        state = mergeState(state, migrated);
        if (!items?.[STORAGE_KEY]) {
          chrome.storage.local.set({ [STORAGE_KEY]: state });
        }
        render();
      }
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
        const newVal = changes[STORAGE_KEY].newValue;
        if (!newVal) return;
        extCachedState = migrateState(newVal);
        state = mergeState(state, extCachedState);
        if (newVal.auto === false) state.auto = false;
        render();
      });
    }

    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
        if (!req || typeof req !== 'object') return;
        if (req.type === 'TRB_TOGGLE_PANEL') {
          saveState((s) => ({ ...s, minimized: !s.minimized }));
          applyMinimizedState();
          render();
          sendResponse({ ok: true, minimized: state.minimized });
        } else if (req.type === 'TRB_SHOW_PANEL') {
          saveState((s) => ({ ...s, minimized: false }));
          applyMinimizedState();
          render();
          sendResponse({ ok: true, minimized: false });
        } else if (req.type === 'TRB_GET_STATUS') {
          sendResponse({
            ok: true,
            version: VERSION,
            handle: currentHandle(),
            pageState: detectPageState(),
            auto: state.auto,
            stats: computeStats(state.queue, state.done, state.whitelist),
          });
        }
      });
    }
  }

  // =========================================================================
  // 4. 高成功率 DOM 互動與定位引擎（目標成功率 90%+）
  // =========================================================================
  class RateLimitError extends Error {
    constructor(message) {
      super(message);
      this.name = 'RateLimitError';
    }
  }

  class UserCancelledError extends Error {
    constructor(message = '已取消操作') {
      super(message);
      this.name = 'UserCancelledError';
    }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const jitterSleep = (minMs = 650, maxMs = 1350) => sleep(randomBetween(minMs, maxMs));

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

  // 擬真點擊：對 React / Meta Portal 元件更可靠
  function smartClick(el) {
    if (!el || !el.isConnected) return false;
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch {}
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const opts = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, button: 0 };
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerId: 1, pointerType: 'mouse' }));
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 1, pointerType: 'mouse' }));
      el.dispatchEvent(new MouseEvent('mouseup', opts));
    } catch {}
    el.click();
    return true;
  }

  function getTopDialog() {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter(
      (d) => !panel.contains(d) && visible(d)
    );
    return dialogs.length ? dialogs[dialogs.length - 1] : null;
  }

  function getTopMenu() {
    const menus = [...document.querySelectorAll('[role="menu"]')].filter(
      (m) => !panel.contains(m) && visible(m)
    );
    return menus.length ? menus[menus.length - 1] : null;
  }

  function getClickableElementsIn(root, selector = '[role="button"],[role="menuitem"],button,[role="link"],[tabindex="0"]') {
    const scope = root || document;
    return [...scope.querySelectorAll(selector)].filter((e) => !panel.contains(e) && visible(e));
  }

  function findByTexts(candidates, { root = null, selector = '[role="button"],[role="menuitem"],button,[role="link"]', allowSubstring = false } = {}) {
    const scope = root || document;
    const hits = [...scope.querySelectorAll(selector)].filter(
      (e) => !panel.contains(e) && visible(e) && matchUiCandidates(e.innerText || e.textContent, candidates, { allowSubstring })
    );
    if (hits.length) {
      // 若有模糊/包含匹配，挑文字最精簡且最上層的
      hits.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
      return hits[0];
    }

    const leaf = [...scope.querySelectorAll('span,div')]
      .filter((e) => !panel.contains(e) && visible(e) && e.children.length === 0 && matchUiCandidates(e.textContent, candidates, { allowSubstring }))
      .pop();
    return leaf ? leaf.closest('[role="button"],[role="menuitem"],button,[tabindex]') || leaf : null;
  }

  function findUnblockButton() {
    const main = document.querySelector('main') || document;
    return findByTexts(UI_TEXT.unblock, { root: main, selector: '[role="button"],button' });
  }

  function isAlreadyBlockedPage() {
    if (findUnblockButton()) return true;
    const main = document.querySelector('main');
    if (!main) return false;
    const text = normalizeUiText(main.textContent).toLowerCase();
    return UI_TEXT.blockedNotice.some((kw) => text.includes(kw.toLowerCase()));
  }

  function findRateLimitMessage() {
    const boxes = [...document.querySelectorAll('[role="dialog"],[role="alert"]')].filter(
      (e) => !panel.contains(e) && visible(e)
    );
    for (const box of boxes) {
      const txt = normalizeUiText(box.textContent);
      if (UI_TEXT.rateLimit.some((kw) => txt.toLowerCase().includes(kw.toLowerCase()))) {
        return txt.slice(0, 120);
      }
    }
    return null;
  }

  function isNotFoundPage() {
    const main = document.querySelector('main') || document.body;
    const txt = (main?.textContent || '').toLowerCase();
    return UI_TEXT.notFound.some((kw) => txt.includes(kw.toLowerCase()));
  }

  function followersRow() {
    const main = document.querySelector('main') || document;
    return [...main.querySelectorAll('span,div')].find(
      (e) =>
        !panel.contains(e) &&
        visible(e) &&
        UI_TEXT.followersPattern.test(e.textContent) &&
        ![...e.children].some((c) => UI_TEXT.followersPattern.test(c.textContent))
    );
  }

  function findProfileFollowButton() {
    const main = document.querySelector('main') || document;
    return [...main.querySelectorAll('[role="button"],button')].find((b) => {
      if (panel.contains(b) || !visible(b)) return false;
      const r = b.getBoundingClientRect();
      if (r.top > 520) return false;
      return UI_TEXT.followActionPattern.test(normalizeUiText(b.innerText || b.textContent));
    });
  }

  function detectPageState() {
    const h = currentHandle();
    if (!h) return 'non_profile';
    if (findRateLimitMessage()) return 'rate_limited';
    if (isAlreadyBlockedPage()) return 'already_blocked';
    if (followersRow() || findProfileFollowButton()) return 'ready';
    if (isNotFoundPage()) return 'not_found';
    return 'loading';
  }

  function detectLoggedInHandle() {
    const navLinks = [...document.querySelectorAll('nav a[href^="/@"], header a[href^="/@"]')].filter(
      (a) => !panel.contains(a) && visible(a)
    );
    for (const a of navLinks) {
      const m = (a.getAttribute('href') || '').match(/^\/@([A-Za-z0-9._]+)\/?$/);
      if (m) return normalizeHandle(m[1]);
    }
    return null;
  }

  async function waitFor(fn, timeout = 5500, interval = 180) {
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

  async function dismissOverlays() {
    for (let i = 0; i < 3; i += 1) {
      if (!getTopDialog() && !getTopMenu()) break;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(300);
    }
  }

  // =========================================================================
  // 5. 逐步模式（內嵌確認條 + 脈衝紅框高亮）與即時步驟追蹤器
  // =========================================================================
  let pendingStepResolve = null;
  let highlightedEl = null;
  let currentStage = 0; // 0=閒置, 1=開選單, 2=檢舉, 3=封鎖, 4=驗證完成

  function setStage(stage) {
    currentStage = stage;
    const steps = panel.querySelectorAll('.trb-stepper-step');
    steps.forEach((node, idx) => {
      const s = idx + 1;
      node.classList.toggle('is-active', stage === s);
      node.classList.toggle('is-done', stage > s);
    });
  }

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

      if (state.minimized) {
        state.minimized = false;
        applyMinimizedState();
      }
      switchTab('control');

      const bar = panel.querySelector('#trb-step-bar');
      const txt = panel.querySelector('#trb-step-label');
      if (txt) txt.textContent = `下一步點擊：「${label}」（已用紅框高亮）`;
      if (bar) bar.style.display = 'block';
      pendingStepResolve = resolve;
    });
  }

  async function clickStep(label, el) {
    if (!el) throw new Error(`找不到「${label}」`);
    if (state.stepMode && !state.auto) {
      const ok = await askStepConfirmation(label, el);
      if (!ok) throw new UserCancelledError('你取消了操作');
    }
    smartClick(el);
    await jitterSleep(650, 1250);
  }

  // =========================================================================
  // 6. 4 層容錯開選單 + 狀態機檢舉精靈 + 封鎖驗證
  // =========================================================================
  function collectProfileMenuCandidates() {
    const seen = new Set();
    const list = [];
    const add = (el, strategy) => {
      if (!el || seen.has(el) || panel.contains(el) || !visible(el)) return;
      seen.add(el);
      list.push({ el, strategy });
    };

    const main = document.querySelector('main') || document;
    const row = followersRow();

    // 策略 A：與「N 位粉絲」同行右側的 SVG 按鈕（從最右往左排）
    if (row) {
      const rr = row.getBoundingClientRect();
      const mid = (rr.top + rr.bottom) / 2;
      const rowBtns = [...main.querySelectorAll('[role="button"],button')]
        .filter((b) => {
          if (panel.contains(b) || !visible(b) || !b.querySelector('svg')) return false;
          const r = b.getBoundingClientRect();
          return r.top <= mid + 18 && r.bottom >= mid - 18 && r.left > rr.right;
        })
        .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
      for (const b of rowBtns) add(b, '策略A(粉絲同行)');
    }

    // 策略 B：主頁上方 aria-label 含「更多 / More」的按鈕（排除貼文下方）
    const moreBtns = [...main.querySelectorAll('[role="button"],button')]
      .filter((b) => {
        if (panel.contains(b) || !visible(b)) return false;
        const r = b.getBoundingClientRect();
        if (r.top > 480) return false;
        const label = (
          b.getAttribute('aria-label') ||
          b.querySelector('svg[aria-label]')?.getAttribute('aria-label') ||
          b.querySelector('title')?.textContent ||
          ''
        ).trim();
        return UI_TEXT.moreAriaPattern.test(label);
      })
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    for (const b of moreBtns) add(b, '策略B(更多標籤)');

    // 策略 C：主頁頂部區域含 3 個 <circle> SVG 的按鈕（⋯ 幾何特徵）
    const followBtn = findProfileFollowButton();
    const maxY = followBtn ? followBtn.getBoundingClientRect().bottom + 40 : 420;
    const threeDotBtns = [...main.querySelectorAll('[role="button"],button')]
      .filter((b) => {
        if (panel.contains(b) || !visible(b)) return false;
        const r = b.getBoundingClientRect();
        if (r.top < 40 || r.top > maxY) return false;
        const svg = b.querySelector('svg');
        return svg && svg.querySelectorAll('circle').length === 3;
      })
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    for (const b of threeDotBtns) add(b, '策略C(三點圖示)');

    return list;
  }

  async function openProfileMenu() {
    setStage(1);
    if (window.scrollY > 100) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      await sleep(300);
    }

    // 先等待主頁主要元素就緒
    await waitFor(() => followersRow() || findProfileFollowButton() || isAlreadyBlockedPage(), 5000);
    if (isAlreadyBlockedPage()) return { alreadyBlocked: true };

    const candidates = collectProfileMenuCandidates();
    if (!candidates.length) {
      throw new Error('找不到頭像旁的 ⋯ 按鈕（4 層策略皆未命中）');
    }

    // 策略 D：依序點擊候選並驗證是否開出含「檢舉 / 封鎖」的選單
    let lastMenuSummary = '';
    for (const { el, strategy } of candidates.slice(0, 4)) {
      smartClick(el);
      const foundItem = await waitFor(() => {
        const menuScope = getTopMenu() || getTopDialog() || document;
        return (
          findByTexts(UI_TEXT.report, { root: menuScope, selector: '[role="menuitem"],[role="button"],button' }) ||
          findByTexts(UI_TEXT.block, { root: menuScope, selector: '[role="menuitem"],[role="button"],button' })
        );
      }, 2400);

      if (foundItem) {
        return { alreadyBlocked: false, strategy };
      }

      lastMenuSummary = [...document.querySelectorAll('[role="menuitem"]')]
        .filter((e) => !panel.contains(e) && visible(e))
        .map((e) => e.innerText.trim())
        .filter(Boolean)
        .slice(0, 5)
        .join('、');

      await dismissOverlays();
      await sleep(250);
    }

    throw new Error(`點了 ⋯ 但沒出現檢舉/封鎖選單（最後看到：${lastMenuSummary || '無選單'}）`);
  }

  function snapshotDialog(dialog) {
    const buttons = getClickableElementsIn(dialog).map((el) => ({
      el,
      text: normalizeUiText(el.innerText || el.textContent),
    })).filter((x) => x.text);

    return {
      dialogText: normalizeUiText(dialog.innerText || dialog.textContent),
      buttonEntries: buttons,
      buttons: buttons.map((b) => b.text),
    };
  }

  async function doReportWizard(reasonId, { allowBlockShortcut = false } = {}) {
    setStage(2);
    const reason = resolveReason(reasonId);
    const openRes = await openProfileMenu();
    if (openRes.alreadyBlocked) return { alreadyBlocked: true, blockedViaShortcut: false };

    const menuScope = getTopMenu() || getTopDialog() || document;
    const reportMenuItem = findByTexts(UI_TEXT.report, {
      root: menuScope,
      selector: '[role="menuitem"],[role="button"],button',
    });
    await clickStep('檢舉', reportMenuItem);

    // 等待檢舉 Dialog 出現
    const firstDialog = await waitFor(getTopDialog, 5000);
    if (!firstDialog) {
      throw new Error('已點擊「檢舉」，但檢舉視窗沒有出現');
    }

    // 狀態機迴圈：最多處理 10 步，涵蓋各語系與 Meta A/B test 頁面變體
    let lastFingerprint = '';
    let stagnantTicks = 0;
    let lastClickedBtn = null;

    for (let turn = 0; turn < 28; turn += 1) {
      const rateMsg = findRateLimitMessage();
      if (rateMsg) throw new RateLimitError(`偵測到 Threads 限流提示：${rateMsg}`);

      const dlg = getTopDialog();
      if (!dlg) {
        await sleep(300);
        if (!getTopDialog()) break;
        continue;
      }

      const snap = snapshotDialog(dlg);
      const fingerprint = `${snap.dialogText.slice(0, 140)}|${snap.buttons.join(',')}`;
      const decision = decideReportWizardAction(
        { dialogText: snap.dialogText, buttons: snap.buttons },
        reason,
        { wantBlockShortcut: allowBlockShortcut }
      );

      if (decision.action === 'rate_limit') {
        throw new RateLimitError('偵測到 Threads 限流或暫時限制提示');
      }

      if (decision.action === 'click_block_shortcut') {
        const hit = snap.buttonEntries.find((b) => b.text === decision.targetText);
        if (hit) {
          setStage(3);
          await clickStep(decision.label, hit.el);
          // 可能還有確認封鎖視窗
          const confirmBtn = await waitFor(() => {
            const d2 = getTopDialog();
            return d2 ? findByTexts(UI_TEXT.block, { root: d2, selector: '[role="button"],button' }) : null;
          }, 2500);
          if (confirmBtn) await clickStep('確認封鎖', confirmBtn);
          await dismissOverlays();
          const verified = await waitFor(isAlreadyBlockedPage, 4500);
          if (verified) return { alreadyBlocked: false, blockedViaShortcut: true };
        }
      }

      if (decision.action === 'success') {
        if (decision.targetText) {
          const doneHit = snap.buttonEntries.find((b) => b.text === decision.targetText);
          if (doneHit) smartClick(doneHit.el);
        }
        await sleep(500);
        await dismissOverlays();
        return { alreadyBlocked: false, blockedViaShortcut: false };
      }

      if (decision.action === 'click') {
        const hit = snap.buttonEntries.find((b) => b.text === decision.targetText);
        if (hit) {
          // 如果停在同一頁超過 2 輪，嘗試重按上一次按鈕
          if (fingerprint === lastFingerprint) {
            stagnantTicks += 1;
            if (stagnantTicks === 3 && lastClickedBtn && lastClickedBtn.isConnected) {
              smartClick(lastClickedBtn);
              await jitterSleep(700, 1200);
              continue;
            }
            if (stagnantTicks >= 6) {
              throw new Error(`檢舉視窗停留在「${decision.label}」無回應`);
            }
          } else {
            stagnantTicks = 0;
          }
          lastFingerprint = fingerprint;
          lastClickedBtn = hit.el;
          await clickStep(decision.label, hit.el);
          continue;
        }
      }

      await sleep(350);
    }

    throw new Error('檢舉流程逾時，未偵測到成功畫面（尚未封鎖）');
  }

  async function doBlock() {
    setStage(3);
    if (isAlreadyBlockedPage()) return { status: 'blocked', text: '已經封鎖過' };

    await dismissOverlays();
    const openRes = await openProfileMenu();
    if (openRes.alreadyBlocked) return { status: 'blocked', text: '已經封鎖過' };

    const menuScope = getTopMenu() || getTopDialog() || document;
    const blockMenuItem = findByTexts(UI_TEXT.block, {
      root: menuScope,
      selector: '[role="menuitem"],[role="button"],button',
    });
    await clickStep('封鎖（選單）', blockMenuItem);

    const confirmBtn = await waitFor(() => {
      const dlg = getTopDialog();
      return dlg ? findByTexts(UI_TEXT.block, { root: dlg, selector: '[role="button"],button' }) : null;
    }, 5000);
    await clickStep('封鎖（確認視窗）', confirmBtn);

    setStage(4);
    // 驗證封鎖成功：出現「解除封鎖 / Unblock」或「已封鎖」提示，或對話框關閉後主頁狀態切換
    const verified = await waitFor(() => isAlreadyBlockedPage(), 5500);
    if (!verified) {
      // 補救：有時需再點一次確認鈕（若對話框仍開著）
      const lingeringDlg = getTopDialog();
      if (lingeringDlg) {
        const retryConfirm = findByTexts(UI_TEXT.block, { root: lingeringDlg, selector: '[role="button"],button' });
        if (retryConfirm) {
          smartClick(retryConfirm);
          const verified2 = await waitFor(() => isAlreadyBlockedPage(), 4500);
          if (verified2) return { status: 'done', text: '已封鎖' };
        }
      }
      throw new Error('已點擊封鎖確認，但畫面上未確認封鎖生效（可能被限流或網路延遲）');
    }

    return { status: 'done', text: '已封鎖' };
  }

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
      row = await waitFor(followersRow, 3500);
    }
    if (!row) throw new Error('找不到「N 位粉絲 / followers」，請確認目前在個人主頁');

    stopGrabbing = false;
    smartClick(row);
    const dlg = await waitFor(getTopDialog, 5000);
    if (!dlg) throw new Error('點了粉絲數但沒跳出粉絲視窗');

    await jitterSleep(1000, 1600);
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
        msg(`已達設定上限 ${limit} 人，停止抓取`, 'warn');
        break;
      }

      idle = handles.size === before ? idle + 1 : 0;
      msg(`抓粉絲中…已 ${handles.size}${limit > 0 ? ` / ${limit}` : ''} 人（按 Esc 或「停止抓粉絲」中止）`, 'info');

      const box = [...dlg.querySelectorAll('div')]
        .filter((d) => d.scrollHeight > d.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(d).overflowY))
        .pop();
      if (box) box.scrollTop = box.scrollHeight;
      await jitterSleep(1100, 1750);
    }

    return [...handles].map((handle) => ({ handle, note: `@${target} 的粉絲（未逐一查證）` }));
  }

  // =========================================================================
  // 7. 全新設計浮動工作台 UI（雙形態膠囊 / 4 分頁工作台 / 步驟追蹤器）
  // =========================================================================
  const styleEl = document.createElement('style');
  styleEl.id = 'trb-pro-styles';
  styleEl.textContent = `
    @keyframes trbPulseBorder {
      0%, 100% { box-shadow: 0 0 0 4px rgba(255, 77, 79, 0.35); }
      50% { box-shadow: 0 0 0 9px rgba(255, 77, 79, 0.12); }
    }
    @keyframes trbAutoPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    .trb-highlight {
      outline: 3px solid #ff4d4f !important;
      outline-offset: 2px !important;
      animation: trbPulseBorder 1.1s infinite ease-in-out !important;
    }
    #trb-pro-root {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 999999;
      width: 344px;
      color: #f1f3f5;
      font: 12.5px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", system-ui, sans-serif;
      box-sizing: border-box;
    }
    #trb-pro-root * { box-sizing: border-box; }
    #trb-pro-root button, #trb-pro-root select, #trb-pro-root input, #trb-pro-root textarea { font: inherit; }

    /* 收合膠囊形態 */
    #trb-pro-root.is-minimized { width: auto; }
    #trb-pro-root .trb-pill {
      display: none;
      align-items: center;
      gap: 8px;
      background: rgba(20, 22, 26, 0.92);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      padding: 7px 12px 7px 9px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      cursor: pointer;
      user-select: none;
    }
    #trb-pro-root.is-minimized .trb-pill { display: flex; }
    #trb-pro-root.is-minimized .trb-shell { display: none; }
    #trb-pro-root .trb-dot {
      width: 8px; height: 8px; border-radius: 50%; background: #51cf66; flex-shrink: 0;
    }
    #trb-pro-root .trb-dot.is-auto { background: #ff922b; animation: trbAutoPulse 1s infinite; }

    /* 完整工作台外殼 */
    #trb-pro-root .trb-shell {
      background: rgba(20, 22, 26, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
      overflow: hidden;
    }
    #trb-pro-root .trb-shell.is-auto-running {
      border-color: rgba(255, 146, 43, 0.65);
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 146, 43, 0.35);
    }

    /* 標題列 */
    #trb-pro-root .trb-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 12px;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      cursor: grab;
      user-select: none;
    }
    #trb-pro-root .trb-header:active { cursor: grabbing; }
    #trb-pro-root .trb-brand { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 13px; }
    #trb-pro-root .trb-ver { font-size: 10.5px; color: #868e96; font-weight: 500; }
    #trb-pro-root .trb-icon-btn {
      background: transparent; border: none; color: #adb5bd; width: 26px; height: 26px;
      border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    #trb-pro-root .trb-icon-btn:hover { background: rgba(255, 255, 255, 0.09); color: #fff; }

    /* 分頁導覽列 */
    #trb-pro-root .trb-tabs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      background: rgba(0, 0, 0, 0.22);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      padding: 4px;
      gap: 4px;
    }
    #trb-pro-root .trb-tab {
      background: transparent;
      border: none;
      color: #868e96;
      padding: 5px 4px;
      border-radius: 7px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    #trb-pro-root .trb-tab:hover { color: #e9ecef; background: rgba(255, 255, 255, 0.05); }
    #trb-pro-root .trb-tab.is-active { background: #2c2f36; color: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.3); }

    /* 主內容區 */
    #trb-pro-root .trb-content { padding: 11px 12px; max-height: 70vh; overflow-y: auto; }
    #trb-pro-root .trb-pane { display: none; }
    #trb-pro-root .trb-pane.is-active { display: block; }

    /* 進度指標卡 */
    #trb-pro-root .trb-metrics {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 11.5px;
      color: #ced4da;
      margin-bottom: 5px;
    }
    #trb-pro-root .trb-sr-pill {
      font-size: 11px;
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(81, 207, 102, 0.15);
      color: #8ce99a;
      font-weight: 600;
    }
    #trb-pro-root .trb-sr-pill.is-warn { background: rgba(255, 212, 59, 0.16); color: #ffd43b; }
    #trb-pro-root .trb-progress-track {
      width: 100%; height: 6px; border-radius: 999px; background: #2c2f36; overflow: hidden; margin-bottom: 9px;
    }
    #trb-pro-root .trb-progress-fill {
      height: 100%; width: 0%; background: linear-gradient(90deg, #339af0, #51cf66); transition: width 0.25s ease;
    }

    /* 帳號卡片 */
    #trb-pro-root .trb-card {
      background: #23262d;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 10px;
      padding: 9px 10px;
      margin-bottom: 9px;
    }
    #trb-pro-root .trb-card-top {
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
    }
    #trb-pro-root .trb-handle { font-size: 13.5px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #trb-pro-root .trb-badge {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px;
      font-size: 10.5px; font-weight: 600; flex-shrink: 0;
    }
    #trb-pro-root .trb-b-ready { background: rgba(81, 207, 102, 0.16); color: #8ce99a; }
    #trb-pro-root .trb-b-load { background: rgba(255, 212, 59, 0.16); color: #ffd43b; }
    #trb-pro-root .trb-b-fail { background: rgba(255, 107, 107, 0.2); color: #ffa8a8; }
    #trb-pro-root .trb-b-wl { background: rgba(51, 154, 240, 0.2); color: #74c0fc; }
    #trb-pro-root .trb-b-muted { background: rgba(255, 255, 255, 0.1); color: #ced4da; }

    /* 即時步驟追蹤器 */
    #trb-pro-root .trb-stepper {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 9px;
    }
    #trb-pro-root .trb-stepper-step {
      text-align: center; font-size: 10.5px; padding: 3px 2px; border-radius: 6px;
      background: #1b1d22; color: #6c757d; border: 1px solid transparent; transition: all 0.15s;
    }
    #trb-pro-root .trb-stepper-step.is-active {
      background: rgba(51, 154, 240, 0.18); color: #74c0fc; border-color: rgba(51, 154, 240, 0.45); font-weight: 700;
    }
    #trb-pro-root .trb-stepper-step.is-done {
      background: rgba(81, 207, 102, 0.14); color: #8ce99a;
    }

    /* 逐步確認條 */
    #trb-pro-root #trb-step-bar {
      display: none;
      background: rgba(250, 176, 5, 0.14);
      border: 1px solid rgba(250, 176, 5, 0.55);
      border-radius: 9px;
      padding: 8px 9px;
      margin-bottom: 9px;
      color: #fff3bf;
    }

    /* 表單與按鈕 */
    #trb-pro-root button.trb-btn {
      background: #2c2f36;
      color: #f1f3f5;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 8px;
      padding: 6px 9px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    #trb-pro-root button.trb-btn:hover:not(:disabled) { background: #383c45; border-color: rgba(255, 255, 255, 0.22); }
    #trb-pro-root button.trb-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    #trb-pro-root button.trb-btn-danger {
      background: linear-gradient(135deg, #e03131, #c92a2a);
      border-color: #ff6b6b;
      color: #fff;
    }
    #trb-pro-root button.trb-btn-danger:hover:not(:disabled) { filter: brightness(1.08); }
    #trb-pro-root button.trb-btn-ok { background: #2b8a3e; border-color: #40c057; color: #fff; }
    #trb-pro-root button.trb-btn-warn { background: #d9480f; border-color: #ff922b; color: #fff; }
    #trb-pro-root button.trb-btn-sm { padding: 3px 7px; font-size: 11px; border-radius: 6px; }

    #trb-pro-root select, #trb-pro-root textarea, #trb-pro-root input[type="number"], #trb-pro-root input[type="text"] {
      background: #14161a;
      color: #f1f3f5;
      border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 8px;
      padding: 6px 8px;
      width: 100%;
      outline: none;
    }
    #trb-pro-root select:focus, #trb-pro-root textarea:focus, #trb-pro-root input:focus {
      border-color: #339af0;
    }

    #trb-pro-root .trb-row { display: flex; gap: 6px; align-items: center; }
    #trb-pro-root .trb-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }

    /* 現代開關列 */
    #trb-pro-root .trb-switch-row {
      display: flex; justify-content: space-between; align-items: center;
      padding: 5px 2px; font-size: 12px; color: #dee2e6; cursor: pointer;
    }
    #trb-pro-root .trb-switch-row input { width: 15px; height: 15px; accent-color: #339af0; cursor: pointer; }

    /* 訊息底欄 */
    #trb-pro-root .trb-status-bar {
      padding: 7px 12px;
      background: rgba(0, 0, 0, 0.28);
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      font-size: 11.5px;
      min-height: 31px;
      display: flex;
      align-items: center;
      word-break: break-word;
    }

    /* 佇列與日誌清單 */
    #trb-pro-root .trb-list-box {
      max-height: 210px; overflow-y: auto; border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 8px; background: #14161a; margin-top: 7px;
    }
    #trb-pro-root .trb-list-item {
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
      padding: 5px 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); font-size: 11.5px;
    }
    #trb-pro-root .trb-list-item:last-child { border-bottom: none; }
    #trb-pro-root .trb-link {
      color: #74c0fc; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;
    }
    #trb-pro-root .trb-link:hover { text-decoration: underline; }
    #trb-pro-root .trb-dropzone-active { border-color: #339af0 !important; background: rgba(51, 154, 240, 0.12) !important; }
    #trb-pro-root .trb-field-label { display: block; font-size: 11px; color: #adb5bd; margin-bottom: 3px; }
  `;
  document.head.appendChild(styleEl);

  const SHIELD_SVG = `<svg viewBox="0 0 64 64" width="19" height="19" aria-hidden="true" style="flex-shrink:0;border-radius:5px">
    <rect width="64" height="64" rx="14" fill="#141517"/>
    <path d="M32 8L52 16V31C52 44.2 43.4 53.6 32 57C20.6 53.6 12 44.2 12 31V16L32 8Z" fill="#e03131"/>
    <circle cx="32" cy="31" r="11" fill="none" stroke="#fff" stroke-width="4.5"/>
    <line x1="24.5" y1="38.5" x2="39.5" y2="23.5" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
  </svg>`;

  const panel = document.createElement('div');
  panel.id = 'trb-pro-root';
  panel.innerHTML = `
    <div class="trb-pill" id="trb-pill" title="點擊展開檢舉＋封鎖 Pro 工作台">
      ${SHIELD_SVG}
      <span class="trb-dot" id="trb-pill-dot"></span>
      <span id="trb-pill-text" style="font-weight:700;font-size:12px">Pro</span>
    </div>

    <div class="trb-shell" id="trb-shell">
      <div class="trb-header" id="trb-drag-handle" title="按住拖曳移動位置；雙擊重置回右下角">
        <div class="trb-brand">
          ${SHIELD_SVG}
          <span>檢舉＋封鎖 Pro</span>
          <span class="trb-ver">v${escapeHtml(VERSION)}</span>
        </div>
        <div>
          <button class="trb-icon-btn" id="trb-min" title="收合為膠囊">－</button>
        </div>
      </div>

      <div class="trb-tabs">
        <button class="trb-tab" data-tab="control">操作</button>
        <button class="trb-tab" data-tab="queue">佇列 <span id="trb-tab-qcount"></span></button>
        <button class="trb-tab" data-tab="risk">風控</button>
        <button class="trb-tab" data-tab="logs">日誌</button>
      </div>

      <div class="trb-content">
        <!-- TAB 1: 操作主控台 -->
        <div class="trb-pane" data-pane="control">
          <div class="trb-metrics">
            <span id="trb-stats-text"></span>
            <span class="trb-sr-pill" id="trb-sr-pill">尚無紀錄</span>
          </div>
          <div class="trb-progress-track"><div class="trb-progress-fill" id="trb-progress-bar"></div></div>

          <div class="trb-card">
            <div class="trb-card-top">
              <div class="trb-handle" id="trb-cur-handle">未在個人主頁</div>
              <span class="trb-badge trb-b-muted" id="trb-page-badge">待命</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:5px">
              <div id="trb-cur-note" style="font-size:11.5px;color:#adb5bd;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1"></div>
              <button class="trb-btn trb-btn-sm" id="trb-add-wl-cur" style="display:none" title="把目前帳號加入白名單，避免誤封">＋白名單</button>
            </div>
          </div>

          <div class="trb-stepper">
            <div class="trb-stepper-step">1.開選單</div>
            <div class="trb-stepper-step">2.檢舉</div>
            <div class="trb-stepper-step">3.封鎖</div>
            <div class="trb-stepper-step">4.驗證</div>
          </div>

          <div id="trb-step-bar">
            <div id="trb-step-label" style="margin-bottom:6px;font-weight:600"></div>
            <div class="trb-row">
              <button id="trb-step-ok" class="trb-btn trb-btn-ok" style="flex:1">確認點擊 (Enter)</button>
              <button id="trb-step-cancel" class="trb-btn">取消 (Esc)</button>
            </div>
          </div>

          <div style="margin-bottom:7px">
            <select id="trb-reason">
              ${REASONS.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.label)}</option>`).join('')}
            </select>
          </div>

          <button id="trb-grab" class="trb-btn" style="width:100%;margin-bottom:7px;display:none">抓取這篇貼文列出的帳號</button>
          <button id="trb-fans" class="trb-btn" style="width:100%;margin-bottom:7px;display:none">抓取他的粉絲進佇列</button>
          <button id="trb-fans-stop" class="trb-btn trb-btn-warn" style="width:100%;margin-bottom:7px;display:none">停止抓粉絲（保留已抓結果）</button>

          <div class="trb-row" style="margin-bottom:6px">
            <button id="trb-rb" class="trb-btn trb-btn-danger" style="flex:1.4" title="快捷鍵 R">檢舉＋封鎖</button>
            <button id="trb-b" class="trb-btn" style="flex:1" title="快捷鍵 B">只封鎖</button>
          </div>
          <div class="trb-row" style="margin-bottom:8px">
            <button id="trb-skip" class="trb-btn" style="flex:1" title="快捷鍵 K：標記為已略過">略過 K</button>
            <button id="trb-next" class="trb-btn" style="flex:1" title="快捷鍵 J：跳下一個待處理">下一個 J</button>
            <button id="trb-stop-auto" class="trb-btn trb-btn-warn" style="display:none;flex:1.2">停止自動 (Esc)</button>
          </div>

          <div style="border-top:1px solid rgba(255,255,255,0.07);padding-top:6px">
            <label class="trb-switch-row"><span>逐步確認（紅框高亮每一步）</span><input type="checkbox" id="trb-step"></label>
            <label class="trb-switch-row"><span>自動連續處理（含隨機冷卻與熔斷）</span><input type="checkbox" id="trb-auto"></label>
            <label class="trb-switch-row"><span>自動模式只封鎖（不送檢舉）</span><input type="checkbox" id="trb-autob"></label>
            <label class="trb-switch-row" title="若名單備註含「詐騙/垃圾/霸凌/假帳號」等字眼，自動切換對應理由"><span>依備註自動匹配檢舉理由</span><input type="checkbox" id="trb-auto-reason"></label>
          </div>
        </div>

        <!-- TAB 2: 佇列管理 -->
        <div class="trb-pane" data-pane="queue">
          <textarea id="trb-list" rows="3" placeholder="貼上名單（支援拖放 .txt / .csv）：&#10;https://www.threads.com/@xxx 詐騙&#10;@yyy：垃圾洗版"></textarea>
          <div class="trb-row" style="margin-top:6px">
            <button id="trb-paste-load" class="trb-btn trb-btn-ok" style="flex:1">貼上並載入</button>
            <button id="trb-load" class="trb-btn" style="flex:1">載入文字框</button>
          </div>

          <div class="trb-row" style="margin-top:8px">
            <select id="trb-q-filter" style="flex:1">
              <option value="pending">待處理</option>
              <option value="failed">失敗</option>
              <option value="done">已處理</option>
              <option value="all">全部</option>
            </select>
            <input type="text" id="trb-q-search" placeholder="搜尋帳號/備註" style="flex:1.1">
          </div>

          <div class="trb-list-box" id="trb-q-list"></div>

          <div class="trb-row" style="margin-top:7px;flex-wrap:wrap">
            <button id="trb-retry-failed" class="trb-btn trb-btn-sm" style="flex:1">重試失敗 (0)</button>
            <button id="trb-export-csv" class="trb-btn trb-btn-sm">匯出 CSV</button>
            <button id="trb-copy-todo" class="trb-btn trb-btn-sm">複製待處理</button>
            <button id="trb-clear" class="trb-btn trb-btn-sm">清空</button>
          </div>
        </div>

        <!-- TAB 3: 風控與白名單 -->
        <div class="trb-pane" data-pane="risk">
          <div class="trb-grid-2">
            <div><span class="trb-field-label">冷卻最少 (秒, ≥${MIN_COOLDOWN_SEC})</span><input type="number" id="trb-cd-min" min="${MIN_COOLDOWN_SEC}" max="300"></div>
            <div><span class="trb-field-label">冷卻最多 (秒)</span><input type="number" id="trb-cd-max" min="${MIN_COOLDOWN_SEC}" max="600"></div>
            <div><span class="trb-field-label">單筆失敗自動重試</span><input type="number" id="trb-retries" min="0" max="3"></div>
            <div><span class="trb-field-label">連續失敗熔斷次數</span><input type="number" id="trb-max-fail" min="1" max="20"></div>
            <div><span class="trb-field-label">抓粉絲上限 (0不限)</span><input type="number" id="trb-max-fans" min="0" max="10000"></div>
            <div><span class="trb-field-label">每小時安全上限</span><input type="number" id="trb-hourly-lim" min="0" max="500"></div>
          </div>
          <div style="margin-top:8px">
            <span class="trb-field-label">白名單（絕不檢舉／封鎖，換行或逗號分隔）</span>
            <textarea id="trb-wl" rows="4" placeholder="@my_account&#10;@friend_account"></textarea>
          </div>
          <div class="trb-row" style="margin-top:7px">
            <button id="trb-save-settings" class="trb-btn trb-btn-ok" style="flex:1">儲存風控與白名單</button>
          </div>
          <div id="trb-hourly-info" style="margin-top:6px;font-size:11px;color:#adb5bd"></div>
        </div>

        <!-- TAB 4: 執行日誌與除錯 -->
        <div class="trb-pane" data-pane="logs">
          <div class="trb-row">
            <button id="trb-copy-debug" class="trb-btn trb-btn-sm" style="flex:1">複製除錯報告（不含個資）</button>
            <button id="trb-clear-logs" class="trb-btn trb-btn-sm">清空日誌</button>
          </div>
          <div class="trb-list-box" id="trb-log-list" style="max-height:240px"></div>
        </div>
      </div>

      <div class="trb-status-bar" id="trb-msg">就緒</div>
    </div>
  `;
  document.body.appendChild(panel);

  for (const ev of ['keydown', 'keyup', 'keypress', 'paste', 'input']) {
    panel.addEventListener(ev, (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.stopPropagation();
    });
  }

  function applyPanelPos() {
    if (state.panelPos && Number.isFinite(state.panelPos.left) && Number.isFinite(state.panelPos.top)) {
      const left = Math.min(Math.max(8, state.panelPos.left), Math.max(8, window.innerWidth - 140));
      const top = Math.min(Math.max(8, state.panelPos.top), Math.max(8, window.innerHeight - 60));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    } else {
      panel.style.left = 'auto';
      panel.style.top = 'auto';
      panel.style.right = '18px';
      panel.style.bottom = '18px';
    }
  }

  function applyMinimizedState() {
    panel.classList.toggle('is-minimized', Boolean(state.minimized));
  }

  function switchTab(tabName) {
    saveState((s) => ({ ...s, activeTab: tabName }));
    panel.querySelectorAll('.trb-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });
    panel.querySelectorAll('.trb-pane').forEach((pane) => {
      pane.classList.toggle('is-active', pane.dataset.pane === tabName);
    });
    if (tabName === 'queue') renderQueueList();
    if (tabName === 'logs') renderLogs();
  }

  (function setupDrag() {
    const handle = panel.querySelector('#trb-drag-handle');
    let dragging = false;
    let dx = 0;
    let dy = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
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
      if (e.target.closest('button')) return;
      saveState((s) => ({ ...s, panelPos: null }));
      applyPanelPos();
      msg('面板位置已重置回右下角', 'info');
    });
  })();

  // 支援直接拖放 .txt / .csv 到文字框匯入
  (function setupFileDrop() {
    const ta = panel.querySelector('#trb-list');
    ta.addEventListener('dragover', (e) => {
      e.preventDefault();
      ta.classList.add('trb-dropzone-active');
    });
    ta.addEventListener('dragleave', () => ta.classList.remove('trb-dropzone-active'));
    ta.addEventListener('drop', (e) => {
      e.preventDefault();
      ta.classList.remove('trb-dropzone-active');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        ta.value = String(reader.result || '');
        msg(`已讀取檔案 ${file.name}，請點「載入文字框」匯入`, 'ok');
      };
      reader.readAsText(file);
    });
  })();

  let busy = false;
  let grabbingFans = false;
  let lastErrorSummary = '';

  const MSG_COLORS = { info: '#74c0fc', ok: '#8ce99a', warn: '#ffd43b', err: '#ff8787' };

  function msg(text, type = 'info') {
    const el = panel.querySelector('#trb-msg');
    if (!el) return;
    el.style.color = MSG_COLORS[type] || MSG_COLORS.info;
    el.textContent = text;
  }

  function renderQueueList() {
    const box = panel.querySelector('#trb-q-list');
    if (!box) return;
    const filter = panel.querySelector('#trb-q-filter')?.value || 'pending';
    const query = (panel.querySelector('#trb-q-search')?.value || '').trim().toLowerCase();

    const rows = state.queue.filter((q) => {
      if (query && !q.handle.includes(query) && !(q.note || '').toLowerCase().includes(query)) return false;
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
      empty.style.cssText = 'padding:12px;opacity:.55;text-align:center';
      empty.textContent = '此分類目前沒有符合的帳號';
      box.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const q of rows.slice(0, 150)) {
      const row = document.createElement('div');
      row.className = 'trb-list-item';

      const link = document.createElement('a');
      link.className = 'trb-link';
      link.href = `/@${q.handle}`;
      const entry = getDoneEntry(state.done, q.handle);
      const tag = isWhitelisted(q.handle, state.whitelist)
        ? ' [白名單]'
        : entry
          ? ` [${entry.text}]`
          : '';
      link.textContent = `@${q.handle}${tag}`;
      link.title = q.note ? `@${q.handle} — ${q.note}` : `@${q.handle}`;
      row.appendChild(link);

      if (entry) {
        const resetBtn = document.createElement('button');
        resetBtn.className = 'trb-btn trb-btn-sm';
        resetBtn.textContent = '重設';
        resetBtn.onclick = () => {
          saveState((s) => ({ ...s, done: resetHandleDone(s.done, q.handle) }));
          render();
        };
        row.appendChild(resetBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'trb-btn trb-btn-sm';
      delBtn.textContent = '×';
      delBtn.title = '移出佇列';
      delBtn.onclick = () => {
        saveState((s) => ({ ...s, queue: removeFromQueue(s.queue, q.handle) }));
        render();
      };
      row.appendChild(delBtn);

      frag.appendChild(row);
    }

    if (rows.length > 150) {
      const more = document.createElement('div');
      more.style.cssText = 'padding:6px;opacity:.6;text-align:center;font-size:11px';
      more.textContent = `僅顯示前 150 筆（共 ${rows.length} 筆）`;
      frag.appendChild(more);
    }
    box.appendChild(frag);
  }

  function renderLogs() {
    const box = panel.querySelector('#trb-log-list');
    if (!box) return;
    box.textContent = '';
    const logs = [...(state.logs || [])].reverse();
    if (!logs.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:12px;opacity:.55;text-align:center';
      empty.textContent = '尚無執行日誌';
      box.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of logs) {
      const row = document.createElement('div');
      row.className = 'trb-list-item';
      row.style.color = MSG_COLORS[item.level] || '#ced4da';
      row.style.alignItems = 'flex-start';
      const t = document.createElement('span');
      t.style.cssText = 'opacity:.6;font-family:monospace;flex-shrink:0';
      t.textContent = item.time;
      const body = document.createElement('span');
      body.style.cssText = 'flex:1;word-break:break-word';
      body.textContent = item.text;
      row.append(t, body);
      frag.appendChild(row);
    }
    box.appendChild(frag);
  }

  function syncSettingsInputs() {
    const riskPane = panel.querySelector('[data-pane="risk"]');
    if (riskPane && riskPane.contains(document.activeElement)) return;
    panel.querySelector('#trb-cd-min').value = String(state.cooldownMinSec);
    panel.querySelector('#trb-cd-max').value = String(state.cooldownMaxSec);
    panel.querySelector('#trb-retries').value = String(state.autoRetries);
    panel.querySelector('#trb-max-fail').value = String(state.maxConsecutiveFailures);
    panel.querySelector('#trb-max-fans').value = String(state.maxGrabFollowers);
    panel.querySelector('#trb-hourly-lim').value = String(state.hourlySoftLimit);
    panel.querySelector('#trb-wl').value = state.whitelist.map((h) => '@' + h).join('\n');

    const recentHour = (state.actionTimestamps || []).filter((ts) => Date.now() - ts < 3600 * 1000).length;
    panel.querySelector('#trb-hourly-info').textContent =
      `近 1 小時已操作：${recentHour} 次${state.hourlySoftLimit > 0 ? ` / 上限 ${state.hourlySoftLimit} 次` : ''}`;
  }

  function render() {
    applyPanelPos();
    applyMinimizedState();

    // 同步目前分頁
    panel.querySelectorAll('.trb-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === state.activeTab);
    });
    panel.querySelectorAll('.trb-pane').forEach((pane) => {
      pane.classList.toggle('is-active', pane.dataset.pane === state.activeTab);
    });

    const h = currentHandle();
    const pageState = detectPageState();
    const stats = computeStats(state.queue, state.done, state.whitelist);
    const item = h ? state.queue.find((q) => q.handle === h) : null;
    const doneEntry = h ? getDoneEntry(state.done, h) : null;
    const whitelisted = h ? isWhitelisted(h, state.whitelist) : false;

    // 收合膠囊狀態
    panel.querySelector('#trb-pill-dot').classList.toggle('is-auto', Boolean(state.auto));
    panel.querySelector('#trb-pill-text').textContent =
      stats.effectiveTotal > 0
        ? `${stats.processedInQueue}/${stats.effectiveTotal}${state.auto ? ' 自動中' : ''}`
        : '檢舉＋封鎖 Pro';
    panel.querySelector('#trb-shell').classList.toggle('is-auto-running', Boolean(state.auto));
    panel.querySelector('#trb-tab-qcount').textContent = stats.pending > 0 ? `(${stats.pending})` : '';

    // 進度、ETA 與成功率徽章
    const avgSec = (state.cooldownMinSec + state.cooldownMaxSec) / 2 + 4;
    const etaMin = Math.ceil((stats.pending * avgSec) / 60);
    panel.querySelector('#trb-stats-text').textContent =
      `待處理 ${stats.pending} · 完成 ${stats.completed + stats.blocked}${stats.pending > 0 ? ` · 約 ${etaMin} 分` : ''}`;

    const srPill = panel.querySelector('#trb-sr-pill');
    if (stats.successRatePct !== null) {
      srPill.textContent = `成功率 ${stats.successRatePct}% (${stats.completed + stats.blocked}/${stats.totalAttempts})`;
      srPill.classList.toggle('is-warn', stats.successRatePct < 90);
    } else {
      srPill.textContent = '尚無紀錄';
      srPill.classList.remove('is-warn');
    }

    const pct = stats.effectiveTotal > 0 ? Math.round((stats.processedInQueue / stats.effectiveTotal) * 100) : 0;
    panel.querySelector('#trb-progress-bar').style.width = `${pct}%`;

    // 目前帳號卡片
    const handleEl = panel.querySelector('#trb-cur-handle');
    const badgeEl = panel.querySelector('#trb-page-badge');
    const noteEl = panel.querySelector('#trb-cur-note');
    const addWlBtn = panel.querySelector('#trb-add-wl-cur');

    if (h) {
      handleEl.textContent = `@${h}`;
      addWlBtn.style.display = whitelisted ? 'none' : '';
      if (whitelisted) {
        badgeEl.className = 'trb-badge trb-b-wl';
        badgeEl.textContent = '白名單保護';
      } else if (doneEntry) {
        badgeEl.className = `trb-badge ${
          doneEntry.status === 'failed'
            ? 'trb-b-fail'
            : doneEntry.status === 'done' || doneEntry.status === 'blocked'
              ? 'trb-b-ready'
              : 'trb-b-muted'
        }`;
        badgeEl.textContent = doneEntry.text.slice(0, 18);
      } else if (pageState === 'ready') {
        badgeEl.className = 'trb-badge trb-b-ready';
        badgeEl.textContent = '主頁就緒';
      } else if (pageState === 'already_blocked') {
        badgeEl.className = 'trb-badge trb-b-muted';
        badgeEl.textContent = '已封鎖過';
      } else if (pageState === 'not_found') {
        badgeEl.className = 'trb-badge trb-b-fail';
        badgeEl.textContent = '帳號不存在';
      } else {
        badgeEl.className = 'trb-badge trb-b-load';
        badgeEl.textContent = '載入中…';
      }

      if (item) {
        noteEl.textContent = item.note ? `備註：${item.note}` : '備註：未查證（請先確認）';
        noteEl.style.color = item.note ? '#dee2e6' : '#ffa94d';
      } else {
        noteEl.textContent = '此帳號目前不在佇列中';
        noteEl.style.color = '#868e96';
      }
    } else {
      handleEl.textContent = /\/post\//.test(location.pathname) ? '貼文頁面' : '未在個人主頁';
      badgeEl.className = 'trb-badge trb-b-muted';
      badgeEl.textContent = '待命';
      noteEl.textContent = /\/post\//.test(location.pathname)
        ? '可點擊下方按鈕抓取貼文內附的帳號連結'
        : '請打開任意帳號主頁或從「佇列」跳轉';
      noteEl.style.color = '#868e96';
      addWlBtn.style.display = 'none';
    }

    // 若啟用「依備註自動匹配檢舉理由」，顯示推薦理由
    const effectiveReasonId =
      state.autoMatchReason && item?.note
        ? inferReasonFromNote(item.note, state.reason)
        : resolveReason(state.reason).id;
    panel.querySelector('#trb-reason').value = effectiveReasonId;

    panel.querySelector('#trb-step').checked = state.stepMode;
    panel.querySelector('#trb-auto').checked = state.auto;
    panel.querySelector('#trb-autob').checked = state.autoBlockOnly;
    panel.querySelector('#trb-auto-reason').checked = state.autoMatchReason;

    const canAct = Boolean(h) && !whitelisted && !busy && !grabbingFans;
    panel.querySelector('#trb-rb').disabled = !canAct;
    panel.querySelector('#trb-b').disabled = !canAct;
    panel.querySelector('#trb-skip').disabled = !h || busy || grabbingFans;
    panel.querySelector('#trb-stop-auto').style.display = state.auto ? '' : 'none';

    panel.querySelector('#trb-grab').style.display = /\/post\//.test(location.pathname) ? '' : 'none';
    panel.querySelector('#trb-fans').style.display = h && !grabbingFans ? '' : 'none';
    panel.querySelector('#trb-fans-stop').style.display = grabbingFans ? '' : 'none';

    const retryBtn = panel.querySelector('#trb-retry-failed');
    retryBtn.textContent = `重試失敗 (${stats.failed})`;
    retryBtn.disabled = stats.failed === 0;

    syncSettingsInputs();
    if (state.activeTab === 'queue') renderQueueList();
    if (state.activeTab === 'logs') renderLogs();
  }

  // =========================================================================
  // 8. 互動事件與執行主控流程（含單筆自動重試＋熔斷）
  // =========================================================================
  panel.querySelector('#trb-min').onclick = () => {
    saveState((s) => ({ ...s, minimized: true }));
    applyMinimizedState();
  };
  panel.querySelector('#trb-pill').onclick = () => {
    saveState((s) => ({ ...s, minimized: false }));
    applyMinimizedState();
    render();
  };

  panel.querySelectorAll('.trb-tab').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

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
    msg(state.autoBlockOnly ? '自動模式切換為：只封鎖（不檢舉）' : '自動模式切換為：檢舉＋封鎖', 'info');
  };
  panel.querySelector('#trb-auto-reason').onchange = (e) => {
    saveState((s) => ({ ...s, autoMatchReason: e.target.checked }));
    render();
    msg(state.autoMatchReason ? '已開啟依備註自動匹配理由' : '已關閉依備註自動匹配理由', 'info');
  };

  panel.querySelector('#trb-add-wl-cur').onclick = () => {
    const h = currentHandle();
    if (!h) return;
    saveState((s) => ({
      ...s,
      whitelist: [...new Set([...s.whitelist, h])],
      done: resetHandleDone(s.done, h),
    }));
    addLog(`將 @${h} 加入白名單保護`, 'ok');
    render();
    msg(`已將 @${h} 加入白名單，不會再對其操作`, 'ok');
  };

  panel.querySelector('#trb-rb').onclick = () => run(true);
  panel.querySelector('#trb-b').onclick = () => run(false);
  panel.querySelector('#trb-skip').onclick = skip;
  panel.querySelector('#trb-next').onclick = next;
  panel.querySelector('#trb-stop-auto').onclick = () => setAuto(false, '已手動停止自動模式');

  panel.querySelector('#trb-grab').onclick = () => {
    const grabbed = grabFromPost();
    let res;
    saveState((s) => {
      res = enqueueItems(s.queue, s.whitelist, grabbed);
      return { ...s, queue: res.queue };
    });
    addLog(`貼文抓取新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, 'ok');
    render();
    msg(`貼文抓取：新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, res.added > 0 ? 'ok' : 'info');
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
      addLog(`抓粉絲新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, 'ok');
      render();
      msg(`粉絲新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）。請確認後再檢舉。`, 'ok');
    } catch (e) {
      lastErrorSummary = e.message;
      addLog(`抓粉絲失敗：${e.message}`, 'err');
      msg(e.message, 'err');
    } finally {
      grabbingFans = false;
      stopGrabbing = false;
      render();
    }
  };

  panel.querySelector('#trb-fans-stop').onclick = () => {
    stopGrabbing = true;
    msg('正在停止抓粉絲，保留已抓到的帳號…', 'warn');
  };

  function importListText(text) {
    const parsed = parseList(text);
    if (!parsed.length) {
      msg('沒有解析到任何有效帳號', 'warn');
      return false;
    }
    let res;
    saveState((s) => {
      res = enqueueItems(s.queue, s.whitelist, parsed);
      return { ...s, queue: res.queue };
    });
    addLog(`匯入名單：新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, 'ok');
    render();
    msg(`新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}）`, 'ok');
    return true;
  }

  panel.querySelector('#trb-paste-load').onclick = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (importListText(clip)) panel.querySelector('#trb-list').value = '';
    } catch {
      const txt = prompt('瀏覽器阻擋直接讀剪貼簿，請把名單貼在這裡：') || '';
      importListText(txt);
    }
  };

  panel.querySelector('#trb-load').onclick = () => {
    const ta = panel.querySelector('#trb-list');
    let text = ta.value;
    if (!parseList(text).length) {
      text = prompt('把名單貼在這裡（一行一個，或全部擠在一行也可以）：') || '';
    }
    if (importListText(text)) ta.value = '';
  };

  panel.querySelector('#trb-q-filter').onchange = renderQueueList;
  panel.querySelector('#trb-q-search').oninput = renderQueueList;

  panel.querySelector('#trb-retry-failed').onclick = () => {
    let count = 0;
    saveState((s) => {
      const res = retryFailed(s.done);
      count = res.retried;
      return { ...s, done: res.done, consecutiveFailures: 0 };
    });
    addLog(`重試失敗帳號：${count} 人重新排回待處理`, 'info');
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
      msg('目前沒有待處理帳號', 'warn');
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      msg(`已複製 ${txt.split('\n').length} 筆待處理名單`, 'ok');
    } catch {
      prompt('瀏覽器阻擋自動複製，請手動複製：', txt);
    }
  };

  panel.querySelector('#trb-clear').onclick = () => {
    if (!confirm('清空佇列和已處理紀錄？（保留白名單與風控設定，同時關閉自動模式）')) return;
    saveState((s) => ({ ...s, queue: [], done: {}, auto: false, consecutiveFailures: 0 }), { replace: true });
    addLog('清空佇列與處理紀錄', 'warn');
    render();
    msg('已清空佇列與紀錄，並關閉自動模式', 'info');
  };

  panel.querySelector('#trb-save-settings').onclick = () => {
    const minSec = clampNumber(panel.querySelector('#trb-cd-min').value, MIN_COOLDOWN_SEC, 300, DEFAULT_COOLDOWN_MIN_SEC);
    const maxSec = clampNumber(panel.querySelector('#trb-cd-max').value, minSec, 600, Math.max(minSec, DEFAULT_COOLDOWN_MAX_SEC));
    const retries = clampNumber(panel.querySelector('#trb-retries').value, 0, 3, DEFAULT_AUTO_RETRIES);
    const maxFail = clampNumber(panel.querySelector('#trb-max-fail').value, 1, 20, DEFAULT_MAX_FAILURES);
    const maxFans = clampNumber(panel.querySelector('#trb-max-fans').value, 0, 10000, DEFAULT_MAX_GRAB_FOLLOWERS);
    const hourlyLim = clampNumber(panel.querySelector('#trb-hourly-lim').value, 0, 500, DEFAULT_HOURLY_SOFT_LIMIT);
    const wl = parseWhitelist(panel.querySelector('#trb-wl').value);

    saveState(
      (s) => ({
        ...s,
        cooldownMinSec: minSec,
        cooldownMaxSec: maxSec,
        autoRetries: retries,
        maxConsecutiveFailures: maxFail,
        maxGrabFollowers: maxFans,
        hourlySoftLimit: hourlyLim,
        whitelist: wl,
      }),
      { replace: true }
    );
    addLog(`更新風控設定：冷卻 ${minSec}-${maxSec}s、重試 ${retries}、熔斷 ${maxFail}、白名單 ${wl.length} 人`, 'ok');
    render();
    msg('風控設定與白名單已儲存', 'ok');
  };

  panel.querySelector('#trb-clear-logs').onclick = () => {
    saveState((s) => ({ ...s, logs: [] }), { replace: true });
    renderLogs();
    msg('已清空日誌', 'info');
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
      pageState: detectPageState(),
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      menuCandidates: collectProfileMenuCandidates().map((c) => c.strategy),
      stats: computeStats(state.queue, state.done, state.whitelist),
      settings: {
        reason: state.reason,
        cooldown: [state.cooldownMinSec, state.cooldownMaxSec],
        autoRetries: state.autoRetries,
        maxConsecutiveFailures: state.maxConsecutiveFailures,
      },
      lastError: lastErrorSummary || null,
    };
    const text = JSON.stringify(info, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      msg('已複製去識別化除錯報告', 'ok');
    } catch {
      prompt('除錯報告（不含個資）：', text);
    }
  };

  function setAuto(on, reasonMsg) {
    saveState((s) => ({
      ...s,
      auto: on,
      consecutiveFailures: on ? 0 : s.consecutiveFailures,
    }));
    addLog(on ? '開啟自動連續模式' : `停止自動連續模式${reasonMsg ? `（${reasonMsg}）` : ''}`, on ? 'info' : 'warn');
    render();
    msg(reasonMsg || (on ? '自動模式已開啟（隨機冷卻＋熔斷保護，Esc 停）' : '自動模式已停止'), on ? 'info' : 'warn');
  }

  function recordDone(handle, status, text, { updateCooldown = false, resetFailures = false, countAction = false } = {}) {
    const h = normalizeHandle(handle);
    const now = Date.now();
    saveState((s) => ({
      ...s,
      done: { ...s.done, [h]: { status, text, at: now } },
      lastAction: updateCooldown ? now : s.lastAction,
      nextCooldownMs: updateCooldown
        ? computeNextCooldownMs(s.cooldownMinSec, s.cooldownMaxSec)
        : s.nextCooldownMs,
      actionTimestamps: countAction ? [...(s.actionTimestamps || []), now].slice(-200) : s.actionTimestamps,
      consecutiveFailures: resetFailures ? 0 : s.consecutiveFailures,
    }));
  }

  async function executeSingleAttempt(withReport, reasonId) {
    let blockedViaShortcut = false;
    if (withReport) {
      msg(`檢舉中（${resolveReason(reasonId).shortLabel}）…`, 'info');
      const rep = await doReportWizard(reasonId, { allowBlockShortcut: true });
      if (rep.alreadyBlocked) return { status: 'blocked', text: '已經封鎖過' };
      blockedViaShortcut = rep.blockedViaShortcut;
    }

    if (blockedViaShortcut) {
      return { status: 'done', text: `已檢舉（${resolveReason(reasonId).shortLabel}）＋已封鎖` };
    }

    msg('封鎖並驗證中…', 'info');
    const blockRes = await doBlock();
    const text = withReport ? `已檢舉（${resolveReason(reasonId).shortLabel}）＋${blockRes.text}` : blockRes.text;
    return { status: blockRes.status, text };
  }

  async function run(withReport) {
    const h = currentHandle();
    if (busy || grabbingFans || !h) return;

    if (isWhitelisted(h, state.whitelist)) {
      msg(`@${h} 在白名單中，已拒絕操作`, 'warn');
      return;
    }

    // 檢查每小時安全上限
    if (state.hourlySoftLimit > 0) {
      const recentCount = (state.actionTimestamps || []).filter((ts) => Date.now() - ts < 3600 * 1000).length;
      if (recentCount >= state.hourlySoftLimit) {
        if (state.auto) setAuto(false, `已達每小時安全上限（${recentCount}/${state.hourlySoftLimit}），已自動暫停以保護帳號`);
        else msg(`已達每小時安全上限（${recentCount}/${state.hourlySoftLimit}），建議稍作休息或於「風控」分頁調整`, 'warn');
        return;
      }
    }

    if (isAlreadyBlockedPage()) {
      recordDone(h, 'blocked', '已經封鎖過', { resetFailures: true });
      addLog(`@${h} 已經封鎖過，跳過`, 'info');
      render();
      const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
      if (peek.handle) {
        msg('此帳號已經封鎖過，1 秒後跳下一個…', 'info');
        await sleep(1000);
        next();
      } else {
        msg('此帳號已經封鎖過', 'info');
      }
      return;
    }

    const cooldownMs = state.nextCooldownMs || state.cooldownMinSec * 1000;
    const wait = state.lastAction + cooldownMs - Date.now();
    if (wait > 0) {
      msg(`冷卻中，${Math.ceil(wait / 1000)} 秒後再操作`, 'warn');
      return;
    }

    const item = state.queue.find((q) => q.handle === h);
    const chosenReasonId =
      state.autoMatchReason && item?.note
        ? inferReasonFromNote(item.note, state.reason)
        : resolveReason(state.reason).id;

    busy = true;
    setStage(1);
    render();

    const maxAttempts = state.stepMode && !state.auto ? 1 : 1 + (state.autoRetries || 0);
    let lastErr = null;

    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const result = await executeSingleAttempt(withReport, chosenReasonId);
          setStage(4);
          recordDone(h, result.status, result.text, {
            updateCooldown: true,
            resetFailures: true,
            countAction: true,
          });
          addLog(`@${h} ${result.text}${attempt > 1 ? `（第 ${attempt} 次重試成功）` : ''}`, 'ok');
          render();

          const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
          if (peek.handle) {
            const delayMs = randomBetween(1100, 2000);
            msg(`完成！下次冷卻 ${Math.round(state.nextCooldownMs / 1000)} 秒，即將跳下一個…`, 'ok');
            await sleep(delayMs);
            next();
          } else {
            if (state.auto) setAuto(false, '佇列已全部處理完成，自動模式已停止');
            else msg('完成（佇列已無其他待處理帳號）', 'ok');
          }
          return;
        } catch (err) {
          lastErr = err;
          if (err instanceof UserCancelledError || err instanceof RateLimitError) throw err;
          await dismissOverlays();
          if (attempt < maxAttempts) {
            addLog(`@${h} 第 ${attempt} 次失敗（${err.message}），1.2 秒後自動重試…`, 'warn');
            msg(`遇暫時錯誤，1.2 秒後自動重試（${attempt}/${maxAttempts - 1}）…`, 'warn');
            await sleep(1200);
          }
        }
      }
      throw lastErr;
    } catch (e) {
      lastErrorSummary = e.message;
      if (e instanceof UserCancelledError) {
        msg(e.message, 'warn');
      } else if (e instanceof RateLimitError) {
        addLog(`⚠ 限流熔斷：${e.message}`, 'err');
        setAuto(false, `⚠ ${e.message} — 已立即停止自動模式保護帳號！`);
      } else if (state.auto) {
        recordDone(h, 'failed', `失敗：${e.message}`);
        let failures = 0;
        saveState((s) => {
          failures = (s.consecutiveFailures || 0) + 1;
          return { ...s, consecutiveFailures: failures };
        });
        addLog(`@${h} 失敗（連敗 ${failures}/${state.maxConsecutiveFailures}）：${e.message}`, 'err');
        render();

        if (failures >= state.maxConsecutiveFailures) {
          setAuto(false, `⚠ 已連續失敗 ${failures} 次，觸發熔斷並暫停自動模式！`);
        } else {
          msg(`${e.message}（連敗 ${failures}/${state.maxConsecutiveFailures}），跳下一個…`, 'err');
          await sleep(1500);
          next();
        }
      } else {
        addLog(`@${h} 失敗：${e.message}`, 'err');
        msg(e.message, 'err');
      }
    } finally {
      clearStepPrompt(false);
      setStage(0);
      busy = false;
      render();
    }
  }

  function next() {
    const h = currentHandle();
    if (h && !getDoneEntry(state.done, h) && !isWhitelisted(h, state.whitelist) && isAlreadyBlockedPage()) {
      recordDone(h, 'blocked', '已經封鎖過');
    }

    const picked = pickNextHandle(state.queue, state.done, state.whitelist, h);
    if (!picked.handle) {
      if (picked.isCurrentOnly) {
        msg(`佇列裡只剩目前這個 @${h} 待處理`, 'info');
      } else if (state.auto) {
        setAuto(false, '佇列已全部處理完，自動模式已停止');
      } else {
        msg('佇列已全部處理完', 'ok');
      }
      return;
    }
    location.href = `/@${picked.handle}`;
  }

  function skip() {
    const h = currentHandle();
    if (busy || grabbingFans || !h) return;
    recordDone(h, 'skipped', '已略過');
    addLog(`@${h} 已略過`, 'info');
    render();
    next();
  }

  // 全域快捷鍵（完整排除修飾鍵與輸入狀態）
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;

    if (e.key === 'Escape') {
      if (pendingStepResolve) { clearStepPrompt(false); return; }
      if (grabbingFans) { stopGrabbing = true; msg('正在停止抓粉絲…', 'warn'); return; }
      if (state.auto) { setAuto(false, '已按 Esc 停止自動模式'); return; }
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
    else if (k === 'r' && !state.auto) run(true);
    else if (k === 'b' && !state.auto) run(false);
  });

  // =========================================================================
  // 9. SPA 換頁監聽與頁面狀態排程（零 innerText Reflow）
  // =========================================================================
  let lastPath = location.pathname;
  let pageEnteredAt = Date.now();
  let skippingNotFound = false;
  let lastDetectedPageState = '';

  function onRouteChange() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    pageEnteredAt = Date.now();
    skippingNotFound = false;
    lastDetectedPageState = '';
    clearStepPrompt(false);
    setStage(0);
    state = mergeState(state, readStoredState());
    render();
  }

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

  setInterval(() => {
    onRouteChange();

    const h = currentHandle();
    const pState = detectPageState();
    if (pState !== lastDetectedPageState) {
      lastDetectedPageState = pState;
      render();
    }

    if (!h || busy || grabbingFans || skippingNotFound) return;

    const elapsed = Date.now() - pageEnteredAt;

    if (pState === 'not_found' && elapsed >= 900 && !getDoneEntry(state.done, h)) {
      skippingNotFound = true;
      recordDone(h, 'not_found', '帳號不存在');
      addLog(`@${h} 帳號不存在或已停權，自動跳過`, 'warn');
      render();
      msg('此帳號已不存在或停權，1.2 秒後跳下一個…', 'warn');
      setTimeout(next, 1200);
      return;
    }

    if (!state.auto) return;

    if (isWhitelisted(h, state.whitelist)) {
      msg(`@${h} 在白名單中，自動跳過…`, 'info');
      skippingNotFound = true;
      setTimeout(next, 900);
      return;
    }

    if (getDoneEntry(state.done, h) || !state.queue.some((q) => q.handle === h)) return;

    if (pState === 'rate_limited') {
      setAuto(false, '⚠ 偵測到 Threads 限流提示，已暫停自動模式');
      return;
    }

    // 耐心等待慢網載入最多 10 秒，大幅降低誤判失敗
    if (pState === 'loading' && elapsed < 10000) {
      msg(`自動模式：等待 @${h} 主頁就緒…（${Math.ceil((10000 - elapsed) / 1000)}s，Esc 停）`, 'info');
      return;
    }

    const cooldownMs = state.nextCooldownMs || state.cooldownMinSec * 1000;
    const wait = state.lastAction + cooldownMs - Date.now();
    if (wait > 0) {
      msg(`自動模式：冷卻倒數 ${Math.ceil(wait / 1000)} 秒後處理 @${h}（Esc 停）`, 'info');
      return;
    }

    run(!state.autoBlockOnly);
  }, 550);

  render();
})();
