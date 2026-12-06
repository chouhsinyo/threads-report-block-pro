'use strict';

const META_STORAGE_KEY = 'trb_pro_meta_v3';
const LEGACY_STORAGE_KEY = 'trb_pro_state_v2';
const BG_PORT_NAME = 'trb-bg-keepalive';
const TICK_INTERVAL_MS = 400;
const NAV_PROTECT_GRACE_MS = 8000;

const activePorts = new Map(); // port -> { tabId }
const protectedTabs = new Set(); // 目前設定為 autoDiscardable: false 的 tabId
const restoreTimers = new Map(); // tabId -> timeoutId（跳頁過渡期防丟棄緩衝）
let tickTimer = null;
let isAutoActive = false;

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

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    const pending = restoreTimers.get(tabId);
    if (pending !== undefined) {
      clearTimeout(pending);
      restoreTimers.delete(tabId);
    }
    protectedTabs.delete(tabId);
  });
}

function refreshFromStorage() {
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
    syncBadge(changes[META_STORAGE_KEY].newValue);
  } else if (changes[LEGACY_STORAGE_KEY]) {
    syncBadge(changes[LEGACY_STORAGE_KEY].newValue);
  }
});
