'use strict';

const META_STORAGE_KEY = 'trb_pro_meta_v3';
const LEGACY_STORAGE_KEY = 'trb_pro_state_v2';
const POPUP_WRITER_ID = 'popup';

function pickActiveStorage(items) {
  if (items && items[META_STORAGE_KEY] && typeof items[META_STORAGE_KEY] === 'object') {
    return { key: META_STORAGE_KEY, state: items[META_STORAGE_KEY] };
  }
  if (items && items[LEGACY_STORAGE_KEY] && typeof items[LEGACY_STORAGE_KEY] === 'object') {
    return { key: LEGACY_STORAGE_KEY, state: items[LEGACY_STORAGE_KEY] };
  }
  return { key: META_STORAGE_KEY, state: null };
}

function summarizeState(state, now = Date.now()) {
  if (!state || typeof state !== 'object') {
    return { pending: 0, done: 0, fail: 0, rate: '--', auto: false, enabled: true, activeHandle: '' };
  }
  const enabled = typeof state.enabled === 'boolean' ? state.enabled : true;
  const lock = state.autoLock;
  const activeHandle =
    lock && typeof lock === 'object' && Number(lock.expiresAt) > now && typeof lock.handle === 'string'
      ? lock.handle
      : '';

  // v3 輕量 meta 直接內含 statsCache（不需反序列化 10,000 筆 queue/done）
  if (state.statsCache && typeof state.statsCache === 'object' && !Array.isArray(state.queue)) {
    return {
      pending: Number(state.statsCache.pending) || 0,
      done: Number(state.statsCache.done) || 0,
      fail: Number(state.statsCache.fail) || 0,
      rate: typeof state.statsCache.rate === 'string' ? state.statsCache.rate : '--',
      auto: Boolean(state.auto && enabled),
      enabled,
      activeHandle,
    };
  }

  const queue = Array.isArray(state.queue) ? state.queue : [];
  const doneMap = state.done && typeof state.done === 'object' ? state.done : {};
  const wl = new Set(Array.isArray(state.whitelist) ? state.whitelist.map((h) => String(h).toLowerCase()) : []);

  let pending = 0;
  for (const q of queue) {
    const h = q && typeof q.handle === 'string' ? q.handle.toLowerCase() : '';
    if (!h || wl.has(h)) continue;
    if (!doneMap[h] && !doneMap[q.handle]) pending += 1;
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
    fail,
    rate: attempts > 0 ? `${Math.round((ok / attempts) * 100)}%` : '--',
    auto: Boolean(state.auto && enabled),
    enabled,
    activeHandle,
  };
}

function buildPopupStatePatch(cur, patch, now = Date.now()) {
  const base = cur && typeof cur === 'object' ? cur : {};
  const nextUpdatedAt = Math.max(now, (Number(base.updatedAt) || 0) + 1);
  return {
    ...base,
    ...patch,
    updatedAt: nextUpdatedAt,
    lastWriterTabId: POPUP_WRITER_ID,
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

  const failEl = document.getElementById('s-fail');
  if (failEl) {
    failEl.textContent = String(summary.fail);
    failEl.classList.toggle('err', summary.fail > 0);
  }

  const rateEl = document.getElementById('s-rate');
  rateEl.textContent = summary.rate;
  rateEl.classList.remove('ok', 'warn');
  if (summary.rate !== '--') {
    const pct = parseInt(summary.rate, 10);
    rateEl.classList.add(pct >= 90 ? 'ok' : 'warn');
  }

  const banner = document.getElementById('auto-banner');
  if (banner) banner.classList.toggle('is-on', summary.auto);
  const targetEl = document.getElementById('auto-target');
  if (targetEl) {
    const isRunnerWindow = Boolean(summary.auto && rawState && rawState.autoSession && rawState.autoSession.runnerWindow);
    const prefix = isRunnerWindow ? '獨立小視窗' : '背景排程';
    targetEl.textContent = summary.activeHandle
      ? `${prefix}處理中：@${summary.activeHandle}`
      : `${prefix}自動排程中（冷卻／跳頁待命）`;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const manifest = chrome.runtime.getManifest();
    const verEl = document.getElementById('ver');
    if (verEl) verEl.textContent = `v${manifest.version} · 本機運作不傳送資料`;

    chrome.storage.local.get([META_STORAGE_KEY, LEGACY_STORAGE_KEY], (items) => {
      renderPopupState(pickActiveStorage(items).state);
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[META_STORAGE_KEY]) {
          renderPopupState(changes[META_STORAGE_KEY].newValue);
        } else if (changes[LEGACY_STORAGE_KEY]) {
          renderPopupState(changes[LEGACY_STORAGE_KEY].newValue);
        }
      });
    }

    document.getElementById('toggle-enabled').addEventListener('change', (e) => {
      const enabled = Boolean(e.target.checked);
      const hint = document.getElementById('status-hint');
      chrome.storage.local.get([META_STORAGE_KEY, LEGACY_STORAGE_KEY], (items) => {
        const picked = pickActiveStorage(items);
        const cur = picked.state || {};
        const next = buildPopupStatePatch(cur, {
          enabled,
          auto: enabled ? Boolean(cur.auto) : false,
          autoLock: enabled ? cur.autoLock || null : null,
        });
        chrome.storage.local.set({ [picked.key]: next }, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            hint.textContent = `⚠ 狀態寫入失敗：${chrome.runtime.lastError.message}`;
            return;
          }
          renderPopupState(next);
          hint.textContent = enabled
            ? '已啟用擴充功能，全部 Threads 分頁已立即顯示工作台。'
            : '已停用擴充功能，全部 Threads 分頁已立即隱藏面板並中止操作。';
        });
      });
    });

    document.getElementById('btn-stop-auto').addEventListener('click', () => {
      const hint = document.getElementById('status-hint');
      chrome.storage.local.get([META_STORAGE_KEY, LEGACY_STORAGE_KEY], (items) => {
        const picked = pickActiveStorage(items);
        const cur = picked.state || {};
        const next = buildPopupStatePatch(cur, {
          auto: false,
          autoLock: null,
        });
        chrome.storage.local.set({ [picked.key]: next }, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            hint.textContent = `⚠ 停止寫入失敗：${chrome.runtime.lastError.message}`;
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
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    META_STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    POPUP_WRITER_ID,
    pickActiveStorage,
    summarizeState,
    buildPopupStatePatch,
  };
}
