'use strict';

const STORAGE_KEY = 'trb_pro_state_v2';

function summarizeState(state) {
  if (!state || typeof state !== 'object') {
    return { pending: 0, done: 0, rate: '--', auto: false, enabled: true };
  }
  const enabled = typeof state.enabled === 'boolean' ? state.enabled : true;
  const queue = Array.isArray(state.queue) ? state.queue : [];
  const doneMap = state.done && typeof state.done === 'object' ? state.done : {};
  const wl = new Set(Array.isArray(state.whitelist) ? state.whitelist : []);

  let pending = 0;
  for (const q of queue) {
    if (!q || !q.handle || wl.has(q.handle)) continue;
    if (!doneMap[q.handle]) pending += 1;
  }

  let ok = 0;
  let fail = 0;
  for (const raw of Object.values(doneMap)) {
    const status = typeof raw === 'object' && raw ? raw.status : 'done';
    if (status === 'done' || status === 'blocked') ok += 1;
    else if (status === 'failed') fail += 1;
  }

  const attempts = ok + fail;
  return {
    pending,
    done: ok,
    rate: attempts > 0 ? `${Math.round((ok / attempts) * 100)}%` : '--',
    auto: Boolean(state.auto && enabled),
    enabled,
  };
}

function renderPopupState(rawState) {
  const summary = summarizeState(rawState);

  const powerCard = document.getElementById('power-card');
  const powerTitle = document.getElementById('power-title');
  const powerSub = document.getElementById('power-sub');
  const toggleInput = document.getElementById('toggle-enabled');
  const togglePanelBtn = document.getElementById('btn-toggle');

  if (toggleInput) toggleInput.checked = summary.enabled;
  if (powerCard) powerCard.classList.toggle('is-off', !summary.enabled);
  if (powerTitle) powerTitle.textContent = summary.enabled ? '擴充功能已啟用' : '擴充功能已停用';
  if (powerSub) {
    powerSub.textContent = summary.enabled
      ? '於 Threads 顯示工作台與快捷鍵'
      : '已隱藏浮動面板、停用快捷鍵與自動模式';
  }
  if (togglePanelBtn) togglePanelBtn.disabled = !summary.enabled;

  document.getElementById('s-pending').textContent = String(summary.pending);
  document.getElementById('s-done').textContent = String(summary.done);

  const rateEl = document.getElementById('s-rate');
  rateEl.textContent = summary.rate;
  rateEl.classList.remove('ok', 'warn');
  if (summary.rate !== '--') {
    const pct = parseInt(summary.rate, 10);
    rateEl.classList.add(pct >= 90 ? 'ok' : 'warn');
  }

  const banner = document.getElementById('auto-banner');
  if (banner) banner.classList.toggle('is-on', summary.auto);
}

document.addEventListener('DOMContentLoaded', () => {
  const manifest = chrome.runtime.getManifest();
  const verEl = document.getElementById('ver');
  if (verEl) verEl.textContent = `v${manifest.version} · 本機運作不傳送資料`;

  chrome.storage.local.get([STORAGE_KEY], (items) => {
    renderPopupState(items?.[STORAGE_KEY]);
  });

  if (chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        renderPopupState(changes[STORAGE_KEY].newValue);
      }
    });
  }

  document.getElementById('toggle-enabled').addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    const hint = document.getElementById('status-hint');
    chrome.storage.local.get([STORAGE_KEY], (items) => {
      const cur = items?.[STORAGE_KEY] || {};
      const next = {
        ...cur,
        enabled,
        auto: enabled ? Boolean(cur.auto) : false,
        autoOwner: enabled ? cur.autoOwner || '' : '',
        writer: 'popup',
        updatedAt: Date.now(),
      };
      chrome.storage.local.set({ [STORAGE_KEY]: next }, () => {
        if (chrome.runtime.lastError) {
          hint.textContent = `儲存失敗：${chrome.runtime.lastError.message}`;
          return;
        }
        renderPopupState(next);
        hint.textContent = enabled
          ? '已啟用擴充功能，全部 Threads 分頁已立即顯示工作台。'
          : '已停用擴充功能，全部 Threads 分頁已隱藏面板並停用快捷鍵。';
      });
    });
  });

  document.getElementById('btn-stop-auto').addEventListener('click', () => {
    const hint = document.getElementById('status-hint');
    chrome.storage.local.get([STORAGE_KEY], (items) => {
      const cur = items?.[STORAGE_KEY] || {};
      const next = { ...cur, auto: false, autoOwner: '', writer: 'popup', updatedAt: Date.now() };
      chrome.storage.local.set({ [STORAGE_KEY]: next }, () => {
        if (chrome.runtime.lastError) {
          hint.textContent = `儲存失敗：${chrome.runtime.lastError.message}`;
          return;
        }
        renderPopupState(next);
        hint.textContent = '已緊急停止全部 Threads 分頁的自動連續模式。';
      });
    });
  });

  document.getElementById('btn-toggle').addEventListener('click', () => {
    const hint = document.getElementById('status-hint');
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab || !tab.id) return;
      chrome.tabs.sendMessage(tab.id, { type: 'TRB_TOGGLE_PANEL' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          hint.textContent = '目前分頁不是 Threads，請先點下方「開啟 Threads 網頁版」或重新整理 Threads 分頁。';
          return;
        }
        if (res.enabled === false) {
          hint.textContent = '擴充功能目前處於停用狀態，請先開啟上方開關。';
          return;
        }
        hint.textContent = res.minimized ? '已收合為右下角膠囊。' : '已展開浮動工作台。';
      });
    });
  });

  document.getElementById('btn-open').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.threads.com/' });
  });
});
