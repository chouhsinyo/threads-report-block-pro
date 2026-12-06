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

test('runReportBlockAttempts never re-submits a report when only the block step is retried', async () => {
  let reports = 0;
  let blocks = 0;
  const progress = { reported: false, attempts: 0 };
  const res = await core.runReportBlockAttempts({
    withReport: true,
    maxAttempts: 3,
    progress,
    report: async () => { reports += 1; return { alreadyBlocked: false, blockedViaShortcut: false }; },
    block: async () => {
      blocks += 1;
      if (blocks < 3) throw new Error('block not verified');
      return { status: 'done', text: '已封鎖' };
    },
  });
  assert.equal(reports, 1);
  assert.equal(blocks, 3);
  assert.equal(progress.reported, true);
  assert.equal(progress.attempts, 3);
  assert.deepEqual(res, { status: 'done', text: '已封鎖' });
});

test('runReportBlockAttempts retries the report only when it has not succeeded yet', async () => {
  let reports = 0;
  const progress = { reported: false, attempts: 0 };
  const res = await core.runReportBlockAttempts({
    withReport: true,
    maxAttempts: 2,
    progress,
    report: async () => {
      reports += 1;
      if (reports === 1) throw new Error('wizard timeout');
      return { alreadyBlocked: false, blockedViaShortcut: true };
    },
    block: async () => { throw new Error('block must not run after shortcut block'); },
  });
  assert.equal(reports, 2);
  assert.deepEqual(res, { status: 'done', blockedViaShortcut: true });
});

test('runReportBlockAttempts stops immediately on fatal errors and surfaces the last error', async () => {
  class Fatal extends Error {}
  let blocks = 0;
  const progress = { reported: false, attempts: 0 };
  await assert.rejects(
    core.runReportBlockAttempts({
      withReport: false,
      maxAttempts: 3,
      progress,
      report: async () => { throw new Error('report must not run'); },
      block: async () => { blocks += 1; throw new Fatal('rate limited'); },
      isFatal: (e) => e instanceof Fatal,
    }),
    /rate limited/
  );
  assert.equal(blocks, 1);

  let tries = 0;
  await assert.rejects(
    core.runReportBlockAttempts({
      withReport: false,
      maxAttempts: 2,
      progress: { reported: false, attempts: 0 },
      report: async () => ({}),
      block: async () => { tries += 1; throw new Error(`fail ${tries}`); },
    }),
    /fail 2/
  );
  await assert.rejects(
    core.runReportBlockAttempts({ withReport: false, maxAttempts: 1, report: async () => ({}), block: async () => ({}) }),
    /progress object is required/
  );
});

test('migrateState keeps autoOwner/writer strings and drops invalid ones', () => {
  const s = core.migrateState({ auto: true, autoOwner: 'tab-1', writer: 'popup' });
  assert.equal(s.autoOwner, 'tab-1');
  assert.equal(s.writer, 'popup');
  const bad = core.migrateState({ autoOwner: 42, writer: { x: 1 } });
  assert.equal(bad.autoOwner, '');
  assert.equal(bad.writer, '');
  assert.equal(core.defaultState().autoOwner, '');
});

test('popup writes are tagged as popup so tabs never treat them as their own echo', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'extension', 'popup.js'), 'utf8');
  const sets = src.match(/const next = \{[\s\S]*?\};/g) || [];
  assert.equal(sets.length, 2);
  for (const block of sets) assert.match(block, /writer: 'popup'/);
});

test('parseBackupJson only overrides fields present in the backup', () => {
  const cur = core.migrateState({
    queue: [{ handle: 'aaa' }, { handle: 'bbb' }],
    done: { aaa: { status: 'done', text: '已封鎖', at: 1 } },
    cooldownMinSec: 30,
    cooldownMaxSec: 60,
    whitelist: ['me'],
  });
  const r = core.parseBackupJson(JSON.stringify({ data: { whitelist: ['friend'] } }), cur);
  assert.equal(r.queue.length, 2);
  assert.equal(Object.keys(r.done).length, 1);
  assert.equal(r.cooldownMinSec, 30);
  assert.equal(r.cooldownMaxSec, 60);
  assert.deepEqual(r.whitelist, ['friend']);
  assert.equal(r.auto, false);
  assert.equal(r.autoOwner, '');
});

test('reported map survives retryFailed, merges across tabs, and drops invalid entries', () => {
  const s = core.migrateState({
    done: { aaa: { status: 'failed', text: '失敗：已檢舉，但封鎖失敗', at: 5 } },
    reported: { AAA: 5, 'bad handle!': 7, bbb: 'x' },
  });
  assert.deepEqual(s.reported, { aaa: 5 });
  const retried = core.retryFailed(s.done);
  assert.equal(retried.retried, 1);
  assert.deepEqual({ ...s, done: retried.done }.reported, { aaa: 5 });

  const merged = core.mergeState({ reported: { aaa: 5 }, updatedAt: 1 }, { reported: { aaa: 9, ccc: 3 }, updatedAt: 2 });
  assert.deepEqual(merged.reported, { aaa: 9, ccc: 3 });

  const backup = core.parseBackupJson(core.serializeBackupJson(s), core.defaultState());
  assert.deepEqual(backup.reported, { aaa: 5 });
});
