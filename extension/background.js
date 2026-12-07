'use strict';

const META_STORAGE_KEY = 'trb_pro_meta_v3';
const LEGACY_STORAGE_KEY = 'trb_pro_state_v2';
const BG_PORT_NAME = 'trb-bg-keepalive';
const TICK_INTERVAL_MS = 400;
const NAV_PROTECT_GRACE_MS = 8000;

const activePorts = new Map(); // port -> { tabId }
const protectedTabs = new Set(); // 目前設定為 autoDiscardable: false 的 tabId
const restoreTimers = new Map(); // tabId -> timeoutId（跳頁過渡期防丟棄緩衝）
const RUNNER_STATE_KEY = 'trb_pro_runner_window_v1';
let tickTimer = null;
let isAutoActive = false;
let runnerWindowId = null;
let runnerTabId = null;
let runnerOwnerTabId = '';

function saveRunnerMeta(winId, tabId, ownerTabId) {
  runnerWindowId = Number.isInteger(winId) ? winId : null;
  runnerTabId = Number.isInteger(tabId) ? tabId : null;
  runnerOwnerTabId = typeof ownerTabId === 'string' ? ownerTabId : '';
  try {
    if (chrome.storage && chrome.storage.session) {
      chrome.storage.session.set({
        [RUNNER_STATE_KEY]: {
          windowId: runnerWindowId,
          tabId: runnerTabId,
          ownerTabId: runnerOwnerTabId,
        },
      });
    }
  } catch {}
}

function hydrateRunnerMeta(cb) {
  if (runnerWindowId !== null || !chrome.storage || !chrome.storage.session) {
    if (cb) cb();
    return;
  }
  try {
    chrome.storage.session.get([RUNNER_STATE_KEY], (items) => {
      void (chrome.runtime && chrome.runtime.lastError);
      const saved = items?.[RUNNER_STATE_KEY];
      if (saved && typeof saved === 'object') {
        runnerWindowId = Number.isInteger(saved.windowId) ? saved.windowId : null;
        runnerTabId = Number.isInteger(saved.tabId) ? saved.tabId : null;
        runnerOwnerTabId = typeof saved.ownerTabId === 'string' ? saved.ownerTabId : '';
      }
      if (cb) cb();
    });
  } catch {
    if (cb) cb();
  }
}

function closeRunnerWindow(cb) {
  hydrateRunnerMeta(() => {
    const winId = runnerWindowId;
    saveRunnerMeta(null, null, '');
    if (winId === null || !chrome.windows || typeof chrome.windows.remove !== 'function') {
      if (cb) cb({ ok: true, closed: false });
      return;
    }
    try {
      chrome.windows.remove(winId, () => {
        void (chrome.runtime && chrome.runtime.lastError);
        if (cb) cb({ ok: true, closed: true });
      });
    } catch {
      if (cb) cb({ ok: false, closed: false });
    }
  });
}

function stopAutoBecauseRunnerClosed(closedOwnerTabId) {
  chrome.storage.local.get([META_STORAGE_KEY], (items) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    const cur = items?.[META_STORAGE_KEY];
    if (!cur || typeof cur !== 'object' || !cur.auto) return;
    const curOwner = cur.autoSession?.ownerTabId || '';
    // 只在目前自動模式仍屬於剛被關閉的這個獨立工作視窗時才停止
    if (closedOwnerTabId && curOwner && curOwner !== closedOwnerTabId) return;
    if (!cur.autoSession?.runnerWindow && closedOwnerTabId && curOwner !== closedOwnerTabId) return;
    const now = Date.now();
    const time = new Date(now).toTimeString().slice(0, 8);
    const prevLogs = Array.isArray(cur.logs) ? cur.logs : [];
    const nextMeta = {
      ...cur,
      auto: false,
      autoSession: null,
      autoLock: null,
      updatedAt: Math.max(now, (Number(cur.updatedAt) || 0) + 1),
      lastWriterTabId: 'bg_runner',
      logs: [...prevLogs, { time, level: 'warn', text: '獨立工作視窗已關閉，自動模式已自動停止' }].slice(-60),
    };
    chrome.storage.local.set({ [META_STORAGE_KEY]: nextMeta }, () => {
      void (chrome.runtime && chrome.runtime.lastError);
    });
  });
}

function getEffectiveState(items) {
  return items?.[META_STORAGE_KEY] || items?.[LEGACY_STORAGE_KEY] || null;
}

function syncBadge(state) {
  const enabled = state && typeof state.enabled === 'boolean' ? state.enabled : true;
  const auto = Boolean(state && state.auto && enabled);
  isAutoActive = auto;

  if (!auto) {
    releaseAllIdleProtectedTabs();
  }

  if (!chrome.action || !chrome.action.setBadgeText) return;
  if (!enabled) {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#495057' });
    if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: '#f1f3f5' });
  } else if (auto) {
    chrome.action.setBadgeText({ text: 'AUTO' });
    chrome.action.setBadgeBackgroundColor({ color: '#d9480f' });
    if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: '#ffffff' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

function setTabAutoDiscardable(tabId, discardable) {
  if (!Number.isInteger(tabId) || !chrome.tabs || !chrome.tabs.update) return;
  try {
    chrome.tabs.update(tabId, { autoDiscardable: Boolean(discardable) }, () => {
      // 忽略分頁已關閉或瀏覽器不支援 autoDiscardable 的非致命錯誤
      void chrome.runtime.lastError;
    });
  } catch {}
}

function protectTabFromDiscard(tabId) {
  if (!Number.isInteger(tabId)) return;
  const pending = restoreTimers.get(tabId);
  if (pending !== undefined) {
    clearTimeout(pending);
    restoreTimers.delete(tabId);
  }
  if (!protectedTabs.has(tabId)) {
    protectedTabs.add(tabId);
    setTabAutoDiscardable(tabId, false);
  }
}

function scheduleRestoreTabDiscardable(tabId, immediate = false) {
  if (!Number.isInteger(tabId)) return;
  const pending = restoreTimers.get(tabId);
  if (pending !== undefined) {
    clearTimeout(pending);
    restoreTimers.delete(tabId);
  }
  const restoreNow = () => {
    restoreTimers.delete(tabId);
    if (hasOtherPortForTab(tabId, null)) return;
    if (protectedTabs.delete(tabId)) {
      setTabAutoDiscardable(tabId, true);
    }
  };
  if (immediate || !isAutoActive) {
    restoreNow();
  } else {
    // 自動模式跳轉到下一個 /@handle 的過渡期內維持不可丟棄，避免被 Chrome 記憶體節省模式中斷
    restoreTimers.set(tabId, setTimeout(restoreNow, NAV_PROTECT_GRACE_MS));
  }
}

function releaseAllIdleProtectedTabs() {
  for (const tabId of [...protectedTabs]) {
    if (!hasOtherPortForTab(tabId, null)) {
      scheduleRestoreTabDiscardable(tabId, true);
    }
  }
}

function hasOtherPortForTab(tabId, excludePort) {
  for (const [port, info] of activePorts.entries()) {
    if (port !== excludePort && info.tabId === tabId) return true;
  }
  return false;
}

function stopTickPumpIfIdle() {
  if (activePorts.size === 0 && tickTimer !== null) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function ensureTickPump() {
  if (tickTimer !== null || activePorts.size === 0) return;
  // 由 MV3 Service Worker 發送低頻心跳，讓背景分頁不受 Chrome 60 秒計時器節流影響
  tickTimer = setInterval(() => {
    if (activePorts.size === 0) {
      stopTickPumpIfIdle();
      return;
    }
    const now = Date.now();
    for (const [port, info] of [...activePorts.entries()]) {
      try {
        port.postMessage({ type: 'TRB_TICK', now });
      } catch {
        activePorts.delete(port);
        if (info.tabId != null && !hasOtherPortForTab(info.tabId, port)) {
          scheduleRestoreTabDiscardable(info.tabId, false);
        }
      }
    }
    stopTickPumpIfIdle();
  }, TICK_INTERVAL_MS);
}

chrome.runtime.onConnect.addListener((port) => {
  if (!port || port.name !== BG_PORT_NAME) return;
  const tabId = port.sender?.tab?.id ?? null;
  activePorts.set(port, { tabId });
  if (tabId != null) protectTabFromDiscard(tabId);
  ensureTickPump();

  port.onMessage.addListener((msg) => {
    if (msg && msg.type === 'TRB_KEEPALIVE_PING') {
      if (tabId != null) protectTabFromDiscard(tabId);
      ensureTickPump();
    }
  });

  port.onDisconnect.addListener(() => {
    activePorts.delete(port);
    if (tabId != null && !hasOtherPortForTab(tabId, port)) {
      scheduleRestoreTabDiscardable(tabId, false);
    }
    stopTickPumpIfIdle();
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'TRB_OPEN_RUNNER_WINDOW') {
    const url = typeof msg.url === 'string' ? msg.url : '';
    const ownerTabId = typeof msg.ownerTabId === 'string' ? msg.ownerTabId : '';
    if (!/^https:\/\/(?:www\.)?threads\.(?:com|net)\//i.test(url)) {
      sendResponse({ ok: false, error: '無效的 Threads 目標網址' });
      return false;
    }
    if (!chrome.windows || typeof chrome.windows.create !== 'function') {
      sendResponse({ ok: false, error: '此瀏覽器不支援獨立視窗 API' });
      return false;
    }
    closeRunnerWindow(() => {
      try {
        chrome.windows.create(
          {
            url,
            type: 'popup',
            width: 520,
            height: 780,
            focused: false,
          },
          (win) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              sendResponse({ ok: false, error: chrome.runtime.lastError.message || '無法建立獨立視窗' });
              return;
            }
            const createdWinId = win && Number.isInteger(win.id) ? win.id : null;
            const createdTabId = win && Array.isArray(win.tabs) && win.tabs[0] && Number.isInteger(win.tabs[0].id)
              ? win.tabs[0].id
              : null;
            saveRunnerMeta(createdWinId, createdTabId, ownerTabId);
            if (createdTabId !== null) protectTabFromDiscard(createdTabId);
            sendResponse({ ok: true, windowId: createdWinId, tabId: createdTabId });
          }
        );
      } catch (err) {
        sendResponse({ ok: false, error: String(err && err.message ? err.message : err) });
      }
    });
    return true;
  }

  if (msg.type === 'TRB_CLOSE_RUNNER_WINDOW') {
    closeRunnerWindow((res) => sendResponse(res));
    return true;
  }

  return false;
});

if (chrome.windows && chrome.windows.onRemoved) {
  chrome.windows.onRemoved.addListener((winId) => {
    hydrateRunnerMeta(() => {
      if (runnerWindowId !== null && winId === runnerWindowId) {
        const closedOwner = runnerOwnerTabId;
        saveRunnerMeta(null, null, '');
        stopAutoBecauseRunnerClosed(closedOwner);
      }
    });
  });
}

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    const pending = restoreTimers.get(tabId);
    if (pending !== undefined) {
      clearTimeout(pending);
      restoreTimers.delete(tabId);
    }
    protectedTabs.delete(tabId);
    hydrateRunnerMeta(() => {
      if (runnerTabId !== null && tabId === runnerTabId) {
        const closedOwner = runnerOwnerTabId;
        saveRunnerMeta(null, null, '');
        stopAutoBecauseRunnerClosed(closedOwner);
      }
    });
  });
}

function refreshFromStorage() {
  hydrateRunnerMeta();
  chrome.storage.local.get([META_STORAGE_KEY, LEGACY_STORAGE_KEY], (items) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    syncBadge(getEffectiveState(items));
  });
}

chrome.runtime.onInstalled.addListener(refreshFromStorage);
chrome.runtime.onStartup.addListener(refreshFromStorage);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes[META_STORAGE_KEY]) {
    const prev = changes[META_STORAGE_KEY].oldValue;
    const next = changes[META_STORAGE_KEY].newValue;
    syncBadge(next);
    // 若使用者從 Popup 緊急停止或停用擴充功能，順手關閉獨立工作視窗
    if (prev && prev.auto && (!next || !next.auto || next.enabled === false) && next?.lastWriterTabId === 'popup') {
      closeRunnerWindow();
    }
  } else if (changes[LEGACY_STORAGE_KEY]) {
    syncBadge(changes[LEGACY_STORAGE_KEY].newValue);
  }
});
