'use strict';

const STORAGE_KEY = 'trb_pro_state_v2';
const BG_PORT_NAME = 'trb-bg-keepalive';
const TICK_INTERVAL_MS = 400;

const activePorts = new Map(); // port -> { tabId }
let tickTimer = null;

function syncBadge(state) {
  if (!chrome.action || !chrome.action.setBadgeText) return;
  const enabled = state && typeof state.enabled === 'boolean' ? state.enabled : true;
  const auto = Boolean(state && state.auto && enabled);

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
          setTabAutoDiscardable(info.tabId, true);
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
  if (tabId != null) setTabAutoDiscardable(tabId, false);
  ensureTickPump();

  port.onMessage.addListener((msg) => {
    if (msg && msg.type === 'TRB_KEEPALIVE_PING') {
      ensureTickPump();
    }
  });

  port.onDisconnect.addListener(() => {
    activePorts.delete(port);
    if (tabId != null && !hasOtherPortForTab(tabId, port)) {
      setTabAutoDiscardable(tabId, true);
    }
    stopTickPumpIfIdle();
  });
});

function refreshFromStorage() {
  chrome.storage.local.get([STORAGE_KEY], (items) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    syncBadge(items?.[STORAGE_KEY]);
  });
}

chrome.runtime.onInstalled.addListener(refreshFromStorage);
chrome.runtime.onStartup.addListener(refreshFromStorage);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
  syncBadge(changes[STORAGE_KEY].newValue);
});
