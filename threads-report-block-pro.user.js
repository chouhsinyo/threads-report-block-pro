// ==UserScript==
// @name         Threads 檢舉＋封鎖小幫手 Pro
// @namespace    chouhsinyo/threads-report-block-pro
// @version      2.6.0
// @description  全新設計的 Threads 網頁版封鎖＋檢舉工作台（預設為只封鎖模式，支援獨立小視窗背景穩定執行）：一鍵開關啟用/停用、Shadow DOM 隔離介面、信心分數選單定位、狀態機檢舉引擎、MutationObserver 即時偵測與分片低記憶體儲存、自動重試與封鎖驗證、白名單與本人帳號保護、風控熔斷與多語系支援。
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0Ij48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzFmMjIyOCIvPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzExMTIxNiIvPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJzaGllbGQiIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjZmY2YjZiIi8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjYzkyYTJhIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9InVybCgjYmcpIi8+PHBhdGggZD0iTTMyIDhMNTIgMTZWMzFDNTIgNDQuMiA0My40IDUzLjYgMzIgNTdDMjAuNiA1My42IDEyIDQ0LjIgMTIgMzFWMTZMMzIgOFoiIGZpbGw9InVybCgjc2hpZWxkKSIvPjxjaXJjbGUgY3g9IjMyIiBjeT0iMzEiIHI9IjExIiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iNC4yIi8+PGxpbmUgeDE9IjI0LjUiIHkxPSIzOC41IiB4Mj0iMzkuNSIgeTI9IjIzLjUiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLXdpZHRoPSI0LjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvc3ZnPg==
// @downloadURL  https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js
// @updateURL    https://github.com/chouhsinyo/threads-report-block-pro/raw/main/threads-report-block-pro.user.js
// @match        https://www.threads.com/*
// @match        https://www.threads.net/*
// @match        https://threads.com/*
// @match        https://threads.net/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '2.6.0';
  const META_STORAGE_KEY = 'trb_pro_meta_v3';
  const QUEUE_STORAGE_KEY = 'trb_pro_queue_v3';
  const DONE_BUCKET_PREFIX = 'trb_pro_done_b';
  const DONE_BUCKET_COUNT = 32;
  const DIAG_STORAGE_KEY = 'trb_pro_diag_v1';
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
  const MAX_RECENT_FAILURES = 10;
  const MAX_DEBUG_LOGS = 25;
  const STAGE_NAMES = ['idle', 'open_menu', 'report', 'block', 'verify'];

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
    followActionPattern: /^(追蹤|追蹤對方|追蹤中|已追蹤|已要求|已提出要求|已送出要求|关注|回关|已关注|已请求|follow|follow back|following|requested)$/i,
    editProfile: ['編輯個人檔案', '编辑个人主页', '编辑主页', '编辑个人资料', 'Edit profile'],
    moreAriaPattern: /更多|更多選項|更多选项|\bmore\b/i,
    nonMenuAriaPattern: /instagram|通知|提醒|鈴鐺|铃铛|訂閱|订阅|靜音|静音|分享|轉發|转发|訊息|消息|私訊|私信|複製|复制|連結|链接|追蹤|关注|搜尋|搜索|返回|關閉|关闭|頭像|头像|驗證|验证|search|notif|bell|alert|remind|subscrib|mute|share|message|copy|link|follow|back|close|avatar|profile picture|verified/i,
    report: ['檢舉', '舉報', '举报', 'Report'],
    reportWithHandlePattern: /^(檢舉|舉報|举报|report)\s+@?[a-z0-9._]+$/i,
    block: ['封鎖', '拉黑', '屏蔽', 'Block'],
    blockWithHandlePattern: /^(封鎖|拉黑|屏蔽|block)\s+@?[a-z0-9._]+$/i,
    unblock: ['解除封鎖', '取消封鎖', '取消拉黑', '取消屏蔽', 'Unblock'],
    blockedNotice: [
      '你已封鎖',
      '已封鎖此帳號',
      '你已拉黑',
      '你已屏蔽',
      'You blocked',
      'This account is blocked',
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
    submitReport: ['提交檢舉', '送出檢舉', '提交举报', 'Submit report', '提交', '送出', 'Submit'],
    reportInfoHeaders: ['關於檢舉', '关于举报', 'About reporting'],
    nextStep: ['下一步', '繼續', '继续', 'Next', 'Continue'],
    reportSuccess: [
      '謝謝你的意見回饋',
      '謝謝你檢舉這個個人檔案',
      '感謝你的意見回饋',
      '感謝你檢舉這個個人檔案',
      '感謝你告知我們',
      '謝謝你告知我們',
      '謝謝你的檢舉',
      '感謝你的檢舉',
      '感謝你檢舉',
      '謝謝你檢舉',
      '已收到你的檢舉',
      '已提交檢舉',
      '感谢你的反馈',
      '感谢你举报此个人主页',
      '感谢你举报该个人资料',
      '感谢你告诉我们',
      '感谢你举报',
      '谢谢你举报',
      '已收到你的举报',
      'Thanks for letting us know',
      'Thanks for reporting this profile',
      'Thank you for reporting this profile',
      'Thanks for reporting',
      'Thank you for reporting',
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
  // 2. 純邏輯核心（零 DOM 依賴，100% 單元測試覆蓋）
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

  function getBlockActionMatchers() {
    return [...UI_TEXT.block, UI_TEXT.blockWithHandlePattern];
  }

  function getReportMenuMatchers() {
    return [...UI_TEXT.report, ...UI_TEXT.reportProfile, UI_TEXT.reportWithHandlePattern];
  }

  function matchBlockActionText(text) {
    return matchUiCandidates(text, getBlockActionMatchers());
  }

  function matchReportActionText(text) {
    return matchUiCandidates(text, getReportMenuMatchers());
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

  // =========================================================================
  // 自動模式動作鎖定（autoSession）：開啟自動時快照使用者選擇，執行期間不受任何設定切換影響，直到停止
  // =========================================================================
  const AUTO_MODES = ['block', 'report_block'];

  function normalizeAutoSession(raw) {
    if (!raw || typeof raw !== 'object' || !AUTO_MODES.includes(raw.mode)) return null;
    return {
      mode: raw.mode,
      reason: resolveReason(raw.reason).id,
      autoMatchReason: Boolean(raw.autoMatchReason),
      startedAt: Number(raw.startedAt) || 0,
      ownerTabId: typeof raw.ownerTabId === 'string' ? raw.ownerTabId.slice(0, 64) : '',
      runnerWindow: Boolean(raw.runnerWindow),
    };
  }

  // Snapshot the user's current choice (autoBlockOnly / reason / autoMatchReason / ownerTabId / runnerWindow) into a locked session
  function buildAutoSession(st, now = Date.now(), ownerTabId = '', { runnerWindow = false } = {}) {
    const src = st && typeof st === 'object' ? st : {};
    return {
      mode: src.autoBlockOnly === false ? 'report_block' : 'block',
      reason: resolveReason(src.reason).id,
      autoMatchReason: Boolean(src.autoMatchReason),
      startedAt: Number(now) || 0,
      ownerTabId: typeof ownerTabId === 'string' ? ownerTabId.slice(0, 64) : '',
      runnerWindow: Boolean(runnerWindow),
    };
  }

  // 獨立工作視窗 URL 與 hash token 解析（使用 URL hash 傳遞本機分頁識別，不會傳送給伺服器）
  function buildRunnerWindowUrl(origin, handle, runnerToken) {
    const safeOrigin = /^https:\/\/(?:www\.)?threads\.(?:com|net)$/i.test(String(origin || ''))
      ? String(origin)
      : 'https://www.threads.com';
    const h = normalizeHandle(handle);
    const token = String(runnerToken || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    if (!h) return '';
    return token ? `${safeOrigin}/@${h}#trb_runner=${token}` : `${safeOrigin}/@${h}`;
  }

  function parseRunnerHashToken(hash) {
    const raw = typeof hash === 'string' ? hash : '';
    const m = raw.match(/(?:^#|&)trb_runner=([A-Za-z0-9_-]{4,64})(?:&|$)/);
    return m ? m[1] : '';
  }

  // Session that must be in effect for a given state: null when auto is off; existing session kept when on
  function reconcileAutoSession(st, now = Date.now()) {
    if (!st || !st.auto || st.enabled === false) return null;
    return normalizeAutoSession(st.autoSession) || buildAutoSession(st, now);
  }

  // 自動模式只綁定開啟它的單一分頁；其他 Threads 分頁完全不自動跳頁、不搶鎖、不吃 Esc
  function isAutoOwnedByTab(st, tabSessionId) {
    if (!st || !st.auto || st.enabled === false) return false;
    const session = normalizeAutoSession(st.autoSession);
    if (!session || !session.ownerTabId) return true; // 向下相容舊版無 ownerTabId 的快照
    return Boolean(tabSessionId) && session.ownerTabId === tabSessionId;
  }

  function isAutoOwnedByOtherTab(st, tabSessionId) {
    if (!st || !st.auto || st.enabled === false) return false;
    const session = normalizeAutoSession(st.autoSession);
    return Boolean(session && session.ownerTabId && session.ownerTabId !== tabSessionId);
  }

  // The action auto mode performs. Reads ONLY the locked session, never the live checkboxes.
  function resolveAutoAction(st, note = '') {
    const session = normalizeAutoSession(st && st.autoSession) || buildAutoSession(st, 0);
    const withReport = session.mode === 'report_block';
    const reasonId =
      withReport && session.autoMatchReason && note ? inferReasonFromNote(note, session.reason) : session.reason;
    return { mode: session.mode, withReport, reasonId };
  }

  function describeAutoMode(mode) {
    return mode === 'report_block' ? '檢舉＋封鎖' : '只封鎖';
  }

  // =========================================================================
  // 背景分頁加速器（在「頁面主世界」執行）：Chrome 對隱藏分頁停止 requestAnimationFrame，
  // Threads 的 ⋯ 浮層選單與延遲元件依賴 rAF / requestIdleCallback / IntersectionObserver / document.visibilityState，
  // 背景分頁中按鈕 aria-expanded 會變 true，但浮層常因分頁隱藏而被延遲或阻擋掛載。
  // 僅在內容腳本設定 data-trb-boost（到期時間戳）且分頁真實隱藏時於 MAIN world 啟用：
  // 1. 每個 16ms 視窗最多以 MessageChannel 跑 3 個快速波次，超過改用 setTimeout 讓出 CPU（杜絕 100% CPU 忙等）；
  // 2. 監聽內容腳本轉發自 MV3 Service Worker 的 trb-boost-tick 事件，即使 setTimeout 被節流至 60 秒，最慢 400ms 仍必喚醒；
  // 3. 同步加速 requestIdleCallback，並於 boost 期間回報前景可見狀態（hidden=false, visibilityState='visible', hasFocus=true）；
  // 4. 包裝 IntersectionObserver.observe()，於 boost 期間非同步補發一次初始可見回報，避免 BaseContextualLayer 浮層永遠等待首次交集。
  // 此函式需以 toString() 注入主世界，不可引用外部變數。
  // =========================================================================
  function installHiddenTabBoost(win, doc) {
    if (!win || !doc || win.__trbHiddenTabBoost) return win && win.__trbHiddenTabBoost;
    const BOOST_ATTR = 'data-trb-boost';
    const TICK_EVENT = 'trb-boost-tick';
    const FRAME_MS = 16;
    const BURST_LIMIT = 3;
    const nativeRaf = typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame.bind(win) : null;
    const nativeCaf = typeof win.cancelAnimationFrame === 'function' ? win.cancelAnimationFrame.bind(win) : null;
    const nativeRic = typeof win.requestIdleCallback === 'function' ? win.requestIdleCallback.bind(win) : null;
    const nativeCic = typeof win.cancelIdleCallback === 'function' ? win.cancelIdleCallback.bind(win) : null;
    const nativeHasFocus = typeof doc.hasFocus === 'function' ? doc.hasFocus.bind(doc) : null;
    const NativeIO = typeof win.IntersectionObserver === 'function' ? win.IntersectionObserver : null;
    const perf = win.performance && typeof win.performance.now === 'function' ? win.performance : Date;
    const nowMs = () => (perf === Date ? Date.now() : perf.now());
    const ID_BASE = 0x40000000;
    const IDLE_ID_BASE = 0x50000000;
    let nextId = ID_BASE;
    let nextIdleId = IDLE_ID_BASE;
    let queue = new Map(); // id -> callback
    let idleQueue = new Map(); // id -> callback
    let flushScheduled = false;
    let delayTimer = null;
    let windowStartAt = 0;
    let windowBursts = 0;
    let channel = null;
    let spoofedVisibleNotified = false;
    const stats = { boostedFrames: 0, boostedCallbacks: 0, boostedIdleCallbacks: 0, boostedIntersections: 0 };

    // 保留真實 document.hidden / visibilityState 存取方式（相容真實 DOM 原型鏈與單元測試 plain object）
    const findDescriptor = (obj, prop) => {
      let cur = obj;
      while (cur) {
        const desc = Object.getOwnPropertyDescriptor(cur, prop);
        if (desc) return { desc, isOwn: cur === obj };
        cur = Object.getPrototypeOf(cur);
      }
      return null;
    };
    const hiddenInfo = findDescriptor(doc, 'hidden');
    const visInfo = findDescriptor(doc, 'visibilityState');
    let fallbackHidden = Boolean(doc.hidden);
    let fallbackVis = typeof doc.visibilityState === 'string' ? doc.visibilityState : fallbackHidden ? 'hidden' : 'visible';

    const isNativeHidden = () => {
      if (hiddenInfo && typeof hiddenInfo.desc.get === 'function') {
        return Boolean(hiddenInfo.desc.get.call(doc));
      }
      return fallbackHidden;
    };
    const getNativeVisibilityState = () => {
      if (visInfo && typeof visInfo.desc.get === 'function') {
        return visInfo.desc.get.call(doc);
      }
      return isNativeHidden() ? 'hidden' : fallbackVis || 'visible';
    };

    const isBoostOn = () => {
      if (!isNativeHidden()) return false;
      const raw = doc.documentElement ? doc.documentElement.getAttribute(BOOST_ATTR) : null;
      const until = Number(raw);
      return Number.isFinite(until) && until > Date.now();
    };

    // 僅在 boost 啟動且分頁真實隱藏時對 MAIN world 呈現可見狀態；一旦停止或切回前景立即還原原生值
    try {
      const hiddenDef = {
        configurable: true,
        get() {
          return isBoostOn() ? false : isNativeHidden();
        },
      };
      if (hiddenInfo && hiddenInfo.isOwn && !hiddenInfo.desc.get) {
        hiddenDef.set = (v) => {
          fallbackHidden = Boolean(v);
        };
      }
      Object.defineProperty(doc, 'hidden', hiddenDef);
    } catch {}
    try {
      const visDef = {
        configurable: true,
        get() {
          return isBoostOn() ? 'visible' : getNativeVisibilityState();
        },
      };
      if (visInfo && visInfo.isOwn && !visInfo.desc.get) {
        visDef.set = (v) => {
          fallbackVis = String(v);
        };
      }
      Object.defineProperty(doc, 'visibilityState', visDef);
    } catch {}
    if (nativeHasFocus) {
      try {
        doc.hasFocus = function hasFocus() {
          return isBoostOn() ? true : nativeHasFocus();
        };
      } catch {}
    }

    const notifyVisibleIfNeeded = () => {
      if (!isBoostOn()) {
        spoofedVisibleNotified = false;
        return;
      }
      if (spoofedVisibleNotified) return;
      spoofedVisibleNotified = true;
      try {
        if (typeof doc.dispatchEvent === 'function' && typeof win.Event === 'function') {
          doc.dispatchEvent(new win.Event('visibilitychange'));
        }
      } catch {}
    };

    const clearDelayTimer = () => {
      if (delayTimer !== null) {
        clearTimeout(delayTimer);
        delayTimer = null;
      }
    };

    const handOffToNative = () => {
      clearDelayTimer();
      flushScheduled = false;
      spoofedVisibleNotified = false;
      if (queue.size) {
        const pending = queue;
        queue = new Map();
        if (nativeRaf) {
          for (const cb of pending.values()) nativeRaf(cb);
        }
      }
      if (idleQueue.size) {
        const pendingIdle = idleQueue;
        idleQueue = new Map();
        if (nativeRic) {
          for (const cb of pendingIdle.values()) nativeRic(cb);
        } else {
          for (const cb of pendingIdle.values()) {
            setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 8 }), 0);
          }
        }
      }
    };

    const runBatch = (fromTick = false) => {
      flushScheduled = false;
      clearDelayTimer();
      if (!queue.size && !idleQueue.size) return;
      if (!isBoostOn()) {
        handOffToNative();
        return;
      }
      const t = nowMs();
      if (fromTick || t - windowStartAt >= FRAME_MS) {
        windowStartAt = t;
        windowBursts = 0;
      }
      if (!fromTick && windowBursts >= BURST_LIMIT) {
        const waitMs = Math.max(4, Math.ceil(FRAME_MS - (t - windowStartAt)));
        delayTimer = setTimeout(() => runBatch(true), waitMs);
        return;
      }
      windowBursts += 1;

      if (queue.size) {
        const batch = queue;
        queue = new Map();
        stats.boostedFrames += 1;
        if (doc.documentElement) {
          doc.documentElement.setAttribute('data-trb-boost-frames', String(stats.boostedFrames));
        }
        for (const cb of batch.values()) {
          stats.boostedCallbacks += 1;
          try {
            cb(t);
          } catch (err) {
            setTimeout(() => {
              throw err;
            }, 0);
          }
        }
      }

      if (idleQueue.size) {
        const idleBatch = idleQueue;
        idleQueue = new Map();
        const deadlineStart = nowMs();
        const deadline = {
          didTimeout: false,
          timeRemaining: () => Math.max(0, 12 - (nowMs() - deadlineStart)),
        };
        for (const cb of idleBatch.values()) {
          stats.boostedIdleCallbacks += 1;
          try {
            cb(deadline);
          } catch (err) {
            setTimeout(() => {
              throw err;
            }, 0);
          }
        }
        if (doc.documentElement) {
          doc.documentElement.setAttribute('data-trb-boost-idle', String(stats.boostedIdleCallbacks));
        }
      }
    };

    const scheduleFlush = () => {
      if (flushScheduled || delayTimer !== null) return;
      const t = nowMs();
      if (t - windowStartAt >= FRAME_MS) {
        windowStartAt = t;
        windowBursts = 0;
      }
      if (windowBursts >= BURST_LIMIT) {
        const waitMs = Math.max(4, Math.ceil(FRAME_MS - (t - windowStartAt)));
        delayTimer = setTimeout(() => runBatch(true), waitMs);
        return;
      }
      flushScheduled = true;
      if (!channel && typeof win.MessageChannel === 'function') {
        channel = new win.MessageChannel();
        channel.port1.onmessage = () => runBatch(false);
      }
      if (channel) channel.port2.postMessage(0);
      else setTimeout(() => runBatch(false), 0);
    };

    const raf = function requestAnimationFrame(cb) {
      if (typeof cb !== 'function' || !isBoostOn()) {
        return nativeRaf ? nativeRaf(cb) : setTimeout(() => cb(nowMs()), FRAME_MS);
      }
      nextId += 1;
      queue.set(nextId, cb);
      scheduleFlush();
      return nextId;
    };
    const caf = function cancelAnimationFrame(id) {
      if (typeof id === 'number' && id > ID_BASE && id < IDLE_ID_BASE && queue.has(id)) {
        queue.delete(id);
        return;
      }
      if (nativeCaf) nativeCaf(id);
    };
    const ric = function requestIdleCallback(cb, opts) {
      if (typeof cb !== 'function' || !isBoostOn()) {
        return nativeRic
          ? nativeRic(cb, opts)
          : setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 8 }), 1);
      }
      nextIdleId += 1;
      idleQueue.set(nextIdleId, cb);
      scheduleFlush();
      return nextIdleId;
    };
    const cic = function cancelIdleCallback(id) {
      if (typeof id === 'number' && id > IDLE_ID_BASE && idleQueue.has(id)) {
        idleQueue.delete(id);
        return;
      }
      if (nativeCic) nativeCic(id);
    };

    if (NativeIO) {
      const makeRect = (r) => ({
        top: Number(r && r.top) || 0,
        left: Number(r && r.left) || 0,
        bottom: Number(r && r.bottom) || 0,
        right: Number(r && r.right) || 0,
        width: Number(r && r.width) || 0,
        height: Number(r && r.height) || 0,
        x: Number(r && (r.x ?? r.left)) || 0,
        y: Number(r && (r.y ?? r.top)) || 0,
      });
      class BoostedIntersectionObserver {
        constructor(cb, options) {
          this._cb = typeof cb === 'function' ? cb : null;
          this._targets = new Set();
          this._native = new NativeIO((entries) => {
            if (this._cb) this._cb(entries, this);
          }, options);
        }
        get root() {
          return this._native.root;
        }
        get rootMargin() {
          return this._native.rootMargin;
        }
        get thresholds() {
          return this._native.thresholds;
        }
        observe(target) {
          this._native.observe(target);
          if (!target || !this._cb) return;
          this._targets.add(target);
          if (!isBoostOn()) return;
          Promise.resolve().then(() => {
            if (!isBoostOn() || !this._targets.has(target) || target.isConnected === false) return;
            const rawRect =
              typeof target.getBoundingClientRect === 'function'
                ? target.getBoundingClientRect()
                : { top: 0, left: 0, bottom: 1, right: 1, width: 1, height: 1, x: 0, y: 0 };
            const rect = makeRect(rawRect);
            const vw = Number(win.innerWidth) || 1280;
            const vh = Number(win.innerHeight) || 800;
            const isIntersecting =
              rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < vh && rect.left < vw;
            const zeroRect = { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
            const entry = {
              time: nowMs(),
              target,
              boundingClientRect: rect,
              intersectionRect: isIntersecting ? rect : zeroRect,
              rootBounds: { top: 0, left: 0, bottom: vh, right: vw, width: vw, height: vh, x: 0, y: 0 },
              intersectionRatio: isIntersecting ? 1 : 0,
              isIntersecting,
              isVisible: isIntersecting,
            };
            stats.boostedIntersections += 1;
            if (doc.documentElement) {
              doc.documentElement.setAttribute('data-trb-boost-io', String(stats.boostedIntersections));
            }
            try {
              this._cb([entry], this);
            } catch (err) {
              setTimeout(() => {
                throw err;
              }, 0);
            }
          });
        }
        unobserve(target) {
          this._targets.delete(target);
          this._native.unobserve(target);
        }
        disconnect() {
          this._targets.clear();
          this._native.disconnect();
        }
        takeRecords() {
          return this._native.takeRecords();
        }
      }
      try {
        win.IntersectionObserver = BoostedIntersectionObserver;
      } catch {}
    }

    win.requestAnimationFrame = raf;
    win.cancelAnimationFrame = caf;
    if (nativeRic) {
      win.requestIdleCallback = ric;
      win.cancelIdleCallback = cic;
    }
    const api = { isBoostOn, isNativeHidden, stats, flush: () => runBatch(true), BOOST_ATTR, TICK_EVENT };
    // Install marker readable from the isolated content-script world (proves the MAIN-world shim is live)
    try {
      if (doc.documentElement) doc.documentElement.setAttribute('data-trb-shim', '1');
    } catch {}
    try {
      Object.defineProperty(win, '__trbHiddenTabBoost', { value: api, configurable: true });
    } catch {
      win.__trbHiddenTabBoost = api;
    }
    // Return to native rAF/rIC as soon as the tab is truly visible again; wake pending queue on TRB_TICK
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', () => {
        if (!isNativeHidden()) handOffToNative();
      });
      doc.addEventListener(TICK_EVENT, () => {
        notifyVisibleIfNeeded();
        if (queue.size || idleQueue.size) runBatch(true);
      });
    }
    return api;
  }

  // 點擊 ⋯ 後新增的節點分流：選單是掛在 main 之外的浮層（portal），main 內新增的多半是貼文串延遲載入，
  // 兩者分開收集、各自設上限，避免貼文列塞滿緩衝區而漏掉真正的選單節點。
  function classifyAddedMenuNode(node, main, { outside, inside }, { outsideCap = 60, insideCap = 15 } = {}) {
    if (!node || node.nodeType !== 1) return 'skip';
    const effectiveMain = main && main.tagName !== 'BODY' ? main : null;
    if (effectiveMain && (node === effectiveMain || (typeof node.contains === 'function' && node.contains(effectiveMain)))) {
      return 'skip';
    }
    const inMain = Boolean(effectiveMain && typeof effectiveMain.contains === 'function' && effectiveMain.contains(node));
    if (inMain) {
      if (inside.length >= insideCap) return 'full';
      inside.push(node);
      return 'inside';
    }
    if (outside.length >= outsideCap) return 'full';
    outside.push(node);
    return 'outside';
  }

  // 規劃 ⋯ 候選按鈕的觸發步驟：
  // 1. 對首位高分表頭候選（或唯一候選），先嘗試原生 click；若完全沒開出浮層且未展開（aria-expanded 未變 true），
  //    再在同一顆按鈕上升級為 synthetic（hover 預熱 + 完整 pointer/mouse + click）與 keyboard（focus + Enter）。
  // 2. 若仍有其他候選，僅在表頭候選全數無效後作為備援嘗試。
  function buildMenuTriggerPlan(candidates, { isHidden = false } = {}) {
    const list = Array.isArray(candidates) ? candidates.slice(0, 3) : [];
    if (!list.length) return [];
    const plan = [];
    const primary = list[0];
    plan.push({
      candidateIdx: 0,
      triggerMode: 'click',
      waitMs: isHidden ? 3600 : 2000,
    });
    plan.push({
      candidateIdx: 0,
      triggerMode: 'synthetic',
      waitMs: isHidden ? 3600 : 2200,
      onlyWhenNoPortal: true,
    });
    plan.push({
      candidateIdx: 0,
      triggerMode: 'keyboard',
      waitMs: isHidden ? 2400 : 1600,
      onlyWhenNoPortal: true,
    });
    // 若第 1 顆已是高分粉絲同行表頭按鈕（>=100），其餘候選多半是貼文列 ⋯，只保留第 2 顆做最後備援
    const backupLimit = primary && Number(primary.score) >= 100 ? Math.min(2, list.length) : list.length;
    for (let idx = 1; idx < backupLimit; idx += 1) {
      plan.push({
        candidateIdx: idx,
        triggerMode: 'synthetic',
        waitMs: isHidden ? 2600 : 1800,
      });
    }
    return plan;
  }

  // 當同一顆按鈕前一次嘗試已出現浮層，或已把 aria-expanded 切為 "true"（代表 React 已收到點擊），
  // 絕不可再對同一顆按鈕直接補點（會把它 toggle 關成 false）。
  function shouldSkipSameCandidateRetry({ hadPortal = false, expAfter = null } = {}) {
    return Boolean(hadPortal || expAfter === 'true');
  }

  // 候選選單按鈕評分函式（純邏輯，方便測試）：防止誤點 IG / 鈴鐺 / 分享 / 切換鈕
  function scoreMenuCandidate({
    inFollowersRow,
    isRightmostInRow,
    hasMoreAria,
    hasThreeDotSvg,
    hasMenuPopupAttr = false,
    hasTogglePressed = false,
    isAnchor,
    ariaLabel,
  }) {
    if (isAnchor) return -100;
    if (hasTogglePressed) return -100;
    if (ariaLabel && UI_TEXT.nonMenuAriaPattern.test(ariaLabel)) return -100;
    // 僅在同一排但既非最右、也無「更多」標籤／三圓點 SVG／menu 屬性（典型為無標籤的鈴鐺／分享鈕）→ 明確排除
    if (inFollowersRow && !isRightmostInRow && !hasMoreAria && !hasThreeDotSvg && !hasMenuPopupAttr) {
      return -50;
    }
    let score = 0;
    if (inFollowersRow) score += 35;
    if (isRightmostInRow) score += 25;
    if (hasMoreAria) score += 50;
    if (hasThreeDotSvg) score += 45;
    if (hasMenuPopupAttr) score += 30;
    return score;
  }

  // 背景分頁 CSS 淡入動畫可能暫停在 opacity: 0 或尚未跑完 layout；
  // 僅於背景分頁且非 display:none / pointer-events:none 時，依呼叫端授權放寬可見判定
  function isVisibilityStyleAllowed(
    style,
    { isDocHidden = false, allowZeroOpacityWhenHidden = false, allowUnlaidOutWhenHidden = false } = {}
  ) {
    if (!style) return false;
    if (style.display === 'none') return false;
    if (style.visibility === 'hidden') {
      return Boolean(allowUnlaidOutWhenHidden && isDocHidden && style.pointerEvents !== 'none');
    }
    const opacity = parseFloat(style.opacity);
    if (opacity === 0) {
      if ((allowZeroOpacityWhenHidden || allowUnlaidOutWhenHidden) && isDocHidden && style.pointerEvents !== 'none') {
        return true;
      }
      return false;
    }
    return true;
  }

  // 同名對話框元素去重：真實按鈕永遠勝過標題／純文字，同層級以較靠下方者（底部送出按鈕）勝過頂部標題列
  function pickPreferredDialogEntry(existing, incoming) {
    if (!existing) return incoming;
    if (incoming.priority !== existing.priority) {
      return incoming.priority > existing.priority ? incoming : existing;
    }
    if (incoming.top !== existing.top) {
      return incoming.top > existing.top ? incoming : existing;
    }
    return existing;
  }

  // 全域快捷鍵事件過濾：僅回應真實使用者按鍵，絕不讓腳本內部 dismissOverlays() 派發的合成 Esc 中止自動模式
  function shouldHandleKeydownEvent(e, { isInternalDispatch = false } = {}) {
    if (!e || isInternalDispatch) return false;
    if (e.isComposing) return false;
    if (e.isTrusted === false) return false;
    return true;
  }

  // 狀態機純決策函式：根據目前最上層 Dialog 的可見文字、按鈕與是否已選取 radio 決定下一步
  function decideReportWizardAction(
    snapshot,
    reasonOrId,
    { wantBlockShortcut = false, triedBlockShortcut = false } = {}
  ) {
    const reason = resolveReason(reasonOrId);
    const dialogText = normalizeUiText(snapshot?.dialogText || '');
    const buttons = Array.isArray(snapshot?.buttons) ? snapshot.buttons : [];
    const hasSelectedOption = Boolean(snapshot?.hasSelectedOption);

    // 1. 最高優先：偵測限流
    if (UI_TEXT.rateLimit.some((kw) => dialogText.toLowerCase().includes(kw.toLowerCase()))) {
      return { action: 'rate_limit', label: '偵測到限流提示' };
    }

    // 2. 檢舉成功頁
    const isSuccessPage = UI_TEXT.reportSuccess.some((kw) =>
      dialogText.toLowerCase().includes(normalizeUiText(kw).toLowerCase())
    );
    if (isSuccessPage) {
      if (wantBlockShortcut && !triedBlockShortcut) {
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
    const infoHeaders = [...(reason.infoHeaders || []), ...(UI_TEXT.reportInfoHeaders || [])];
    if (infoHeaders.some((hdr) => dialogText.toLowerCase().includes(normalizeUiText(hdr).toLowerCase()))) {
      const reportSubmitBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.report));
      if (reportSubmitBtn) {
        return { action: 'click', targetText: reportSubmitBtn, label: '說明頁「檢舉」（送出）' };
      }
    }

    // 4. 若已選中 radio 選項且畫面上有「下一步 / Next」按鈕，按「下一步」
    if (hasSelectedOption) {
      const nextBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.nextStep));
      if (nextBtn) {
        return { action: 'click', targetText: nextBtn, label: `確認下一步（${nextBtn}）` };
      }
    }

    // 5. 畫面上已直接出現使用者選擇的目標理由（支援跳過中間頁的 A/B test）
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

    // 6. 第一層：檢舉個人檔案
    const reportProfileBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.reportProfile));
    if (reportProfileBtn) {
      return { action: 'click', targetText: reportProfileBtn, label: '檢舉個人檔案' };
    }

    // 7. 第二層：該帳號發佈的內容不應該顯示在 Threads 上（非 directOnFirstPage 理由才進這層）
    if (!reason.directOnFirstPage) {
      const shouldntBtn = buttons.find((b) => matchUiCandidates(b, UI_TEXT.shouldntBeOnThreads));
      if (shouldntBtn) {
        return { action: 'click', targetText: shouldntBtn, label: '內容不應該顯示在 Threads 上' };
      }
    }

    // 8. 兜底：若說明／確認頁沒有上層選單與理由選項，但有真實可點擊的「檢舉 / Report」送出鈕
    if (dialogText.length > 25) {
      const fallbackReportSubmit = buttons.find((b) => matchUiCandidates(b, UI_TEXT.report));
      if (fallbackReportSubmit) {
        return { action: 'click', targetText: fallbackReportSubmit, label: '確認「檢舉」（送出）' };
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

  const NON_HANDLE_EXT_RE =
    /\.(?:com|net|org|io|co|gov|edu|tw|jp|uk|de|cn|txt|csv|json|xml|pdf|png|jpe?g|gif|webp|mp4|mov|zip|html?|css|js|ts|py|md|log)$/i;

  // 僅用於「冒號標題（如 Note: 這是名單、List：待封鎖）」與「兩詞英文短語（如 hello, world）」判斷，
  // 不影響空白分隔＋中文備註（如 "Spammer 洗版"、"test 洗版"）。
  const HEADING_COLON_WORDS = new Set([
    'note', 'notes', 'list', 'todo', 'title', 'subject', 'reason', 'reasons',
    'account', 'accounts', 'user', 'users', 'handle', 'handles', 'profile', 'profiles',
    'link', 'links', 'url', 'urls', 'source', 'info', 'date', 'time', 'updated', 'update',
    'warning', 'error', 'status', 'detail', 'details', 'report', 'block', 'blocked',
    'example', 'sample',
  ]);

  const ENGLISH_PHRASE_PAIR_WORDS = new Set([
    'hello', 'hi', 'hey', 'thanks', 'thank', 'sorry', 'yes', 'no', 'ok', 'okay', 'please', 'world',
  ]);

  const CSV_HEADER_TOKENS = new Set([
    'handle', 'handles', 'username', 'usernames', 'account', 'accounts', 'user', 'users',
    'url', 'urls', 'link', 'links', 'note', 'notes', 'memo', 'remark', 'reason',
    'status', 'state', 'detail', 'details', 'processed_at', 'created_at', 'added_at', 'date', 'time', 'id', 'name',
  ]);

  const NON_ASCII_NOTE_RE = /[^\x00-\x7F]/;

  function isLikelyBareHandle(candidate, sep = '', tail = '', line = '') {
    if (!candidate) return false;
    // 排除編號（1.）、純數字＋日期/斜線、純數字版本號/IP（2026.11.01）、v2.3.0 等
    if (/^\d+\.?$/.test(candidate)) return false;
    if (/^\d+(?:\.\d+)+$/.test(candidate)) return false;
    if (/^v\d+(?:\.\d+)+$/i.test(candidate)) return false;
    if (/^[_.-]+$/.test(candidate)) return false;
    if (NON_HANDLE_EXT_RE.test(candidate)) return false;

    const cleanTail = String(tail || '').trim();
    const hasTrailingContent = cleanTail.length > 0;
    const isColonSep = /[:：]/.test(sep);

    // 結尾只有冒號（例如 "Accounts:"、"Todo:"）屬於標題而非帳號
    if (!hasTrailingContent && isColonSep) return false;

    if (hasTrailingContent) {
      // 避免把 "2026/11/01" 或日期開頭誤判
      if (/^\d+$/.test(candidate) && /^\s*[/-]/.test(line.slice(candidate.length))) return false;

      if (!/[_.\d]/.test(candidate)) {
        const lower = candidate.toLowerCase();
        // 1) 純 ASCII 尾隨文字（如 "This is spam"、"Accounts to block:"、"Note: check these"）→ 拒絕
        if (!NON_ASCII_NOTE_RE.test(cleanTail)) return false;
        // 2) 冒號分隔＋標題標籤詞（如 "Note: 這是詐騙名單"、"List：待封鎖"）→ 拒絕；
        //    但空白分隔＋中文備註（如 "Spammer 洗版"、"test 洗版"）或非標題詞冒號（如 "troll：惡意騷擾"）→ 接受！
        if (isColonSep && HEADING_COLON_WORDS.has(lower)) return false;
      }
    }

    return Boolean(normalizeHandle(candidate));
  }

  function parseBareMultiHandleLine(line) {
    if (!/[,，;；、]/.test(line)) return null;
    const parts = line
      .split(/[,，;；、]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length < 2) return null;

    // 必須每個分段都是單一合法裸 handle token（不含空白與冒號）
    for (const part of parts) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._]{1,29}$/.test(part)) return null;
      if (!isLikelyBareHandle(part, '', '', part)) return null;
    }

    // 排除 CSV 表頭（例如 "handle,url,note,status,detail,processed_at"）
    let csvHeaderHits = 0;
    for (const part of parts) {
      if (CSV_HEADER_TOKENS.has(part.toLowerCase())) csvHeaderHits += 1;
    }
    if (csvHeaderHits >= 2 && csvHeaderHits >= Math.ceil(parts.length * 0.6)) return null;

    // 僅 2 項且全為無符號/無數字的常見英文短語（如 "hello, world"、"yes, please"）不視為帳號清單
    if (
      parts.length === 2 &&
      parts.every((p) => !/[_.\d]/.test(p)) &&
      parts.some((p) => ENGLISH_PHRASE_PAIR_WORDS.has(p.toLowerCase()))
    ) {
      return null;
    }

    return parts.map((raw) => ({ raw, end: line.length, isUrl: false }));
  }

  function parseListWithStats(text) {
    if (typeof text !== 'string' || !text.trim()) {
      return { items: [], skippedLines: 0, skippedSamples: [] };
    }
    const seen = new Set();
    const items = [];
    let skippedLines = 0;
    const skippedSamples = [];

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
        const multiBare = parseBareMultiHandleLine(line);
        if (multiBare) {
          matches.push(...multiBare);
        } else {
          const bare = line.match(/^([A-Za-z0-9_][A-Za-z0-9._]{1,29})(?:(\s+|[:：\-—|,，])(.*))?$/);
          if (bare) {
            const candidate = bare[1];
            const sep = bare[2] || '';
            const tail = bare[3] || '';
            if (isLikelyBareHandle(candidate, sep, tail, line)) {
              matches.push({ raw: candidate, end: candidate.length, isUrl: false });
            }
          }
        }
      }

      let matchedValid = false;
      for (const item of matches) {
        const handle = normalizeHandle(item.raw);
        if (!handle) continue;
        matchedValid = true;
        if (seen.has(handle)) continue;
        seen.add(handle);
        const note = matches.length === 1 ? extractNoteAfterMatch(line, item.end, item.isUrl) : '';
        items.push({ handle, note });
      }

      // 忽略純裝飾分隔線（如 --- / ===），其餘無法解析的非空行計入略過行數以便匯入時主動提示
      if (!matchedValid && !/^[-=_*#~\s]{2,}$/.test(line)) {
        skippedLines += 1;
        if (skippedSamples.length < 3) skippedSamples.push(line.slice(0, 40));
      }
    }

    return { items, skippedLines, skippedSamples };
  }

  function parseList(text) {
    return parseListWithStats(text).items;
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
      updatedAt: 0,
      enabled: true,
      queue: [],
      done: {},
      whitelist: [],
      reason: REASONS[0].id,
      autoMatchReason: false,
      stepMode: false,
      auto: false,
      autoBlockOnly: true,
      autoInDedicatedWindow: true,
      autoSession: null,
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
      autoLock: null,
      lastWriterTabId: '',
      logs: [],
    };
  }

  function parseDoneEntryValue(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') {
      if (!raw.text) return null;
      if (typeof raw.status === 'string' && typeof raw.text === 'string' && typeof raw.at === 'number') {
        return raw;
      }
      return { status: raw.status || 'done', text: String(raw.text), at: Number(raw.at) || 0 };
    }
    if (typeof raw === 'string') {
      let status = 'done';
      if (raw.startsWith('自動失敗') || raw.startsWith('失敗')) status = 'failed';
      else if (raw.includes('已略過')) status = 'skipped';
      else if (raw.includes('帳號不存在')) status = 'not_found';
      else if (raw.includes('已經封鎖過')) status = 'blocked';
      return { status, text: raw, at: 0 };
    }
    return null;
  }

  function getDoneEntry(doneMap, handle) {
    if (!doneMap || !handle) return null;
    let raw = doneMap[handle];
    if (raw === undefined) {
      const h = normalizeHandle(handle);
      if (!h || h === handle) return null;
      raw = doneMap[h];
    }
    return parseDoneEntryValue(raw);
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
      for (let i = 0; i < raw.queue.length; i += 1) {
        const q = raw.queue[i];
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
      for (const k in raw.done) {
        if (!Object.prototype.hasOwnProperty.call(raw.done, k)) continue;
        const handle = normalizeHandle(k);
        if (!handle) continue;
        const entry = parseDoneEntryValue(raw.done[k]);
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
    const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled;

    return {
      ...base,
      version: 2,
      updatedAt: Number(raw.updatedAt) || 0,
      enabled,
      queue,
      done,
      whitelist,
      reason: resolveReason(raw.reason).id,
      autoMatchReason: Boolean(raw.autoMatchReason),
      stepMode: typeof raw.stepMode === 'boolean' ? raw.stepMode : base.stepMode,
      auto: enabled && typeof raw.auto === 'boolean' ? raw.auto : false,
      autoBlockOnly: typeof raw.autoBlockOnly === 'boolean' ? raw.autoBlockOnly : base.autoBlockOnly,
      autoInDedicatedWindow:
        typeof raw.autoInDedicatedWindow === 'boolean' ? raw.autoInDedicatedWindow : base.autoInDedicatedWindow,
      autoSession: reconcileAutoSession({
        enabled,
        auto: enabled && raw.auto === true,
        autoSession: raw.autoSession,
        autoBlockOnly: typeof raw.autoBlockOnly === 'boolean' ? raw.autoBlockOnly : base.autoBlockOnly,
        reason: raw.reason,
        autoMatchReason: raw.autoMatchReason,
      }),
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
      autoLock:
        raw.autoLock &&
        typeof raw.autoLock === 'object' &&
        typeof raw.autoLock.tabId === 'string' &&
        raw.autoLock.tabId &&
        Number.isFinite(Number(raw.autoLock.expiresAt))
          ? {
              tabId: raw.autoLock.tabId,
              handle: typeof raw.autoLock.handle === 'string' ? normalizeHandle(raw.autoLock.handle) : '',
              expiresAt: Number(raw.autoLock.expiresAt),
            }
          : null,
      lastWriterTabId: typeof raw.lastWriterTabId === 'string' ? raw.lastWriterTabId : '',
      logs,
    };
  }

  // 時間戳導向合併：以 updatedAt 較新者作為設定主導，避免未載入預設值蓋掉使用者儲存設定
  function mergeState(localState, remoteState, { preferRemote = false } = {}) {
    const local = migrateState(localState);
    const remote = migrateState(remoteState);

    const remoteWins = preferRemote || (remote.updatedAt || 0) >= (local.updatedAt || 0);
    const primary = remoteWins ? remote : local;
    const secondary = remoteWins ? local : remote;

    // 合併佇列與處理紀錄（保留較新處理結果，避免多分頁同時處理時丟失紀錄）
    const queueMap = new Map();
    for (const q of primary.queue) queueMap.set(q.handle, q);
    for (const q of secondary.queue) {
      if (!queueMap.has(q.handle)) queueMap.set(q.handle, q);
      else if (q.note && !queueMap.get(q.handle).note) queueMap.set(q.handle, q);
    }

    const done = { ...secondary.done };
    for (const [h, entry] of Object.entries(primary.done)) {
      if (!done[h] || (entry.at || 0) >= (done[h].at || 0)) {
        done[h] = entry;
      }
    }

    const whitelist = [...new Set([...primary.whitelist, ...secondary.whitelist])];
    const tsSet = [...new Set([...primary.actionTimestamps, ...secondary.actionTimestamps])]
      .sort((a, b) => a - b)
      .slice(-200);

    return {
      ...secondary,
      ...primary,
      enabled: primary.enabled,
      auto: primary.enabled ? primary.auto : false,
      updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0),
      queue: [...queueMap.values()],
      done,
      whitelist,
      actionTimestamps: tsSet,
      logs: primary.logs.length ? primary.logs : secondary.logs,
      lastAction: Math.max(local.lastAction || 0, remote.lastAction || 0),
    };
  }

  const AUTO_LOCK_TTL_MS = 90000;

  function isTabLockHeldByOther(lockObj, tabId, now = Date.now()) {
    return Boolean(
      lockObj &&
        typeof lockObj === 'object' &&
        lockObj.tabId &&
        lockObj.tabId !== tabId &&
        Number(lockObj.expiresAt) > now
    );
  }

  function tryAcquireTabLock(lockObj, tabId, handle, now = Date.now(), ttlMs = AUTO_LOCK_TTL_MS) {
    if (isTabLockHeldByOther(lockObj, tabId, now)) {
      return { acquired: false, lock: lockObj };
    }
    return {
      acquired: true,
      lock: {
        tabId: String(tabId || ''),
        handle: normalizeHandle(handle || ''),
        expiresAt: now + ttlMs,
      },
    };
  }

  function shouldApplyRemoteState(localState, remoteState, selfTabId) {
    if (!remoteState || typeof remoteState !== 'object') return false;
    // 忽略本分頁自己寫入觸發的 storage.onChanged 回音，避免較舊的異步回音覆蓋較新狀態
    if (selfTabId && remoteState.lastWriterTabId && remoteState.lastWriterTabId === selfTabId) {
      return false;
    }
    const localTs = Number(localState?.updatedAt) || 0;
    const remoteTs = Number(remoteState.updatedAt) || 0;
    return remoteTs > localTs;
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
    const n = queue.length;
    if (!n) return { handle: null, remainingCount: 0, isCurrentOnly: false };

    let curIdx = -1;
    let remainingCount = 0;
    let firstTodoOther = null;
    let firstTodoAfterCur = null;
    let curIsTodo = false;

    for (let i = 0; i < n; i += 1) {
      const h = queue[i].handle;
      if (cur && h === cur && curIdx === -1) curIdx = i;
      if (wl.has(h) || getDoneEntry(done, h)) continue;
      remainingCount += 1;
      if (h === cur) {
        curIsTodo = true;
      } else {
        if (firstTodoOther === null) firstTodoOther = h;
        if (curIdx >= 0 && i > curIdx && firstTodoAfterCur === null) {
          firstTodoAfterCur = h;
        }
      }
    }

    if (remainingCount === 0) {
      return { handle: null, remainingCount: 0, isCurrentOnly: false };
    }
    const picked = firstTodoAfterCur !== null ? firstTodoAfterCur : firstTodoOther;
    if (picked !== null) {
      return { handle: picked, remainingCount, isCurrentOnly: false };
    }
    return { handle: null, remainingCount, isCurrentOnly: remainingCount === 1 && curIsTodo };
  }

  function retryFailed(done) {
    const nextDone = {};
    let retried = 0;
    if (done && typeof done === 'object') {
      for (const h in done) {
        if (!Object.prototype.hasOwnProperty.call(done, h)) continue;
        const entry = parseDoneEntryValue(done[h]);
        if (entry && entry.status === 'failed') {
          retried += 1;
        } else if (entry) {
          nextDone[h] = entry;
        }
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
    if (done && typeof done === 'object') {
      for (const h in done) {
        if (!Object.prototype.hasOwnProperty.call(done, h)) continue;
        const entry = parseDoneEntryValue(done[h]);
        if (!entry) continue;
        if (entry.status === 'done' || entry.status === 'blocked') ok += 1;
        else if (entry.status === 'failed') fail += 1;
      }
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

  function serializeBackupJson(st) {
    const s = migrateState(st);
    return JSON.stringify(
      {
        format: 'threads-report-block-pro-backup',
        version: VERSION,
        exportedAt: new Date().toISOString(),
        data: {
          enabled: s.enabled,
          queue: s.queue,
          done: s.done,
          whitelist: s.whitelist,
          reason: s.reason,
          autoMatchReason: s.autoMatchReason,
          stepMode: s.stepMode,
          autoBlockOnly: s.autoBlockOnly,
          cooldownMinSec: s.cooldownMinSec,
          cooldownMaxSec: s.cooldownMaxSec,
          autoRetries: s.autoRetries,
          maxConsecutiveFailures: s.maxConsecutiveFailures,
          maxGrabFollowers: s.maxGrabFollowers,
          hourlySoftLimit: s.hourlySoftLimit,
        },
      },
      null,
      2
    );
  }

  function parseBackupJson(rawText, currentState) {
    const obj = JSON.parse(rawText);
    const payload = obj && typeof obj === 'object' && obj.data && typeof obj.data === 'object' ? obj.data : obj;
    if (!payload || typeof payload !== 'object' || (!Array.isArray(payload.queue) && !Array.isArray(payload.whitelist))) {
      throw new Error('備份檔格式不正確');
    }
    const base = migrateState(currentState);
    const incoming = migrateState(payload);
    // 僅覆寫備份檔中實際有提供的欄位，避免只含白名單的局部備份清空佇列與紀錄
    const merged = { ...base };
    const hasOwn = (k) => Object.prototype.hasOwnProperty.call(payload, k) && payload[k] !== undefined;
    if (Array.isArray(payload.queue)) merged.queue = incoming.queue;
    if (payload.done && typeof payload.done === 'object') merged.done = incoming.done;
    if (Array.isArray(payload.whitelist)) merged.whitelist = incoming.whitelist;
    const settingKeys = [
      'enabled',
      'reason',
      'autoMatchReason',
      'stepMode',
      'autoBlockOnly',
      'cooldownMinSec',
      'cooldownMaxSec',
      'autoRetries',
      'maxConsecutiveFailures',
      'maxGrabFollowers',
      'hourlySoftLimit',
      'activeTab',
      'minimized',
      'panelPos',
      'logs',
    ];
    for (const k of settingKeys) {
      if (hasOwn(k)) merged[k] = incoming[k];
    }
    // 匯入備份一律關閉 auto 與執行鎖，避免匯入後立刻開跑
    return migrateState({
      ...merged,
      auto: false,
      autoLock: null,
      updatedAt: Math.max(Date.now(), (base.updatedAt || 0) + 1),
    });
  }

  // =========================================================================
  // 2.5 分片低記憶體儲存純函式（v3：meta / queue / 32 done buckets）
  // =========================================================================
  function getDoneBucketIndex(handle) {
    const h = normalizeHandle(handle) || String(handle || '').toLowerCase();
    let hash = 2166136261;
    for (let i = 0; i < h.length; i += 1) {
      hash ^= h.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % DONE_BUCKET_COUNT;
  }

  function getDoneBucketKey(index) {
    const safeIdx = ((Number(index) || 0) % DONE_BUCKET_COUNT + DONE_BUCKET_COUNT) % DONE_BUCKET_COUNT;
    return `${DONE_BUCKET_PREFIX}${String(safeIdx).padStart(2, '0')}`;
  }

  const ALL_DONE_BUCKET_KEYS = Array.from({ length: DONE_BUCKET_COUNT }, (_, i) => getDoneBucketKey(i));

  function getAllDoneBucketKeys() {
    return [...ALL_DONE_BUCKET_KEYS];
  }

  function buildStatsSummary(stats) {
    if (!stats || typeof stats !== 'object') {
      return { pending: 0, done: 0, fail: 0, rate: '--' };
    }
    const ok = (Number(stats.completed) || 0) + (Number(stats.blocked) || 0);
    const fail = Number(stats.failed) || 0;
    const rate =
      stats.successRatePct !== null && stats.successRatePct !== undefined
        ? `${stats.successRatePct}%`
        : ok + fail > 0
          ? `${Math.round((ok / (ok + fail)) * 100)}%`
          : '--';
    return {
      pending: Number(stats.pending) || 0,
      done: ok,
      fail,
      rate,
    };
  }

  function extractMetaState(st, statsObj = null) {
    const stats = statsObj || computeStats(st.queue || [], st.done || {}, st.whitelist || []);
    return {
      version: 3,
      updatedAt: Number(st.updatedAt) || 0,
      enabled: typeof st.enabled === 'boolean' ? st.enabled : true,
      whitelist: Array.isArray(st.whitelist) ? st.whitelist : [],
      reason: st.reason || REASONS[0].id,
      autoMatchReason: Boolean(st.autoMatchReason),
      stepMode: Boolean(st.stepMode),
      auto: Boolean(st.enabled !== false && st.auto),
      autoBlockOnly: typeof st.autoBlockOnly === 'boolean' ? st.autoBlockOnly : true,
      autoInDedicatedWindow: typeof st.autoInDedicatedWindow === 'boolean' ? st.autoInDedicatedWindow : true,
      autoSession: st.enabled !== false && st.auto ? normalizeAutoSession(st.autoSession) : null,
      cooldownMinSec: Number(st.cooldownMinSec) || DEFAULT_COOLDOWN_MIN_SEC,
      cooldownMaxSec: Number(st.cooldownMaxSec) || DEFAULT_COOLDOWN_MAX_SEC,
      autoRetries: Number.isFinite(Number(st.autoRetries)) ? Number(st.autoRetries) : DEFAULT_AUTO_RETRIES,
      maxConsecutiveFailures: Number(st.maxConsecutiveFailures) || DEFAULT_MAX_FAILURES,
      maxGrabFollowers: Number.isFinite(Number(st.maxGrabFollowers))
        ? Number(st.maxGrabFollowers)
        : DEFAULT_MAX_GRAB_FOLLOWERS,
      hourlySoftLimit: Number.isFinite(Number(st.hourlySoftLimit))
        ? Number(st.hourlySoftLimit)
        : DEFAULT_HOURLY_SOFT_LIMIT,
      actionTimestamps: Array.isArray(st.actionTimestamps) ? st.actionTimestamps.slice(-200) : [],
      activeTab: st.activeTab || 'control',
      minimized: Boolean(st.minimized),
      panelPos: st.panelPos && typeof st.panelPos === 'object' ? st.panelPos : null,
      lastAction: Number(st.lastAction) || 0,
      nextCooldownMs: Number(st.nextCooldownMs) || DEFAULT_COOLDOWN_MIN_SEC * 1000,
      consecutiveFailures: Number(st.consecutiveFailures) || 0,
      autoLock: st.autoLock || null,
      lastWriterTabId: typeof st.lastWriterTabId === 'string' ? st.lastWriterTabId : '',
      logs: Array.isArray(st.logs) ? st.logs.slice(-MAX_LOGS) : [],
      statsCache: buildStatsSummary(stats),
    };
  }

  function partitionDoneMap(doneMap) {
    const buckets = Array.from({ length: DONE_BUCKET_COUNT }, () => ({}));
    if (doneMap && typeof doneMap === 'object') {
      for (const [k, v] of Object.entries(doneMap)) {
        const h = normalizeHandle(k);
        if (!h || !v) continue;
        buckets[getDoneBucketIndex(h)][h] = v;
      }
    }
    return buckets;
  }

  function splitStateForStorage(st, statsObj = null) {
    const out = {
      [META_STORAGE_KEY]: extractMetaState(st, statsObj),
      [QUEUE_STORAGE_KEY]: Array.isArray(st.queue) ? st.queue : [],
    };
    const buckets = partitionDoneMap(st.done);
    for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
      out[getDoneBucketKey(i)] = buckets[i];
    }
    return out;
  }

  function assembleStateFromStorage(items) {
    if (!items || typeof items !== 'object') {
      return { state: defaultState(), migratedFromLegacy: false, hasStoredData: false };
    }
    if (items[META_STORAGE_KEY] && typeof items[META_STORAGE_KEY] === 'object') {
      const done = {};
      for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
        const bucket = items[getDoneBucketKey(i)];
        if (bucket && typeof bucket === 'object') {
          Object.assign(done, bucket);
        }
      }
      const rawQueue = Array.isArray(items[QUEUE_STORAGE_KEY]) ? items[QUEUE_STORAGE_KEY] : [];
      return {
        state: migrateState({
          ...items[META_STORAGE_KEY],
          queue: rawQueue,
          done,
        }),
        migratedFromLegacy: false,
        hasStoredData: true,
      };
    }

    const legacyRaw = items[STORAGE_KEY] || LEGACY_STORAGE_KEYS.map((k) => items[k]).find(Boolean);
    if (legacyRaw) {
      return {
        state: migrateState(legacyRaw),
        migratedFromLegacy: true,
        hasStoredData: true,
      };
    }
    return { state: defaultState(), migratedFromLegacy: false, hasStoredData: false };
  }

  function mergeDoneBucket(remoteBucket, upserts = null, deletes = null) {
    const merged = remoteBucket && typeof remoteBucket === 'object' ? { ...remoteBucket } : {};
    if (upserts && typeof upserts === 'object') {
      for (const k in upserts) {
        if (!Object.prototype.hasOwnProperty.call(upserts, k)) continue;
        const h = normalizeHandle(k);
        const nextEntry = parseDoneEntryValue(upserts[k]);
        if (!h || !nextEntry) continue;
        const prevEntry = parseDoneEntryValue(merged[h]);
        if (!prevEntry || (nextEntry.at || 0) >= (prevEntry.at || 0)) {
          merged[h] = nextEntry;
        }
      }
    }
    if (Array.isArray(deletes)) {
      for (const rawH of deletes) {
        const h = normalizeHandle(rawH);
        if (h) delete merged[h];
      }
    }
    return merged;
  }

  function stageCodeToName(code) {
    const idx = Number(code);
    if (!Number.isInteger(idx) || idx < 0 || idx >= STAGE_NAMES.length) return 'idle';
    return STAGE_NAMES[idx];
  }

  function sanitizeDebugText(text, maxLen = 600) {
    if (text === null || text === undefined) return '';
    let s = String(text);
    // 先把完整 Threads URL 去識別化，避免殘留 handle、貼文 ID 或查詢參數
    s = s.replace(
      /https?:\/\/(?:www\.)?threads\.(?:com|net)\/@[A-Za-z0-9._-]+(\/post\/[A-Za-z0-9_-]+)?(?:\/[^\s?#]*)?(?:\?[^\s#]*)?(?:#[^\s]*)?/gi,
      (_m, postPart) => (postPart ? 'https://threads.com/@<handle>/post/<id>' : 'https://threads.com/@<handle>')
    );
    s = s.replace(/\/@[A-Za-z0-9._-]+/g, '/@<handle>');
    s = s.replace(/\/post\/[A-Za-z0-9_-]+/g, '/post/<id>');
    s = s.replace(/@(?!<handle>)[A-Za-z0-9._]+/g, '@<handle>');
    if (maxLen > 0 && s.length > maxLen) {
      return `${s.slice(0, Math.max(1, maxLen - 1))}…`;
    }
    return s;
  }

  function sanitizePathname(pathname) {
    const raw = typeof pathname === 'string' && pathname ? pathname.split(/[?#]/)[0] : '/';
    const cleaned = raw
      .replace(/\/@[A-Za-z0-9._-]+/g, '/@<handle>')
      .replace(/\/post\/[A-Za-z0-9_-]+/g, '/post/<id>');
    return cleaned || '/';
  }

  function summarizeUserAgent(ua) {
    const s = typeof ua === 'string' ? ua : '';
    if (!s) return 'unknown';
    let browser = 'Unknown';
    const edge = s.match(/Edg\/(\d+)/);
    const opr = s.match(/OPR\/(\d+)/);
    const chrome = s.match(/Chrome\/(\d+)/);
    const firefox = s.match(/Firefox\/(\d+)/);
    const safari = s.match(/Version\/(\d+)[^\s]*\s+Safari\//);
    if (edge) browser = `Edge/${edge[1]}`;
    else if (opr) browser = `Opera/${opr[1]}`;
    else if (chrome) browser = `Chrome/${chrome[1]}`;
    else if (firefox) browser = `Firefox/${firefox[1]}`;
    else if (safari) browser = `Safari/${safari[1]}`;

    let os = 'Other';
    if (/Windows/i.test(s)) os = 'Windows';
    else if (/CrOS/i.test(s)) os = 'ChromeOS';
    else if (/Android/i.test(s)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
    else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
    else if (/Linux/i.test(s)) os = 'Linux';
    return `${browser} (${os})`;
  }

  function sanitizeDebugLogs(logs, limit = MAX_DEBUG_LOGS) {
    if (!Array.isArray(logs) || !logs.length) return [];
    const n = Math.max(0, Number(limit) || MAX_DEBUG_LOGS);
    return logs
      .slice(-n)
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => ({
        time: typeof entry.time === 'string' ? entry.time.slice(0, 16) : '',
        level: typeof entry.level === 'string' ? entry.level.slice(0, 12) : 'info',
        text: sanitizeDebugText(entry.text || '', 400),
      }));
  }

  function normalizeFailureSnapshot(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const error = sanitizeDebugText(raw.error || '', 600);
    if (!error) return null;
    const stageCode = Number.isInteger(Number(raw.stageCode)) ? Number(raw.stageCode) : null;
    const stage =
      typeof raw.stage === 'string' && raw.stage
        ? raw.stage.slice(0, 24)
        : stageCode !== null
          ? stageCodeToName(stageCode)
          : 'unknown';
    const bgRaw = raw.bgKeepAlive && typeof raw.bgKeepAlive === 'object' ? raw.bgKeepAlive : null;
    return {
      at: typeof raw.at === 'string' && raw.at ? raw.at.slice(0, 40) : new Date(0).toISOString(),
      version: typeof raw.version === 'string' ? raw.version.slice(0, 24) : '',
      tabSessionId: typeof raw.tabSessionId === 'string' ? raw.tabSessionId.slice(0, 64) : '',
      phase: typeof raw.phase === 'string' && raw.phase ? raw.phase.slice(0, 24) : 'final',
      attempt: Number.isFinite(Number(raw.attempt)) && Number(raw.attempt) > 0 ? Math.round(Number(raw.attempt)) : null,
      maxAttempts:
        Number.isFinite(Number(raw.maxAttempts)) && Number(raw.maxAttempts) > 0
          ? Math.round(Number(raw.maxAttempts))
          : null,
      stage,
      stageCode,
      mode: typeof raw.mode === 'string' && raw.mode ? raw.mode.slice(0, 24) : null,
      reason: typeof raw.reason === 'string' && raw.reason ? raw.reason.slice(0, 32) : null,
      fromAuto: typeof raw.fromAuto === 'boolean' ? raw.fromAuto : null,
      alreadyReported: typeof raw.alreadyReported === 'boolean' ? raw.alreadyReported : null,
      durationMs:
        Number.isFinite(Number(raw.durationMs)) && Number(raw.durationMs) >= 0
          ? Math.round(Number(raw.durationMs))
          : null,
      pageState: typeof raw.pageState === 'string' && raw.pageState ? raw.pageState.slice(0, 32) : null,
      viewport: typeof raw.viewport === 'string' && raw.viewport ? raw.viewport.slice(0, 32) : null,
      menuCandidates: Array.isArray(raw.menuCandidates)
        ? raw.menuCandidates.slice(0, 6).map((x) => sanitizeDebugText(x, 80))
        : [],
      error,
      errorName: typeof raw.errorName === 'string' && raw.errorName ? raw.errorName.slice(0, 40) : 'Error',
      hiddenAtFailure: Boolean(raw.hiddenAtFailure),
      visibilityState:
        typeof raw.visibilityState === 'string' && raw.visibilityState
          ? raw.visibilityState.slice(0, 24)
          : raw.hiddenAtFailure
            ? 'hidden'
            : 'visible',
      shimInstalled: Boolean(raw.shimInstalled),
      boostAttrActive: Boolean(raw.boostAttrActive),
      frames: Number.isFinite(Number(raw.frames)) ? Math.max(0, Math.round(Number(raw.frames))) : 0,
      idleCallbacks: Number.isFinite(Number(raw.idleCallbacks)) ? Math.max(0, Math.round(Number(raw.idleCallbacks))) : 0,
      ioCallbacks: Number.isFinite(Number(raw.ioCallbacks)) ? Math.max(0, Math.round(Number(raw.ioCallbacks))) : 0,
      bgKeepAlive: bgRaw
        ? {
            connected: Boolean(bgRaw.connected),
            tickCount: Number.isFinite(Number(bgRaw.tickCount)) ? Math.max(0, Math.round(Number(bgRaw.tickCount))) : 0,
            lastTickAgoMs:
              bgRaw.lastTickAgoMs !== null && bgRaw.lastTickAgoMs !== undefined && Number.isFinite(Number(bgRaw.lastTickAgoMs))
                ? Math.max(0, Math.round(Number(bgRaw.lastTickAgoMs)))
                : null,
            reconnects: Number.isFinite(Number(bgRaw.reconnects)) ? Math.max(0, Math.round(Number(bgRaw.reconnects))) : 0,
          }
        : null,
      attempts: Array.isArray(raw.attempts)
        ? raw.attempts.slice(0, 5).map((x) => sanitizeDebugText(x, 120))
        : [],
    };
  }

  function mergeFailureSnapshots(existingList, incomingList, maxCount = MAX_RECENT_FAILURES) {
    const toArray = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : []);
    const combined = [...toArray(existingList), ...toArray(incomingList)];
    const dedup = new Map();
    for (let i = 0; i < combined.length; i += 1) {
      const snap = normalizeFailureSnapshot(combined[i]);
      if (!snap) continue;
      const key = `${snap.at}|${snap.tabSessionId}|${snap.phase}|${snap.attempt ?? ''}|${snap.stage}|${snap.error}`;
      dedup.set(key, snap);
    }
    const sorted = [...dedup.values()].sort((a, b) => {
      const ta = Date.parse(a.at) || 0;
      const tb = Date.parse(b.at) || 0;
      return ta - tb;
    });
    const limit = Math.max(1, Number(maxCount) || MAX_RECENT_FAILURES);
    return sorted.slice(-limit);
  }

  function summarizeAutoLockForDebug(autoLock, currentTabId, now = Date.now()) {
    if (!autoLock || typeof autoLock !== 'object') return null;
    const expiresAt = Number(autoLock.expiresAt) || 0;
    if (expiresAt <= now) return null;
    const holderTabId = typeof autoLock.tabId === 'string' ? autoLock.tabId : '';
    return {
      heldBySelf: Boolean(currentTabId && holderTabId && holderTabId === currentTabId),
      heldByOther: Boolean(holderTabId && holderTabId !== currentTabId),
      expiresInMs: Math.max(0, Math.round(expiresAt - now)),
    };
  }

  function buildFailureSummary(failures) {
    const list = Array.isArray(failures) ? failures : [];
    const byStage = {};
    let finalCount = 0;
    let retryCount = 0;
    let rateLimitCount = 0;
    let grabCount = 0;
    let hiddenCount = 0;
    for (let i = 0; i < list.length; i += 1) {
      const f = list[i];
      if (!f) continue;
      const st = f.stage || 'unknown';
      byStage[st] = (byStage[st] || 0) + 1;
      if (f.phase === 'retry') retryCount += 1;
      else if (f.phase === 'rate_limit') rateLimitCount += 1;
      else if (f.phase === 'grab_followers') grabCount += 1;
      else finalCount += 1;
      if (f.hiddenAtFailure) hiddenCount += 1;
    }
    return {
      total: list.length,
      finalCount,
      retryCount,
      rateLimitCount,
      grabCount,
      hiddenCount,
      byStage,
    };
  }

  function buildDebugReport(ctx = {}) {
    const now = Number.isFinite(Number(ctx.now)) ? Number(ctx.now) : Date.now();
    const st = ctx.state && typeof ctx.state === 'object' ? ctx.state : defaultState();
    const recentFailures = mergeFailureSnapshots([], ctx.recentFailures || [], MAX_RECENT_FAILURES);
    const lastFailure = recentFailures.length ? recentFailures[recentFailures.length - 1] : null;
    const cooldownMs = Number(st.nextCooldownMs) || (Number(st.cooldownMinSec) || DEFAULT_COOLDOWN_MIN_SEC) * 1000;
    const cooldownRemainingSec = Math.max(0, Math.ceil(((Number(st.lastAction) || 0) + cooldownMs - now) / 1000));
    const recentHourActions = Array.isArray(st.actionTimestamps)
      ? st.actionTimestamps.filter((ts) => Number.isFinite(ts) && now - ts < 3600 * 1000).length
      : 0;
    const tabSessionId = typeof ctx.tabSessionId === 'string' ? ctx.tabSessionId : '';
    const autoSession = st.auto ? normalizeAutoSession(st.autoSession) : null;
    const pathType = sanitizePathname(ctx.pathname);

    return {
      reportSchema: 2,
      generatedAt: new Date(now).toISOString(),
      version: ctx.version || VERSION,
      runtime: ctx.runtime || 'web',
      environment: {
        lang: ctx.lang || '',
        host: typeof ctx.host === 'string' ? ctx.host.slice(0, 64) : '',
        pathType,
        pageState: ctx.pageState || 'non_profile',
        viewport: ctx.viewport || '',
        dpr: Number.isFinite(Number(ctx.dpr)) ? Number(ctx.dpr) : 1,
        visibilityState: ctx.visibilityState || (ctx.hidden ? 'hidden' : 'visible'),
        hidden: Boolean(ctx.hidden),
        userAgent: summarizeUserAgent(ctx.userAgent),
      },
      tab: {
        tabSessionId,
        isRunnerWindow: Boolean(ctx.isRunnerWindow),
        isAutoOwnerTab: isAutoOwnedByTab(st, tabSessionId),
        isAutoOwnedByOtherTab: isAutoOwnedByOtherTab(st, tabSessionId),
        storageHydrated: Boolean(ctx.storageHydrated),
        busy: Boolean(ctx.busy),
        grabbingFans: Boolean(ctx.grabbingFans),
        currentStage: stageCodeToName(ctx.currentStage),
        pendingJump: Boolean(ctx.pendingJump),
      },
      bgKeepAlive: ctx.bgKeepAlive || {
        supported: false,
        shouldMaintain: false,
        connected: false,
        tickCount: 0,
        lastTickAgoMs: null,
        reconnects: 0,
      },
      hiddenBoost: {
        install: ctx.hiddenBoost?.install || 'none',
        shimInstalled: Boolean(ctx.hiddenBoost?.shimInstalled),
        boostAttrActive: Boolean(ctx.hiddenBoost?.boostAttrActive),
        frames: Number(ctx.hiddenBoost?.frames) || 0,
        idleCallbacks: Number(ctx.hiddenBoost?.idleCallbacks) || 0,
        ioCallbacks: Number(ctx.hiddenBoost?.ioCallbacks) || 0,
      },
      domSnapshot: {
        menuCandidates: Array.isArray(ctx.domSnapshot?.menuCandidates)
          ? ctx.domSnapshot.menuCandidates.slice(0, 8).map((x) => sanitizeDebugText(x, 80))
          : [],
        dialogCount: Number(ctx.domSnapshot?.dialogCount) || 0,
        menuItemCount: Number(ctx.domSnapshot?.menuItemCount) || 0,
        hasMain: Boolean(ctx.domSnapshot?.hasMain),
        alreadyBlocked: Boolean(ctx.domSnapshot?.alreadyBlocked),
      },
      stats: ctx.stats || computeStats(st.queue, st.done, st.whitelist),
      settings: {
        enabled: st.enabled !== false,
        auto: Boolean(st.auto),
        autoBlockOnly: Boolean(st.autoBlockOnly),
        autoInDedicatedWindow: st.autoInDedicatedWindow !== false,
        reason: st.reason || REASONS[0].id,
        autoMatchReason: Boolean(st.autoMatchReason),
        stepMode: Boolean(st.stepMode),
        cooldown: [st.cooldownMinSec, st.cooldownMaxSec],
        autoRetries: st.autoRetries,
        maxConsecutiveFailures: st.maxConsecutiveFailures,
        hourlySoftLimit: st.hourlySoftLimit,
        whitelistCount: Array.isArray(st.whitelist) ? st.whitelist.length : 0,
      },
      riskState: {
        consecutiveFailures: Number(st.consecutiveFailures) || 0,
        recentHourActions,
        cooldownRemainingSec,
        autoLock: summarizeAutoLockForDebug(st.autoLock, ctx.tabId || '', now),
      },
      autoSession,
      lastError: sanitizeDebugText(ctx.lastError || '', 600) || null,
      lastMenuAttempts: Array.isArray(ctx.lastMenuAttempts)
        ? ctx.lastMenuAttempts.slice(0, 5).map((x) => sanitizeDebugText(x, 120))
        : [],
      failureSummary: buildFailureSummary(recentFailures),
      lastFailure,
      recentFailures,
      recentLogs: sanitizeDebugLogs(st.logs, MAX_DEBUG_LOGS),
    };
  }

  const STORAGE_KEYS = {
    meta: META_STORAGE_KEY,
    queue: QUEUE_STORAGE_KEY,
    donePrefix: DONE_BUCKET_PREFIX,
    doneBucketCount: DONE_BUCKET_COUNT,
    diag: DIAG_STORAGE_KEY,
    legacyV2: STORAGE_KEY,
    legacyKeys: LEGACY_STORAGE_KEYS,
  };

  const __core = {
    VERSION,
    REASONS,
    UI_TEXT,
    STORAGE_KEYS,
    MIN_COOLDOWN_SEC,
    AUTO_LOCK_TTL_MS,
    STAGE_NAMES,
    stageCodeToName,
    sanitizeDebugText,
    sanitizePathname,
    summarizeUserAgent,
    sanitizeDebugLogs,
    normalizeFailureSnapshot,
    mergeFailureSnapshots,
    summarizeAutoLockForDebug,
    buildFailureSummary,
    buildDebugReport,
    escapeHtml,
    normalizeUiText,
    matchUiCandidates,
    matchBlockActionText,
    matchReportActionText,
    normalizeHandle,
    isLikelyBareHandle,
    resolveReason,
    inferReasonFromNote,
    scoreMenuCandidate,
    classifyAddedMenuNode,
    buildMenuTriggerPlan,
    shouldSkipSameCandidateRetry,
    normalizeAutoSession,
    buildAutoSession,
    buildRunnerWindowUrl,
    parseRunnerHashToken,
    reconcileAutoSession,
    isAutoOwnedByTab,
    isAutoOwnedByOtherTab,
    resolveAutoAction,
    describeAutoMode,
    installHiddenTabBoost,
    isVisibilityStyleAllowed,
    pickPreferredDialogEntry,
    shouldHandleKeydownEvent,
    decideReportWizardAction,
    parseList,
    parseListWithStats,
    parseWhitelist,
    isWhitelisted,
    defaultState,
    getDoneEntry,
    migrateState,
    mergeState,
    getDoneBucketIndex,
    getDoneBucketKey,
    getAllDoneBucketKeys,
    buildStatsSummary,
    extractMetaState,
    partitionDoneMap,
    mergeDoneBucket,
    splitStateForStorage,
    assembleStateFromStorage,
    isTabLockHeldByOther,
    tryAcquireTabLock,
    shouldApplyRemoteState,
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
    serializeBackupJson,
    parseBackupJson,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = __core;
    return;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.getElementById('trb-pro-host')) return;

  // =========================================================================
  // 3. 分片低記憶體儲存與跨分頁同步層（v3：meta / queue / 32 done buckets）
  // =========================================================================
  const HAS_GM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  const HAS_CHROME_STORAGE =
    typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);

  const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const TAB_SESSION_KEY = 'trb_pro_tab_session_id_v1';
  const RUNNER_WINDOW_KEY = 'trb_pro_is_runner_window_v1';
  const { tabSessionId: TAB_SESSION_ID, isRunnerWindow: IS_RUNNER_WINDOW } = (() => {
    const hashToken = parseRunnerHashToken(location.hash);
    if (hashToken) {
      try {
        window.sessionStorage.setItem(TAB_SESSION_KEY, hashToken);
        window.sessionStorage.setItem(RUNNER_WINDOW_KEY, '1');
      } catch {}
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
      return { tabSessionId: hashToken, isRunnerWindow: true };
    }
    try {
      let id = window.sessionStorage.getItem(TAB_SESSION_KEY);
      if (!id) {
        id = `ts_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.sessionStorage.setItem(TAB_SESSION_KEY, id);
      }
      const isRunner = window.sessionStorage.getItem(RUNNER_WINDOW_KEY) === '1';
      return { tabSessionId: id, isRunnerWindow: isRunner };
    } catch {
      return { tabSessionId: TAB_ID, isRunnerWindow: false };
    }
  })();
  const ALL_READ_STORAGE_KEYS = [META_STORAGE_KEY, QUEUE_STORAGE_KEY, ...ALL_DONE_BUCKET_KEYS, STORAGE_KEY, ...LEGACY_STORAGE_KEYS];
  let storageHydrated = HAS_GM || !HAS_CHROME_STORAGE;
  let lastStorageErrToastAt = 0;

  // O(1) 記憶體索引與分桶快取（避免 10,000 筆佇列時每次存檔／渲染全量拷貝重建）
  let doneBuckets = Array.from({ length: DONE_BUCKET_COUNT }, () => ({}));
  let indexedQueueRef = null;
  let queueHandleSet = new Set();
  let queueByHandle = new Map();
  let cachedStats = null;
  let statsDirty = true;
  let bucketWriteChain = Promise.resolve();

  function rebuildDoneBucketsFromState(doneMap) {
    doneBuckets = partitionDoneMap(doneMap);
  }

  function applyIncomingDoneBucket(bucketIdx, remoteBucket) {
    const oldBucket = doneBuckets[bucketIdx] || {};
    const nextBucket = remoteBucket && typeof remoteBucket === 'object' ? { ...remoteBucket } : {};
    for (const oldKey of Object.keys(oldBucket)) {
      if (!Object.prototype.hasOwnProperty.call(nextBucket, oldKey)) {
        delete state.done[oldKey];
      }
    }
    for (const k in nextBucket) {
      if (!Object.prototype.hasOwnProperty.call(nextBucket, k)) continue;
      state.done[k] = nextBucket[k];
    }
    doneBuckets[bucketIdx] = nextBucket;
    statsDirty = true;
  }

  function syncQueueIndexes() {
    if (indexedQueueRef === state.queue) return;
    indexedQueueRef = state.queue;
    queueHandleSet = new Set();
    queueByHandle = new Map();
    for (let i = 0; i < state.queue.length; i += 1) {
      const q = state.queue[i];
      queueHandleSet.add(q.handle);
      queueByHandle.set(q.handle, q);
    }
    statsDirty = true;
  }

  function isHandleInQueue(handle) {
    syncQueueIndexes();
    return queueHandleSet.has(handle);
  }

  function getQueueItemByHandle(handle) {
    syncQueueIndexes();
    return queueByHandle.get(handle) || null;
  }

  function getCachedStats() {
    syncQueueIndexes();
    if (statsDirty || !cachedStats) {
      cachedStats = computeStats(state.queue, state.done, state.whitelist);
      statsDirty = false;
    }
    return cachedStats;
  }

  function onStorageWriteError(err) {
    const detail = err?.message || String(err || '未知錯誤');
    try {
      console.warn('[TRB-Pro] 儲存寫入失敗：', detail);
    } catch {}
    const now = Date.now();
    if (now - lastStorageErrToastAt > 5000 && typeof msg === 'function') {
      lastStorageErrToastAt = now;
      try {
        msg(`⚠ 儲存寫入失敗（${detail}），設定或紀錄可能未保存`, 'err');
      } catch {}
    }
  }

  // N6 修復：確認全部寫入成功後才觸發 onComplete(true)，失敗回報 false 並保留舊資料不刪
  function writeStorageEntries(entries, onComplete = null) {
    if (!entries || !Object.keys(entries).length) {
      if (typeof onComplete === 'function') onComplete(true);
      return true;
    }
    if (HAS_GM) {
      let ok = true;
      for (const [k, v] of Object.entries(entries)) {
        try {
          GM_setValue(k, v);
        } catch (err) {
          ok = false;
          onStorageWriteError(err);
        }
      }
      if (typeof onComplete === 'function') onComplete(ok);
      return ok;
    }
    if (HAS_CHROME_STORAGE) {
      try {
        chrome.storage.local.set(entries, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            onStorageWriteError(chrome.runtime.lastError);
            if (typeof onComplete === 'function') onComplete(false);
            return;
          }
          if (typeof onComplete === 'function') onComplete(true);
        });
        return true;
      } catch (err) {
        onStorageWriteError(err);
        if (typeof onComplete === 'function') onComplete(false);
        return false;
      }
    }
    let ok = true;
    for (const [k, v] of Object.entries(entries)) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (err) {
        ok = false;
        onStorageWriteError(err);
      }
    }
    if (typeof onComplete === 'function') onComplete(ok);
    return ok;
  }

  function removeLegacyStorageKeys() {
    const legacyKeys = [STORAGE_KEY, ...LEGACY_STORAGE_KEYS];
    if (HAS_GM && typeof GM_deleteValue === 'function') {
      for (const k of legacyKeys) {
        try { GM_deleteValue(k); } catch {}
      }
    } else if (HAS_CHROME_STORAGE && typeof chrome.storage.local.remove === 'function') {
      try {
        chrome.storage.local.remove(legacyKeys, () => {
          void chrome.runtime?.lastError;
        });
      } catch {}
    } else if (!HAS_GM && !HAS_CHROME_STORAGE) {
      for (const k of legacyKeys) {
        try { localStorage.removeItem(k); } catch {}
      }
    }
  }

  function readStoredStateSync() {
    if (HAS_GM) {
      const items = {};
      const meta = GM_getValue(META_STORAGE_KEY, null);
      if (meta) {
        items[META_STORAGE_KEY] = meta;
        items[QUEUE_STORAGE_KEY] = GM_getValue(QUEUE_STORAGE_KEY, []);
        for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
          const bk = getDoneBucketKey(i);
          const bv = GM_getValue(bk, null);
          if (bv) items[bk] = bv;
        }
      } else {
        for (const k of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) {
          const old = GM_getValue(k, null);
          if (old) {
            items[k] = old;
            break;
          }
        }
      }
      const assembled = assembleStateFromStorage(items);
      if (assembled.migratedFromLegacy) {
        // N6：確認新分片全部寫入成功後才刪除舊 key
        writeStorageEntries(splitStateForStorage(assembled.state), (ok) => {
          if (ok) removeLegacyStorageKeys();
        });
      }
      return assembled.state;
    }
    if (HAS_CHROME_STORAGE) {
      return defaultState();
    }
    try {
      const items = {};
      const metaRaw = localStorage.getItem(META_STORAGE_KEY);
      if (metaRaw) {
        items[META_STORAGE_KEY] = JSON.parse(metaRaw);
        const qRaw = localStorage.getItem(QUEUE_STORAGE_KEY);
        if (qRaw) items[QUEUE_STORAGE_KEY] = JSON.parse(qRaw);
        for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
          const bk = getDoneBucketKey(i);
          const bRaw = localStorage.getItem(bk);
          if (bRaw) items[bk] = JSON.parse(bRaw);
        }
      } else {
        const legacyRaw = localStorage.getItem(STORAGE_KEY);
        if (legacyRaw) items[STORAGE_KEY] = JSON.parse(legacyRaw);
      }
      const assembled = assembleStateFromStorage(items);
      if (assembled.migratedFromLegacy) {
        writeStorageEntries(splitStateForStorage(assembled.state), (ok) => {
          if (ok) removeLegacyStorageKeys();
        });
      }
      return assembled.state;
    } catch {}
    return defaultState();
  }

  let state = readStoredStateSync();
  rebuildDoneBucketsFromState(state.done);
  syncQueueIndexes();

  function nextMonotonicTs(prevTs = 0) {
    return Math.max(Date.now(), (Number(prevTs) || 0) + 1);
  }

  function applyNormalizedMetaFields(next, updatedAt) {
    const enabled = typeof next.enabled === 'boolean' ? next.enabled : state.enabled;
    const minSec = clampNumber(next.cooldownMinSec, MIN_COOLDOWN_SEC, 300, state.cooldownMinSec);
    const maxSec = clampNumber(next.cooldownMaxSec, minSec, 600, Math.max(minSec, state.cooldownMaxSec));
    return {
      ...next,
      version: 2,
      updatedAt,
      lastWriterTabId: TAB_ID,
      enabled,
      auto: enabled && Boolean(next.auto),
      autoSession: reconcileAutoSession({ ...next, enabled, auto: enabled && Boolean(next.auto) }),
      cooldownMinSec: minSec,
      cooldownMaxSec: maxSec,
      nextCooldownMs: clampNumber(next.nextCooldownMs, MIN_COOLDOWN_SEC * 1000, 600000, minSec * 1000),
      consecutiveFailures: clampNumber(next.consecutiveFailures, 0, 100, 0),
    };
  }

  // N2 + N4 修復：增量分桶 Read-Modify-Write，寫入前先與儲存中的最新分桶合併，杜絕多分頁覆蓋同桶紀錄
  function persistIncrementalDoneBuckets(bucketOps) {
    const indices = [...bucketOps.keys()];
    if (!indices.length) return;

    if (HAS_GM) {
      const entries = {};
      for (const bIdx of indices) {
        const bk = getDoneBucketKey(bIdx);
        const op = bucketOps.get(bIdx);
        const freshRemote = GM_getValue(bk, null);
        const merged = mergeDoneBucket(freshRemote, op.upserts, op.deletes);
        applyIncomingDoneBucket(bIdx, merged);
        entries[bk] = merged;
      }
      writeStorageEntries(entries);
      return;
    }

    if (HAS_CHROME_STORAGE) {
      const keys = indices.map((i) => getDoneBucketKey(i));
      bucketWriteChain = bucketWriteChain
        .then(
          () =>
            new Promise((resolve) => {
              try {
                chrome.storage.local.get(keys, (items) => {
                  if (chrome.runtime && chrome.runtime.lastError) {
                    onStorageWriteError(chrome.runtime.lastError);
                    resolve();
                    return;
                  }
                  const entries = {};
                  for (const bIdx of indices) {
                    const bk = getDoneBucketKey(bIdx);
                    const op = bucketOps.get(bIdx);
                    const freshRemote = items?.[bk];
                    const merged = mergeDoneBucket(freshRemote, op.upserts, op.deletes);
                    applyIncomingDoneBucket(bIdx, merged);
                    entries[bk] = merged;
                  }
                  writeStorageEntries(entries, () => resolve());
                });
              } catch (err) {
                onStorageWriteError(err);
                resolve();
              }
            })
        )
        .catch(() => {});
      return;
    }

    const entries = {};
    for (const bIdx of indices) {
      const bk = getDoneBucketKey(bIdx);
      const op = bucketOps.get(bIdx);
      let freshRemote = null;
      try {
        const raw = localStorage.getItem(bk);
        if (raw) freshRemote = JSON.parse(raw);
      } catch {}
      const merged = mergeDoneBucket(freshRemote, op.upserts, op.deletes);
      applyIncomingDoneBucket(bIdx, merged);
      entries[bk] = merged;
    }
    writeStorageEntries(entries);
  }

  // 零全量重建持久化：預設只寫入輕量 meta（<2KB）；僅於 queue 或指定 done bucket 變更時才寫入對應分片
  function saveState(
    mutator,
    { replace = false, dirtyQueue = false, dirtyDoneHandles = null, dirtyAllDone = false, fullValidate = false } = {}
  ) {
    const prevQueue = state.queue;
    const prevDone = state.done;
    const prevWhitelist = state.whitelist;

    let nextRaw = state;
    if (typeof mutator === 'function') {
      nextRaw = mutator(state) || state;
    }

    const nextTs = nextMonotonicTs(Math.max(state.updatedAt || 0, Number(nextRaw.updatedAt) || 0));

    if (fullValidate) {
      state = migrateState({
        ...nextRaw,
        updatedAt: nextTs,
        lastWriterTabId: TAB_ID,
      });
      rebuildDoneBucketsFromState(state.done);
      statsDirty = true;
    } else {
      state = applyNormalizedMetaFields(nextRaw, nextTs);
    }

    const queueChanged = dirtyQueue || state.queue !== prevQueue;
    const whitelistChanged = state.whitelist !== prevWhitelist;
    const hasHandleList = Array.isArray(dirtyDoneHandles) && dirtyDoneHandles.length > 0;
    const allDoneChanged = dirtyAllDone || fullValidate || (!hasHandleList && state.done !== prevDone);

    if (queueChanged) syncQueueIndexes();
    if (queueChanged || whitelistChanged || hasHandleList || allDoneChanged) {
      statsDirty = true;
    }

    // 同步更新記憶體中的 doneBuckets 並收集各分桶增量操作
    const incrementalBucketOps = new Map();
    if (allDoneChanged) {
      rebuildDoneBucketsFromState(state.done);
    } else if (hasHandleList) {
      for (const rawH of dirtyDoneHandles) {
        const h = normalizeHandle(rawH);
        if (!h) continue;
        const bIdx = getDoneBucketIndex(h);
        let op = incrementalBucketOps.get(bIdx);
        if (!op) {
          op = { upserts: {}, deletes: [] };
          incrementalBucketOps.set(bIdx, op);
        }
        const entry = state.done[h];
        if (entry) {
          doneBuckets[bIdx][h] = entry;
          op.upserts[h] = entry;
        } else {
          delete doneBuckets[bIdx][h];
          op.deletes.push(h);
        }
      }
    }

    // 擴充功能首次載入尚未完成時，先不覆寫遠端儲存，避免把既有設定洗掉
    if (!storageHydrated && !replace) {
      return state;
    }

    const payload = {
      [META_STORAGE_KEY]: extractMetaState(state, getCachedStats()),
    };
    if (queueChanged) {
      payload[QUEUE_STORAGE_KEY] = state.queue;
    }
    if (allDoneChanged) {
      for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
        payload[getDoneBucketKey(i)] = doneBuckets[i];
      }
      writeStorageEntries(payload);
    } else {
      writeStorageEntries(payload);
      if (incrementalBucketOps.size > 0) {
        persistIncrementalDoneBuckets(incrementalBucketOps);
      }
    }

    return state;
  }

  function addLog(text, level = 'info') {
    const time = new Date().toTimeString().slice(0, 8);
    saveState((s) => ({
      ...s,
      logs: [...(s.logs || []), { time, level, text }].slice(-MAX_LOGS),
    }), { replace: true });
  }

  // 跨分頁 CAS 搶鎖只讀 <2KB 的 meta，不再反序列化整包 10,000 筆佇列
  function readFreshMeta() {
    if (HAS_CHROME_STORAGE) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.get([META_STORAGE_KEY], (items) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(state);
              return;
            }
            const meta = items?.[META_STORAGE_KEY];
            resolve(meta && typeof meta === 'object' ? meta : state);
          });
        } catch {
          resolve(state);
        }
      });
    }
    if (HAS_GM) {
      const meta = GM_getValue(META_STORAGE_KEY, null);
      return Promise.resolve(meta && typeof meta === 'object' ? meta : state);
    }
    return Promise.resolve(state);
  }

  function applyRemoteMetaSnapshot(remoteMeta) {
    const prevEnabled = state.enabled;
    const prevAuto = state.auto;
    const enabled = typeof remoteMeta.enabled === 'boolean' ? remoteMeta.enabled : state.enabled;
    const nextWhitelist = Array.isArray(remoteMeta.whitelist) ? remoteMeta.whitelist : state.whitelist;
    if (nextWhitelist !== state.whitelist) statsDirty = true;

    state = {
      ...state,
      updatedAt: Number(remoteMeta.updatedAt) || state.updatedAt,
      lastWriterTabId: typeof remoteMeta.lastWriterTabId === 'string' ? remoteMeta.lastWriterTabId : '',
      enabled,
      auto: enabled && Boolean(remoteMeta.auto),
      autoSession: reconcileAutoSession({
        enabled,
        auto: enabled && Boolean(remoteMeta.auto),
        autoSession: remoteMeta.autoSession || state.autoSession,
        autoBlockOnly: typeof remoteMeta.autoBlockOnly === 'boolean' ? remoteMeta.autoBlockOnly : state.autoBlockOnly,
        reason: remoteMeta.reason || state.reason,
        autoMatchReason: remoteMeta.autoMatchReason,
      }),
      autoBlockOnly: typeof remoteMeta.autoBlockOnly === 'boolean' ? remoteMeta.autoBlockOnly : state.autoBlockOnly,
      stepMode: typeof remoteMeta.stepMode === 'boolean' ? remoteMeta.stepMode : state.stepMode,
      reason: resolveReason(remoteMeta.reason || state.reason).id,
      autoMatchReason: typeof remoteMeta.autoMatchReason === 'boolean' ? remoteMeta.autoMatchReason : state.autoMatchReason,
      whitelist: nextWhitelist,
      cooldownMinSec: clampNumber(remoteMeta.cooldownMinSec, MIN_COOLDOWN_SEC, 300, state.cooldownMinSec),
      cooldownMaxSec: clampNumber(remoteMeta.cooldownMaxSec, MIN_COOLDOWN_SEC, 600, state.cooldownMaxSec),
      autoRetries: clampNumber(remoteMeta.autoRetries, 0, 3, state.autoRetries),
      maxConsecutiveFailures: clampNumber(remoteMeta.maxConsecutiveFailures, 1, 20, state.maxConsecutiveFailures),
      maxGrabFollowers: clampNumber(remoteMeta.maxGrabFollowers, 0, 10000, state.maxGrabFollowers),
      hourlySoftLimit: clampNumber(remoteMeta.hourlySoftLimit, 0, 500, state.hourlySoftLimit),
      actionTimestamps: Array.isArray(remoteMeta.actionTimestamps) ? remoteMeta.actionTimestamps.slice(-200) : state.actionTimestamps,
      activeTab: remoteMeta.activeTab || state.activeTab,
      minimized: typeof remoteMeta.minimized === 'boolean' ? remoteMeta.minimized : state.minimized,
      panelPos: remoteMeta.panelPos !== undefined ? remoteMeta.panelPos : state.panelPos,
      lastAction: Number(remoteMeta.lastAction) || state.lastAction,
      nextCooldownMs: clampNumber(remoteMeta.nextCooldownMs, MIN_COOLDOWN_SEC * 1000, 600000, state.nextCooldownMs),
      consecutiveFailures: clampNumber(remoteMeta.consecutiveFailures, 0, 100, state.consecutiveFailures),
      autoLock: remoteMeta.autoLock !== undefined ? remoteMeta.autoLock : state.autoLock,
      logs: Array.isArray(remoteMeta.logs) ? remoteMeta.logs.slice(-MAX_LOGS) : state.logs,
    };

    if (prevEnabled && !state.enabled) {
      if (typeof pendingJump !== 'undefined') pendingJump = null;
      clearStepPrompt(false);
      stopGrabbing = true;
      abortGrabWait('擴充功能已停用');
      abortActiveRun('擴充功能已在其他分頁或工具列停用，已中止操作');
    } else if (prevAuto && !state.auto) {
      if (typeof pendingJump !== 'undefined') pendingJump = null;
      clearStepPrompt(false);
      abortActiveRun('自動模式已在其他分頁或工具列停止，已中止操作');
    }
    if (typeof applyEnabledState === 'function') applyEnabledState();
    if (typeof syncBgKeepAlive === 'function') syncBgKeepAlive();
    render();
  }

  if (HAS_GM && typeof GM_addValueChangeListener === 'function') {
    GM_addValueChangeListener(META_STORAGE_KEY, (_name, _oldVal, newVal, remote) => {
      if (!remote || !newVal) return;
      if (shouldApplyRemoteState(state, newVal, TAB_ID)) {
        applyRemoteMetaSnapshot(newVal);
      }
    });
    GM_addValueChangeListener(QUEUE_STORAGE_KEY, (_name, _oldVal, newVal, remote) => {
      if (!remote || !Array.isArray(newVal)) return;
      state.queue = newVal;
      indexedQueueRef = null;
      syncQueueIndexes();
      render();
    });
    // N2 修復：監聽全部 32 個 done 分桶的跨分頁變更，防止舊分頁資料過期覆蓋他頁紀錄
    for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
      const bucketIdx = i;
      GM_addValueChangeListener(getDoneBucketKey(bucketIdx), (_name, _oldVal, newVal, remote) => {
        if (!remote) return;
        applyIncomingDoneBucket(bucketIdx, newVal);
        render();
      });
    }
  } else if (HAS_CHROME_STORAGE) {
    // 首次非同步還原（自動支援 v3 分片與 v2 舊版無縫遷移；確認寫入成功後才清理舊 key）
    chrome.storage.local.get(ALL_READ_STORAGE_KEYS, (items) => {
      const assembled = assembleStateFromStorage(items);
      storageHydrated = true;
      if (assembled.hasStoredData) {
        state = assembled.state;
        rebuildDoneBucketsFromState(state.done);
        indexedQueueRef = null;
        syncQueueIndexes();
        statsDirty = true;
        if (assembled.migratedFromLegacy) {
          // N6 修復：必須等待 chrome.storage.local.set 成功回呼後才移除舊 key
          writeStorageEntries(splitStateForStorage(state, getCachedStats()), (ok) => {
            if (ok) removeLegacyStorageKeys();
          });
        }
      }
      if (typeof applyEnabledState === 'function') applyEnabledState();
      if (typeof syncBgKeepAlive === 'function') syncBgKeepAlive();
      if (typeof autoTick === 'function') autoTick();
      render();
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;

        // 增量同步分片 queue 與單個 done bucket（避免反序列化整個 10,000 筆資料）
        const metaChange = changes[META_STORAGE_KEY]?.newValue;
        const isSelfWrite = Boolean(metaChange && metaChange.lastWriterTabId === TAB_ID);
        let dataChanged = false;

        if (!isSelfWrite && changes[QUEUE_STORAGE_KEY] && Array.isArray(changes[QUEUE_STORAGE_KEY].newValue)) {
          state.queue = changes[QUEUE_STORAGE_KEY].newValue;
          indexedQueueRef = null;
          syncQueueIndexes();
          dataChanged = true;
        }

        if (!isSelfWrite) {
          for (let i = 0; i < DONE_BUCKET_COUNT; i += 1) {
            const bk = getDoneBucketKey(i);
            if (!changes[bk]) continue;
            applyIncomingDoneBucket(i, changes[bk].newValue);
            dataChanged = true;
          }
        }

        if (metaChange && shouldApplyRemoteState(state, metaChange, TAB_ID)) {
          applyRemoteMetaSnapshot(metaChange);
          return;
        }

        // 相容升級過渡期來自舊版 v2 key 的 Popup/分頁寫入
        if (!metaChange && changes[STORAGE_KEY]?.newValue) {
          const remoteLegacy = migrateState(changes[STORAGE_KEY].newValue);
          if (shouldApplyRemoteState(state, remoteLegacy, TAB_ID)) {
            state.queue = remoteLegacy.queue;
            state.done = remoteLegacy.done;
            rebuildDoneBucketsFromState(state.done);
            indexedQueueRef = null;
            syncQueueIndexes();
            statsDirty = true;
            applyRemoteMetaSnapshot(remoteLegacy);
            return;
          }
        }

        if (dataChanged) render();
      });
    }

    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
        if (!req || typeof req !== 'object') return;
        if (req.type === 'TRB_SET_ENABLED') {
          setEnabled(Boolean(req.enabled));
          sendResponse({ ok: true, enabled: state.enabled });
        } else if (req.type === 'TRB_TOGGLE_PANEL') {
          if (!state.enabled) {
            sendResponse({ ok: false, enabled: false });
            return;
          }
          saveState((s) => ({ ...s, minimized: !s.minimized }), { replace: true });
          applyMinimizedState();
          render();
          sendResponse({ ok: true, enabled: true, minimized: state.minimized });
        } else if (req.type === 'TRB_SHOW_PANEL') {
          saveState((s) => ({ ...s, enabled: true, minimized: false }), { replace: true });
          applyEnabledState();
          applyMinimizedState();
          render();
          sendResponse({ ok: true, enabled: true, minimized: false });
        } else if (req.type === 'TRB_STOP_AUTO') {
          setAuto(false, '已從工具列彈窗緊急停止自動模式');
          sendResponse({ ok: true, auto: false });
        } else if (req.type === 'TRB_GET_STATUS') {
          sendResponse({
            ok: true,
            version: VERSION,
            enabled: state.enabled,
            handle: currentHandle(),
            pageState: detectPageState(),
            auto: state.auto,
            stats: getCachedStats(),
          });
        }
      });
    }
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('切換啟用／停用 檢舉＋封鎖 Pro', () => {
      setEnabled(!state.enabled);
    });
  }

  // =========================================================================
  // 4. 高效能、高成功率 DOM 互動與定位引擎（支援背景分頁不被節流）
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

  let activeRunController = null;
  let grabWaitCancelers = [];
  const pendingTimers = new Set();

  function flushPendingTimers(now = Date.now()) {
    for (const entry of [...pendingTimers]) {
      if (now >= entry.deadline) {
        pendingTimers.delete(entry);
        entry.finish();
      }
    }
  }

  function abortGrabWait() {
    const fns = grabWaitCancelers.splice(0);
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }

  function abortActiveRun(reason = '已取消操作') {
    if (!activeRunController || activeRunController.aborted) return false;
    activeRunController.aborted = true;
    activeRunController.reason = reason;
    const waiters = activeRunController.waiters.splice(0);
    for (const cancelFn of waiters) {
      try {
        cancelFn(reason);
      } catch {}
    }
    return true;
  }

  function checkAborted() {
    if (!state.enabled) {
      throw new UserCancelledError('擴充功能已停用，已中止操作');
    }
    if (activeRunController && activeRunController.aborted) {
      throw new UserCancelledError(activeRunController.reason || '已取消操作');
    }
  }

  // 可被背景心跳（TRB_TICK）與原生 setTimeout 雙重驅動的等待，徹底繞過背景分頁 60 秒節流
  const sleep = (ms) => {
    const ctrl = activeRunController;
    if (ctrl && (ctrl.aborted || !state.enabled)) {
      return Promise.reject(new UserCancelledError(ctrl.reason || '已取消操作'));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const deadline = Date.now() + Math.max(0, ms);
      let nativeTimer = null;
      let timerEntry = null;

      const cleanup = () => {
        if (nativeTimer !== null) {
          clearTimeout(nativeTimer);
          nativeTimer = null;
        }
        if (timerEntry) pendingTimers.delete(timerEntry);
        if (ctrl) {
          const idx = ctrl.waiters.indexOf(onAbort);
          if (idx >= 0) ctrl.waiters.splice(idx, 1);
        }
      };

      const onAbort = (reason) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new UserCancelledError(reason || '已取消操作'));
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (ctrl && (ctrl.aborted || !state.enabled)) {
          reject(new UserCancelledError(ctrl.reason || '已取消操作'));
        } else {
          resolve();
        }
      };

      timerEntry = { deadline, finish };
      pendingTimers.add(timerEntry);
      nativeTimer = setTimeout(finish, ms);
      if (ctrl) ctrl.waiters.push(onAbort);
    });
  };

  function grabSleep(ms) {
    if (stopGrabbing || !state.enabled) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const deadline = Date.now() + Math.max(0, ms);
      let nativeTimer = null;
      let timerEntry = null;

      const finish = () => {
        if (settled) return;
        settled = true;
        if (nativeTimer !== null) clearTimeout(nativeTimer);
        if (timerEntry) pendingTimers.delete(timerEntry);
        const idx = grabWaitCancelers.indexOf(finish);
        if (idx >= 0) grabWaitCancelers.splice(idx, 1);
        resolve();
      };

      timerEntry = { deadline, finish };
      pendingTimers.add(timerEntry);
      grabWaitCancelers.push(finish);
      nativeTimer = setTimeout(finish, ms);
    });
  }

  const jitterSleep = (minMs = 650, maxMs = 1350) => sleep(randomBetween(minMs, maxMs));

  // MV3 背景保活連線：當自動模式或操作進行中時，由 background.js 每 400ms 發送心跳驅動計時器
  let bgPort = null;
  let bgReconnectTimer = null;
  let lastBgConnectAt = 0;
  let lastBgPingAt = 0;
  let bgTickCount = 0;
  let lastBgTickAt = 0;
  let bgReconnectCount = 0;

  function isBgKeepAliveSupported() {
    return Boolean(
      HAS_CHROME_STORAGE &&
        typeof chrome.runtime !== 'undefined' &&
        typeof chrome.runtime.connect === 'function'
    );
  }

  function shouldMaintainBgKeepAlive() {
    return Boolean(
      isBgKeepAliveSupported() &&
        storageHydrated &&
        state.enabled &&
        (isAutoOwnedByTab(state, TAB_SESSION_ID) || busy || grabbingFans)
    );
  }

  function getBgKeepAliveDebug(now = Date.now()) {
    return {
      supported: isBgKeepAliveSupported(),
      shouldMaintain: shouldMaintainBgKeepAlive(),
      connected: Boolean(bgPort),
      tickCount: bgTickCount,
      lastTickAgoMs: lastBgTickAt > 0 ? Math.max(0, Math.round(now - lastBgTickAt)) : null,
      reconnects: bgReconnectCount,
    };
  }

  function disconnectBgKeepAlive() {
    if (bgReconnectTimer) {
      clearTimeout(bgReconnectTimer);
      bgReconnectTimer = null;
    }
    if (bgPort) {
      const p = bgPort;
      bgPort = null;
      try { p.disconnect(); } catch {}
    }
  }

  function syncBgKeepAlive() {
    if (typeof syncHiddenTabBoost === 'function') syncHiddenTabBoost();
    if (!shouldMaintainBgKeepAlive()) {
      disconnectBgKeepAlive();
      return;
    }
    if (bgPort) return;
    try {
      const port = chrome.runtime.connect({ name: 'trb-bg-keepalive' });
      const connectedAt = Date.now();
      bgPort = port;
      lastBgConnectAt = connectedAt;
      lastBgPingAt = connectedAt;
      port.onMessage.addListener((m) => {
        if (!m || m.type !== 'TRB_TICK') return;
        const now = Date.now();
        bgTickCount += 1;
        lastBgTickAt = now;
        // 每 15 秒回傳一次入站訊息，重置 MV3 Service Worker 的 30 秒閒置逾時
        if (now - lastBgPingAt >= 15000) {
          lastBgPingAt = now;
          try {
            port.postMessage({ type: 'TRB_KEEPALIVE_PING' });
          } catch {}
        }
        if (typeof pulseHiddenTabBoost === 'function') pulseHiddenTabBoost(now);
        flushPendingTimers(now);
        if (typeof autoTick === 'function') autoTick();
      });
      port.onDisconnect.addListener(() => {
        if (bgPort === port) bgPort = null;
        if (!shouldMaintainBgKeepAlive()) return;
        bgReconnectCount += 1;
        // 5 分鐘 MV3 Port 正常回收時以 microtask 立即重連，避免背景分頁 setTimeout 被節流 60 秒
        if (Date.now() - lastBgConnectAt > 3000) {
          Promise.resolve().then(() => {
            if (!bgPort && shouldMaintainBgKeepAlive()) syncBgKeepAlive();
          });
        } else {
          bgReconnectTimer = setTimeout(() => {
            bgReconnectTimer = null;
            syncBgKeepAlive();
          }, 1000);
        }
      });
      try {
        port.postMessage({ type: 'TRB_KEEPALIVE_PING' });
      } catch {}
    } catch {
      bgPort = null;
    }
  }

  const currentHandle = () => {
    const m = location.pathname.match(/^\/@([A-Za-z0-9._]+)\/?$/);
    return m ? normalizeHandle(m[1]) : null;
  };

  function getMainRoot() {
    return document.querySelector('main, [role="main"]') || document.body;
  }

  function visible(el, { allowZeroOpacityWhenHidden = false, allowUnlaidOutWhenHidden = false } = {}) {
    if (!el || !el.isConnected) return false;
    const isHidden = isDocTrulyHidden();
    const style = getComputedStyle(el);
    if (
      !isVisibilityStyleAllowed(style, {
        isDocHidden: isHidden,
        allowZeroOpacityWhenHidden,
        allowUnlaidOutWhenHidden,
      })
    ) {
      return false;
    }
    if (allowUnlaidOutWhenHidden && isHidden) return true;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  // 預設使用原生 click（避免 Meta Popover 被雙觸發關閉）；
  // 卡住無浮層時可升級為 synthetic（hover 預熱 + 完整 Pointer/Mouse/Focus + click）或 keyboard（focus + Enter）
  function smartClick(el, { synthetic = false, keyboard = false } = {}) {
    checkAborted();
    if (!el || !el.isConnected) return false;
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch {}
    checkAborted();
    if (keyboard) {
      try {
        if (typeof el.focus === 'function') el.focus({ preventScroll: true });
      } catch {
        try { el.focus(); } catch {}
      }
      try {
        const keyOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
        el.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
        el.dispatchEvent(new KeyboardEvent('keyup', keyOpts));
      } catch {}
      return true;
    }
    if (synthetic) {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const opts = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, button: 0 };
      const pOpts = { ...opts, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      try {
        // 預熱 Meta CometEntryPointPopoverTrigger（許多懶載入選單會在 pointerover/mouseenter 開始預載）
        el.dispatchEvent(new PointerEvent('pointerover', pOpts));
        el.dispatchEvent(new PointerEvent('pointerenter', { ...pOpts, bubbles: false }));
        el.dispatchEvent(new MouseEvent('mouseover', opts));
        el.dispatchEvent(new MouseEvent('mouseenter', { ...opts, bubbles: false }));
        el.dispatchEvent(new PointerEvent('pointerdown', { ...pOpts, buttons: 1 }));
        el.dispatchEvent(new MouseEvent('mousedown', { ...opts, buttons: 1 }));
        try {
          if (typeof el.focus === 'function') el.focus({ preventScroll: true });
        } catch {}
        el.dispatchEvent(new PointerEvent('pointerup', { ...pOpts, buttons: 0 }));
        el.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
      } catch {}
    }
    el.click();
    return true;
  }

  function getTopDialog({ allowZeroOpacityWhenHidden = true } = {}) {
    const visOpts = { allowZeroOpacityWhenHidden };
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter(
      (d) => !hostEl.contains(d) && visible(d, visOpts)
    );
    return dialogs.length ? dialogs[dialogs.length - 1] : null;
  }

  function getTopMenu({ allowZeroOpacityWhenHidden = true } = {}) {
    const visOpts = { allowZeroOpacityWhenHidden };
    const menus = [...document.querySelectorAll('[role="menu"]')].filter(
      (m) => !hostEl.contains(m) && visible(m, visOpts)
    );
    return menus.length ? menus[menus.length - 1] : null;
  }

  function getClickableElementsIn(
    root,
    selector = '[role="button"],[role="menuitem"],button,[role="link"],[role="radio"],[role="option"],[role="listitem"],[tabindex]:not([tabindex="-1"])',
    visOpts = {}
  ) {
    const scope = root || document;
    const seen = new Set();
    const out = [];
    for (const el of scope.querySelectorAll(selector)) {
      if (hostEl.contains(el) || seen.has(el)) continue;
      const rawText = el.textContent;
      if (!rawText || rawText.length > 160) continue;
      if (!visible(el, visOpts)) continue;
      seen.add(el);
      out.push(el);
    }
    return out;
  }

  // 先做廉價字串過濾、最後才呼叫 visible()，避免大量 Layout Thrashing
  // M2 修復：當 scope 為整個 document / body 時，預設關閉 span,div 葉節點掃描，絕不在千篇貼文頁做全頁葉節點遍歷
  function findByTexts(
    candidates,
    {
      root = null,
      selector = '[role="button"],[role="menuitem"],button,[role="link"]',
      allowSubstring = false,
      preferLast = false,
      maxTop = Infinity,
      allowLeafFallback = undefined,
      allowZeroOpacityWhenHidden = false,
      allowUnlaidOutWhenHidden = false,
      allowSelfMatch = false,
    } = {}
  ) {
    const scope = root || document;
    const isWholeDoc = scope === document || scope === document.body || scope === document.documentElement;
    const canLeafFallback = allowLeafFallback !== undefined ? Boolean(allowLeafFallback) : !isWholeDoc;
    const visOpts = { allowZeroOpacityWhenHidden, allowUnlaidOutWhenHidden };

    const hits = [];
    if (allowSelfMatch && scope && scope.nodeType === 1 && !hostEl.contains(scope) && typeof scope.matches === 'function') {
      if (scope.matches(selector)) {
        const txt = scope.textContent;
        if (
          txt &&
          txt.length <= 180 &&
          matchUiCandidates(txt, candidates, { allowSubstring }) &&
          visible(scope, visOpts) &&
          !(maxTop < Infinity && scope.getBoundingClientRect().top > maxTop)
        ) {
          hits.push(scope);
        }
      }
    }
    for (const el of scope.querySelectorAll(selector)) {
      if (hostEl.contains(el)) continue;
      const txt = el.textContent;
      if (!txt || txt.length > 180) continue;
      if (!matchUiCandidates(txt, candidates, { allowSubstring })) continue;
      if (!visible(el, visOpts)) continue;
      if (maxTop < Infinity && el.getBoundingClientRect().top > maxTop) continue;
      hits.push(el);
    }
    if (hits.length) {
      if (preferLast) return hits[hits.length - 1];
      hits.sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);
      return hits[0];
    }

    if (!canLeafFallback) return null;

    // 備援：葉節點文字精確匹配（僅限 dialog / menu / portal 等局部小容器）
    const leafHits = [];
    if (allowSelfMatch && scope && scope.nodeType === 1 && !hostEl.contains(scope) && scope.children.length === 0) {
      const txt = scope.textContent;
      if (
        txt &&
        txt.length <= 180 &&
        matchUiCandidates(txt, candidates, { allowSubstring }) &&
        visible(scope, visOpts) &&
        !(maxTop < Infinity && scope.getBoundingClientRect().top > maxTop)
      ) {
        leafHits.push(scope);
      }
    }
    for (const el of scope.querySelectorAll('span,div')) {
      if (hostEl.contains(el) || el.children.length !== 0) continue;
      const txt = el.textContent;
      if (!txt || txt.length > 180) continue;
      if (!matchUiCandidates(txt, candidates, { allowSubstring })) continue;
      if (!visible(el, visOpts)) continue;
      if (maxTop < Infinity && el.getBoundingClientRect().top > maxTop) continue;
      leafHits.push(el);
    }
    const leaf = leafHits.pop();
    return leaf
      ? leaf.closest('[role="button"],[role="menuitem"],button,[role="radio"],[tabindex]:not([tabindex="-1"])') || leaf
      : null;
  }

  // v2.4.3 修復：只在點擊後新出現的節點、標準 menu/dialog、role="menuitem"，
  // 以及 main 祖先鏈（含 #mount_0_0_xx 與 body）中不包含 main 的獨立 Portal 兄弟容器內尋找選單項，
  // 徹底解決 Meta 省略 role="menu" 且 Portal 掛在 React 根容器內的漏抓問題，同時維持零全頁掃描。
  function findMenuActionItemWithRoot(
    matchers,
    { addedRoots = null, preferredRoot = null, allowZeroOpacityWhenHidden = true, allowUnlaidOutWhenHidden = false } = {}
  ) {
    const main = getMainRoot();
    const searchInRoot = (root, { preferLast = true, allowSelfMatch = false, allowUnlaidOut = false } = {}) => {
      if (!root || !root.isConnected || hostEl.contains(root)) return null;
      if (root === document || root === document.body || root === document.documentElement) return null;
      if (main && root === main) return null;
      const hit = findByTexts(matchers, {
        root,
        selector: '[role="menuitem"],[role="button"],button',
        preferLast,
        allowLeafFallback: true,
        allowZeroOpacityWhenHidden,
        allowUnlaidOutWhenHidden: allowUnlaidOut,
        allowSelfMatch,
      });
      return hit ? { item: hit, root } : null;
    };

    if (preferredRoot && (!main || !preferredRoot.contains(main))) {
      const hit = searchInRoot(preferredRoot, {
        preferLast: true,
        allowSelfMatch: true,
        allowUnlaidOut: allowUnlaidOutWhenHidden,
      });
      if (hit) return hit;
    }

    const menuScope = getTopMenu({ allowZeroOpacityWhenHidden }) || getTopDialog({ allowZeroOpacityWhenHidden });
    if (menuScope) {
      const hit = searchInRoot(menuScope, { preferLast: false });
      if (hit) return hit;
    }

    // 優先只在點擊 ⋯ 後新掛載進 DOM 的節點子樹裡尋找（O(新增節點數)，零誤抓主頁舊按鈕）
    if (Array.isArray(addedRoots) && addedRoots.length) {
      const seenAdded = new Set();
      for (let i = addedRoots.length - 1; i >= 0; i -= 1) {
        const node = addedRoots[i];
        if (!node || seenAdded.has(node) || !node.isConnected) continue;
        seenAdded.add(node);
        if (hostEl.contains(node) || node === main) continue;
        if (main && node.contains(main)) continue;
        if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE' || node.tagName === 'LINK') continue;
        const hit = searchInRoot(node, {
          preferLast: true,
          allowSelfMatch: true,
          allowUnlaidOut: allowUnlaidOutWhenHidden,
        });
        if (hit) return hit;
      }
    }

    // 若本次呼叫是「背景未排版寬鬆回退」，僅限搜尋上面剛新增的節點，不掃描頁面上其他舊容器
    if (allowUnlaidOutWhenHidden) return null;

    // 輕量快查：直接找 role="menuitem"（通常僅 0~8 個節點）
    const directMenuItem = findByTexts(matchers, {
      root: document,
      selector: '[role="menuitem"]',
      preferLast: true,
      allowLeafFallback: false,
      allowZeroOpacityWhenHidden,
    });
    if (directMenuItem) {
      const root = directMenuItem.closest('[role="menu"],[role="dialog"]') || directMenuItem.parentElement;
      return { item: directMenuItem, root };
    }

    // 備援：沿著 main 往上走到 document.body，只掃描各層「不包含 main」的尾部兄弟 Portal 容器
    // （涵蓋掛在 #mount_0_0_xx 內與 main 平行的浮層容器，以及直接掛在 body 末尾的浮層容器）
    const visitedParents = new Set();
    let cur = main && main !== document.body ? main : null;
    const parentChain = [];
    while (cur && cur.parentElement && parentChain.length < 6) {
      parentChain.push({ parent: cur.parentElement, excludeBranch: cur });
      if (cur.parentElement === document.body) break;
      cur = cur.parentElement;
    }
    if (document.body && !parentChain.some((p) => p.parent === document.body)) {
      parentChain.push({ parent: document.body, excludeBranch: main });
    }

    for (const { parent, excludeBranch } of parentChain) {
      if (!parent || visitedParents.has(parent)) continue;
      visitedParents.add(parent);
      const children = parent.children || [];
      let checkedPortals = 0;
      for (let i = children.length - 1; i >= 0 && checkedPortals < 6; i -= 1) {
        const child = children[i];
        if (!child || child === hostEl || child === excludeBranch || child === main) continue;
        if (main && child.contains(main)) continue;
        if (child.tagName === 'SCRIPT' || child.tagName === 'STYLE' || child.tagName === 'LINK') continue;
        if (!child.textContent) continue;
        checkedPortals += 1;
        const hit = searchInRoot(child, { preferLast: true, allowSelfMatch: true });
        if (hit) return hit;
      }
    }

    return null;
  }

  function findMenuActionItem(matchers, options = {}) {
    const res = findMenuActionItemWithRoot(matchers, options);
    return res ? res.item : null;
  }

  // N1 修復：個人主頁頂部雙階段 O(1) 掃描：
  // 階段 1 直接掃描 main 前 80 個按鈕/連結（徹底免疫深層 React div 與 SVG path 數量），
  // 階段 2 僅在需要粉絲列或階段 1 無結果時以跳過 SVG 子樹的 TreeWalker 掃描（上限 2,500 非 SVG 元素並依幾何高度早停）。
  const PROFILE_HEADER_MAX_BUTTONS = 80;
  const PROFILE_HEADER_MAX_NON_SVG_NODES = 2500;

  function scanProfileHeader({ needFollowers = false } = {}) {
    const main = getMainRoot();
    const result = {
      editProfileBtn: null,
      unblockBtn: null,
      followBtn: null,
      followersEl: null,
    };
    if (!main) return result;

    // 階段 1：按鈕快篩（不受前面 div/svg 嵌套數量限制，最多檢查前 80 個按鈕）
    const topBtnNodes = main.querySelectorAll('button, [role="button"], [role="link"]');
    const btnLimit = Math.min(topBtnNodes.length, PROFILE_HEADER_MAX_BUTTONS);
    const checkViewportTop = window.scrollY < 120;
    let belowFoldBtns = 0;

    for (let i = 0; i < btnLimit; i += 1) {
      const node = topBtnNodes[i];
      if (hostEl.contains(node)) continue;
      const txt = node.textContent;
      if (!txt || txt.length > 40) continue;

      const tag = node.tagName;
      const role = node.getAttribute('role');
      const isBtn = tag === 'BUTTON' || role === 'button';

      if (!result.unblockBtn && isBtn && matchUiCandidates(txt, UI_TEXT.unblock)) {
        if (visible(node)) {
          const top = node.getBoundingClientRect().top;
          if (top <= 560) {
            result.unblockBtn = node;
            break;
          }
          if (checkViewportTop && top > 720) belowFoldBtns += 1;
        }
      } else if (!result.editProfileBtn && matchUiCandidates(txt, UI_TEXT.editProfile)) {
        if (visible(node)) {
          const top = node.getBoundingClientRect().top;
          if (top <= 560) {
            result.editProfileBtn = node;
            break;
          }
          if (checkViewportTop && top > 720) belowFoldBtns += 1;
        }
      } else if (!result.followBtn && isBtn && txt.length <= 30 && UI_TEXT.followActionPattern.test(normalizeUiText(txt))) {
        if (visible(node)) {
          const top = node.getBoundingClientRect().top;
          if (top <= 560) {
            result.followBtn = node;
            break;
          }
          if (checkViewportTop && top > 720) belowFoldBtns += 1;
        }
      }

      if (checkViewportTop && belowFoldBtns >= 8) break;
    }

    // 階段 2：僅在呼叫方需要 followersEl，或階段 1 沒找到任何主頁按鈕時，以跳過 SVG 子樹的 TreeWalker 補掃粉絲列
    const shouldScanFollowers =
      needFollowers || (!result.editProfileBtn && !result.unblockBtn && !result.followBtn);

    if (shouldScanFollowers) {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT, {
        acceptNode(n) {
          if (n === hostEl) return NodeFilter.FILTER_REJECT;
          // 跳過整棵 SVG 子樹（path / circle / g / defs），避免大量 SVG 節點佔用額度
          if (n.tagName === 'SVG' || n.tagName === 'svg') return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      let visited = 0;
      let node = walker.nextNode();
      while (node && visited < PROFILE_HEADER_MAX_NON_SVG_NODES) {
        visited += 1;
        const tag = node.tagName;
        if (tag === 'SPAN' || tag === 'DIV') {
          const txt = node.textContent;
          if (txt && txt.length <= 50 && UI_TEXT.followersPattern.test(txt)) {
            let childHas = false;
            for (let i = 0; i < node.children.length; i += 1) {
              if (UI_TEXT.followersPattern.test(node.children[i].textContent || '')) {
                childHas = true;
                break;
              }
            }
            if (!childHas && visible(node)) {
              result.followersEl = node;
              break;
            }
          }
        }
        // 在頁面頂部時，每 150 個非 SVG 節點抽樣一次幾何高度，超過頂部 Header 區即提早結束
        if (checkViewportTop && visited >= 300 && visited % 150 === 0) {
          const r = node.getBoundingClientRect();
          if (r.height > 0 && r.top > 760) break;
        }
        node = walker.nextNode();
      }
    }

    return result;
  }

  // 僅取 main 頂部文字（上限 maxChars），避免在千篇貼文主頁上呼叫 main.textContent 產生超長字串
  function getMainTopText(maxChars = 1800) {
    const main = getMainRoot();
    if (!main) return '';
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let buf = '';
    let n = walker.nextNode();
    while (n && buf.length < maxChars) {
      if (!hostEl.contains(n)) {
        const v = n.nodeValue;
        if (v && v.trim()) buf += (buf ? ' ' : '') + v.trim();
      }
      n = walker.nextNode();
    }
    return buf.slice(0, maxChars);
  }

  function findUnblockButton() {
    return scanProfileHeader().unblockBtn;
  }

  function findEditProfileButton() {
    return scanProfileHeader().editProfileBtn;
  }

  function followersRow() {
    return scanProfileHeader({ needFollowers: true }).followersEl;
  }

  function findProfileFollowButton() {
    return scanProfileHeader().followBtn;
  }

  // 嚴格判斷是否已封鎖：絕不掃描貼文或自介文字，防止誤判
  function isAlreadyBlockedPage(headerSnap = null) {
    const hdr = headerSnap || scanProfileHeader();
    if (hdr.unblockBtn) return true;
    // 若畫面上還有追蹤鈕、編輯鈕或粉絲列，代表這是正常未封鎖主頁
    if (hdr.followBtn || hdr.followersEl || hdr.editProfileBtn) return false;
    const text = normalizeUiText(getMainTopText(1800)).toLowerCase();
    return UI_TEXT.blockedNotice.some((kw) => text.includes(kw.toLowerCase()));
  }

  function findRateLimitMessage() {
    for (const box of document.querySelectorAll('[role="dialog"],[role="alert"]')) {
      if (hostEl.contains(box)) continue;
      const txt = normalizeUiText(box.textContent);
      if (!txt) continue;
      if (!UI_TEXT.rateLimit.some((kw) => txt.toLowerCase().includes(kw.toLowerCase()))) continue;
      if (visible(box)) return txt.slice(0, 120);
    }
    return null;
  }

  function isNotFoundPage() {
    const txt = getMainTopText(1800).toLowerCase();
    return UI_TEXT.notFound.some((kw) => txt.includes(kw.toLowerCase()));
  }

  let cachedLoggedInHandle = null;
  let loggedInCheckedAt = 0;

  function detectLoggedInHandle() {
    const now = Date.now();
    if (cachedLoggedInHandle && now - loggedInCheckedAt < 30000) return cachedLoggedInHandle;
    for (const a of document.querySelectorAll('nav a[href^="/@"], header a[href^="/@"]')) {
      if (hostEl.contains(a)) continue;
      const m = (a.getAttribute('href') || '').match(/^\/@([A-Za-z0-9._]+)\/?$/);
      if (m && visible(a)) {
        cachedLoggedInHandle = normalizeHandle(m[1]);
        loggedInCheckedAt = now;
        return cachedLoggedInHandle;
      }
    }
    return null;
  }

  function isOwnProfilePage(handle, headerSnap = null) {
    const h = normalizeHandle(handle || currentHandle() || '');
    if (!h) return false;
    const selfHandle = detectLoggedInHandle();
    if (selfHandle && h === selfHandle) return true;
    const hdr = headerSnap || scanProfileHeader();
    return Boolean(hdr.editProfileBtn);
  }

  function detectPageState() {
    const h = currentHandle();
    if (!h) return 'non_profile';
    if (findRateLimitMessage()) return 'rate_limited';
    const selfHandle = detectLoggedInHandle();
    if (selfHandle && h === selfHandle) return 'own_profile';

    // 單次 O(1) Header 掃描一次判斷 own / blocked / ready，不再重複掃描全頁 4~5 次
    const hdr = scanProfileHeader();
    if (hdr.editProfileBtn) return 'own_profile';
    if (hdr.unblockBtn) return 'already_blocked';
    if (hdr.followBtn || hdr.followersEl) return 'ready';
    if (isAlreadyBlockedPage(hdr)) return 'already_blocked';
    if (isNotFoundPage()) return 'not_found';
    return 'loading';
  }

  // MutationObserver 即時元素偵測（N5 修復：80ms leading+trailing 時間節流）＋Service Worker 背景心跳超時備援：
  // DOM 剛出現選單或視窗時立即喚醒，連續高頻 DOM 變動時最多每 80ms 評估一次，兼顧即時性與低 CPU。
  function waitFor(fn, timeout = 5500, interval = 180) {
    try {
      checkAborted();
      const rateMsg = findRateLimitMessage();
      if (rateMsg) return Promise.reject(new RateLimitError(`偵測到 Threads 限流提示：${rateMsg}`));
      const immediate = fn();
      if (immediate) return Promise.resolve(immediate);
    } catch (err) {
      return Promise.reject(err);
    }

    const ctrl = activeRunController;
    const throttleMs = Math.min(80, Math.max(40, Math.floor(interval / 2)));

    return new Promise((resolve, reject) => {
      let settled = false;
      const deadline = Date.now() + Math.max(0, timeout);
      let lastEvalAt = Date.now();
      let observer = null;
      let pollTimer = null;
      let mutScheduled = false;
      let mutTimer = null;
      let mutTimerEntry = null;
      let timeoutEntry = null;
      let tickProbeEntry = null;

      const clearMutThrottle = () => {
        mutScheduled = false;
        if (mutTimer !== null) {
          clearTimeout(mutTimer);
          mutTimer = null;
        }
        if (mutTimerEntry) {
          pendingTimers.delete(mutTimerEntry);
          mutTimerEntry = null;
        }
      };

      const cleanup = () => {
        clearMutThrottle();
        if (observer) {
          try { observer.disconnect(); } catch {}
          observer = null;
        }
        if (pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (timeoutEntry) pendingTimers.delete(timeoutEntry);
        if (tickProbeEntry) pendingTimers.delete(tickProbeEntry);
        if (ctrl) {
          const idx = ctrl.waiters.indexOf(onAbort);
          if (idx >= 0) ctrl.waiters.splice(idx, 1);
        }
      };

      const finish = (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      };

      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onAbort = (reason) => {
        fail(new UserCancelledError(reason || '已取消操作'));
      };

      const evaluate = () => {
        if (settled) return;
        lastEvalAt = Date.now();
        try {
          checkAborted();
          const rateMsg = findRateLimitMessage();
          if (rateMsg) {
            fail(new RateLimitError(`偵測到 Threads 限流提示：${rateMsg}`));
            return;
          }
          const r = fn();
          if (r) {
            finish(r);
            return;
          }
          if (lastEvalAt >= deadline) {
            finish(null);
          }
        } catch (err) {
          fail(err);
        }
      };

      // 1. MutationObserver（含 80ms leading+trailing 節流，避免選單出現前每次 DOM 變動都重掃整頁）
      if (typeof MutationObserver === 'function' && (document.body || document.documentElement)) {
        try {
          observer = new MutationObserver((mutations) => {
            if (settled || mutScheduled) return;
            let relevant = false;
            for (let i = 0; i < mutations.length; i += 1) {
              const t = mutations[i].target;
              if (t && t !== hostEl && !hostEl.contains(t)) {
                relevant = true;
                break;
              }
            }
            if (!relevant) return;

            mutScheduled = true;
            const elapsedSinceEval = Date.now() - lastEvalAt;
            if (elapsedSinceEval >= throttleMs) {
              Promise.resolve().then(() => {
                mutScheduled = false;
                evaluate();
              });
            } else {
              const waitMs = Math.max(10, throttleMs - elapsedSinceEval);
              const runTrailing = () => {
                clearMutThrottle();
                evaluate();
              };
              mutTimerEntry = { deadline: Date.now() + waitMs, finish: runTrailing };
              pendingTimers.add(mutTimerEntry);
              mutTimer = setTimeout(runTrailing, waitMs);
            }
          });
          observer.observe(document.body || document.documentElement, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-checked', 'aria-selected', 'aria-disabled', 'style', 'class'],
          });
        } catch {
          observer = null;
        }
      }

      // 2. 背景心跳驅動的超時守門與定期探針（即使背景分頁 setInterval 被節流，每次 TRB_TICK 都會推進）
      timeoutEntry = { deadline, finish: () => finish(null) };
      pendingTimers.add(timeoutEntry);

      const scheduleTickProbe = () => {
        if (settled) return;
        tickProbeEntry = {
          deadline: Date.now() + Math.max(80, interval),
          finish: () => {
            evaluate();
            if (!settled) scheduleTickProbe();
          },
        };
        pendingTimers.add(tickProbeEntry);
      };
      scheduleTickProbe();

      // 3. 前景原生輪詢備援（防 CSS 狀態變更未觸發上述 attributeFilter）
      pollTimer = setInterval(evaluate, Math.max(80, interval));
      if (ctrl) ctrl.waiters.push(onAbort);
    });
  }

  let isDispatchingInternalEsc = false;

  function dispatchInternalEscape() {
    const active = document.activeElement;
    const target =
      active && active !== document.body && active !== document.documentElement && !hostEl.contains(active)
        ? active
        : document.body || document;
    const evt = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      which: 27,
      bubbles: true,
      cancelable: true,
    });
    isDispatchingInternalEsc = true;
    try {
      target.dispatchEvent(evt);
    } finally {
      isDispatchingInternalEsc = false;
    }
  }

  async function dismissOverlays({ force = false } = {}) {
    for (let i = 0; i < 3; i += 1) {
      const hasKnownOverlay = Boolean(getTopDialog() || getTopMenu());
      if (!hasKnownOverlay && !(force && i === 0)) break;
      dispatchInternalEscape();
      await sleep(280);
    }
  }

  // =========================================================================
  // 5. 逐步模式（內嵌確認條 + 脈衝紅框高亮）與即時步驟追蹤器
  // =========================================================================
  let pendingStepResolve = null;
  let highlightedEl = null;
  let currentStage = 0;

  function setStage(stage) {
    currentStage = Number.isInteger(Number(stage)) ? Number(stage) : 0;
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
        el.scrollIntoView({ block: 'center', behavior: document.hidden ? 'instant' : 'smooth' });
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

  async function clickStep(label, el, { synthetic = false } = {}) {
    if (!el) throw new Error(`找不到「${label}」`);
    if (state.stepMode && !state.auto) {
      const ok = await askStepConfirmation(label, el);
      if (!ok) throw new UserCancelledError('你取消了操作');
    }
    smartClick(el, { synthetic });
    await jitterSleep(650, 1250);
  }

  // =========================================================================
  // 6. 信心分數 4 層選單定位 + 狀態機檢舉精靈 + 封鎖驗證
  // =========================================================================
  function collectProfileMenuCandidates() {
    const main = getMainRoot();
    const hdr = scanProfileHeader({ needFollowers: true });
    const row = hdr.followersEl;
    const rr = row ? row.getBoundingClientRect() : null;
    const mid = rr ? (rr.top + rr.bottom) / 2 : null;
    const followBtn = hdr.followBtn;
    const maxY = followBtn ? followBtn.getBoundingClientRect().bottom + 50 : 480;
    const topLimit = Math.max(maxY, 480);

    // N1 修復：僅掃描 main 前 80 個按鈕（完全不受 SVG path / div 嵌套數限制，亦絕不掃描下方千篇貼文）
    let maxRightInRow = -Infinity;
    const headerButtons = [];
    if (main) {
      const btnNodes = main.querySelectorAll('button, [role="button"]');
      const limit = Math.min(btnNodes.length, PROFILE_HEADER_MAX_BUTTONS);
      let belowCount = 0;
      for (let i = 0; i < limit; i += 1) {
        const node = btnNodes[i];
        if (hostEl.contains(node)) continue;
        if (!visible(node, { allowZeroOpacityWhenHidden: true })) continue;
        const r = node.getBoundingClientRect();
        if (r.top > topLimit) {
          belowCount += 1;
          if (belowCount >= 8) break;
        } else if (r.top >= 20) {
          headerButtons.push({ b: node, r });
          if (rr && r.top <= mid + 18 && r.bottom >= mid - 18 && r.left > rr.right && node.querySelector('svg')) {
            if (r.right > maxRightInRow) maxRightInRow = r.right;
          }
        }
      }
    }

    const scored = [];
    for (const { b, r } of headerButtons) {
      const isAnchor = b.tagName === 'A' || Boolean(b.closest('a[href]'));
      const ariaParts = [
        b.getAttribute('aria-label') || '',
        b.getAttribute('title') || '',
        b.querySelector('[aria-label]')?.getAttribute('aria-label') || '',
        b.querySelector('title')?.textContent || '',
      ]
        .map((s) => s.trim())
        .filter(Boolean);
      const ariaLabel = ariaParts.join(' ');
      const svg = b.querySelector('svg');
      const inFollowersRow = Boolean(rr && svg && r.top <= mid + 18 && r.bottom >= mid - 18 && r.left > rr.right);
      const isRightmostInRow = inFollowersRow && Math.abs(r.right - maxRightInRow) <= 4;
      const hasMoreAria = Boolean(ariaLabel && UI_TEXT.moreAriaPattern.test(ariaLabel));
      const hasThreeDotSvg = Boolean(svg && svg.querySelectorAll('circle').length === 3);
      const ariaHasPopup = (b.getAttribute('aria-haspopup') || '').toLowerCase();
      const hasMenuPopupAttr = ariaHasPopup === 'menu' || ariaHasPopup === 'true';
      const hasTogglePressed = b.hasAttribute('aria-pressed') || b.hasAttribute('aria-checked');

      const score = scoreMenuCandidate({
        inFollowersRow,
        isRightmostInRow,
        hasMoreAria,
        hasThreeDotSvg,
        hasMenuPopupAttr,
        hasTogglePressed,
        isAnchor,
        ariaLabel,
      });
      if (score <= 0) continue;

      const tags = [];
      if (inFollowersRow) tags.push(isRightmostInRow ? '同行最右' : '同行');
      if (hasMoreAria) tags.push('更多標籤');
      if (hasThreeDotSvg) tags.push('三圓點SVG');
      if (hasMenuPopupAttr) tags.push('選單屬性');

      scored.push({ el: b, score, strategy: `${tags.join('+')}(${score})` });
    }

    return scored.sort((a, b) => b.score - a.score);
  }

  // Wait until the subtree stops mutating (quietMs without mutations), capped at maxMs.
  // 接入 pendingTimers 讓 MV3 Service Worker 心跳在背景分頁也能準時喚醒，避免原生 setTimeout 被節流多卡數秒。
  function waitForDomQuiet(root, quietMs = 300, maxMs = 1800) {
    return new Promise((resolve) => {
      if (!root || typeof MutationObserver !== 'function') { resolve(false); return; }
      let quietTimer = null;
      let quietEntry = null;
      let capTimer = null;
      let capEntry = null;
      let done = false;
      const clearQuiet = () => {
        if (quietTimer !== null) {
          clearTimeout(quietTimer);
          quietTimer = null;
        }
        if (quietEntry) {
          pendingTimers.delete(quietEntry);
          quietEntry = null;
        }
      };
      const finish = (quiet) => {
        if (done) return;
        done = true;
        clearQuiet();
        if (capTimer !== null) {
          clearTimeout(capTimer);
          capTimer = null;
        }
        if (capEntry) {
          pendingTimers.delete(capEntry);
          capEntry = null;
        }
        mo.disconnect();
        resolve(quiet);
      };
      const arm = () => {
        clearQuiet();
        quietEntry = { deadline: Date.now() + quietMs, finish: () => finish(true) };
        pendingTimers.add(quietEntry);
        quietTimer = setTimeout(() => finish(true), quietMs);
      };
      const mo = new MutationObserver(arm);
      capEntry = { deadline: Date.now() + maxMs, finish: () => finish(false) };
      pendingTimers.add(capEntry);
      capTimer = setTimeout(() => finish(false), maxMs);
      mo.observe(root, { childList: true, subtree: true });
      arm();
    });
  }

  async function openProfileMenu({ requiredAction = 'any' } = {}) {
    setStage(1);
    if (window.scrollY > 100) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      await sleep(300);
    }

    await waitFor(() => followersRow() || findProfileFollowButton() || isAlreadyBlockedPage(), 5000);
    if (isAlreadyBlockedPage()) return { alreadyBlocked: true };

    await waitForDomQuiet(getMainRoot() || document.body);
    let candidates = collectProfileMenuCandidates();
    if (!candidates.length) {
      // 主頁表頭可能晚於「追蹤」鈕數百毫秒才掛載 ⋯，耐心等待直到候選出現
      await waitFor(
        () => collectProfileMenuCandidates().length > 0 || isAlreadyBlockedPage(),
        isDocTrulyHidden() ? 5000 : 3000
      );
      if (isAlreadyBlockedPage()) return { alreadyBlocked: true };
      candidates = collectProfileMenuCandidates();
    }
    if (!candidates.length) {
      throw new Error('找不到頭像旁的 ⋯ 按鈕（請確認在個人主頁頂部）');
    }

    const matchTargetMenuAction = (roots, preferredRoot = null, { allowUnlaidOutWhenHidden = false } = {}) => {
      const opts = { addedRoots: roots, preferredRoot, allowUnlaidOutWhenHidden };
      if (requiredAction === 'report') {
        return findMenuActionItemWithRoot(getReportMenuMatchers(), opts);
      }
      if (requiredAction === 'block') {
        return findMenuActionItemWithRoot(getBlockActionMatchers(), opts);
      }
      return (
        findMenuActionItemWithRoot(getReportMenuMatchers(), opts) ||
        findMenuActionItemWithRoot(getBlockActionMatchers(), opts)
      );
    };

    const resolveAriaControlledRoot = (btn) => {
      if (!btn || !btn.isConnected) return { id: '', node: null };
      const rawIds = (btn.getAttribute('aria-controls') || btn.getAttribute('aria-owns') || '').trim();
      if (!rawIds) return { id: '', node: null };
      const ids = rawIds.split(/\s+/).filter(Boolean);
      for (const id of ids) {
        const node = document.getElementById(id);
        if (node && !hostEl.contains(node)) return { id, node };
      }
      return { id: ids[0] || '', node: null };
    };

    const describeAddedNodes = (nodes) =>
      nodes
        .filter((n) => n && n.isConnected)
        .slice(0, 3)
        .map((n) => {
          let rectStr = '';
          let styleStr = '';
          try {
            const r = n.getBoundingClientRect();
            rectStr = `${Math.round(r.width)}x${Math.round(r.height)}`;
            const st = getComputedStyle(n);
            styleStr = `${st.display}/${st.visibility}/op${st.opacity}`;
          } catch {}
          const role = n.getAttribute('role') || '';
          const txt = sanitizeDebugText(normalizeUiText(n.textContent).slice(0, 24), 24);
          return `${n.tagName.toLowerCase()}${role ? `[${role}]` : ''}(${rectStr},${styleStr})${txt ? `「${txt}」` : ''}`;
        })
        .filter(Boolean)
        .join('；');

    // 只使用真正的 <main>/[role="main"] 做內外分流；若頁面沒有 <main> 則傳 null，絕不用 document.body 誤把所有浮層算進「貼文」
    const realMain = document.querySelector('main, [role="main"]');
    const plan = buildMenuTriggerPlan(candidates, { isHidden: isDocTrulyHidden() });
    const skipSameCandidateRetry = new Map();
    let lastMenuSummary = '';
    const attempts = [];

    for (let stepIdx = 0; stepIdx < plan.length; stepIdx += 1) {
      const step = plan[stepIdx];
      if (step.onlyWhenNoPortal && skipSameCandidateRetry.get(step.candidateIdx)) {
        continue;
      }
      let cand = candidates[step.candidateIdx];
      if (!cand) continue;
      let { el, strategy } = cand;
      // 主頁表頭可能在貼文串載入時被 React 重新渲染：舊節點已脫離 DOM 時重新取得同順位候選，避免「點了空氣」
      if (!el.isConnected) {
        const fresh = collectProfileMenuCandidates();
        if (fresh[step.candidateIdx]) ({ el, strategy } = fresh[step.candidateIdx]);
      }

      // 若前次失敗留下 aria-expanded="true"（例如背景頁 Escape 未關掉），先檢視是否已有選單；若無則先歸零成 false 再正式開啟
      if (el.isConnected && el.getAttribute('aria-expanded') === 'true') {
        const preCtrl = resolveAriaControlledRoot(el);
        const alreadyOpen = matchTargetMenuAction(preCtrl.node ? [preCtrl.node] : [], preCtrl.node);
        if (alreadyOpen) return { alreadyBlocked: false, strategy, menuRoot: alreadyOpen.root };
        smartClick(el);
        await sleep(250);
      }

      const outsideRoots = [];
      const insideRoots = [];
      const buckets = { outside: outsideRoots, inside: insideRoots };
      const addedSet = new Set();
      let clickObserver = null;
      if (typeof MutationObserver === 'function' && document.body) {
        clickObserver = new MutationObserver((mutations) => {
          for (let i = 0; i < mutations.length; i += 1) {
            const added = mutations[i].addedNodes;
            for (let j = 0; j < added.length; j += 1) {
              const node = added[j];
              if (!node || node.nodeType !== 1) continue;
              if (hostEl.contains(node) || addedSet.has(node)) continue;
              if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE' || node.tagName === 'LINK') continue;
              addedSet.add(node);
              classifyAddedMenuNode(node, realMain, buckets);
            }
          }
        });
        clickObserver.observe(document.body, { childList: true, subtree: true });
      }
      // Menus are portals outside <main>: search those first; in-main additions last
      const orderedRoots = () => [...insideRoots, ...outsideRoots]; // searched from the end -> outside first

      const hiddenAtClick = isDocTrulyHidden();
      const expBefore = el.isConnected ? el.getAttribute('aria-expanded') : null;
      let clicked = false;
      let found = null;
      try {
        if (step.triggerMode === 'keyboard') {
          clicked = smartClick(el, { keyboard: true });
        } else if (step.triggerMode === 'synthetic') {
          clicked = smartClick(el, { synthetic: true });
        } else {
          clicked = smartClick(el);
        }
        if (clicked && isDocTrulyHidden()) {
          pulseHiddenTabBoost();
        }
        const probeMenu = () => {
          const ctrl = resolveAriaControlledRoot(el);
          const roots = ctrl.node ? [...orderedRoots(), ctrl.node] : orderedRoots();
          const hit = matchTargetMenuAction(roots, ctrl.node);
          if (hit) return hit;
          // 隱藏分頁中剛掛載的浮層可能尚未跑完 Blink layout（rect 0x0 / visibility:hidden）；僅針對剛新增的 roots 放寬一次
          if (isDocTrulyHidden() && roots.length > 0) {
            return matchTargetMenuAction(roots, ctrl.node, { allowUnlaidOutWhenHidden: true });
          }
          return null;
        };
        found = !clicked ? null : await waitFor(probeMenu, step.waitMs);
        // 若按鈕已從 false 切為 true（React 已開啟狀態）但背景分頁浮層尚在載入，再喚醒一次並補等 1.5 秒
        if (!found && clicked && el.isConnected && el.getAttribute('aria-expanded') === 'true' && expBefore !== 'true') {
          if (isDocTrulyHidden()) pulseHiddenTabBoost();
          found = await waitFor(probeMenu, 1500);
        }
      } finally {
        if (clickObserver) clickObserver.disconnect();
      }

      const expAfter = el.isConnected ? el.getAttribute('aria-expanded') : null;
      const ctrlInfo = resolveAriaControlledRoot(el);
      const expNote =
        expBefore !== expAfter
          ? `·exp:${expBefore ?? 'null'}->${expAfter ?? 'null'}`
          : expAfter !== null
            ? `·exp:${expAfter}`
            : '';
      const ctrlNote = ctrlInfo.id ? `·ctrl:${ctrlInfo.node ? 'ok' : 'miss'}` : '';

      if (shouldSkipSameCandidateRetry({ hadPortal: outsideRoots.length > 0, expAfter })) {
        skipSameCandidateRetry.set(step.candidateIdx, true);
      }

      attempts.push(
        `${strategy || '?'}·${step.triggerMode}${clicked ? '' : '·節點已失效'}${hiddenAtClick ? '·背景' : '·前景'}` +
          `·浮層${outsideRoots.length}/內層${insideRoots.length}${expNote}${ctrlNote}`
      );
      lastMenuAttempts = attempts.slice(-5);
      if (found) return { alreadyBlocked: false, strategy, menuRoot: found.root };

      const menuItems = [...document.querySelectorAll('[role="menuitem"]')]
        .filter((e) => !hostEl.contains(e) && visible(e, { allowZeroOpacityWhenHidden: true }))
        .map((e) => e.textContent.trim())
        .filter(Boolean)
        .slice(0, 5);
      if (menuItems.length) {
        lastMenuSummary = menuItems.join('、');
      } else if (outsideRoots.length) {
        lastMenuSummary = describeAddedNodes(outsideRoots);
      } else if (ctrlInfo.node && ctrlInfo.node.isConnected) {
        lastMenuSummary = describeAddedNodes([ctrlInfo.node]);
      } else if (insideRoots.length) {
        lastMenuSummary = `內層:${describeAddedNodes(insideRoots)}`;
      }

      if (outsideRoots.length > 0 || menuItems.length > 0 || expAfter === 'true' || getTopMenu() || getTopDialog()) {
        await dismissOverlays({ force: true });
        await sleep(220);
      } else {
        await sleep(160);
      }
    }

    const anyHidden = attempts.some((a) => a.includes('·背景')) || isDocTrulyHidden();
    const bgHint = anyHidden
      ? `；背景分頁，shim=${isPageShimInstalled() ? '已安裝' : '未安裝'}，main=${realMain ? realMain.tagName : 'NONE'}，加速影格 ${readHiddenBoostFrames()}/idle ${readHiddenBoostIdle()}/io ${readHiddenBoostIo()}`
      : '';
    const actionLabel = requiredAction === 'block' ? '封鎖選單' : requiredAction === 'report' ? '檢舉選單' : '檢舉/封鎖選單';
    throw new Error(
      `點了 ⋯ 但沒出現${actionLabel}（最後看到：${lastMenuSummary || '無浮層選單'}${bgHint}；嘗試：${attempts.join('｜')}）`
    );
  }

  function isHeadingElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (/^H[1-6]$/.test(el.tagName)) return true;
    return (el.getAttribute('role') || '').toLowerCase() === 'heading';
  }

  function isDisabledControl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled) return true;
    return el.getAttribute('aria-disabled') === 'true';
  }

  function isExplicitInteractiveControl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'BUTTON' || (el.tagName === 'A' && el.hasAttribute('href'))) return true;
    const role = (el.getAttribute('role') || '').toLowerCase();
    return role === 'button' || role === 'menuitem' || role === 'radio' || role === 'option' || role === 'link';
  }

  function snapshotDialog(dialog) {
    const entriesByText = new Map();
    const visOpts = { allowZeroOpacityWhenHidden: true };

    const consider = (el, text, priority) => {
      if (!el || !text || isDisabledControl(el)) return;
      const rect = el.getBoundingClientRect();
      const candidate = { el, text, priority, top: rect.top };
      const prev = entriesByText.get(text);
      entriesByText.set(text, pickPreferredDialogEntry(prev, candidate));
    };

    for (const el of getClickableElementsIn(
      dialog,
      '[role="button"],[role="menuitem"],button,[role="link"],[role="radio"],[role="option"],[role="listitem"],[tabindex]:not([tabindex="-1"])',
      visOpts
    )) {
      if (isDisabledControl(el)) continue;
      const isReal = isExplicitInteractiveControl(el);
      // 略過僅靠 tabindex 聚焦的標題元素（避免頂部標題「檢舉」覆蓋底部送出按鈕「檢舉」）
      if (!isReal && (isHeadingElement(el) || el.closest('h1,h2,h3,h4,h5,h6,[role="heading"]'))) continue;
      const text = normalizeUiText(el.textContent);
      if (!text) continue;
      const priority = isReal && !isHeadingElement(el) ? 3 : 2;
      consider(el, text, priority);
    }

    // 補充葉節點文字（防 Meta 使用純 div 搭配 onClick 而無 role/tabindex）
    for (const leaf of dialog.querySelectorAll('span,div')) {
      if (hostEl.contains(leaf) || leaf.children.length !== 0) continue;
      const text = normalizeUiText(leaf.textContent);
      if (!text || text.length > 90) continue;
      if (!visible(leaf, visOpts)) continue;
      const interactiveAncestor = leaf.closest(
        '[role="button"],[role="menuitem"],[role="radio"],[role="option"],button,[role="link"],[tabindex]:not([tabindex="-1"])'
      );
      // 若葉節點在標題（h1~h6 / role="heading"）裡且沒有真正的按鈕祖先，絕不當作可點擊按鈕
      if (!interactiveAncestor && leaf.closest('h1,h2,h3,h4,h5,h6,[role="heading"]')) continue;
      const target = interactiveAncestor || leaf;
      if (isDisabledControl(target)) continue;
      const priority =
        interactiveAncestor && isExplicitInteractiveControl(interactiveAncestor) ? 3 : interactiveAncestor ? 2 : 1;
      consider(target, text, priority);
    }

    const entries = [...entriesByText.values()];
    const hasSelectedOption = Boolean(
      dialog.querySelector('[aria-checked="true"], [aria-selected="true"], input[type="radio"]:checked')
    );

    return {
      dialogText: normalizeUiText(dialog.textContent),
      buttonEntries: entries,
      buttons: entries.map((b) => b.text),
      hasSelectedOption,
    };
  }

  async function doReportWizard(reasonId, { allowBlockShortcut = false } = {}) {
    const reason = resolveReason(reasonId);
    const openRes = await openProfileMenu({ requiredAction: 'report' });
    if (openRes.alreadyBlocked) return { alreadyBlocked: true, blockedViaShortcut: false };
    setStage(2);

    const reportMenuItem = findMenuActionItem(getReportMenuMatchers(), { preferredRoot: openRes.menuRoot });
    await clickStep('檢舉', reportMenuItem);

    const firstDialog = await waitFor(getTopDialog, 5000);
    if (!firstDialog) {
      throw new Error('已點擊「檢舉」，但檢舉視窗沒有出現');
    }

    let lastFingerprint = '';
    let stagnantTicks = 0;
    let lastClickedBtn = null;
    let triedBlockShortcut = false;
    let submittedReport = false;

    for (let turn = 0; turn < 28; turn += 1) {
      const rateMsg = findRateLimitMessage();
      if (rateMsg) throw new RateLimitError(`偵測到 Threads 限流提示：${rateMsg}`);

      const dlg = getTopDialog();
      if (!dlg) {
        const nextDlg = await waitFor(getTopDialog, 1600);
        if (!nextDlg) {
          const postRateMsg = findRateLimitMessage();
          if (postRateMsg) throw new RateLimitError(`偵測到 Threads 限流提示：${postRateMsg}`);
          if (submittedReport) {
            return { alreadyBlocked: false, blockedViaShortcut: false };
          }
          break;
        }
        continue;
      }

      const snap = snapshotDialog(dlg);
      const fingerprint = `${snap.dialogText.slice(0, 140)}|${snap.buttons.join(',')}|${snap.hasSelectedOption}`;
      const decision = decideReportWizardAction(
        { dialogText: snap.dialogText, buttons: snap.buttons, hasSelectedOption: snap.hasSelectedOption },
        reason,
        { wantBlockShortcut: allowBlockShortcut, triedBlockShortcut }
      );

      if (decision.action === 'rate_limit') {
        throw new RateLimitError('偵測到 Threads 限流或暫時限制提示');
      }

      if (decision.action === 'click_block_shortcut') {
        triedBlockShortcut = true;
        const hit = snap.buttonEntries.find((b) => b.text === decision.targetText);
        if (hit) {
          setStage(3);
          await clickStep(decision.label, hit.el);
          const confirmBtn = await waitFor(() => {
            const d2 = getTopDialog();
            return d2
              ? findByTexts(UI_TEXT.block, {
                  root: d2,
                  selector: '[role="button"],button',
                  allowZeroOpacityWhenHidden: true,
                })
              : null;
          }, 2500);
          if (confirmBtn) await clickStep('確認封鎖', confirmBtn);
          await dismissOverlays();
          const verified = await waitFor(isAlreadyBlockedPage, 4500);
          if (verified) return { alreadyBlocked: false, blockedViaShortcut: true };
        }
        continue;
      }

      if (decision.action === 'success') {
        if (decision.targetText) {
          const doneHit = snap.buttonEntries.find((b) => b.text === decision.targetText);
          if (doneHit) smartClick(doneHit.el);
        }
        await sleep(450);
        await dismissOverlays();
        return { alreadyBlocked: false, blockedViaShortcut: false };
      }

      if (decision.action === 'click') {
        const hit = snap.buttonEntries.find((b) => b.text === decision.targetText);
        if (hit) {
          if (
            decision.label === '提交檢舉' ||
            decision.label.includes('（送出）')
          ) {
            submittedReport = true;
          }
          if (fingerprint === lastFingerprint) {
            stagnantTicks += 1;
            if (stagnantTicks === 2 && lastClickedBtn && lastClickedBtn.isConnected) {
              // 第一次原生 click 沒反應時，改用完整合成 Pointer/Mouse 事件補點
              smartClick(lastClickedBtn, { synthetic: true });
              await jitterSleep(700, 1200);
              continue;
            }
            if (stagnantTicks >= 5) {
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
    if (getTopDialog()) {
      await waitFor(() => !getTopDialog(), 1500);
    }
    const openRes = await openProfileMenu({ requiredAction: 'block' });
    if (openRes.alreadyBlocked) return { status: 'blocked', text: '已經封鎖過' };
    setStage(3);

    const blockMenuItem = findMenuActionItem(getBlockActionMatchers(), { preferredRoot: openRes.menuRoot });
    await clickStep('封鎖（選單）', blockMenuItem);

    const confirmBtn = await waitFor(() => {
      const dlg = getTopDialog();
      return dlg
        ? findByTexts(getBlockActionMatchers(), {
            root: dlg,
            selector: '[role="button"],button',
            allowZeroOpacityWhenHidden: true,
          })
        : null;
    }, 5000);
    await clickStep('封鎖（確認視窗）', confirmBtn);

    setStage(4);
    const verified = await waitFor(() => isAlreadyBlockedPage(), 5500);
    if (!verified) {
      const lingeringDlg = getTopDialog();
      if (lingeringDlg) {
        const retryConfirm = findByTexts(getBlockActionMatchers(), {
          root: lingeringDlg,
          selector: '[role="button"],button',
          allowZeroOpacityWhenHidden: true,
        });
        if (retryConfirm) {
          smartClick(retryConfirm, { synthetic: true });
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
      .filter((a) => !hostEl.contains(a) && /threads\.(com|net)\/@/i.test(a.textContent || ''))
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

    await grabSleep(randomBetween(1000, 1600));
    const handles = new Set();
    const limit = state.maxGrabFollowers;
    let idle = 0;

    while (idle < 3 && document.contains(dlg) && !stopGrabbing && state.enabled && currentHandle() === target) {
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
      await grabSleep(randomBetween(1100, 1750));
    }

    return [...handles].map((handle) => ({ handle, note: `@${target} 的粉絲（未逐一查證）` }));
  }

  // =========================================================================
  // 7. Shadow DOM 徹底隔離浮動工作台 UI（雙形態膠囊 / 4 分頁 / 零樣式汙染）
  // =========================================================================
  // 僅高亮動畫掛在主文件 head（供高亮 Threads 目標按鈕用）
  if (!document.getElementById('trb-pro-page-styles')) {
    const pageStyle = document.createElement('style');
    pageStyle.id = 'trb-pro-page-styles';
    pageStyle.textContent = `
      @keyframes trbPulseBorder {
        0%, 100% { box-shadow: 0 0 0 4px rgba(255, 77, 79, 0.35); }
        50% { box-shadow: 0 0 0 9px rgba(255, 77, 79, 0.12); }
      }
      .trb-highlight {
        outline: 3px solid #ff4d4f !important;
        outline-offset: 2px !important;
        animation: trbPulseBorder 1.1s infinite ease-in-out !important;
      }
    `;
    document.head.appendChild(pageStyle);
  }

  const hostEl = document.createElement('div');
  hostEl.id = 'trb-pro-host';
  hostEl.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483647;all:initial;';
  hostEl.style.position = 'fixed';
  hostEl.style.right = '18px';
  hostEl.style.bottom = '18px';
  hostEl.style.zIndex = '2147483647';
  if (!storageHydrated || !state.enabled) {
    hostEl.style.display = 'none';
  }
  const shadow = hostEl.attachShadow({ mode: 'open' });

  const shadowStyle = document.createElement('style');
  shadowStyle.textContent = `
    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", system-ui, sans-serif;
    }
    @keyframes trbAutoPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.35; }
    }
    .trb-root {
      width: 346px;
      color: #f1f3f5;
      font: 12.5px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", system-ui, sans-serif;
      box-sizing: border-box;
    }
    .trb-root * { box-sizing: border-box; }
    .trb-root button, .trb-root select, .trb-root input, .trb-root textarea { font: inherit; }

    .trb-root.is-minimized { width: auto; }
    .trb-pill {
      display: none;
      align-items: center;
      gap: 8px;
      background: rgba(20, 22, 26, 0.94);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      padding: 7px 13px 7px 9px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      cursor: pointer;
      user-select: none;
    }
    .trb-root.is-minimized .trb-pill { display: flex; }
    .trb-root.is-minimized .trb-shell { display: none; }
    .trb-dot { width: 8px; height: 8px; border-radius: 50%; background: #51cf66; flex-shrink: 0; }
    .trb-dot.is-auto { background: #ff922b; animation: trbAutoPulse 1s infinite; }

    .trb-shell {
      background: rgba(20, 22, 26, 0.95);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
      overflow: hidden;
    }
    .trb-shell.is-auto-running {
      border-color: rgba(255, 146, 43, 0.7);
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 146, 43, 0.35);
    }

    .trb-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 12px;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      cursor: grab;
      user-select: none;
    }
    .trb-header:active { cursor: grabbing; }
    .trb-brand { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 13px; }
    .trb-ver { font-size: 10.5px; color: #868e96; font-weight: 500; }
    .trb-icon-btn {
      background: transparent; border: none; color: #adb5bd; width: 26px; height: 26px;
      border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .trb-icon-btn:hover { background: rgba(255, 255, 255, 0.09); color: #fff; }

    .trb-tabs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      background: rgba(0, 0, 0, 0.22);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      padding: 4px;
      gap: 4px;
    }
    .trb-tab {
      background: transparent; border: none; color: #868e96; padding: 5px 4px; border-radius: 7px;
      font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s ease;
    }
    .trb-tab:hover { color: #e9ecef; background: rgba(255, 255, 255, 0.05); }
    .trb-tab.is-active { background: #2c2f36; color: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.3); }

    .trb-content { padding: 11px 12px; max-height: 70vh; overflow-y: auto; }
    .trb-pane { display: none; }
    .trb-pane.is-active { display: block; }

    .trb-metrics {
      display: flex; justify-content: space-between; align-items: baseline;
      font-size: 11.5px; color: #ced4da; margin-bottom: 5px;
    }
    .trb-sr-pill {
      font-size: 11px; padding: 1px 7px; border-radius: 999px;
      background: rgba(81, 207, 102, 0.15); color: #8ce99a; font-weight: 600;
    }
    .trb-sr-pill.is-warn { background: rgba(255, 212, 59, 0.16); color: #ffd43b; }
    .trb-progress-track {
      width: 100%; height: 6px; border-radius: 999px; background: #2c2f36; overflow: hidden; margin-bottom: 9px;
    }
    .trb-progress-fill {
      height: 100%; width: 0%; background: linear-gradient(90deg, #339af0, #51cf66); transition: width 0.25s ease;
    }

    .trb-card {
      background: #23262d; border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 10px; padding: 9px 10px; margin-bottom: 9px;
    }
    .trb-card-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .trb-handle { font-size: 13.5px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .trb-badge {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px;
      font-size: 10.5px; font-weight: 600; flex-shrink: 0;
    }
    .trb-b-ready { background: rgba(81, 207, 102, 0.16); color: #8ce99a; }
    .trb-b-load { background: rgba(255, 212, 59, 0.16); color: #ffd43b; }
    .trb-b-fail { background: rgba(255, 107, 107, 0.2); color: #ffa8a8; }
    .trb-b-wl { background: rgba(51, 154, 240, 0.2); color: #74c0fc; }
    .trb-b-muted { background: rgba(255, 255, 255, 0.1); color: #ced4da; }

    .trb-stepper { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 9px; }
    .trb-stepper-step {
      text-align: center; font-size: 10.5px; padding: 3px 2px; border-radius: 6px;
      background: #1b1d22; color: #6c757d; border: 1px solid transparent; transition: all 0.15s;
    }
    .trb-stepper-step.is-active {
      background: rgba(51, 154, 240, 0.18); color: #74c0fc; border-color: rgba(51, 154, 240, 0.45); font-weight: 700;
    }
    .trb-stepper-step.is-done { background: rgba(81, 207, 102, 0.14); color: #8ce99a; }

    #trb-step-bar {
      display: none; background: rgba(250, 176, 5, 0.14); border: 1px solid rgba(250, 176, 5, 0.55);
      border-radius: 9px; padding: 8px 9px; margin-bottom: 9px; color: #fff3bf;
    }

    button.trb-btn {
      background: #2c2f36; color: #f1f3f5; border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 8px; padding: 6px 9px; font-weight: 600; cursor: pointer; transition: all 0.15s ease;
    }
    button.trb-btn:hover:not(:disabled) { background: #383c45; border-color: rgba(255, 255, 255, 0.22); }
    button.trb-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    button.trb-btn-danger { background: linear-gradient(135deg, #e03131, #c92a2a); border-color: #ff6b6b; color: #fff; }
    button.trb-btn-danger:hover:not(:disabled) { filter: brightness(1.08); }
    button.trb-btn-ok { background: #2b8a3e; border-color: #40c057; color: #fff; }
    button.trb-btn-warn { background: #d9480f; border-color: #ff922b; color: #fff; }
    button.trb-btn-sm { padding: 3px 7px; font-size: 11px; border-radius: 6px; }

    select, textarea, input[type="number"], input[type="text"] {
      background: #14161a; color: #f1f3f5; border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 8px; padding: 6px 8px; width: 100%; outline: none;
    }
    select:focus, textarea:focus, input:focus { border-color: #339af0; }

    .trb-row { display: flex; gap: 6px; align-items: center; }
    .trb-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
    .trb-switch-row {
      display: flex; justify-content: space-between; align-items: center;
      padding: 5px 2px; font-size: 12px; color: #dee2e6; cursor: pointer;
    }
    .trb-switch-row input { width: 15px; height: 15px; accent-color: #339af0; cursor: pointer; }
    .trb-automode-row { cursor: default; }
    .trb-automode-opts { display: flex; gap: 10px; }
    .trb-automode-opts label { display: flex; align-items: center; gap: 4px; cursor: pointer; }
    .trb-automode-opts input { margin: 0; }
    .trb-automode-row.is-locked .trb-automode-opts label { opacity: 0.55; cursor: not-allowed; }
    .trb-auto-locked {
      margin: 2px 0 4px; padding: 5px 8px; border-radius: 6px; font-size: 11.5px;
      background: rgba(51, 154, 240, 0.12); border: 1px solid rgba(51, 154, 240, 0.35); color: #a5d8ff;
    }

    .trb-status-bar {
      padding: 7px 12px; background: rgba(0, 0, 0, 0.28); border-top: 1px solid rgba(255, 255, 255, 0.07);
      font-size: 11.5px; min-height: 31px; display: flex; align-items: center; word-break: break-word;
    }
    .trb-list-box {
      max-height: 210px; overflow-y: auto; border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 8px; background: #14161a; margin-top: 7px;
    }
    .trb-list-item {
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
      padding: 5px 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); font-size: 11.5px;
    }
    .trb-list-item:last-child { border-bottom: none; }
    .trb-link {
      color: #74c0fc; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;
    }
    .trb-link:hover { text-decoration: underline; }
    .trb-dropzone-active { border-color: #339af0 !important; background: rgba(51, 154, 240, 0.12) !important; }
    .trb-field-label { display: block; font-size: 11px; color: #adb5bd; margin-bottom: 3px; }
  `;
  shadow.appendChild(shadowStyle);

  const SHIELD_SVG = `<svg viewBox="0 0 64 64" width="19" height="19" aria-hidden="true" style="flex-shrink:0;border-radius:5px">
    <rect width="64" height="64" rx="14" fill="#141517"/>
    <path d="M32 8L52 16V31C52 44.2 43.4 53.6 32 57C20.6 53.6 12 44.2 12 31V16L32 8Z" fill="#e03131"/>
    <circle cx="32" cy="31" r="11" fill="none" stroke="#fff" stroke-width="4.5"/>
    <line x1="24.5" y1="38.5" x2="39.5" y2="23.5" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
  </svg>`;

  const panel = document.createElement('div');
  panel.className = 'trb-root';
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
        <div style="display:flex;align-items:center;gap:2px">
          <button class="trb-icon-btn" id="trb-min" title="收合為膠囊">－</button>
          <button class="trb-icon-btn" id="trb-power-off" title="停用擴充功能（可隨時從工具列圖示或 Tampermonkey 選單重新開啟）">⏻</button>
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
            <button id="trb-b" class="trb-btn trb-btn-danger" style="flex:1" title="快捷鍵 B：只封鎖，不送檢舉">只封鎖</button>
            <button id="trb-rb" class="trb-btn" style="flex:1" title="快捷鍵 R：檢舉並封鎖">檢舉＋封鎖</button>
          </div>
          <div class="trb-row" style="margin-bottom:8px">
            <button id="trb-skip" class="trb-btn" style="flex:1" title="快捷鍵 K：標記為已略過">略過 K</button>
            <button id="trb-next" class="trb-btn" style="flex:1" title="快捷鍵 J：跳下一個待處理">下一個 J</button>
            <button id="trb-stop-auto" class="trb-btn trb-btn-warn" style="display:none;flex:1.2">停止自動 (Esc)</button>
          </div>

          <div style="border-top:1px solid rgba(255,255,255,0.07);padding-top:6px">
            <label class="trb-switch-row"><span>逐步確認（紅框高亮每一步）</span><input type="checkbox" id="trb-step"></label>
            <div class="trb-switch-row trb-automode-row" id="trb-automode-row" title="開啟自動前先選擇；自動執行期間鎖定，按停止後才能更改">
              <span>自動模式動作</span>
              <span class="trb-automode-opts">
                <label><input type="radio" name="trb-automode" id="trb-automode-b" value="block"> 只封鎖</label>
                <label><input type="radio" name="trb-automode" id="trb-automode-rb" value="report_block"> 檢舉＋封鎖</label>
              </span>
            </div>
            <label class="trb-switch-row"><span>自動連續處理（含隨機冷卻與熔斷）</span><input type="checkbox" id="trb-auto"></label>
            <label class="trb-switch-row" id="trb-auto-win-row" title="開一個不搶焦點的獨立小視窗跑佇列（壓在主視窗後面即可，勿最小化），背景穩定度等同前景"><span>獨立小視窗執行（推薦：防背景失靈）</span><input type="checkbox" id="trb-auto-win"></label>
            <div id="trb-auto-locked" class="trb-auto-locked" style="display:none"></div>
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
            <textarea id="trb-wl" rows="3" placeholder="@my_account&#10;@friend_account"></textarea>
          </div>
          <div class="trb-row" style="margin-top:7px">
            <button id="trb-save-settings" class="trb-btn trb-btn-ok" style="flex:1">儲存風控與白名單</button>
          </div>
          <div class="trb-row" style="margin-top:6px">
            <button id="trb-export-backup" class="trb-btn trb-btn-sm" style="flex:1">匯出備份 JSON</button>
            <button id="trb-import-backup" class="trb-btn trb-btn-sm" style="flex:1">還原備份 JSON</button>
            <input type="file" id="trb-backup-file" accept=".json,application/json" style="display:none">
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
  shadow.appendChild(panel);
  document.body.appendChild(hostEl);

  for (const ev of ['keydown', 'keyup', 'keypress', 'paste', 'input']) {
    panel.addEventListener(ev, (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.stopPropagation();
    });
  }

  function applyPanelPos() {
    if (state.panelPos && Number.isFinite(state.panelPos.left) && Number.isFinite(state.panelPos.top)) {
      const left = Math.min(Math.max(8, state.panelPos.left), Math.max(8, window.innerWidth - 150));
      const top = Math.min(Math.max(8, state.panelPos.top), Math.max(8, window.innerHeight - 60));
      hostEl.style.left = `${left}px`;
      hostEl.style.top = `${top}px`;
      hostEl.style.right = 'auto';
      hostEl.style.bottom = 'auto';
    } else {
      hostEl.style.left = 'auto';
      hostEl.style.top = 'auto';
      hostEl.style.right = '18px';
      hostEl.style.bottom = '18px';
    }
  }

  window.addEventListener('resize', applyPanelPos);

  function applyEnabledState() {
    const show = storageHydrated && state.enabled !== false;
    hostEl.style.display = show ? 'block' : 'none';
  }

  function setEnabled(on) {
    const enabled = Boolean(on);
    if (!enabled) {
      clearStepPrompt(false);
      stopGrabbing = true;
      abortGrabWait();
      abortActiveRun('已停用擴充功能，已中止進行中的操作');
    }
    saveState((s) => ({
      ...s,
      enabled,
      auto: enabled ? s.auto : false,
      autoLock: !enabled && s.autoLock?.tabId === TAB_ID ? null : s.autoLock,
    }), { replace: true });
    addLog(enabled ? '已啟用擴充功能' : '已停用擴充功能（隱藏面板並關閉快捷鍵）', enabled ? 'ok' : 'warn');
    applyEnabledState();
    syncBgKeepAlive();
    render();
    if (enabled) msg('擴充功能已啟用', 'ok');
  }

  function applyMinimizedState() {
    panel.classList.toggle('is-minimized', Boolean(state.minimized));
  }

  function switchTab(tabName) {
    saveState((s) => ({ ...s, activeTab: tabName }), { replace: true });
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
      const rect = hostEl.getBoundingClientRect();
      dx = e.clientX - rect.left;
      dy = e.clientY - rect.top;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const left = Math.min(Math.max(8, e.clientX - dx), Math.max(8, window.innerWidth - hostEl.offsetWidth - 8));
      const top = Math.min(Math.max(8, e.clientY - dy), Math.max(8, window.innerHeight - 50));
      hostEl.style.left = `${left}px`;
      hostEl.style.top = `${top}px`;
      hostEl.style.right = 'auto';
      hostEl.style.bottom = 'auto';
    });

    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      const rect = hostEl.getBoundingClientRect();
      saveState((s) => ({ ...s, panelPos: { left: Math.round(rect.left), top: Math.round(rect.top) } }), { replace: true });
    });

    handle.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      saveState((s) => ({ ...s, panelPos: null }), { replace: true });
      applyPanelPos();
      msg('面板位置已重置回右下角', 'info');
    });
  })();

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

  // 背景分頁加速器控制端：在 <html data-trb-boost="到期時間"> 標記執行期間，由主世界 shim 接手 rAF
  const HIDDEN_BOOST_ATTR = 'data-trb-boost';
  const HIDDEN_BOOST_TTL_MS = 15000;
  let hiddenBoostTimer = null;

  function installPageWorldBoost() {
    // 擴充功能版由 manifest 的 world:"MAIN" page-shim.js 安裝；此處僅處理 userscript 版
    if (HAS_CHROME_STORAGE) return 'extension_main_world';
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow !== window) {
        installHiddenTabBoost(unsafeWindow, unsafeWindow.document);
        return 'unsafeWindow';
      }
    } catch {}
    installHiddenTabBoost(window, document);
    return 'window';
  }
  const hiddenBoostInstallMode = installPageWorldBoost();

  const HIDDEN_BOOST_TICK_EVENT = 'trb-boost-tick';

  function shouldMaintainHiddenBoost() {
    return Boolean(storageHydrated && state.enabled && (isAutoOwnedByTab(state, TAB_SESSION_ID) || busy));
  }

  function isDocTrulyHidden() {
    try {
      if (window.__trbHiddenTabBoost && typeof window.__trbHiddenTabBoost.isNativeHidden === 'function') {
        return Boolean(window.__trbHiddenTabBoost.isNativeHidden());
      }
    } catch {}
    return Boolean(document.hidden);
  }

  function setHiddenTabBoost(on) {
    const root = document.documentElement;
    if (!root) return;
    if (hiddenBoostTimer !== null) {
      clearInterval(hiddenBoostTimer);
      hiddenBoostTimer = null;
    }
    if (!on) {
      root.removeAttribute(HIDDEN_BOOST_ATTR);
      return;
    }
    const renew = () => root.setAttribute(HIDDEN_BOOST_ATTR, String(Date.now() + HIDDEN_BOOST_TTL_MS));
    renew();
    if (isDocTrulyHidden()) {
      try {
        document.dispatchEvent(new Event(HIDDEN_BOOST_TICK_EVENT));
      } catch {}
    }
    hiddenBoostTimer = setInterval(renew, 5000);
  }

  function syncHiddenTabBoost() {
    setHiddenTabBoost(shouldMaintainHiddenBoost());
  }

  function pulseHiddenTabBoost(now = Date.now()) {
    if (!shouldMaintainHiddenBoost()) {
      setHiddenTabBoost(false);
      return;
    }
    const root = document.documentElement;
    if (root) {
      root.setAttribute(HIDDEN_BOOST_ATTR, String(now + HIDDEN_BOOST_TTL_MS));
    }
    if (isDocTrulyHidden()) {
      try {
        document.dispatchEvent(new Event(HIDDEN_BOOST_TICK_EVENT));
      } catch {}
    }
  }

  function readHiddenBoostFrames() {
    return Number(document.documentElement?.getAttribute('data-trb-boost-frames')) || 0;
  }

  function readHiddenBoostIdle() {
    return Number(document.documentElement?.getAttribute('data-trb-boost-idle')) || 0;
  }

  function readHiddenBoostIo() {
    return Number(document.documentElement?.getAttribute('data-trb-boost-io')) || 0;
  }

  function isPageShimInstalled() {
    return document.documentElement?.getAttribute('data-trb-shim') === '1';
  }

  let lastMenuAttempts = [];

  // 跨分頁持久化的去識別化失敗快照（同時寫入本分頁 sessionStorage 作為跳頁前的同步備援，
  // 並寫入共享儲存 DIAG_STORAGE_KEY，讓使用者在任意分頁按「複製除錯報告」都能拿到完整失敗紀錄）
  const LAST_FAILURE_KEY = 'trb_last_failure_v1';
  let diagWriteChain = Promise.resolve();

  function collectDomSnapshot() {
    let menuCandidates = [];
    try {
      menuCandidates = collectProfileMenuCandidates().map((c) => c.strategy);
    } catch {}
    let dialogCount = 0;
    let menuItemCount = 0;
    let hasMain = false;
    let alreadyBlocked = false;
    try {
      dialogCount = document.querySelectorAll('[role="dialog"]').length;
      menuItemCount = document.querySelectorAll('[role="menuitem"]').length;
      hasMain = Boolean(getMainRoot());
      alreadyBlocked = isAlreadyBlockedPage();
    } catch {}
    return {
      menuCandidates,
      dialogCount,
      menuItemCount,
      hasMain,
      alreadyBlocked,
    };
  }

  function readSessionFailures() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(LAST_FAILURE_KEY) || 'null');
      return mergeFailureSnapshots([], raw, MAX_RECENT_FAILURES);
    } catch {
      return [];
    }
  }

  function writeSessionFailures(list) {
    try {
      sessionStorage.setItem(LAST_FAILURE_KEY, JSON.stringify(list));
    } catch {}
  }

  function readRawSharedDiagnostics() {
    if (HAS_GM) {
      try {
        return Promise.resolve(GM_getValue(DIAG_STORAGE_KEY, null));
      } catch {
        return Promise.resolve(null);
      }
    }
    if (HAS_CHROME_STORAGE) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.get([DIAG_STORAGE_KEY], (items) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(items ? items[DIAG_STORAGE_KEY] || null : null);
          });
        } catch {
          resolve(null);
        }
      });
    }
    try {
      const raw = localStorage.getItem(DIAG_STORAGE_KEY);
      return Promise.resolve(raw ? JSON.parse(raw) : null);
    } catch {
      return Promise.resolve(null);
    }
  }

  function writeRawSharedDiagnostics(payload) {
    if (HAS_GM) {
      try {
        GM_setValue(DIAG_STORAGE_KEY, payload);
      } catch {}
      return Promise.resolve();
    }
    if (HAS_CHROME_STORAGE) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [DIAG_STORAGE_KEY]: payload }, () => {
            void (chrome.runtime && chrome.runtime.lastError);
            resolve();
          });
        } catch {
          resolve();
        }
      });
    }
    try {
      localStorage.setItem(DIAG_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
    return Promise.resolve();
  }

  async function readSharedDiagnostics() {
    const shared = await readRawSharedDiagnostics();
    const sharedList = shared && typeof shared === 'object' ? shared.recentFailures || shared : [];
    const sessionList = readSessionFailures();
    return mergeFailureSnapshots(sharedList, sessionList, MAX_RECENT_FAILURES);
  }

  function clearSharedDiagnostics() {
    try {
      sessionStorage.removeItem(LAST_FAILURE_KEY);
    } catch {}
    diagWriteChain = diagWriteChain
      .then(async () => {
        if (HAS_GM && typeof GM_deleteValue === 'function') {
          try {
            GM_deleteValue(DIAG_STORAGE_KEY);
          } catch {}
          return;
        }
        if (HAS_CHROME_STORAGE && typeof chrome.storage.local.remove === 'function') {
          await new Promise((resolve) => {
            try {
              chrome.storage.local.remove([DIAG_STORAGE_KEY], () => {
                void (chrome.runtime && chrome.runtime.lastError);
                resolve();
              });
            } catch {
              resolve();
            }
          });
          return;
        }
        try {
          localStorage.removeItem(DIAG_STORAGE_KEY);
        } catch {}
      })
      .catch(() => {});
  }

  function rememberLastFailure(err, meta = {}) {
    try {
      const now = Date.now();
      let menuCandidates = [];
      try {
        menuCandidates = collectProfileMenuCandidates().map((c) => c.strategy);
      } catch {}
      let pageState = null;
      try {
        pageState = detectPageState();
      } catch {}
      const bgInfo = getBgKeepAliveDebug(now);
      const snap = normalizeFailureSnapshot({
        at: new Date(now).toISOString(),
        version: VERSION,
        tabSessionId: TAB_SESSION_ID,
        phase: meta.phase || 'final',
        attempt: meta.attempt ?? null,
        maxAttempts: meta.maxAttempts ?? null,
        stage: meta.stage || stageCodeToName(currentStage),
        stageCode: Number.isInteger(meta.stageCode) ? meta.stageCode : currentStage,
        mode: meta.mode || null,
        reason: meta.reason || null,
        fromAuto: typeof meta.fromAuto === 'boolean' ? meta.fromAuto : null,
        alreadyReported: typeof meta.alreadyReported === 'boolean' ? meta.alreadyReported : null,
        durationMs: Number.isFinite(meta.durationMs) ? meta.durationMs : null,
        pageState,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        menuCandidates,
        error: err && err.message ? err.message : String(err || 'unknown error'),
        errorName: err && err.name ? err.name : 'Error',
        hiddenAtFailure: document.hidden,
        visibilityState: document.visibilityState || (document.hidden ? 'hidden' : 'visible'),
        shimInstalled: isPageShimInstalled(),
        boostAttrActive: Number(document.documentElement?.getAttribute(HIDDEN_BOOST_ATTR)) > now,
        frames: readHiddenBoostFrames(),
        idleCallbacks: readHiddenBoostIdle(),
        ioCallbacks: readHiddenBoostIo(),
        bgKeepAlive: {
          connected: bgInfo.connected,
          tickCount: bgInfo.tickCount,
          lastTickAgoMs: bgInfo.lastTickAgoMs,
          reconnects: bgInfo.reconnects,
        },
        attempts: lastMenuAttempts.slice(0, 5),
      });
      if (!snap) return;

      // 1. 立即同步寫入本分頁 sessionStorage，確保下一毫秒 location.href 跳頁也不會遺失
      const nextSession = mergeFailureSnapshots(readSessionFailures(), [snap], MAX_RECENT_FAILURES);
      writeSessionFailures(nextSession);

      // 2. 串列寫入跨分頁共享儲存（保留最新 MAX_RECENT_FAILURES 筆）
      diagWriteChain = diagWriteChain
        .then(async () => {
          const shared = await readRawSharedDiagnostics();
          const sharedList = shared && typeof shared === 'object' ? shared.recentFailures || shared : [];
          const merged = mergeFailureSnapshots(sharedList, [snap], MAX_RECENT_FAILURES);
          await writeRawSharedDiagnostics({
            schema: 2,
            updatedAt: now,
            recentFailures: merged,
          });
        })
        .catch(() => {});
    } catch {}
  }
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
    const wlSet = new Set(state.whitelist);

    // 單次走訪僅收集前 150 筆顯示項目，不為 10,000 筆佇列建立完整過濾大陣列
    const visibleRows = [];
    let totalMatches = 0;
    for (let i = 0; i < state.queue.length; i += 1) {
      const q = state.queue[i];
      if (query && !q.handle.includes(query) && !(q.note || '').toLowerCase().includes(query)) continue;
      const inWl = wlSet.has(q.handle);
      if (inWl) {
        if (filter !== 'all') continue;
      } else {
        const entry = getDoneEntry(state.done, q.handle);
        if (filter === 'pending' && entry) continue;
        if (filter === 'failed' && (!entry || entry.status !== 'failed')) continue;
        if (filter === 'done' && (!entry || entry.status === 'failed')) continue;
      }
      totalMatches += 1;
      if (visibleRows.length < 150) visibleRows.push(q);
    }

    box.textContent = '';
    if (!totalMatches) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:12px;opacity:.55;text-align:center';
      empty.textContent = '此分類目前沒有符合的帳號';
      box.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const q of visibleRows) {
      const row = document.createElement('div');
      row.className = 'trb-list-item';

      const link = document.createElement('a');
      link.className = 'trb-link';
      link.href = `/@${q.handle}`;
      const entry = getDoneEntry(state.done, q.handle);
      const tag = wlSet.has(q.handle)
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
          saveState(
            (s) => {
              delete s.done[q.handle];
              return s;
            },
            { replace: true, dirtyDoneHandles: [q.handle] }
          );
          render();
        };
        row.appendChild(resetBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'trb-btn trb-btn-sm';
      delBtn.textContent = '×';
      delBtn.title = '移出佇列';
      delBtn.onclick = () => {
        saveState((s) => ({ ...s, queue: removeFromQueue(s.queue, q.handle) }), { replace: true, dirtyQueue: true });
        render();
      };
      row.appendChild(delBtn);

      frag.appendChild(row);
    }

    if (totalMatches > 150) {
      const more = document.createElement('div');
      more.style.cssText = 'padding:6px;opacity:.6;text-align:center;font-size:11px';
      more.textContent = `僅顯示前 150 筆（共 ${totalMatches} 筆）`;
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
    if (riskPane && riskPane.contains(shadow.activeElement)) return;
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

  function render(knownPageState = null) {
    applyEnabledState();
    if (!state.enabled) return;
    applyPanelPos();
    applyMinimizedState();

    panel.querySelectorAll('.trb-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === state.activeTab);
    });
    panel.querySelectorAll('.trb-pane').forEach((pane) => {
      pane.classList.toggle('is-active', pane.dataset.pane === state.activeTab);
    });

    const h = currentHandle();
    const pageState = knownPageState || detectPageState();
    const stats = getCachedStats();
    const item = h ? getQueueItemByHandle(h) : null;
    const doneEntry = h ? getDoneEntry(state.done, h) : null;
    const whitelisted = h ? isWhitelisted(h, state.whitelist) : false;
    const isOwn = pageState === 'own_profile';

    panel.querySelector('#trb-pill-dot').classList.toggle('is-auto', Boolean(state.auto));
    panel.querySelector('#trb-pill-text').textContent =
      stats.effectiveTotal > 0
        ? `${stats.processedInQueue}/${stats.effectiveTotal}${state.auto ? ' 自動中' : ''}`
        : '檢舉＋封鎖 Pro';
    panel.querySelector('#trb-shell').classList.toggle('is-auto-running', Boolean(state.auto));
    panel.querySelector('#trb-tab-qcount').textContent = stats.pending > 0 ? `(${stats.pending})` : '';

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

    const handleEl = panel.querySelector('#trb-cur-handle');
    const badgeEl = panel.querySelector('#trb-page-badge');
    const noteEl = panel.querySelector('#trb-cur-note');
    const addWlBtn = panel.querySelector('#trb-add-wl-cur');

    if (h) {
      handleEl.textContent = `@${h}`;
      addWlBtn.style.display = whitelisted || isOwn ? 'none' : '';
      if (isOwn) {
        badgeEl.className = 'trb-badge trb-b-wl';
        badgeEl.textContent = '本人帳號保護';
      } else if (whitelisted) {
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

      if (isOwn) {
        noteEl.textContent = '這是你自己的帳號，已自動鎖定操作';
        noteEl.style.color = '#74c0fc';
      } else if (item) {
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

    const effectiveReasonId = state.auto
      ? resolveAutoAction(state, item?.note || '').reasonId
      : state.autoMatchReason && item?.note
        ? inferReasonFromNote(item.note, state.reason)
        : resolveReason(state.reason).id;
    panel.querySelector('#trb-reason').value = effectiveReasonId;

    panel.querySelector('#trb-step').checked = state.stepMode;
    panel.querySelector('#trb-auto').checked = state.auto;
    panel.querySelector('#trb-auto-reason').checked = state.autoMatchReason;
    const autoWinRow = panel.querySelector('#trb-auto-win-row');
    const autoWinInput = panel.querySelector('#trb-auto-win');
    if (autoWinRow && autoWinInput) {
      const showWinOpt = canUseDedicatedRunnerWindow() && !IS_RUNNER_WINDOW;
      autoWinRow.style.display = showWinOpt ? '' : 'none';
      autoWinInput.checked = state.autoInDedicatedWindow !== false;
      autoWinInput.disabled = Boolean(state.auto);
    }

    // 自動模式動作：未執行時顯示偏好（autoBlockOnly），執行中顯示並鎖定 autoSession 快照
    const autoLocked = Boolean(state.auto);
    const shownMode = autoLocked ? resolveAutoAction(state).mode : state.autoBlockOnly ? 'block' : 'report_block';
    panel.querySelector('#trb-automode-b').checked = shownMode === 'block';
    panel.querySelector('#trb-automode-rb').checked = shownMode === 'report_block';
    panel.querySelector('#trb-automode-b').disabled = autoLocked;
    panel.querySelector('#trb-automode-rb').disabled = autoLocked;
    panel.querySelector('#trb-automode-row').classList.toggle('is-locked', autoLocked);
    panel.querySelector('#trb-reason').disabled = autoLocked;
    panel.querySelector('#trb-auto-reason').disabled = autoLocked;
    const lockedEl = panel.querySelector('#trb-auto-locked');
    if (autoLocked) {
      const session = normalizeAutoSession(state.autoSession) || buildAutoSession(state, 0);
      const reasonText =
        session.mode === 'report_block'
          ? `，理由：${session.autoMatchReason ? '依備註自動匹配（預設 ' : ''}${resolveReason(session.reason).shortLabel}${session.autoMatchReason ? '）' : ''}`
          : '';
      if (isAutoOwnedByOtherTab(state, TAB_SESSION_ID)) {
        lockedEl.textContent = session.runnerWindow
          ? `🔒 獨立小視窗執行中：${describeAutoMode(session.mode)}${reasonText}（原生前景渲染、不干擾本分頁；請勿最小化小視窗，按「停止自動」可一併關閉）`
          : `🔒 其他分頁正在自動執行：${describeAutoMode(session.mode)}${reasonText}（本分頁不受干擾；若要停止或改由本分頁接手，請按「停止自動」）`;
      } else {
        lockedEl.textContent = IS_RUNNER_WINDOW
          ? `🔒 獨立工作視窗執行中：${describeAutoMode(session.mode)}${reasonText}（請保持此視窗未最小化，可壓在主視窗後方）`
          : `🔒 自動執行中：${describeAutoMode(session.mode)}${reasonText}（僅綁定本分頁，其他分頁不干擾）。按「停止自動」後才能更改`;
      }
      lockedEl.style.display = '';
    } else {
      lockedEl.style.display = 'none';
    }

    // 自動執行期間停用手動動作鈕，避免混入與鎖定選擇不同的動作；按鈕高亮跟隨目前模式
    const canAct = Boolean(h) && !whitelisted && !isOwn && !busy && !grabbingFans && !state.auto;
    const blockBtn = panel.querySelector('#trb-b');
    const reportBlockBtn = panel.querySelector('#trb-rb');
    blockBtn.disabled = !canAct;
    reportBlockBtn.disabled = !canAct;
    blockBtn.classList.toggle('trb-btn-danger', shownMode === 'block');
    reportBlockBtn.classList.toggle('trb-btn-danger', shownMode === 'report_block');
    panel.querySelector('#trb-skip').disabled = !h || busy || grabbingFans;
    panel.querySelector('#trb-stop-auto').style.display = state.auto ? '' : 'none';

    panel.querySelector('#trb-grab').style.display = /\/post\//.test(location.pathname) ? '' : 'none';
    panel.querySelector('#trb-fans').style.display = h && !isOwn && !grabbingFans ? '' : 'none';
    panel.querySelector('#trb-fans-stop').style.display = grabbingFans ? '' : 'none';

    const retryBtn = panel.querySelector('#trb-retry-failed');
    retryBtn.textContent = `重試失敗 (${stats.failed})`;
    retryBtn.disabled = stats.failed === 0;

    syncSettingsInputs();
    if (state.activeTab === 'queue') renderQueueList();
    if (state.activeTab === 'logs') renderLogs();
  }

  // =========================================================================
  // 8. 互動事件與執行主控流程（含兩段式防誤刪、備份還原、單筆自動重試＋熔斷）
  // =========================================================================
  panel.querySelector('#trb-min').onclick = () => {
    saveState((s) => ({ ...s, minimized: true }), { replace: true });
    applyMinimizedState();
  };
  panel.querySelector('#trb-power-off').onclick = () => setEnabled(false);
  panel.querySelector('#trb-pill').onclick = () => {
    saveState((s) => ({ ...s, minimized: false }), { replace: true });
    applyMinimizedState();
    render();
  };

  panel.querySelectorAll('.trb-tab').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  panel.querySelector('#trb-step-ok').onclick = () => clearStepPrompt(true);
  panel.querySelector('#trb-step-cancel').onclick = () => clearStepPrompt(false);

  panel.querySelector('#trb-reason').onchange = (e) => {
    if (state.auto) {
      render();
      msg('自動執行中，檢舉理由已鎖定；請先停止自動再更改', 'warn');
      return;
    }
    saveState((s) => ({ ...s, reason: resolveReason(e.target.value).id }), { replace: true });
  };
  panel.querySelector('#trb-step').onchange = (e) => {
    saveState((s) => ({ ...s, stepMode: e.target.checked }), { replace: true });
  };
  panel.querySelector('#trb-auto').onchange = (e) => setAuto(e.target.checked);
  for (const id of ['#trb-automode-b', '#trb-automode-rb']) {
    panel.querySelector(id).onchange = (e) => {
      if (state.auto) {
        render();
        msg('自動執行中，動作已鎖定；請先停止自動再更改', 'warn');
        return;
      }
      if (!e.target.checked) return;
      const blockOnly = e.target.value === 'block';
      saveState((s) => ({ ...s, autoBlockOnly: blockOnly }), { replace: true });
      render();
      msg(`下次開啟自動時將執行：${describeAutoMode(blockOnly ? 'block' : 'report_block')}`, 'info');
    };
  }
  panel.querySelector('#trb-auto-reason').onchange = (e) => {
    if (state.auto) {
      render();
      msg('自動執行中，理由匹配設定已鎖定；請先停止自動再更改', 'warn');
      return;
    }
    saveState((s) => ({ ...s, autoMatchReason: e.target.checked }), { replace: true });
    render();
    msg(state.autoMatchReason ? '已開啟依備註自動匹配理由' : '已關閉依備註自動匹配理由', 'info');
  };
  const autoWinEl = panel.querySelector('#trb-auto-win');
  if (autoWinEl) {
    autoWinEl.onchange = (e) => {
      if (state.auto) {
        render();
        msg('自動執行中，執行視窗設定已鎖定；請先停止自動再更改', 'warn');
        return;
      }
      const checked = Boolean(e.target.checked);
      saveState((s) => ({ ...s, autoInDedicatedWindow: checked }), { replace: true });
      render();
      msg(
        checked
          ? '下次開啟自動時將以「獨立小視窗」執行（不搶焦點、接近 100% 穩定）'
          : '下次開啟自動時將在目前分頁執行',
        'info'
      );
    };
  }

  panel.querySelector('#trb-add-wl-cur').onclick = () => {
    const h = currentHandle();
    if (!h) return;
    saveState(
      (s) => {
        delete s.done[h];
        return {
          ...s,
          whitelist: [...new Set([...s.whitelist, h])],
        };
      },
      { replace: true, dirtyDoneHandles: [h] }
    );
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
    const grabStartedAt = Date.now();
    syncBgKeepAlive();
    render();
    try {
      const grabbed = await grabFollowers();
      if (!state.enabled) return;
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
      if (!(e instanceof UserCancelledError)) {
        rememberLastFailure(e, {
          phase: 'grab_followers',
          stage: 'grab_followers',
          stageCode: 0,
          fromAuto: false,
          durationMs: Date.now() - grabStartedAt,
        });
      }
      addLog(`抓粉絲失敗：${e.message}`, 'err');
      msg(e.message, 'err');
    } finally {
      grabbingFans = false;
      stopGrabbing = false;
      abortGrabWait();
      syncBgKeepAlive();
      render();
    }
  };

  panel.querySelector('#trb-fans-stop').onclick = () => {
    stopGrabbing = true;
    abortGrabWait();
    msg('正在停止抓粉絲，保留已抓到的帳號…', 'warn');
  };

  function importListText(text) {
    const { items: parsed, skippedLines } = parseListWithStats(text);
    const skipHint = skippedLines > 0 ? `、略過 ${skippedLines} 行非帳號` : '';
    if (!parsed.length) {
      msg(
        skippedLines > 0
          ? `沒有解析到任何有效帳號（略過 ${skippedLines} 行非帳號文字，若誤略過請在帳號前加 @）`
          : '沒有解析到任何有效帳號',
        'warn'
      );
      return false;
    }
    let res;
    saveState((s) => {
      res = enqueueItems(s.queue, s.whitelist, parsed);
      return { ...s, queue: res.queue };
    });
    const detail = `新增 ${res.added} 人（重複 ${res.skippedDup}、白名單 ${res.skippedWhitelist}${skipHint}）`;
    addLog(`匯入名單：${detail}`, skippedLines > 0 ? 'warn' : 'ok');
    render();
    msg(
      skippedLines > 0 ? `${detail}；若誤略過請加 @` : detail,
      skippedLines > 0 && res.added === 0 ? 'warn' : 'ok'
    );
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
    if (!text.trim()) {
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
    }, { replace: true });
    addLog(`重試失敗帳號：${count} 人重新排回待處理`, 'info');
    render();
    msg(count > 0 ? `已將 ${count} 個失敗帳號重新排回待處理` : '沒有失敗紀錄可重試', 'ok');
  };

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  panel.querySelector('#trb-export-csv').onclick = () => {
    const csv = exportRecordsCsv(state.queue, state.done);
    downloadFile(csv, `threads-report-block-pro-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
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

  // 兩段式內嵌清空確認（不再呼叫瀏覽器原生 confirm()）
  let clearConfirmTimer = null;
  const clearBtn = panel.querySelector('#trb-clear');
  clearBtn.onclick = () => {
    if (!clearBtn.dataset.armed) {
      clearBtn.dataset.armed = '1';
      clearBtn.textContent = '確定清空？';
      clearBtn.classList.add('trb-btn-warn');
      msg('再點一次「確定清空？」將清除佇列與紀錄（保留白名單與設定）', 'warn');
      clearConfirmTimer = setTimeout(() => {
        delete clearBtn.dataset.armed;
        clearBtn.textContent = '清空';
        clearBtn.classList.remove('trb-btn-warn');
      }, 3500);
      return;
    }
    clearTimeout(clearConfirmTimer);
    delete clearBtn.dataset.armed;
    clearBtn.textContent = '清空';
    clearBtn.classList.remove('trb-btn-warn');
    saveState((s) => ({ ...s, queue: [], done: {}, auto: false, consecutiveFailures: 0 }), {
      replace: true,
      dirtyQueue: true,
      dirtyAllDone: true,
    });
    clearSharedDiagnostics();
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

  panel.querySelector('#trb-export-backup').onclick = () => {
    const json = serializeBackupJson(state);
    downloadFile(json, `threads-report-block-pro-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8');
    msg('已匯出完整設定與白名單備份 JSON', 'ok');
  };

  const backupInput = panel.querySelector('#trb-backup-file');
  panel.querySelector('#trb-import-backup').onclick = () => backupInput.click();
  backupInput.onchange = () => {
    const file = backupInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const nextState = parseBackupJson(String(reader.result || ''), state);
        saveState(() => nextState, { replace: true, dirtyQueue: true, dirtyAllDone: true, fullValidate: true });
        addLog(`從備份檔還原：佇列 ${state.queue.length} 人、白名單 ${state.whitelist.length} 人`, 'ok');
        render();
        msg(`還原成功（佇列 ${state.queue.length}、白名單 ${state.whitelist.length}，自動模式已安全關閉）`, 'ok');
      } catch (err) {
        msg(`還原失敗：${err.message}`, 'err');
      } finally {
        backupInput.value = '';
      }
    };
    reader.readAsText(file);
  };

  panel.querySelector('#trb-clear-logs').onclick = () => {
    saveState((s) => ({ ...s, logs: [] }), { replace: true });
    renderLogs();
    msg('已清空日誌', 'info');
  };

  panel.querySelector('#trb-copy-debug').onclick = async () => {
    const now = Date.now();
    try {
      await diagWriteChain;
    } catch {}
    const recentFailures = await readSharedDiagnostics();
    const info = buildDebugReport({
      now,
      version: VERSION,
      runtime: HAS_GM ? 'tampermonkey' : HAS_CHROME_STORAGE ? 'chrome_extension' : 'web',
      lang: document.documentElement.lang || navigator.language,
      host: location.hostname,
      pathname: location.pathname,
      pageState: detectPageState(),
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      dpr: window.devicePixelRatio || 1,
      visibilityState: document.visibilityState || (document.hidden ? 'hidden' : 'visible'),
      hidden: document.hidden,
      userAgent: navigator.userAgent,
      tabId: TAB_ID,
      tabSessionId: TAB_SESSION_ID,
      isRunnerWindow: IS_RUNNER_WINDOW,
      storageHydrated,
      busy,
      grabbingFans,
      currentStage,
      pendingJump: Boolean(typeof pendingJump !== 'undefined' && pendingJump),
      bgKeepAlive: getBgKeepAliveDebug(now),
      hiddenBoost: {
        install: hiddenBoostInstallMode,
        shimInstalled: isPageShimInstalled(),
        boostAttrActive: Number(document.documentElement?.getAttribute(HIDDEN_BOOST_ATTR)) > now,
        frames: readHiddenBoostFrames(),
        idleCallbacks: readHiddenBoostIdle(),
        ioCallbacks: readHiddenBoostIo(),
      },
      domSnapshot: collectDomSnapshot(),
      stats: getCachedStats(),
      state,
      lastError: lastErrorSummary || null,
      lastMenuAttempts,
      recentFailures,
    });
    const text = JSON.stringify(info, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      msg(
        `已複製去識別化除錯報告（含 ${info.recentFailures.length} 筆失敗快照、${info.recentLogs.length} 筆日誌）`,
        'ok'
      );
    } catch {
      prompt('除錯報告（不含個資）：', text);
    }
  };

  let activeLockHandle = null;
  let lastLockHeartbeatAt = 0;

  function maybeRenewOwnedTabLock(now = Date.now()) {
    if (!activeLockHandle || !busy || !state.enabled) return;
    if (now - lastLockHeartbeatAt < 15000) return;
    lastLockHeartbeatAt = now;
    saveState((s) => {
      if (s.autoLock && s.autoLock.tabId !== TAB_ID) return s;
      return {
        ...s,
        autoLock: { tabId: TAB_ID, handle: activeLockHandle, expiresAt: now + AUTO_LOCK_TTL_MS },
      };
    }, { replace: true });
  }

  function releaseOwnedTabLock() {
    activeLockHandle = null;
    if (state.autoLock && state.autoLock.tabId === TAB_ID) {
      saveState((s) => ({
        ...s,
        autoLock: s.autoLock?.tabId === TAB_ID ? null : s.autoLock,
      }), { replace: true });
    }
  }

  window.addEventListener('pagehide', releaseOwnedTabLock);
  window.addEventListener('beforeunload', releaseOwnedTabLock);

  function canUseDedicatedRunnerWindow() {
    return Boolean(
      HAS_CHROME_STORAGE &&
        typeof chrome.runtime !== 'undefined' &&
        typeof chrome.runtime.sendMessage === 'function'
    );
  }

  function requestCloseRunnerWindow(delayMs = 0) {
    if (!canUseDedicatedRunnerWindow()) return;
    const send = () => {
      try {
        chrome.runtime.sendMessage({ type: 'TRB_CLOSE_RUNNER_WINDOW' }, () => {
          void (chrome.runtime && chrome.runtime.lastError);
        });
      } catch {}
    };
    if (delayMs > 0) setTimeout(send, delayMs);
    else send();
  }

  function setAuto(on, reasonMsg, { keepRunnerWindow = false, forceCurrentTab = false } = {}) {
    const wasRunnerWindow = Boolean(IS_RUNNER_WINDOW || state.autoSession?.runnerWindow);
    if (!on) {
      pendingJump = null;
      if (busy) {
        clearStepPrompt(false);
        abortActiveRun(reasonMsg || '已停止自動連續模式');
      }
      const time = new Date().toTimeString().slice(0, 8);
      const logText = `停止自動連續模式${reasonMsg ? `（${reasonMsg}）` : ''}`;
      saveState((s) => ({
        ...s,
        auto: false,
        autoSession: null,
        autoLock: null,
        logs: [...(s.logs || []), { time, level: 'warn', text: logText }].slice(-MAX_LOGS),
      }), { replace: true });
      syncBgKeepAlive();
      render();
      msg(reasonMsg || '自動模式已停止', 'warn');
      if (wasRunnerWindow && !keepRunnerWindow) {
        requestCloseRunnerWindow(650);
      }
      return;
    }

    const useDedicatedWin =
      !forceCurrentTab &&
      !IS_RUNNER_WINDOW &&
      canUseDedicatedRunnerWindow() &&
      state.autoInDedicatedWindow !== false;

    if (useDedicatedWin) {
      const curH = currentHandle();
      const curPending =
        curH &&
        isHandleInQueue(curH) &&
        !getDoneEntry(state.done, curH) &&
        !isWhitelisted(curH, state.whitelist) &&
        !isOwnProfilePage(curH)
          ? curH
          : '';
      const targetHandle = curPending || pickNextHandle(state.queue, state.done, state.whitelist, null).handle;
      if (!targetHandle) {
        render();
        msg('佇列中沒有待處理帳號，請先匯入或抓取名單', 'warn');
        return;
      }

      const runnerToken = `ts_win_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const session = buildAutoSession(state, Date.now(), runnerToken, { runnerWindow: true });
      const modeText = `：${describeAutoMode(session.mode)}`;
      const time = new Date().toTimeString().slice(0, 8);
      saveState((s) => ({
        ...s,
        auto: true,
        autoSession: session,
        consecutiveFailures: 0,
        logs: [
          ...(s.logs || []),
          { time, level: 'info', text: `開啟自動連續模式${modeText}（獨立小視窗執行，原生前景渲染）` },
        ].slice(-MAX_LOGS),
      }), { replace: true });
      syncBgKeepAlive();
      render();

      const runnerUrl = buildRunnerWindowUrl(location.origin, targetHandle, runnerToken);
      msg(`正在背景開啟獨立工作視窗執行${modeText}…`, 'info');
      try {
        chrome.runtime.sendMessage(
          { type: 'TRB_OPEN_RUNNER_WINDOW', url: runnerUrl, ownerTabId: runnerToken },
          (res) => {
            const errMsg = chrome.runtime?.lastError?.message || (!res?.ok ? res?.error : '');
            if (errMsg) {
              // 獨立視窗建立失敗時平滑降級回本分頁執行
              setAuto(true, `獨立視窗開啟失敗（${errMsg}），已改由本分頁執行`, { forceCurrentTab: true });
              return;
            }
            msg(
              reasonMsg ||
                `已於獨立小視窗開啟自動模式${modeText}（不搶焦點，請勿最小化該小視窗；本分頁可自由瀏覽）`,
              'ok'
            );
          }
        );
      } catch (err) {
        setAuto(true, `獨立視窗開啟失敗（${err.message || err}），已改由本分頁執行`, { forceCurrentTab: true });
      }
      return;
    }

    const time = new Date().toTimeString().slice(0, 8);
    // 開啟時快照使用者選擇並綁定目前分頁（TAB_SESSION_ID），直到停止為止；其他 Threads 分頁不介入
    const existingOwnedSession =
      state.auto && isAutoOwnedByTab(state, TAB_SESSION_ID) ? normalizeAutoSession(state.autoSession) : null;
    const session =
      existingOwnedSession || buildAutoSession(state, Date.now(), TAB_SESSION_ID, { runnerWindow: IS_RUNNER_WINDOW });
    const modeText = session ? `：${describeAutoMode(session.mode)}` : '';
    const scopeText = IS_RUNNER_WINDOW ? '獨立小視窗執行' : '僅綁定本分頁並鎖定至停止';
    const logText = `開啟自動連續模式${modeText}（${scopeText}）`;
    saveState((s) => ({
      ...s,
      auto: true,
      autoSession: session,
      consecutiveFailures: 0,
      logs: [...(s.logs || []), { time, level: 'info', text: logText }].slice(-MAX_LOGS),
    }), { replace: true });
    syncBgKeepAlive();
    render();
    msg(
      reasonMsg || `自動模式已開啟${modeText}（${IS_RUNNER_WINDOW ? '獨立小視窗' : '僅綁定本分頁'}，Esc 停）`,
      'info'
    );
  }

  function recordDone(
    handle,
    status,
    text,
    {
      updateCooldown = false,
      resetFailures = false,
      incrementFailure = false,
      countAction = false,
      logText = '',
      logLevel = 'info',
    } = {}
  ) {
    const h = normalizeHandle(handle);
    const now = Date.now();
    const time = new Date(now).toTimeString().slice(0, 8);
    let nextFailures = 0;
    saveState(
      (s) => {
        nextFailures = resetFailures
          ? 0
          : incrementFailure
            ? (s.consecutiveFailures || 0) + 1
            : s.consecutiveFailures || 0;
        const nextLogs = logText
          ? [...(s.logs || []), { time, level: logLevel, text: logText }].slice(-MAX_LOGS)
          : s.logs;
        // 原地寫入單一 handle 並透過 dirtyDoneHandles 只持久化對應的 1/32 bucket，避免複製整個 10,000 筆 done
        s.done[h] = { status, text, at: now };
        return {
          ...s,
          lastAction: updateCooldown ? now : s.lastAction,
          nextCooldownMs: updateCooldown
            ? computeNextCooldownMs(s.cooldownMinSec, s.cooldownMaxSec)
            : s.nextCooldownMs,
          actionTimestamps: countAction ? [...(s.actionTimestamps || []), now].slice(-200) : s.actionTimestamps,
          consecutiveFailures: nextFailures,
          logs: nextLogs,
        };
      },
      { replace: true, dirtyDoneHandles: [h] }
    );
    return nextFailures;
  }

  async function executeSingleAttempt(withReport, reasonId, { alreadyReported = false, onReported = null } = {}) {
    let blockedViaShortcut = false;
    if (withReport && !alreadyReported) {
      msg(`檢舉中（${resolveReason(reasonId).shortLabel}）…`, 'info');
      const rep = await doReportWizard(reasonId, { allowBlockShortcut: true });
      if (rep.alreadyBlocked) return { status: 'blocked', text: '已經封鎖過' };
      if (typeof onReported === 'function') onReported();
      blockedViaShortcut = rep.blockedViaShortcut;
    }

    if (blockedViaShortcut) {
      return { status: 'done', text: `已檢舉（${resolveReason(reasonId).shortLabel}）＋已封鎖` };
    }

    msg(alreadyReported ? '檢舉已完成，僅重試封鎖並驗證…' : '封鎖並驗證中…', 'info');
    const blockRes = await doBlock();
    const text = withReport ? `已檢舉（${resolveReason(reasonId).shortLabel}）＋${blockRes.text}` : blockRes.text;
    return { status: blockRes.status, text };
  }

  async function run(withReport, { fromAuto = false } = {}) {
    const h = currentHandle();
    if (!storageHydrated || !state.enabled || busy || grabbingFans || !h) return;

    // 自動執行期間：動作只能來自鎖定的 autoSession；手動按鈕／快捷鍵一律拒絕，避免混入不同動作
    if (state.auto && !fromAuto) {
      msg(`自動執行中（鎖定：${describeAutoMode(resolveAutoAction(state).mode)}），請先停止自動再手動操作`, 'warn');
      return;
    }
    if (fromAuto) {
      if (!isAutoOwnedByTab(state, TAB_SESSION_ID)) return;
      withReport = resolveAutoAction(state).withReport;
    }

    if (isOwnProfilePage(h)) {
      msg('這是你自己的帳號，已自動保護禁止操作', 'warn');
      return;
    }

    if (isWhitelisted(h, state.whitelist)) {
      msg(`@${h} 在白名單中，已拒絕操作`, 'warn');
      return;
    }

    if (state.hourlySoftLimit > 0) {
      const recentCount = (state.actionTimestamps || []).filter((ts) => Date.now() - ts < 3600 * 1000).length;
      if (recentCount >= state.hourlySoftLimit) {
        if (state.auto) setAuto(false, `已達每小時安全上限（${recentCount}/${state.hourlySoftLimit}），已自動暫停以保護帳號`);
        else msg(`已達每小時安全上限（${recentCount}/${state.hourlySoftLimit}），建議稍作休息或於「風控」分頁調整`, 'warn');
        return;
      }
    }

    if (isAlreadyBlockedPage()) {
      recordDone(h, 'blocked', '已經封鎖過', {
        resetFailures: true,
        logText: `@${h} 已經封鎖過，跳過`,
        logLevel: 'info',
      });
      render();
      const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
      if (peek.handle) {
        msg('此帳號已經封鎖過，1 秒後跳下一個…', 'info');
        scheduleNextJump(1000);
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

    // 跨分頁互斥鎖（僅讀 <2KB meta 進行樂觀 CAS 驗證，絕不觸碰 10,000 筆佇列）
    busy = true;
    syncBgKeepAlive();
    setHiddenTabBoost(true);
    let lockAcquired = false;
    let lockHeartbeat = null;
    const runMode = withReport ? 'report_block' : 'block';
    const maxAttempts = state.stepMode && !state.auto ? 1 : 1 + (state.autoRetries || 0);
    let chosenReasonId = null;
    let alreadyReported = false;
    let lastAttemptNum = 0;
    let lastAttemptStartedAt = Date.now();
    let lastFailureStageCode = 0;

    try {
      const freshBefore = await readFreshMeta();
      if (!state.enabled || currentHandle() !== h) return;

      const lockAttempt = tryAcquireTabLock(freshBefore.autoLock, TAB_ID, h, Date.now(), AUTO_LOCK_TTL_MS);
      if (!lockAttempt.acquired) {
        const holder = lockAttempt.lock?.handle ? `@${lockAttempt.lock.handle}` : '其他帳號';
        msg(`其他分頁正在執行中（${holder}），本分頁暫不介入`, 'warn');
        return;
      }
      saveState((s) => ({ ...s, autoLock: lockAttempt.lock }), { replace: true });

      if (HAS_CHROME_STORAGE) {
        await sleep(randomBetween(70, 140));
        const verifyState = await readFreshMeta();
        if (!state.enabled || currentHandle() !== h) return;
        if (verifyState.autoLock && verifyState.autoLock.tabId && verifyState.autoLock.tabId !== TAB_ID) {
          const holder = verifyState.autoLock.handle ? `@${verifyState.autoLock.handle}` : '其他帳號';
          msg(`其他分頁已先取得執行鎖（${holder}），本分頁退讓`, 'info');
          return;
        }
      }
      lockAcquired = true;
      activeLockHandle = h;
      lastLockHeartbeatAt = Date.now();

      const item = getQueueItemByHandle(h);
      chosenReasonId = fromAuto
        ? resolveAutoAction(state, item?.note || '').reasonId
        : state.autoMatchReason && item?.note
          ? inferReasonFromNote(item.note, state.reason)
          : resolveReason(state.reason).id;

      activeRunController = { aborted: false, reason: '', waiters: [] };
      lockHeartbeat = setInterval(() => maybeRenewOwnedTabLock(), 15000);

      setStage(1);
      render();

      let lastErr = null;
      lastFailureStageCode = 1;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        lastAttemptNum = attempt;
        lastAttemptStartedAt = Date.now();
        lastMenuAttempts = [];
        try {
          checkAborted();
          const result = await executeSingleAttempt(withReport, chosenReasonId, {
            alreadyReported,
            onReported: () => {
              alreadyReported = true;
            },
          });
          setStage(4);
          recordDone(h, result.status, result.text, {
            updateCooldown: true,
            resetFailures: true,
            countAction: true,
            logText: `@${h} ${result.text}${attempt > 1 ? `（第 ${attempt} 次重試成功）` : ''}`,
            logLevel: 'ok',
          });
          render();

          const peek = pickNextHandle(state.queue, state.done, state.whitelist, h);
          if (peek.handle) {
            const delayMs = randomBetween(1100, 2000);
            msg(`完成！下次冷卻 ${Math.round(state.nextCooldownMs / 1000)} 秒，即將跳下一個…`, 'ok');
            await sleep(delayMs);
            checkAborted();
            next();
          } else {
            if (state.auto) setAuto(false, '佇列已全部處理完成，自動模式已停止');
            else msg('完成（佇列已無其他待處理帳號）', 'ok');
          }
          return;
        } catch (err) {
          lastErr = err;
          lastFailureStageCode = currentStage;
          if (err instanceof UserCancelledError || err instanceof RateLimitError) throw err;
          if (attempt < maxAttempts) {
            // 在 dismissOverlays 關掉浮層前先拍下失敗當下的診斷快照
            rememberLastFailure(err, {
              phase: 'retry',
              attempt,
              maxAttempts,
              stageCode: lastFailureStageCode,
              mode: runMode,
              reason: withReport ? chosenReasonId : null,
              fromAuto,
              alreadyReported,
              durationMs: Date.now() - lastAttemptStartedAt,
            });
          }
          await dismissOverlays({ force: true });
          if (attempt < maxAttempts) {
            const retryScope = alreadyReported ? '僅重試封鎖（不再重送檢舉）' : '自動重試';
            addLog(`@${h} 第 ${attempt} 次失敗（${err.message}），1.2 秒後${retryScope}…`, 'warn');
            msg(`遇暫時錯誤，1.2 秒後${retryScope}（${attempt}/${maxAttempts - 1}）…`, 'warn');
            await sleep(1200);
          }
        }
      }
      throw lastErr;
    } catch (e) {
      lastErrorSummary = e.message;
      if (!(e instanceof UserCancelledError)) {
        rememberLastFailure(e, {
          phase: e instanceof RateLimitError ? 'rate_limit' : 'final',
          attempt: lastAttemptNum || 1,
          maxAttempts,
          stageCode: lastFailureStageCode || currentStage,
          mode: runMode,
          reason: withReport ? chosenReasonId : null,
          fromAuto,
          alreadyReported,
          durationMs: Date.now() - lastAttemptStartedAt,
        });
      }
      if (e instanceof UserCancelledError) {
        msg(e.message, 'warn');
      } else if (e instanceof RateLimitError) {
        addLog(`⚠ 限流熔斷：${e.message}`, 'err');
        setAuto(false, `⚠ ${e.message} — 已立即停止自動模式保護帳號！`, { keepRunnerWindow: true });
      } else if (state.auto) {
        // 失敗也計入冷卻、每小時上限與連敗計數（單次原子寫入）
        const failures = recordDone(h, 'failed', `失敗：${e.message}`, {
          updateCooldown: true,
          incrementFailure: true,
          countAction: true,
          logText: `@${h} 失敗（連敗 ${(state.consecutiveFailures || 0) + 1}/${state.maxConsecutiveFailures}）：${e.message}`,
          logLevel: 'err',
        });
        render();

        if (failures >= state.maxConsecutiveFailures) {
          setAuto(false, `⚠ 已連續失敗 ${failures} 次，觸發熔斷並暫停自動模式！`, { keepRunnerWindow: true });
        } else {
          msg(`${e.message}（連敗 ${failures}/${state.maxConsecutiveFailures}），冷卻後再處理下一個…`, 'err');
          try {
            await sleep(1500);
            if (!activeRunController?.aborted && state.enabled && state.auto) next();
          } catch {
            // 若在 1.5 秒延遲內被使用者中止，靜默退出不產生 UnhandledRejection
          }
        }
      } else {
        const nowFail = Date.now();
        const time = new Date(nowFail).toTimeString().slice(0, 8);
        saveState((s) => ({
          ...s,
          lastAction: nowFail,
          nextCooldownMs: computeNextCooldownMs(s.cooldownMinSec, s.cooldownMaxSec),
          actionTimestamps: [...(s.actionTimestamps || []), nowFail].slice(-200),
          logs: [...(s.logs || []), { time, level: 'err', text: `@${h} 失敗：${e.message}` }].slice(-MAX_LOGS),
        }), { replace: true });
        msg(e.message, 'err');
      }
    } finally {
      if (lockHeartbeat) clearInterval(lockHeartbeat);
      activeLockHandle = null;
      activeRunController = null;
      clearStepPrompt(false);
      setStage(0);
      busy = false;
      syncHiddenTabBoost();
      if (lockAcquired) releaseOwnedTabLock();
      syncBgKeepAlive();
      render();
    }
  }

  function next() {
    pendingJump = null;
    const h = currentHandle();
    if (h && !getDoneEntry(state.done, h) && !isWhitelisted(h, state.whitelist) && !isOwnProfilePage(h) && isAlreadyBlockedPage()) {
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
    recordDone(h, 'skipped', '已略過', { logText: `@${h} 已略過`, logLevel: 'info' });
    render();
    next();
  }

  // 單鍵 r / b 採「2.5 秒內連按兩次確認」機制，避免誤觸單鍵就直接檢舉或封鎖
  let armedHotkey = null;
  let armedHotkeyTimer = null;

  function clearArmedHotkey() {
    armedHotkey = null;
    if (armedHotkeyTimer) {
      clearTimeout(armedHotkeyTimer);
      armedHotkeyTimer = null;
    }
  }

  // 全域快捷鍵（停用時完全不攔截；支援 Shadow DOM 焦點判斷，排除修飾鍵、輸入狀態與內部合成 Esc）
  document.addEventListener('keydown', (e) => {
    if (!storageHydrated || !state.enabled) return;
    if (!shouldHandleKeydownEvent(e, { isInternalDispatch: isDispatchingInternalEsc })) return;

    if (e.key === 'Escape') {
      clearArmedHotkey();
      pendingJump = null;
      if (pendingStepResolve) { clearStepPrompt(false); return; }
      if (busy) {
        abortActiveRun('已按 Esc 中止進行中的操作');
        if (state.auto) setAuto(false, '已按 Esc 中止操作並停止自動模式');
        else msg('已按 Esc 中止進行中的操作', 'warn');
        return;
      }
      if (grabbingFans) {
        stopGrabbing = true;
        abortGrabWait();
        msg('正在停止抓粉絲…', 'warn');
        return;
      }
      if (state.auto && isAutoOwnedByTab(state, TAB_SESSION_ID)) {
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
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    const activeTarget = path[0];
    if (activeTarget && (activeTarget.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(activeTarget.tagName))) return;

    const k = e.key.toLowerCase();
    if (k === 'j') {
      clearArmedHotkey();
      next();
    } else if (k === 'k') {
      clearArmedHotkey();
      skip();
    } else if ((k === 'r' || k === 'b') && !state.auto) {
      const h = currentHandle();
      if (!h || busy || grabbingFans) return;
      if (armedHotkey && armedHotkey.key === k && armedHotkey.handle === h && Date.now() < armedHotkey.expiresAt) {
        clearArmedHotkey();
        run(k === 'r');
      } else {
        clearArmedHotkey();
        armedHotkey = { key: k, handle: h, expiresAt: Date.now() + 2500 };
        const label = k === 'r' ? '檢舉＋封鎖' : '封鎖';
        msg(`再按一次 ${k.toUpperCase()} 確認對 @${h} 執行「${label}」（2.5 秒內有效，Esc 取消）`, 'warn');
        armedHotkeyTimer = setTimeout(() => {
          clearArmedHotkey();
        }, 2500);
      }
    }
  });

  // =========================================================================
  // 9. 跨隔離世界 SPA 換頁監聽＋背景分頁無節流自動排程
  // =========================================================================
  let lastPath = location.pathname;
  let pageEnteredAt = Date.now();
  let skippingNotFound = false;
  let lastDetectedPageState = '';
  let lastPageScanAt = 0;
  let domDirty = true;
  let pendingJump = null; // { deadline, path }
  let pageReadyDebounce = null;

  function scheduleNextJump(delayMs) {
    pendingJump = { deadline: Date.now() + delayMs, path: location.pathname };
  }

  function onRouteChange() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    pageEnteredAt = Date.now();
    skippingNotFound = false;
    pendingJump = null;
    lastDetectedPageState = '';
    lastPageScanAt = 0;
    domDirty = true;
    clearArmedHotkey();
    clearStepPrompt(false);
    if (grabbingFans) {
      stopGrabbing = true;
      abortGrabWait();
    }
    if (busy) abortActiveRun('頁面已切換，已中止原本操作');
    setStage(0);
    if (HAS_GM) {
      const remoteMeta = GM_getValue(META_STORAGE_KEY, null);
      if (remoteMeta && shouldApplyRemoteState(state, remoteMeta, TAB_ID)) {
        applyRemoteMetaSnapshot(remoteMeta);
        return;
      }
    }
    syncBgKeepAlive();
    render();
  }

  function autoTick() {
    onRouteChange();
    const now = Date.now();
    flushPendingTimers(now);
    maybeRenewOwnedTabLock(now);
    if (!storageHydrated || !state.enabled) return;

    // 處理背景心跳驅動的延遲跳頁（不依賴會被背景節流的 setTimeout）
    if (pendingJump) {
      if (location.pathname !== pendingJump.path) {
        pendingJump = null;
      } else if (now >= pendingJump.deadline) {
        pendingJump = null;
        next();
        return;
      }
    }

    const h = currentHandle();
    const autoHere = isAutoOwnedByTab(state, TAB_SESSION_ID);

    // 快速閒置短路：非自動模式（或自動模式綁定在其他分頁）且主頁已處於穩定狀態、未操作且距離上次檢查未滿 2 秒，
    // 直接跳過 DOM 掃描（捲動千篇貼文時 CPU 佔用趨近 0ms）
    const isStableIdle =
      !autoHere &&
      !busy &&
      !grabbingFans &&
      !pendingJump &&
      Boolean(lastDetectedPageState) &&
      lastDetectedPageState !== 'loading';

    if (isStableIdle && (!domDirty || now - lastPageScanAt < 2000)) {
      return;
    }

    domDirty = false;
    lastPageScanAt = now;
    const pState = detectPageState();
    if (pState !== lastDetectedPageState) {
      lastDetectedPageState = pState;
      render(pState);
    }

    if (!h || busy || grabbingFans || skippingNotFound || pendingJump) return;
    if (!autoHere) return;

    const elapsed = now - pageEnteredAt;

    if (isTabLockHeldByOther(state.autoLock, TAB_ID, now)) {
      const holder = state.autoLock?.handle ? `@${state.autoLock.handle}` : '其他帳號';
      msg(`自動模式：其他分頁正在處理 ${holder}，本分頁待命中…`, 'info');
      return;
    }

    if (pState === 'own_profile' || isWhitelisted(h, state.whitelist)) {
      msg(pState === 'own_profile' ? '本人帳號已自動跳過…' : `@${h} 在白名單中，自動跳過…`, 'info');
      skippingNotFound = true;
      scheduleNextJump(900);
      return;
    }

    if (getDoneEntry(state.done, h) || !isHandleInQueue(h)) return;

    // R3 修復：僅於自動模式且帳號確實位於待處理佇列時，才自動標記 not_found 並跳下一個（手動瀏覽絕不自動導走）
    if (pState === 'not_found' && elapsed >= 900) {
      skippingNotFound = true;
      recordDone(h, 'not_found', '帳號不存在', {
        logText: `@${h} 帳號不存在或已停權，自動跳過`,
        logLevel: 'warn',
      });
      render(pState);
      msg('此帳號已不存在或停權，1.2 秒後跳下一個…', 'warn');
      scheduleNextJump(1200);
      return;
    }

    if (pState === 'rate_limited') {
      setAuto(false, '⚠ 偵測到 Threads 限流提示，已暫停自動模式', { keepRunnerWindow: true });
      return;
    }

    // 背景分頁瀏覽器會降權網路優先度，給 18 秒耐心等待主頁就緒
    const maxLoadWaitMs = document.hidden ? 18000 : 10000;
    if (pState === 'loading' && elapsed < maxLoadWaitMs) {
      msg(
        `自動模式：等待 @${h} 主頁就緒…（${Math.ceil((maxLoadWaitMs - elapsed) / 1000)}s，Esc 停）`,
        'info'
      );
      return;
    }

    const cooldownMs = state.nextCooldownMs || state.cooldownMinSec * 1000;
    const wait = state.lastAction + cooldownMs - now;
    if (wait > 0) {
      msg(`自動模式：冷卻倒數 ${Math.ceil(wait / 1000)} 秒後處理 @${h}（Esc 停）`, 'info');
      return;
    }

    run(null, { fromAuto: true });
  }

  // 輕量頁面 MutationObserver：背景或前景頁剛從 loading 渲染出個人主頁時即時喚醒 autoTick（免等下一個 tick）
  if (typeof MutationObserver === 'function' && document.body) {
    const pageObserver = new MutationObserver((mutations) => {
      if (!storageHydrated || !state.enabled) return;
      let relevant = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const t = mutations[i].target;
        if (t && t !== hostEl && !hostEl.contains(t)) {
          relevant = true;
          break;
        }
      }
      if (!relevant) return;
      domDirty = true;
      if (
        (isAutoOwnedByTab(state, TAB_SESSION_ID) || lastDetectedPageState === 'loading' || !lastDetectedPageState) &&
        !busy &&
        !pageReadyDebounce
      ) {
        pageReadyDebounce = setTimeout(() => {
          pageReadyDebounce = null;
          autoTick();
        }, 80);
      }
    });
    pageObserver.observe(document.body, { childList: true, subtree: true });
  }

  if (typeof window.navigation !== 'undefined' && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('navigatesuccess', () => setTimeout(onRouteChange, 50));
  }
  window.addEventListener('popstate', onRouteChange);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && storageHydrated && state.enabled) {
      domDirty = true;
      autoTick();
      render();
    }
  });

  setInterval(autoTick, 550);

  syncBgKeepAlive();
  render();
})();
