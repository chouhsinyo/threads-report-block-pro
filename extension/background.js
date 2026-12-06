'use strict';

const STORAGE_KEY = 'trb_pro_state_v2';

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

function refreshFromStorage() {
  chrome.storage.local.get([STORAGE_KEY], (items) => {
    syncBadge(items?.[STORAGE_KEY]);
  });
}

chrome.runtime.onInstalled.addListener(refreshFromStorage);
chrome.runtime.onStartup.addListener(refreshFromStorage);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
  syncBadge(changes[STORAGE_KEY].newValue);
});
