'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../threads-report-block-pro.user.js');

test('escapeHtml escapes all XSS-sensitive characters', () => {
  assert.equal(
    core.escapeHtml(`<img src="x" onerror='alert(1)'> & "test"`),
    '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; &quot;test&quot;'
  );
  assert.equal(core.escapeHtml(null), '');
  assert.equal(core.escapeHtml(undefined), '');
});

test('normalizeUiText strips zero-width chars, extra whitespace, and trailing punctuation', () => {
  assert.equal(
    core.normalizeUiText('  該帳號發佈的\u200B內容不應該顯示在  Threads 上。  '),
    '該帳號發佈的內容不應該顯示在 Threads 上'
  );
  assert.equal(core.normalizeUiText('Submit report!'), 'Submit report');
});

test('normalizeHandle lowercases, strips @ and trailing dots, rejects invalid handles', () => {
  assert.equal(core.normalizeHandle('@User_Name.123.'), 'user_name.123');
  assert.equal(core.normalizeHandle('  @@Alice  '), 'alice');
  assert.equal(core.normalizeHandle('.bad'), '');
  assert.equal(core.normalizeHandle('bad..dots'), '');
  assert.equal(core.normalizeHandle('a'.repeat(31)), '');
  assert.equal(core.normalizeHandle('中文帳號'), '');
});

test('parseList handles URLs, @handles, bare handles, case-insensitive dedup, and punctuation notes', () => {
  const input = [
    'https://www.threads.com/@Alice_Bot/post/C123?xmt=abc 假帳號洗版',
    'https://www.threads.net/@alice_bot 重複大寫小寫應去重',
    '@Bob_Scam：詐騙連結',
    '@charlie1 @charlie2',
    'dave_plain 裸帳號備註',
    '1. 這是編號標題不是帳號',
    '2026/11/01 日期不是帳號',
    '---',
    'contact foo@bar.com for info',
    'mailto:admin@example.com',
  ].join('\n');

  const parsed = core.parseList(input);
  assert.deepEqual(parsed, [
    { handle: 'alice_bot', note: '假帳號洗版' },
    { handle: 'bob_scam', note: '詐騙連結' },
    { handle: 'charlie1', note: '' },
    { handle: 'charlie2', note: '' },
    { handle: 'dave_plain', note: '裸帳號備註' },
  ]);
});

test('inferReasonFromNote matches Chinese and English keywords and falls back safely', () => {
  assert.equal(core.inferReasonFromNote('假投資詐騙連結', 'age'), 'scam');
  assert.equal(core.inferReasonFromNote('一直洗版垃圾廣告', 'age'), 'spam');
  assert.equal(core.inferReasonFromNote('網軍機器人分身', 'age'), 'bot');
  assert.equal(core.inferReasonFromNote('惡意人身攻擊霸凌', 'age'), 'bullying');
  assert.equal(core.inferReasonFromNote('仇恨歧視言論', 'age'), 'hate');
  assert.equal(core.inferReasonFromNote('疑似未成年小孩', 'scam'), 'age');
  assert.equal(core.inferReasonFromNote('普通備註無關鍵字', 'spam'), 'spam');
});

test('scoreMenuCandidate ranks true ⋯ button highest and rejects IG/Bell/Share/Anchor buttons', () => {
  const trueMore = core.scoreMenuCandidate({
    inFollowersRow: true,
    isRightmostInRow: true,
    hasMoreAria: true,
    hasThreeDotSvg: true,
    isAnchor: false,
    ariaLabel: '更多',
  });
  const rowOnlyFallback = core.scoreMenuCandidate({
    inFollowersRow: true,
    isRightmostInRow: true,
    hasMoreAria: false,
    hasThreeDotSvg: false,
    isAnchor: false,
    ariaLabel: '',
  });
  const bellBtn = core.scoreMenuCandidate({
    inFollowersRow: true,
    isRightmostInRow: false,
    hasMoreAria: false,
    hasThreeDotSvg: false,
    isAnchor: false,
    ariaLabel: '開啟通知',
  });
  const igAnchor = core.scoreMenuCandidate({
    inFollowersRow: true,
    isRightmostInRow: false,
    hasMoreAria: false,
    hasThreeDotSvg: false,
    isAnchor: true,
    ariaLabel: 'Instagram',
  });

  assert.equal(trueMore > rowOnlyFallback, true);
  assert.equal(bellBtn < 0, true);
  assert.equal(igAnchor < 0, true);
});

test('decideReportWizardAction handles multi-step, radio+Next, i18n, block shortcut guard, and rate limit', () => {
  assert.equal(
    core.decideReportWizardAction({ dialogText: '請稍後再試，我們限制了你在 Threads 上的操作頻率', buttons: ['好'] }, 'spam').action,
    'rate_limit'
  );

  const step1 = core.decideReportWizardAction(
    { dialogText: '檢舉', buttons: ['檢舉貼文', '檢舉個人檔案'] },
    'spam'
  );
  assert.equal(step1.action, 'click');
  assert.equal(step1.targetText, '檢舉個人檔案');

  const step2 = core.decideReportWizardAction(
    {
      dialogText: 'Why are you reporting this account?',
      buttons: ["It's posting content that shouldn't be on Threads.", 'It may be under the minimum age'],
    },
    'scam'
  );
  assert.equal(step2.action, 'click');
  assert.equal(step2.targetText, "It's posting content that shouldn't be on Threads.");

  // Radio selected + Next button
  const radioNext = core.decideReportWizardAction(
    { dialogText: 'Select reason', buttons: ['Scam or fraud', 'Next'], hasSelectedOption: true },
    'scam'
  );
  assert.equal(radioNext.action, 'click');
  assert.equal(radioNext.targetText, 'Next');

  const ageStep = core.decideReportWizardAction(
    {
      dialogText: '举报个人主页',
      buttons: ['该账户发布的内容不应该显示在 Threads 上', '可能未满最低年龄限制'],
    },
    'age'
  );
  assert.equal(ageStep.action, 'click');
  assert.equal(ageStep.targetText, '可能未满最低年龄限制');

  const ageSubmit = core.decideReportWizardAction(
    { dialogText: '關於檢舉未滿最低年齡限制的用戶 說明文字', buttons: ['檢舉', '取消'] },
    'age'
  );
  assert.equal(ageSubmit.action, 'click');
  assert.equal(ageSubmit.targetText, '檢舉');

  const guidelineSubmit = core.decideReportWizardAction(
    { dialogText: '社群守則說明', buttons: ['提交檢舉'] },
    'hate'
  );
  assert.equal(guidelineSubmit.action, 'click');
  assert.equal(guidelineSubmit.targetText, '提交檢舉');

  // Success page with block shortcut
  const successBlock = core.decideReportWizardAction(
    { dialogText: '謝謝你的意見回饋', buttons: ['封鎖 @spammer', '完成'] },
    'spam',
    { wantBlockShortcut: true, triedBlockShortcut: false }
  );
  assert.equal(successBlock.action, 'click_block_shortcut');
  assert.equal(successBlock.targetText, '封鎖 @spammer');

  // Once triedBlockShortcut is true, falls back to success/Done instead of looping
  const afterTriedShortcut = core.decideReportWizardAction(
    { dialogText: '謝謝你的意見回饋', buttons: ['封鎖 @spammer', '完成'] },
    'spam',
    { wantBlockShortcut: true, triedBlockShortcut: true }
  );
  assert.equal(afterTriedShortcut.action, 'success');
  assert.equal(afterTriedShortcut.targetText, '完成');
});

test('parseWhitelist and isWhitelisted normalize case and separators', () => {
  const wl = core.parseWhitelist('@MySelf, Friend_1；@myself\nhttps://www.threads.com/@Boss_User');
  assert.deepEqual(wl, ['myself', 'friend_1', 'boss_user']);
  assert.equal(core.isWhitelisted('MYSELF', wl), true);
  assert.equal(core.isWhitelisted('@friend_1', wl), true);
  assert.equal(core.isWhitelisted('stranger', wl), false);
});

test('enqueueItems filters duplicates and whitelisted handles case-insensitively', () => {
  const existing = [{ handle: 'bot_a', note: 'old', addedAt: 1 }];
  const whitelist = ['safe_friend'];
  const incoming = [
    { handle: 'BOT_A', note: 'dup' },
    { handle: 'SAFE_FRIEND', note: 'should skip' },
    { handle: 'New_Spammer', note: 'spam' },
    { handle: 'new_spammer', note: 'dup in batch' },
  ];

  const res = core.enqueueItems(existing, whitelist, incoming, 1000);
  assert.equal(res.added, 1);
  assert.equal(res.skippedDup, 2);
  assert.equal(res.skippedWhitelist, 1);
  assert.deepEqual(res.queue, [
    { handle: 'bot_a', note: 'old', addedAt: 1 },
    { handle: 'new_spammer', note: 'spam', addedAt: 1000 },
  ]);
});

test('pickNextHandle cycles correctly, respects whitelist, and handles single-remaining edge case', () => {
  const queue = [
    { handle: 'a', note: '' },
    { handle: 'b', note: '' },
    { handle: 'c', note: '' },
  ];
  const done = { b: { status: 'done', text: '已封鎖', at: 1 } };
  const wl = ['c'];

  assert.deepEqual(core.pickNextHandle(queue, done, wl, 'A'), {
    handle: null,
    remainingCount: 1,
    isCurrentOnly: true,
  });

  assert.deepEqual(core.pickNextHandle(queue, done, wl, 'other'), {
    handle: 'a',
    remainingCount: 1,
    isCurrentOnly: false,
  });

  const picked = core.pickNextHandle(queue, {}, [], 'b');
  assert.equal(picked.handle, 'c');
  assert.equal(picked.remainingCount, 3);
  assert.equal(picked.isCurrentOnly, false);

  const wrapped = core.pickNextHandle(queue, {}, [], 'c');
  assert.equal(wrapped.handle, 'a');
});

test('migrateState upgrades legacy v0.5.0 state cleanly', () => {
  const legacy = {
    queue: [
      { handle: 'Upper_Case', note: 'note 1' },
      { handle: 'upper_case', note: 'dup' },
    ],
    idx: 5,
    done: {
      Upper_Case: '自動失敗：找不到按鈕',
      Done_User: '已檢舉（這是垃圾訊息）＋已封鎖',
      Skipped_User: '已略過',
      Gone_User: '帳號不存在',
      Blocked_User: '已經封鎖過',
    },
    reason: '這是垃圾訊息',
    stepMode: false,
    auto: true,
    autoBlockOnly: true,
    lastAction: 123456,
  };

  const migrated = core.migrateState(legacy);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.reason, 'spam');
  assert.equal(migrated.queue.length, 1);
  assert.equal(migrated.queue[0].handle, 'upper_case');
  assert.equal(migrated.done.upper_case.status, 'failed');
  assert.equal(migrated.done.done_user.status, 'done');
  assert.equal(migrated.done.skipped_user.status, 'skipped');
  assert.equal(migrated.done.gone_user.status, 'not_found');
  assert.equal(migrated.done.blocked_user.status, 'blocked');
  assert.equal(migrated.cooldownMinSec >= core.MIN_COOLDOWN_SEC, true);
});

test('mergeState respects updatedAt so defaultState never overwrites saved settings on async hydration', () => {
  const freshDefault = core.defaultState(); // updatedAt: 0, auto: false, reason: 'age'
  const savedRemote = core.migrateState({
    updatedAt: 5000,
    auto: true,
    reason: 'scam',
    stepMode: false,
    cooldownMinSec: 12,
    cooldownMaxSec: 20,
    minimized: true,
    queue: [{ handle: 'bot1', note: 'scam' }],
    logs: [{ time: '10:00:00', level: 'ok', text: 'saved log' }],
  });

  const merged = core.mergeState(freshDefault, savedRemote);
  assert.equal(merged.auto, true);
  assert.equal(merged.reason, 'scam');
  assert.equal(merged.stepMode, false);
  assert.equal(merged.cooldownMinSec, 12);
  assert.equal(merged.minimized, true);
  assert.equal(merged.logs.length, 1);
  assert.equal(merged.queue.length, 1);
});

test('mergeState combines multi-tab updates without losing done entries or queue items', () => {
  const tabA = core.migrateState({
    updatedAt: 200,
    queue: [{ handle: 'a', note: '' }, { handle: 'b', note: 'from A' }],
    done: { a: { status: 'done', text: '已封鎖', at: 200 } },
    whitelist: ['me'],
    lastAction: 200,
  });
  const tabB = core.migrateState({
    updatedAt: 300,
    queue: [{ handle: 'b', note: '' }, { handle: 'c', note: 'from B' }],
    done: {
      a: { status: 'failed', text: '失敗', at: 100 },
      c: { status: 'done', text: '已封鎖', at: 300 },
    },
    whitelist: ['friend'],
    lastAction: 300,
  });

  const merged = core.mergeState(tabA, tabB);
  assert.deepEqual(merged.queue.map((q) => q.handle).sort(), ['a', 'b', 'c']);
  assert.equal(merged.queue.find((q) => q.handle === 'b').note, 'from A');
  assert.equal(merged.done.a.status, 'done');
  assert.equal(merged.done.c.status, 'done');
  assert.deepEqual(merged.whitelist.sort(), ['friend', 'me']);
  assert.equal(merged.lastAction, 300);
});

test('serializeBackupJson and parseBackupJson roundtrip safely and force auto=false', () => {
  const original = core.migrateState({
    auto: true,
    reason: 'bullying',
    cooldownMinSec: 10,
    cooldownMaxSec: 18,
    whitelist: ['my_acc', 'friend'],
    queue: [{ handle: 'troll_1', note: 'harass' }],
    done: { troll_2: { status: 'done', text: '已封鎖', at: 1000 } },
  });

  const json = core.serializeBackupJson(original);
  const restored = core.parseBackupJson(json, core.defaultState());
  assert.equal(restored.auto, false);
  assert.equal(restored.reason, 'bullying');
  assert.equal(restored.cooldownMinSec, 10);
  assert.deepEqual(restored.whitelist, ['my_acc', 'friend']);
  assert.equal(restored.queue[0].handle, 'troll_1');
  assert.equal(restored.done.troll_2.status, 'done');

  assert.throws(() => core.parseBackupJson('{"bad":true}', core.defaultState()));
});

test('retryFailed clears only failed entries and computeSuccessRate calculates accuracy correctly', () => {
  const done = {
    a: { status: 'done', text: '已封鎖', at: 1 },
    b: { status: 'blocked', text: '已經封鎖過', at: 2 },
    c: { status: 'failed', text: '失敗：timeout', at: 3 },
    d: { status: 'skipped', text: '已略過', at: 4 },
    e: '自動失敗：舊格式失敗',
  };
  const sr = core.computeSuccessRate(done);
  assert.deepEqual(sr, { ok: 2, fail: 2, attempts: 4, ratePct: 50 });

  const res = core.retryFailed(done);
  assert.equal(res.retried, 2);
  assert.deepEqual(Object.keys(res.done).sort(), ['a', 'b', 'd']);
});

test('computeStats accurately tallies all statuses and excludes whitelisted handles', () => {
  const queue = [
    { handle: 'p1', note: '' },
    { handle: 'd1', note: '' },
    { handle: 'b1', note: '' },
    { handle: 's1', note: '' },
    { handle: 'n1', note: '' },
    { handle: 'f1', note: '' },
    { handle: 'w1', note: '' },
  ];
  const done = {
    d1: { status: 'done', text: '已封鎖', at: 1 },
    b1: { status: 'blocked', text: '已經封鎖過', at: 1 },
    s1: { status: 'skipped', text: '已略過', at: 1 },
    n1: { status: 'not_found', text: '帳號不存在', at: 1 },
    f1: { status: 'failed', text: '失敗', at: 1 },
  };
  const stats = core.computeStats(queue, done, ['w1']);
  assert.equal(stats.totalQueue, 7);
  assert.equal(stats.effectiveTotal, 6);
  assert.equal(stats.pending, 1);
  assert.equal(stats.completed, 1);
  assert.equal(stats.blocked, 1);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.notFound, 1);
  assert.equal(stats.failed, 1);
  assert.equal(stats.whitelistedInQueue, 1);
  assert.equal(stats.processedInQueue, 5);
  assert.equal(stats.successRatePct, 67);
});

test('computeNextCooldownMs enforces minimum safety floor and jitter range', () => {
  assert.equal(core.computeNextCooldownMs(1, 2, () => 0), core.MIN_COOLDOWN_SEC * 1000);
  assert.equal(core.computeNextCooldownMs(8, 14, () => 0), 8000);
  assert.equal(core.computeNextCooldownMs(8, 14, () => 1), 14000);
  assert.equal(core.computeNextCooldownMs(8, 14, () => 0.5), 11000);
});

test('exportRecordsCsv includes BOM, escapes quotes, and prevents CSV formula injection', () => {
  const queue = [
    { handle: 'alice', note: '=HYPERLINK("http://evil")' },
    { handle: 'bob', note: 'hello, "world"' },
  ];
  const done = {
    alice: { status: 'done', text: '已封鎖', at: 1700000000000 },
  };
  const csv = core.exportRecordsCsv(queue, done);
  assert.equal(csv.startsWith('\uFEFFhandle,url,note,status,detail,processed_at'), true);
  assert.equal(csv.includes(`"'=HYPERLINK(""http://evil"")"`), true);
  assert.equal(csv.includes(`"hello, ""world"""`), true);
  assert.equal(csv.includes(`'@alice`), true);
  assert.equal(csv.includes(',pending,'), true);
});

test('exportRemainingText outputs only non-done, non-whitelisted accounts', () => {
  const queue = [
    { handle: 'a', note: 'spam' },
    { handle: 'b', note: '' },
    { handle: 'c', note: 'friend' },
  ];
  const done = { b: { status: 'done', text: '已封鎖', at: 1 } };
  const text = core.exportRemainingText(queue, done, ['c']);
  assert.equal(text, 'https://www.threads.com/@a spam');
});

test('enabled toggle defaults to true, block-only is default mode, stepMode defaults to false', () => {
  assert.equal(core.defaultState().enabled, true);
  assert.equal(core.defaultState().autoBlockOnly, true);
  assert.equal(core.defaultState().stepMode, false);

  const disabled = core.migrateState({ enabled: false, auto: true, updatedAt: 1000 });
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.auto, false);

  const localOn = core.migrateState({ enabled: true, auto: true, updatedAt: 500 });
  const merged = core.mergeState(localOn, disabled);
  assert.equal(merged.enabled, false);
  assert.equal(merged.auto, false);

  // Legacy state without fields defaults to enabled=true, autoBlockOnly=true, stepMode=false
  const legacyDefaults = core.migrateState({ queue: [] });
  assert.equal(legacyDefaults.enabled, true);
  assert.equal(legacyDefaults.autoBlockOnly, true);
  assert.equal(legacyDefaults.stepMode, false);

  // Explicit user overrides are preserved
  assert.equal(core.migrateState({ autoBlockOnly: false }).autoBlockOnly, false);
  assert.equal(core.migrateState({ stepMode: true }).stepMode, true);
});

test('extension/manifest.json is valid MV3, minimal permissions, background worker, and version-synced', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, core.VERSION);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.homepage_url, 'https://github.com/chouhsinyo/threads-report-block-pro');
  assert.equal(manifest.background.service_worker, 'background.js');
  for (const iconPath of Object.values(manifest.icons)) {
    assert.equal(fs.existsSync(path.join(root, 'extension', iconPath)), true, `Missing icon ${iconPath}`);
  }
  assert.equal(fs.existsSync(path.join(root, 'extension', 'content.js')), true);
  assert.equal(fs.existsSync(path.join(root, 'extension', 'popup.html')), true);
  assert.equal(fs.existsSync(path.join(root, 'extension', 'popup.js')), true);
  assert.equal(fs.existsSync(path.join(root, 'extension', 'background.js')), true);
});

test('parseBackupJson preserves queue and done when importing whitelist-only backup', () => {
  const current = core.migrateState({
    queue: [
      { handle: 'spam1', note: 'ad', addedAt: 100 },
      { handle: 'spam2', note: 'bot', addedAt: 200 },
    ],
    done: { spam1: { status: 'done', text: '已封鎖', at: 300 } },
    whitelist: ['old_friend'],
    auto: true,
    updatedAt: 500,
  });

  const imported = core.parseBackupJson(JSON.stringify({ whitelist: ['@new_friend'] }), current);
  assert.equal(imported.queue.length, 2);
  assert.deepEqual(imported.queue.map((q) => q.handle), ['spam1', 'spam2']);
  assert.equal(imported.done.spam1.status, 'done');
  assert.deepEqual(imported.whitelist, ['new_friend']);
  assert.equal(imported.auto, false);
  assert.equal(imported.autoLock, null);
});

test('cross-tab autoLock prevents concurrent multi-tab execution and supports TTL expiry', () => {
  const t0 = 100000;
  const first = core.tryAcquireTabLock(null, 'tab_A', '@target1', t0, 90000);
  assert.equal(first.acquired, true);
  assert.equal(first.lock.tabId, 'tab_A');
  assert.equal(first.lock.handle, 'target1');

  // Another tab cannot acquire while lock is active
  assert.equal(core.isTabLockHeldByOther(first.lock, 'tab_B', t0 + 10000), true);
  const blocked = core.tryAcquireTabLock(first.lock, 'tab_B', '@target2', t0 + 10000, 90000);
  assert.equal(blocked.acquired, false);
  assert.equal(blocked.lock.tabId, 'tab_A');

  // Same tab can renew its own lock
  assert.equal(core.isTabLockHeldByOther(first.lock, 'tab_A', t0 + 10000), false);
  const renewed = core.tryAcquireTabLock(first.lock, 'tab_A', '@target1', t0 + 10000, 90000);
  assert.equal(renewed.acquired, true);

  // Another tab can take over after TTL expires
  assert.equal(core.isTabLockHeldByOther(first.lock, 'tab_B', t0 + 95000), false);
  const takeover = core.tryAcquireTabLock(first.lock, 'tab_B', '@target2', t0 + 95000, 90000);
  assert.equal(takeover.acquired, true);
  assert.equal(takeover.lock.tabId, 'tab_B');
});

test('shouldApplyRemoteState ignores own write echoes and older remote snapshots', () => {
  const local = core.migrateState({ updatedAt: 2000, auto: true, lastWriterTabId: 'tab_A' });

  // Self echo (even if newer or same timestamp) is ignored
  const selfEcho = core.migrateState({ updatedAt: 2000, auto: false, lastWriterTabId: 'tab_A' });
  assert.equal(core.shouldApplyRemoteState(local, selfEcho, 'tab_A'), false);

  // Stale older snapshot from another tab is ignored even when remote.auto === false
  const olderRemote = core.migrateState({ updatedAt: 1500, auto: false, lastWriterTabId: 'tab_B' });
  assert.equal(core.shouldApplyRemoteState(local, olderRemote, 'tab_A'), false);

  // Strictly newer snapshot from another tab is applied
  const newerRemote = core.migrateState({ updatedAt: 2500, auto: false, lastWriterTabId: 'tab_B' });
  assert.equal(core.shouldApplyRemoteState(local, newerRemote, 'tab_A'), true);
});

test('popup.js buildPopupStatePatch stamps popup writer ID & monotonic updatedAt so active tab never drops Popup toggles', () => {
  const popup = require('../extension/popup.js');
  const activeTabState = core.migrateState({
    updatedAt: 5000,
    enabled: true,
    auto: true,
    lastWriterTabId: 'tab_A',
    autoLock: { tabId: 'tab_A', handle: 'spammer', expiresAt: 999999 },
  });

  // Even if Popup clock <= activeTabState.updatedAt, updatedAt advances monotonically
  const disabledPatch = popup.buildPopupStatePatch(
    activeTabState,
    { enabled: false, auto: false, autoLock: null },
    4000
  );
  assert.equal(disabledPatch.lastWriterTabId, 'popup');
  assert.equal(disabledPatch.updatedAt, 5001);
  assert.equal(disabledPatch.autoLock, null);
  assert.equal(core.shouldApplyRemoteState(activeTabState, core.migrateState(disabledPatch), 'tab_A'), true);

  const summary = popup.summarizeState(
    {
      enabled: true,
      auto: true,
      queue: [
        { handle: 'Pending_1' },
        { handle: 'Done_1' },
        { handle: 'Fail_1' },
        { handle: 'WL_1' },
      ],
      done: {
        done_1: { status: 'done', text: '已封鎖', at: 1 },
        fail_1: { status: 'failed', text: '失敗', at: 2 },
      },
      whitelist: ['wl_1'],
      autoLock: { tabId: 'tab_A', handle: 'pending_1', expiresAt: 10000 },
    },
    5000
  );
  assert.deepEqual(summary, {
    pending: 1,
    done: 1,
    fail: 1,
    rate: '50%',
    auto: true,
    enabled: true,
    activeHandle: 'pending_1',
  });
});

test('matchBlockActionText and matchReportActionText match Meta A/B handle-suffixed menu labels without false positives', () => {
  assert.equal(core.matchBlockActionText('封鎖'), true);
  assert.equal(core.matchBlockActionText('封鎖 @bot_123'), true);
  assert.equal(core.matchBlockActionText('Block @bot_123'), true);
  assert.equal(core.matchBlockActionText('拉黑 @bot_123'), true);
  assert.equal(core.matchBlockActionText('解除封鎖'), false);
  assert.equal(core.matchBlockActionText('Unblock @bot_123'), false);

  assert.equal(core.matchReportActionText('檢舉'), true);
  assert.equal(core.matchReportActionText('檢舉 @bot_123'), true);
  assert.equal(core.matchReportActionText('Report @bot_123'), true);
  assert.equal(core.matchReportActionText('檢舉個人檔案'), true);
  assert.equal(core.matchReportActionText('封鎖 @bot_123'), false);
  assert.equal(core.matchReportActionText('取消'), false);
});

test('followActionPattern recognizes private-account requested follow labels across locales', () => {
  for (const label of ['追蹤', '追蹤中', '已要求', '已提出要求', '已送出要求', '已请求', 'Follow', 'Following', 'Requested']) {
    assert.equal(core.UI_TEXT.followActionPattern.test(label), true, `Expected followActionPattern to match "${label}"`);
  }
  assert.equal(core.UI_TEXT.followActionPattern.test('解除封鎖'), false);
});

test('parseList never misinterprets English sentences, headings, CSV headers, domains, or filenames as handles', () => {
  const input = [
    'This is spam',
    'Accounts to block:',
    'Accounts:',
    'Note: check these bots',
    'List of scam accounts',
    'handle,url,note,status,detail,processed_at',
    'example.com is a phishing site',
    'list.csv',
    'v2.4.0 release notes',
    '2026.11.01 log entry',
    '2026-11-01 log entry',
    '---',
    '@this 明確帶 @ 的真實帳號仍會保留',
    'https://www.threads.com/@accounts 明確網址仍會保留',
    'bot_999 含底線或數字的裸帳號仍保留備註',
    'scam.42 fake crypto',
    'standalone_user',
    'pureword',
  ].join('\n');

  const parsed = core.parseList(input);
  assert.deepEqual(parsed, [
    { handle: 'this', note: '明確帶 @ 的真實帳號仍會保留' },
    { handle: 'accounts', note: '明確網址仍會保留' },
    { handle: 'bot_999', note: '含底線或數字的裸帳號仍保留備註' },
    { handle: 'scam.42', note: 'fake crypto' },
    { handle: 'standalone_user', note: '' },
    { handle: 'pureword', note: '' },
  ]);
});

test('v3 sharded storage keeps meta tiny (<4KB) on 10k queue + 5k done, shards done into 32 buckets, and migrates legacy v2 cleanly', () => {
  const queue = [];
  const done = {};
  for (let i = 0; i < 10000; i += 1) {
    const h = `bot_user_${i}`;
    queue.push({ handle: h, note: `spam note ${i}`, addedAt: 1000 + i });
    if (i < 5000) {
      done[h] = { status: i % 20 === 0 ? 'failed' : 'done', text: i % 20 === 0 ? '失敗' : '已封鎖', at: 2000 + i };
    }
  }

  const bigState = {
    ...core.defaultState(),
    updatedAt: 99999,
    auto: true,
    queue,
    done,
    whitelist: ['safe_me'],
  };

  const split = core.splitStateForStorage(bigState);
  const meta = split[core.STORAGE_KEYS.meta];
  const metaBytes = Buffer.byteLength(JSON.stringify(meta), 'utf8');
  assert.equal(metaBytes < 4096, true, `Expected meta payload < 4KB, got ${metaBytes} bytes`);
  assert.equal(meta.queue, undefined);
  assert.equal(meta.done, undefined);
  assert.deepEqual(meta.statsCache, { pending: 5000, done: 4750, fail: 250, rate: '95%' });

  // Verify 32-bucket sharding distributes 5,000 done entries evenly (each bucket << 5,000)
  const bucketKeys = core.getAllDoneBucketKeys();
  assert.equal(bucketKeys.length, 32);
  let totalDoneInBuckets = 0;
  let maxBucketSize = 0;
  for (const bk of bucketKeys) {
    const cnt = Object.keys(split[bk]).length;
    totalDoneInBuckets += cnt;
    if (cnt > maxBucketSize) maxBucketSize = cnt;
  }
  assert.equal(totalDoneInBuckets, 5000);
  assert.equal(maxBucketSize < 300, true, `Expected balanced buckets (<300), got max ${maxBucketSize}`);

  // Roundtrip assemble from v3 split keys
  const assembled = core.assembleStateFromStorage(split);
  assert.equal(assembled.migratedFromLegacy, false);
  assert.equal(assembled.state.queue.length, 10000);
  assert.equal(Object.keys(assembled.state.done).length, 5000);
  assert.equal(assembled.state.auto, true);

  // Legacy v2 auto-migration
  const legacyAssembled = core.assembleStateFromStorage({
    [core.STORAGE_KEYS.legacyV2]: {
      queue: [{ handle: 'Old_Bot', note: 'legacy' }],
      done: { Old_Bot: '已封鎖' },
      updatedAt: 1234,
    },
  });
  assert.equal(legacyAssembled.migratedFromLegacy, true);
  assert.equal(legacyAssembled.state.queue[0].handle, 'old_bot');
  assert.equal(legacyAssembled.state.done.old_bot.status, 'done');

  // Popup summarizes v3 lightweight meta directly via statsCache without needing queue/done
  const popup = require('../extension/popup.js');
  const popupSummary = popup.summarizeState(meta, 1000);
  assert.deepEqual(popupSummary, {
    pending: 5000,
    done: 4750,
    fail: 250,
    rate: '95%',
    auto: true,
    enabled: true,
    activeHandle: '',
  });
});

test('pickNextHandle stays accurate and fast on 10,000-item queue', () => {
  const queue = Array.from({ length: 10000 }, (_, i) => ({ handle: `u_${i}`, note: '' }));
  const done = {};
  for (let i = 0; i < 9998; i += 1) {
    done[`u_${i}`] = { status: 'done', text: '已封鎖', at: 1 };
  }
  const picked1 = core.pickNextHandle(queue, done, [], 'u_9998');
  assert.deepEqual(picked1, { handle: 'u_9999', remainingCount: 2, isCurrentOnly: false });

  const picked2 = core.pickNextHandle(queue, done, [], 'u_9999');
  assert.deepEqual(picked2, { handle: 'u_9998', remainingCount: 2, isCurrentOnly: false });
});

test('N3: parseList accepts lowercase handle + Chinese note and comma-separated bare handles while still rejecting English sentences & CSV headers', () => {
  const input = [
    'spammer 洗版',
    'troll：惡意騷擾',
    'user1, user2, user3',
    'alice_1；bob_2、charlie_3',
    'This is spam',
    'Accounts to block:',
    'Note: 這是詐騙名單',
    'hello, world',
    'handle,url,note,status,detail,processed_at',
  ].join('\n');

  const parsed = core.parseList(input);
  assert.deepEqual(parsed, [
    { handle: 'spammer', note: '洗版' },
    { handle: 'troll', note: '惡意騷擾' },
    { handle: 'user1', note: '' },
    { handle: 'user2', note: '' },
    { handle: 'user3', note: '' },
    { handle: 'alice_1', note: '' },
    { handle: 'bob_2', note: '' },
    { handle: 'charlie_3', note: '' },
  ]);
});

test('N2/N4: mergeDoneBucket merges concurrent same-bucket writes from different tabs without clobbering', () => {
  // Tab A wrote user_a at t=1000; Tab B (with stale local bucket) writes user_b at t=1200 and deletes user_old
  const remoteBucket = {
    user_a: { status: 'done', text: '已封鎖', at: 1000 },
    user_conflict: { status: 'done', text: '較新紀錄', at: 2000 },
    user_old: { status: 'failed', text: '舊失敗', at: 500 },
  };
  const merged = core.mergeDoneBucket(
    remoteBucket,
    {
      user_b: { status: 'done', text: '已封鎖', at: 1200 },
      user_conflict: { status: 'failed', text: '較舊失敗', at: 1500 },
    },
    ['user_old']
  );

  assert.equal(merged.user_a.status, 'done');
  assert.equal(merged.user_b.status, 'done');
  assert.equal(merged.user_conflict.status, 'done'); // newer remote entry preserved
  assert.equal(merged.user_old, undefined); // explicitly deleted entry removed
});

test('M1: parseListWithStats accepts capitalized/common-word handles with Chinese notes and counts skipped non-account lines', () => {
  const input = [
    'Spammer 洗版',
    'test 洗版',
    'Alice 詐騙假帳號',
    'troll：惡意騷擾',
    'Note: 這是詐騙名單',
    'List：待封鎖清單',
    'This is spam',
    'Accounts to block:',
    '---',
    'handle,url,note,status,detail,processed_at',
  ].join('\n');

  const res = core.parseListWithStats(input);
  assert.deepEqual(res.items, [
    { handle: 'spammer', note: '洗版' },
    { handle: 'test', note: '洗版' },
    { handle: 'alice', note: '詐騙假帳號' },
    { handle: 'troll', note: '惡意騷擾' },
  ]);
  // 5 skipped lines (Note:, List：, This is spam, Accounts to block:, CSV header); "---" divider is ignored
  assert.equal(res.skippedLines, 5);
  assert.deepEqual(res.skippedSamples, ['Note: 這是詐騙名單', 'List：待封鎖清單', 'This is spam']);
});

test('v2.4.3: scoreMenuCandidate excludes unlabeled bell/non-rightmost icons, toggle buttons, and reminder labels', () => {
  // Unlabeled bell sitting to the left of ⋯ in the followers row must be rejected (< 0)
  assert.equal(
    core.scoreMenuCandidate({
      inFollowersRow: true,
      isRightmostInRow: false,
      hasMoreAria: false,
      hasThreeDotSvg: false,
      isAnchor: false,
      ariaLabel: '',
    }) < 0,
    true
  );

  // Bell labeled with zh-TW/en reminder/alert/subscribe copy must be rejected
  for (const label of ['開啟貼文提醒', '提醒', '開啟通知', 'Alerts', 'Subscribe to updates', '靜音']) {
    assert.equal(
      core.scoreMenuCandidate({
        inFollowersRow: true,
        isRightmostInRow: true,
        hasMoreAria: false,
        hasThreeDotSvg: false,
        isAnchor: false,
        ariaLabel: label,
      }) < 0,
      true,
      `Expected "${label}" to be rejected`
    );
  }

  // Toggle button with aria-pressed must be rejected even if rightmost
  assert.equal(
    core.scoreMenuCandidate({
      inFollowersRow: true,
      isRightmostInRow: true,
      hasMoreAria: false,
      hasThreeDotSvg: false,
      hasTogglePressed: true,
      isAnchor: false,
      ariaLabel: '',
    }) < 0,
    true
  );

  // Real ⋯ button with aria-haspopup="menu" scores even higher
  const moreWithPopup = core.scoreMenuCandidate({
    inFollowersRow: true,
    isRightmostInRow: true,
    hasMoreAria: true,
    hasThreeDotSvg: true,
    hasMenuPopupAttr: true,
    isAnchor: false,
    ariaLabel: '更多',
  });
  assert.equal(moreWithPopup >= 180, true);
});

test('v2.4.3: isVisibilityStyleAllowed relaxes opacity:0 only in hidden background tabs when interactive', () => {
  const zeroOpacity = { display: 'block', visibility: 'visible', opacity: '0', pointerEvents: 'auto' };
  const inertZeroOpacity = { display: 'block', visibility: 'visible', opacity: '0', pointerEvents: 'none' };
  const displayNone = { display: 'none', visibility: 'visible', opacity: '1', pointerEvents: 'auto' };
  const hiddenVis = { display: 'block', visibility: 'hidden', opacity: '1', pointerEvents: 'auto' };

  // Foreground rejects opacity:0 even with allowZeroOpacityWhenHidden
  assert.equal(core.isVisibilityStyleAllowed(zeroOpacity, { isDocHidden: false, allowZeroOpacityWhenHidden: true }), false);
  // Background allows fading-in opacity:0 when allowZeroOpacityWhenHidden is true and pointerEvents !== none
  assert.equal(core.isVisibilityStyleAllowed(zeroOpacity, { isDocHidden: true, allowZeroOpacityWhenHidden: true }), true);
  // Background rejects opacity:0 if allowZeroOpacityWhenHidden is false or element is pointer-events:none
  assert.equal(core.isVisibilityStyleAllowed(zeroOpacity, { isDocHidden: true, allowZeroOpacityWhenHidden: false }), false);
  assert.equal(core.isVisibilityStyleAllowed(inertZeroOpacity, { isDocHidden: true, allowZeroOpacityWhenHidden: true }), false);
  // Always rejects display:none and visibility:hidden
  assert.equal(core.isVisibilityStyleAllowed(displayNone, { isDocHidden: true, allowZeroOpacityWhenHidden: true }), false);
  assert.equal(core.isVisibilityStyleAllowed(hiddenVis, { isDocHidden: true, allowZeroOpacityWhenHidden: true }), false);
});

test('v2.4.3: pickPreferredDialogEntry lets footer submit button beat top dialog header with identical text (檢舉)', () => {
  const topHeaderLeaf = { el: 'header-span', text: '檢舉', priority: 1, top: 45 };
  const topHeaderRole = { el: 'header-btn', text: '檢舉', priority: 3, top: 45 };
  const bottomSubmitBtn = { el: 'footer-submit', text: '檢舉', priority: 3, top: 360 };

  assert.equal(core.pickPreferredDialogEntry(topHeaderLeaf, bottomSubmitBtn).el, 'footer-submit');
  assert.equal(core.pickPreferredDialogEntry(bottomSubmitBtn, topHeaderLeaf).el, 'footer-submit');
  assert.equal(core.pickPreferredDialogEntry(topHeaderRole, bottomSubmitBtn).el, 'footer-submit');
});

test('v2.4.3: shouldHandleKeydownEvent ignores synthetic/internal Escape so dismissOverlays never aborts auto mode', () => {
  assert.equal(core.shouldHandleKeydownEvent({ key: 'Escape', isTrusted: false, isComposing: false }), false);
  assert.equal(
    core.shouldHandleKeydownEvent({ key: 'Escape', isTrusted: true, isComposing: false }, { isInternalDispatch: true }),
    false
  );
  assert.equal(core.shouldHandleKeydownEvent({ key: 'Escape', isTrusted: true, isComposing: true }), false);
  assert.equal(core.shouldHandleKeydownEvent({ key: 'Escape', isTrusted: true, isComposing: false }), true);
});

test('v2.4.3: decideReportWizardAction handles underage info page, shortened submit labels, and expanded success phrases', () => {
  const underageConfirm = core.decideReportWizardAction(
    {
      dialogText: '檢舉 關於檢舉未滿最低年齡限制的用戶 用戶必須年滿 13 歲，才能在 Threads 建立個人檔案。瞭解詳情 檢舉',
      buttons: ['瞭解詳情', '檢舉'],
    },
    'age'
  );
  assert.equal(underageConfirm.action, 'click');
  assert.equal(underageConfirm.targetText, '檢舉');

  const genericInfoConfirm = core.decideReportWizardAction(
    {
      dialogText: '關於檢舉垃圾訊息的帳號 我們會依據社群守則審核你的檢舉內容',
      buttons: ['檢舉'],
    },
    'spam'
  );
  assert.equal(genericInfoConfirm.action, 'click');
  assert.equal(genericInfoConfirm.targetText, '檢舉');

  const shortSubmit = core.decideReportWizardAction(
    { dialogText: '社群守則確認', buttons: ['提交'] },
    'bot'
  );
  assert.equal(shortSubmit.action, 'click');
  assert.equal(shortSubmit.targetText, '提交');

  const thanksReport = core.decideReportWizardAction(
    { dialogText: '感謝你告知我們，我們會審核這個個人檔案', buttons: ['封鎖 @troll', '完成'] },
    'age',
    { wantBlockShortcut: true, triedBlockShortcut: false }
  );
  assert.equal(thanksReport.action, 'click_block_shortcut');
  assert.equal(thanksReport.targetText, '封鎖 @troll');
});






// ---------------------------------------------------------------------------
// v2.5.0: auto-mode action is locked at start (autoSession) until stopped
// ---------------------------------------------------------------------------
test('autoSession snapshots the chosen action at start and ignores later preference changes', () => {
  const started = core.migrateState({ auto: true, autoBlockOnly: false, reason: 'spam', autoMatchReason: true });
  assert.equal(started.autoSession.mode, 'report_block');
  assert.equal(started.autoSession.reason, 'spam');
  assert.equal(core.resolveAutoAction(started).withReport, true);

  // User flips the preference / reason mid-run (other tab, popup, stale checkbox): locked action must not change
  const flipped = core.migrateState({ ...started, autoBlockOnly: true, reason: core.REASONS[0].id, autoMatchReason: false });
  assert.equal(flipped.autoSession.mode, 'report_block');
  assert.equal(core.resolveAutoAction(flipped).withReport, true);
  assert.equal(core.resolveAutoAction(flipped).reasonId, 'spam');

  // Note-based reason inference uses the locked autoMatchReason, not the live one
  const inferred = core.resolveAutoAction(flipped, '詐騙帳號');
  assert.equal(inferred.reasonId, core.inferReasonFromNote('詐騙帳號', 'spam'));

  // Stopping clears the lock; next start re-snapshots from the current preference
  const stopped = core.migrateState({ ...flipped, auto: false });
  assert.equal(stopped.autoSession, null);
  const restarted = core.migrateState({ ...stopped, auto: true, autoSession: null });
  assert.equal(restarted.autoSession.mode, 'block');
  assert.equal(core.resolveAutoAction(restarted).withReport, false);
});

test('autoSession defaults to block-only, survives meta round-trip, and is dropped when disabled', () => {
  const s = core.migrateState({ auto: true });
  assert.equal(s.autoSession.mode, 'block');
  const meta = core.extractMetaState(s);
  assert.deepEqual(meta.autoSession, s.autoSession);
  const off = core.extractMetaState(core.migrateState({ ...s, auto: false }));
  assert.equal(off.autoSession, null);
  const disabled = core.migrateState({ ...s, enabled: false });
  assert.equal(disabled.auto, false);
  assert.equal(disabled.autoSession, null);
  assert.equal(core.normalizeAutoSession({ mode: 'evil' }), null);
  assert.equal(core.describeAutoMode('report_block'), '檢舉＋封鎖');
  assert.equal(core.describeAutoMode('block'), '只封鎖');
});

test('parseBackupJson never restores a running auto session', () => {
  const backup = core.serializeBackupJson(core.migrateState({ auto: true, autoBlockOnly: false }));
  const restored = core.parseBackupJson(backup, core.defaultState());
  assert.equal(restored.auto, false);
  assert.equal(restored.autoSession, null);
});

// ---------------------------------------------------------------------------
// v2.5.0: hidden-tab rAF boost shim (page MAIN world)
// ---------------------------------------------------------------------------
function makeFakePage({ hidden = true } = {}) {
  const attrs = new Map();
  const nativeCalls = [];
  const doc = {
    hidden,
    documentElement: {
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
    },
    listeners: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
  };
  // Track created MessageChannels so we can close ports deterministically in finally
  // (calling port.unref() inside queueMicrotask can prevent message delivery on Node 22.23+)
  const channels = [];
  class TrackedMessageChannel extends MessageChannel {
    constructor() {
      super();
      channels.push(this);
    }
  }
  const win = {
    MessageChannel: TrackedMessageChannel,
    performance,
    requestAnimationFrame: (cb) => {
      nativeCalls.push(cb);
      return nativeCalls.length;
    },
    cancelAnimationFrame: () => {},
  };
  const cleanup = () => {
    for (const ch of channels) {
      try { ch.port1.close(); } catch {}
      try { ch.port2.close(); } catch {}
    }
  };
  return { win, doc, attrs, nativeCalls, cleanup };
}

async function waitUntil(pred, timeoutMs = 500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return Boolean(pred());
}

test('hidden-tab boost runs rAF callbacks only while boosted and hidden, then hands back to native rAF', async () => {
  const { win, doc, attrs, nativeCalls, cleanup } = makeFakePage({ hidden: true });
  try {
    const api = core.installHiddenTabBoost(win, doc);
    assert.ok(api);
    assert.equal(core.installHiddenTabBoost(win, doc), api, 'idempotent install');

    // Not boosted: goes to native rAF (which never fires in a hidden tab)
    win.requestAnimationFrame(() => {});
    assert.equal(nativeCalls.length, 1);

    // Boosted + hidden: served by the shim
    attrs.set('data-trb-boost', String(Date.now() + 5000));
    let ran = 0;
    win.requestAnimationFrame((t) => {
      assert.equal(typeof t, 'number');
      ran += 1;
    });
    const cancelled = win.requestAnimationFrame(() => {
      ran += 100;
    });
    win.cancelAnimationFrame(cancelled);
    await waitUntil(() => ran >= 1, 500);
    assert.equal(ran, 1);
    assert.ok(api.stats.boostedFrames >= 1);
    assert.equal(attrs.get('data-trb-boost-frames'), '1');

    // Expired boost: pending callbacks are handed to native rAF instead of being lost
    attrs.set('data-trb-boost', String(Date.now() - 1));
    win.requestAnimationFrame(() => {});
    assert.equal(nativeCalls.length, 2);

    // Visible tab: never boosted even with a fresh attribute
    doc.hidden = false;
    attrs.set('data-trb-boost', String(Date.now() + 5000));
    win.requestAnimationFrame(() => {});
    assert.equal(nativeCalls.length, 3);
  } finally {
    cleanup();
  }
});

test('extension page-shim.js is generated from installHiddenTabBoost and declared as a MAIN-world content script', () => {
  const shim = fs.readFileSync(path.join(__dirname, '..', 'extension', 'page-shim.js'), 'utf8');
  assert.ok(shim.includes(core.installHiddenTabBoost.toString()));
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));
  const mainEntry = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(mainEntry, 'MAIN world entry missing');
  assert.deepEqual(mainEntry.js, ['page-shim.js']);
  assert.equal(mainEntry.run_at, 'document_start');
  assert.ok(Number(manifest.minimum_chrome_version) >= 111, 'world:MAIN needs Chrome 111+');
});

test('v2.5.1: autoSession binds to a single ownerTabId so other Threads tabs never interfere', () => {
  const session = core.buildAutoSession({ autoBlockOnly: false, reason: 'age', autoMatchReason: false }, 1000, 'ts_tab_A');
  assert.equal(session.ownerTabId, 'ts_tab_A');

  const st = core.migrateState({ auto: true, autoBlockOnly: false, autoSession: session });
  // Survives meta round-trip
  const meta = core.extractMetaState(st);
  assert.equal(meta.autoSession.ownerTabId, 'ts_tab_A');

  // Owning tab runs auto; other tabs do not
  assert.equal(core.isAutoOwnedByTab(st, 'ts_tab_A'), true);
  assert.equal(core.isAutoOwnedByOtherTab(st, 'ts_tab_A'), false);
  assert.equal(core.isAutoOwnedByTab(st, 'ts_tab_B'), false);
  assert.equal(core.isAutoOwnedByOtherTab(st, 'ts_tab_B'), true);

  // Legacy session without ownerTabId remains backward-compatible
  const legacy = core.migrateState({
    auto: true,
    autoSession: { mode: 'block', reason: 'age', autoMatchReason: false, startedAt: 1 },
  });
  assert.equal(core.isAutoOwnedByTab(legacy, 'ts_tab_A'), true);
  assert.equal(core.isAutoOwnedByOtherTab(legacy, 'ts_tab_A'), false);

  // Stopped or disabled state is owned by nobody
  const stopped = core.migrateState({ ...st, auto: false });
  assert.equal(core.isAutoOwnedByTab(stopped, 'ts_tab_A'), false);
  assert.equal(core.isAutoOwnedByOtherTab(stopped, 'ts_tab_B'), false);
});

test('classifyAddedMenuNode keeps menu portals separate from lazily loaded posts inside <main>', () => {
  const mk = (parent = null) => {
    const n = { nodeType: 1, parent };
    n.contains = (x) => { for (let c = x; c; c = c.parent) if (c === n) return true; return false; };
    return n;
  };
  const root = mk();
  const main = mk(root);
  const buckets = { outside: [], inside: [] };
  for (let i = 0; i < 80; i += 1) core.classifyAddedMenuNode(mk(main), main, buckets);
  const portal = mk(root);
  assert.equal(core.classifyAddedMenuNode(portal, main, buckets), 'outside');
  assert.deepEqual(buckets.outside, [portal]);
  assert.equal(buckets.inside.length, 15);
  assert.equal(core.classifyAddedMenuNode(root, main, buckets), 'skip');
  assert.equal(core.classifyAddedMenuNode({ nodeType: 3 }, main, buckets), 'skip');
});

// ---------------------------------------------------------------------------
// v2.5.3: comprehensive de-identified cross-tab debug report
// ---------------------------------------------------------------------------
test('v2.5.3: sanitizeDebugText and sanitizePathname strip handles, post IDs, and query strings', () => {
  assert.equal(
    core.sanitizeDebugText('失敗：@bad_user.1 在 https://www.threads.com/@victim_99/post/Cxyz123?hl=zh-tw 發生錯誤'),
    '失敗：@<handle> 在 https://threads.com/@<handle>/post/<id> 發生錯誤'
  );
  assert.equal(
    core.sanitizeDebugText('已檢舉 https://threads.net/@alice.tw 並重試 @bob_2'),
    '已檢舉 https://threads.com/@<handle> 並重試 @<handle>'
  );
  assert.equal(core.sanitizePathname('/@alice.tw'), '/@<handle>');
  assert.equal(core.sanitizePathname('/@alice.tw/replies'), '/@<handle>/replies');
  assert.equal(core.sanitizePathname('/@alice.tw/post/C9Ab_1?xmt=1'), '/@<handle>/post/<id>');
  assert.equal(core.sanitizePathname('/'), '/');
});

test('v2.5.3: summarizeUserAgent extracts coarse browser and OS without device fingerprint', () => {
  assert.equal(
    core.summarizeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.89 Safari/537.36'),
    'Chrome/134 (Windows)'
  );
  assert.equal(
    core.summarizeUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0'),
    'Edge/134 (macOS)'
  );
  assert.equal(
    core.summarizeUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0'),
    'Firefox/136 (Linux)'
  );
  assert.equal(core.summarizeUserAgent(''), 'unknown');
});

test('v2.5.3: mergeFailureSnapshots merges legacy & cross-tab snapshots, deduplicates, sorts chronologically, and caps length', () => {
  const legacySnap = {
    at: '2026-12-07T05:00:00.000Z',
    version: '2.5.2',
    error: '點了 ⋯ 失敗 @secret_acc',
    hiddenAtFailure: true,
    shimInstalled: true,
    boostAttrActive: true,
    frames: 12,
    attempts: ['更多標籤(80)·背景·浮層0/貼文4'],
  };
  const retrySnap = {
    at: '2026-12-07T05:01:00.000Z',
    version: '2.5.3',
    tabSessionId: 'ts_bg_tab',
    phase: 'retry',
    attempt: 1,
    maxAttempts: 2,
    stageCode: 1,
    mode: 'report_block',
    reason: 'age',
    fromAuto: true,
    alreadyReported: false,
    durationMs: 6100,
    error: '選單逾時',
    hiddenAtFailure: true,
    shimInstalled: true,
    boostAttrActive: true,
    frames: 30,
    bgKeepAlive: { connected: true, tickCount: 18, lastTickAgoMs: 250, reconnects: 0 },
  };
  const finalSnap = { ...retrySnap, at: '2026-12-07T05:01:10.000Z', phase: 'final', attempt: 2, stageCode: 3 };

  const merged = core.mergeFailureSnapshots([finalSnap, legacySnap], [retrySnap, finalSnap], 10);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].at, '2026-12-07T05:00:00.000Z');
  assert.equal(merged[0].error.includes('secret_acc'), false);
  assert.equal(merged[0].error.includes('@<handle>'), true);
  assert.equal(merged[1].phase, 'retry');
  assert.equal(merged[1].stage, 'open_menu');
  assert.equal(merged[2].phase, 'final');
  assert.equal(merged[2].stage, 'block');

  const capped = core.mergeFailureSnapshots(merged, [], 2);
  assert.equal(capped.length, 2);
  assert.equal(capped[0].phase, 'retry');
  assert.equal(capped[1].phase, 'final');
});

test('v2.5.3: summarizeAutoLockForDebug redacts handle and handles expiry & tab ownership', () => {
  const now = 10_000;
  const selfLock = core.summarizeAutoLockForDebug({ tabId: 'tab_a', handle: 'private_handle', expiresAt: 25_000 }, 'tab_a', now);
  assert.deepEqual(selfLock, { heldBySelf: true, heldByOther: false, expiresInMs: 15_000 });
  assert.equal(Object.prototype.hasOwnProperty.call(selfLock, 'handle'), false);

  const otherLock = core.summarizeAutoLockForDebug({ tabId: 'tab_b', handle: 'private_handle', expiresAt: 20_000 }, 'tab_a', now);
  assert.deepEqual(otherLock, { heldBySelf: false, heldByOther: true, expiresInMs: 10_000 });

  assert.equal(core.summarizeAutoLockForDebug({ tabId: 'tab_a', handle: 'x', expiresAt: 9_999 }, 'tab_a', now), null);
  assert.equal(core.summarizeAutoLockForDebug(null, 'tab_a', now), null);
});

test('v2.5.3: buildDebugReport produces complete schema v2 payload with cross-tab failures, sanitized logs, and zero PII', () => {
  const now = Date.now();
  const session = core.buildAutoSession({ autoBlockOnly: false, reason: 'age', autoMatchReason: false }, now - 60_000, 'ts_owner');
  const st = core.migrateState({
    auto: true,
    autoBlockOnly: false,
    reason: 'age',
    autoSession: session,
    whitelist: ['friend_one', 'friend_two'],
    queue: [{ handle: 'target_acc', note: '敏感備註', addedAt: now }],
    done: { target_acc: { status: 'failed', text: '失敗：@target_acc', at: now - 5000 } },
    consecutiveFailures: 1,
    lastAction: now - 3000,
    nextCooldownMs: 10_000,
    actionTimestamps: [now - 3000, now - 20_000],
    autoLock: { tabId: 'tab_owner', handle: 'target_acc', expiresAt: now + 30_000 },
    logs: [
      { time: '13:59:50', level: 'warn', text: '@target_acc 第 1 次失敗（選單逾時），1.2 秒後自動重試…' },
      { time: '13:59:55', level: 'err', text: '@target_acc 失敗（連敗 1/3）：https://www.threads.com/@target_acc/post/Abc999' },
    ],
  });

  const report = core.buildDebugReport({
    now,
    version: '2.5.3',
    runtime: 'chrome_extension',
    lang: 'zh-Hant',
    host: 'www.threads.com',
    pathname: '/@viewer_self/replies',
    pageState: 'non_profile',
    viewport: '2048x983',
    dpr: 1.5,
    visibilityState: 'visible',
    hidden: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/134.0.0.0 Safari/537.36',
    tabId: 'tab_viewer',
    tabSessionId: 'ts_viewer',
    storageHydrated: true,
    busy: false,
    grabbingFans: false,
    currentStage: 0,
    pendingJump: false,
    bgKeepAlive: { supported: true, shouldMaintain: false, connected: false, tickCount: 0, lastTickAgoMs: null, reconnects: 0 },
    hiddenBoost: { install: 'extension_main_world', shimInstalled: true, boostAttrActive: false, frames: 0 },
    domSnapshot: { menuCandidates: ['更多標籤(80)'], dialogCount: 0, menuItemCount: 0, hasMain: true, alreadyBlocked: false },
    state: st,
    lastError: '失敗：@target_acc',
    lastMenuAttempts: [],
    recentFailures: [
      {
        at: '2026-12-07T05:59:50.000Z',
        version: '2.5.3',
        tabSessionId: 'ts_owner',
        phase: 'retry',
        attempt: 1,
        maxAttempts: 2,
        stageCode: 1,
        mode: 'report_block',
        reason: 'age',
        fromAuto: true,
        alreadyReported: false,
        durationMs: 6200,
        error: '點了 ⋯ 沒出現選單 @target_acc',
        hiddenAtFailure: true,
        shimInstalled: true,
        boostAttrActive: true,
        frames: 45,
        bgKeepAlive: { connected: true, tickCount: 22, lastTickAgoMs: 310, reconnects: 0 },
        attempts: ['更多標籤(80)·背景·浮層0/貼文3'],
      },
      {
        at: '2026-12-07T05:59:55.000Z',
        version: '2.5.3',
        tabSessionId: 'ts_owner',
        phase: 'final',
        attempt: 2,
        maxAttempts: 2,
        stageCode: 1,
        mode: 'report_block',
        reason: 'age',
        fromAuto: true,
        alreadyReported: false,
        durationMs: 6400,
        error: '點了 ⋯ 沒出現選單 @target_acc',
        hiddenAtFailure: true,
        shimInstalled: true,
        boostAttrActive: true,
        frames: 89,
        bgKeepAlive: { connected: true, tickCount: 38, lastTickAgoMs: 280, reconnects: 0 },
        attempts: ['更多標籤(80)·背景·浮層0/貼文0'],
      },
    ],
  });

  assert.equal(report.reportSchema, 2);
  assert.equal(report.environment.pathType, '/@<handle>/replies');
  assert.equal(report.environment.userAgent, 'Chrome/134 (Windows)');
  assert.equal(report.tab.isAutoOwnerTab, false);
  assert.equal(report.tab.isAutoOwnedByOtherTab, true);
  assert.equal(report.settings.whitelistCount, 2);
  assert.equal(report.riskState.cooldownRemainingSec, 7);
  assert.equal(report.riskState.recentHourActions, 2);
  assert.equal(report.riskState.autoLock.heldByOther, true);
  assert.equal(report.failureSummary.total, 2);
  assert.equal(report.failureSummary.retryCount, 1);
  assert.equal(report.failureSummary.finalCount, 1);
  assert.equal(report.failureSummary.hiddenCount, 2);
  assert.equal(report.failureSummary.byStage.open_menu, 2);
  assert.equal(report.lastFailure.phase, 'final');
  assert.equal(report.lastFailure.frames, 89);
  assert.equal(report.recentFailures.length, 2);
  assert.equal(report.recentLogs.length, 2);

  // Strict PII check: no handle, whitelist name, post ID, or user note may appear anywhere in JSON output
  const serialized = JSON.stringify(report);
  for (const forbidden of ['target_acc', 'viewer_self', 'friend_one', 'friend_two', '敏感備註', 'Abc999']) {
    assert.equal(serialized.includes(forbidden), false, `Debug report leaked forbidden text: ${forbidden}`);
  }
});

// ---------------------------------------------------------------------------
// v2.5.4: spin-free hidden-tab boost (rAF + rIC + TRB_TICK wakeup) & trigger plan
// ---------------------------------------------------------------------------
test('v2.5.4: installHiddenTabBoost accelerates requestIdleCallback, wakes on trb-boost-tick, and avoids MessageChannel spin-loop', async () => {
  const { win, doc, attrs, cleanup } = makeFakePage({ hidden: true });
  const nativeIdleCalls = [];
  win.requestIdleCallback = (cb) => {
    nativeIdleCalls.push(cb);
    return nativeIdleCalls.length;
  };
  win.cancelIdleCallback = () => {};

  try {
    const api = core.installHiddenTabBoost(win, doc);
    attrs.set('data-trb-boost', String(Date.now() + 5000));

    // requestIdleCallback runs while hidden + boosted and respects cancelIdleCallback
    let idleRan = 0;
    win.requestIdleCallback((deadline) => {
      assert.equal(typeof deadline.timeRemaining, 'function');
      assert.ok(deadline.timeRemaining() >= 0);
      idleRan += 1;
    });
    const cancelledIdle = win.requestIdleCallback(() => {
      idleRan += 100;
    });
    win.cancelIdleCallback(cancelledIdle);
    await waitUntil(() => idleRan >= 1, 500);
    assert.equal(idleRan, 1);
    assert.equal(attrs.get('data-trb-boost-idle'), '1');
    assert.equal(nativeIdleCalls.length, 0);

    // Chaining >3 rAFs inside one 16ms window must yield instead of spinning, and trb-boost-tick wakes it immediately
    let chainCount = 0;
    const step = () => {
      chainCount += 1;
      if (chainCount < 5) win.requestAnimationFrame(step);
    };
    win.requestAnimationFrame(step);
    await waitUntil(() => chainCount >= 3, 500);
    // Fire trb-boost-tick twice to flush remaining deferred bursts immediately without waiting for throttled timers
    if (typeof doc.listeners['trb-boost-tick'] === 'function') {
      doc.listeners['trb-boost-tick']();
      doc.listeners['trb-boost-tick']();
    }
    await waitUntil(() => chainCount === 5, 500);
    assert.equal(chainCount, 5);
    assert.ok(Number(attrs.get('data-trb-boost-frames')) >= 5);

    // Returning to visible hands requestIdleCallback back to native
    doc.hidden = false;
    win.requestIdleCallback(() => {});
    assert.equal(nativeIdleCalls.length, 1);
  } finally {
    cleanup();
  }
});

test('v2.5.4: buildMenuTriggerPlan escalates click -> synthetic -> keyboard on primary header button before backup candidates', () => {
  const highScorePlan = core.buildMenuTriggerPlan(
    [
      { score: 110, strategy: '同行最右+更多標籤(110)' },
      { score: 80, strategy: '更多標籤+選單屬性(80)' },
      { score: 80, strategy: '更多標籤+選單屬性(80)' },
    ],
    { isHidden: true }
  );
  assert.deepEqual(
    highScorePlan.map((s) => `${s.candidateIdx}:${s.triggerMode}:${Boolean(s.onlyWhenNoPortal)}`),
    ['0:click:false', '0:synthetic:true', '0:keyboard:true', '1:synthetic:false']
  );

  const lowScorePlan = core.buildMenuTriggerPlan(
    [
      { score: 80, strategy: 'A(80)' },
      { score: 80, strategy: 'B(80)' },
      { score: 50, strategy: 'C(50)' },
    ],
    { isHidden: false }
  );
  assert.deepEqual(
    lowScorePlan.map((s) => `${s.candidateIdx}:${s.triggerMode}`),
    ['0:click', '0:synthetic', '0:keyboard', '1:synthetic', '2:synthetic']
  );

  assert.deepEqual(core.buildMenuTriggerPlan([]), []);
});

// ---------------------------------------------------------------------------
// v2.5.5: visibility spoofing, IntersectionObserver wakeup, and expanded guard
// ---------------------------------------------------------------------------
test('v2.5.5: installHiddenTabBoost spoofs visible state & delivers IntersectionObserver entry only while hidden+boosted', async () => {
  const { win, doc, attrs, cleanup } = makeFakePage({ hidden: true });
  doc.visibilityState = 'hidden';
  doc.hasFocus = () => false;
  const dispatched = [];
  doc.dispatchEvent = (ev) => {
    dispatched.push(ev.type);
    if (typeof doc.listeners[ev.type] === 'function') doc.listeners[ev.type](ev);
    return true;
  };
  win.Event = class FakeEvent {
    constructor(type) {
      this.type = type;
    }
  };
  win.innerWidth = 1280;
  win.innerHeight = 800;

  const nativeObserved = [];
  win.IntersectionObserver = class FakeNativeIO {
    constructor(cb, opts) {
      this.cb = cb;
      this.root = opts?.root || null;
      this.rootMargin = opts?.rootMargin || '0px';
      this.thresholds = [0];
    }
    observe(target) {
      nativeObserved.push(target);
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };

  try {
    const api = core.installHiddenTabBoost(win, doc);
    // Boost OFF: native hidden values pass through untouched
    assert.equal(doc.hidden, true);
    assert.equal(doc.visibilityState, 'hidden');
    assert.equal(doc.hasFocus(), false);
    assert.equal(api.isNativeHidden(), true);

    // Boost ON: MAIN world sees visible + focused while native hidden remains true
    attrs.set('data-trb-boost', String(Date.now() + 5000));
    assert.equal(doc.hidden, false);
    assert.equal(doc.visibilityState, 'visible');
    assert.equal(doc.hasFocus(), true);
    assert.equal(api.isNativeHidden(), true);

    // First trb-boost-tick notifies visibilitychange once to wake paused Comet listeners
    doc.listeners['trb-boost-tick']();
    doc.listeners['trb-boost-tick']();
    assert.deepEqual(dispatched, ['visibilitychange']);

    // IntersectionObserver.observe delivers a synthetic intersecting entry while boosted
    const ioEntries = [];
    const io = new win.IntersectionObserver((entries) => {
      ioEntries.push(...entries);
    });
    const fakeEl = {
      isConnected: true,
      getBoundingClientRect: () => ({ top: 100, left: 200, bottom: 140, right: 240, width: 40, height: 40 }),
    };
    io.observe(fakeEl);
    await waitUntil(() => ioEntries.length === 1, 500);
    assert.equal(ioEntries.length, 1);
    assert.equal(ioEntries[0].isIntersecting, true);
    assert.equal(ioEntries[0].intersectionRatio, 1);
    assert.equal(attrs.get('data-trb-boost-io'), '1');

    // Boost expired: immediately restores native hidden values and stops synthetic IO callbacks
    attrs.set('data-trb-boost', String(Date.now() - 10));
    assert.equal(doc.hidden, true);
    assert.equal(doc.visibilityState, 'hidden');
    assert.equal(doc.hasFocus(), false);
    io.observe(fakeEl);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ioEntries.length, 1);

    // Real foreground transition updates native state cleanly
    doc.hidden = false;
    assert.equal(api.isNativeHidden(), false);
  } finally {
    cleanup();
  }
});

test('v2.5.5: shouldSkipSameCandidateRetry prevents re-toggling buttons that already switched to aria-expanded="true"', () => {
  assert.equal(core.shouldSkipSameCandidateRetry({ hadPortal: false, expAfter: 'true' }), true);
  assert.equal(core.shouldSkipSameCandidateRetry({ hadPortal: true, expAfter: 'false' }), true);
  assert.equal(core.shouldSkipSameCandidateRetry({ hadPortal: false, expAfter: 'false' }), false);
  assert.equal(core.shouldSkipSameCandidateRetry({ hadPortal: false, expAfter: null }), false);
});

// ---------------------------------------------------------------------------
// v2.6.0: Dedicated Runner Window architecture & Part B DOM fixes
// ---------------------------------------------------------------------------
test('v2.6.0: buildRunnerWindowUrl and parseRunnerHashToken safely encode/decode local runner tokens without leaking to server', () => {
  const url = core.buildRunnerWindowUrl('https://www.threads.com', '@Target_User.1', 'ts_win_abc123');
  assert.equal(url, 'https://www.threads.com/@target_user.1#trb_runner=ts_win_abc123');
  assert.equal(core.parseRunnerHashToken('#trb_runner=ts_win_abc123'), 'ts_win_abc123');
  assert.equal(core.parseRunnerHashToken('#foo=1&trb_runner=ts_win_abc123&bar=2'), 'ts_win_abc123');
  assert.equal(core.parseRunnerHashToken(''), '');
  assert.equal(core.parseRunnerHashToken('#trb_runner=bad!'), '');
  // Untrusted origins fall back to https://www.threads.com
  assert.equal(
    core.buildRunnerWindowUrl('https://evil.example', 'alice', 'ts_win_1'),
    'https://www.threads.com/@alice#trb_runner=ts_win_1'
  );
  assert.equal(core.buildRunnerWindowUrl('https://www.threads.net', 'alice', 'ts_win_1'), 'https://www.threads.net/@alice#trb_runner=ts_win_1');
});

test('v2.6.0: autoInDedicatedWindow defaults to true and autoSession.runnerWindow survives meta & debug report round-trip', () => {
  const popup = require('../extension/popup.js');
  const base = core.defaultState();
  assert.equal(base.autoInDedicatedWindow, true);

  const session = core.buildAutoSession({ autoBlockOnly: false, reason: 'age' }, 1000, 'ts_win_r1', { runnerWindow: true });
  assert.equal(session.runnerWindow, true);

  const st = core.migrateState({ auto: true, autoBlockOnly: false, autoInDedicatedWindow: false, autoSession: session });
  assert.equal(st.autoInDedicatedWindow, false);
  assert.equal(st.autoSession.runnerWindow, true);

  const meta = core.extractMetaState(st);
  assert.equal(meta.autoInDedicatedWindow, false);
  assert.equal(meta.autoSession.runnerWindow, true);

  const popupSummary = popup.summarizeState(meta);
  assert.equal(popupSummary.auto, true);

  const dbg = core.buildDebugReport({ state: st, tabSessionId: 'ts_win_r1', isRunnerWindow: true });
  assert.equal(dbg.tab.isRunnerWindow, true);
  assert.equal(dbg.tab.isAutoOwnerTab, true);
  assert.equal(dbg.settings.autoInDedicatedWindow, false);
  assert.equal(dbg.autoSession.runnerWindow, true);
});

test('v2.6.0: classifyAddedMenuNode treats BODY fallback as non-main and isVisibilityStyleAllowed supports allowUnlaidOutWhenHidden', () => {
  const fakeBody = {
    nodeType: 1,
    tagName: 'BODY',
    contains: () => true,
  };
  const portal = { nodeType: 1, tagName: 'DIV' };
  const buckets = { outside: [], inside: [] };
  assert.equal(core.classifyAddedMenuNode(portal, fakeBody, buckets), 'outside');
  assert.deepEqual(buckets.outside, [portal]);
  assert.equal(buckets.inside.length, 0);

  const hiddenVis = { display: 'block', visibility: 'hidden', opacity: '0', pointerEvents: 'auto' };
  const displayNone = { display: 'none', visibility: 'visible', opacity: '1', pointerEvents: 'auto' };
  const inertHidden = { display: 'block', visibility: 'hidden', opacity: '0', pointerEvents: 'none' };

  // Foreground never relaxes visibility:hidden even with allowUnlaidOutWhenHidden
  assert.equal(core.isVisibilityStyleAllowed(hiddenVis, { isDocHidden: false, allowUnlaidOutWhenHidden: true }), false);
  // Background allows freshly added unlaid-out menu nodes when authorized
  assert.equal(core.isVisibilityStyleAllowed(hiddenVis, { isDocHidden: true, allowUnlaidOutWhenHidden: true }), true);
  // Always rejects display:none and pointer-events:none
  assert.equal(core.isVisibilityStyleAllowed(displayNone, { isDocHidden: true, allowUnlaidOutWhenHidden: true }), false);
  assert.equal(core.isVisibilityStyleAllowed(inertHidden, { isDocHidden: true, allowUnlaidOutWhenHidden: true }), false);
});




