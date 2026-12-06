'use strict';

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

  // When currently on 'a' and 'a' is the only remaining todo item
  assert.deepEqual(core.pickNextHandle(queue, done, wl, 'A'), {
    handle: null,
    remainingCount: 1,
    isCurrentOnly: true,
  });

  // When currently elsewhere, picks 'a'
  assert.deepEqual(core.pickNextHandle(queue, done, wl, 'other'), {
    handle: 'a',
    remainingCount: 1,
    isCurrentOnly: false,
  });

  // When multiple remain, cycles after current handle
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

test('mergeState combines multi-tab updates without losing done entries or queue items', () => {
  const tabA = core.migrateState({
    queue: [{ handle: 'a', note: '' }, { handle: 'b', note: 'from A' }],
    done: { a: { status: 'done', text: '已封鎖', at: 200 } },
    whitelist: ['me'],
    lastAction: 200,
  });
  const tabB = core.migrateState({
    queue: [{ handle: 'b', note: '' }, { handle: 'c', note: 'from B' }],
    done: {
      a: { status: 'failed', text: '失敗', at: 100 },
      c: { status: 'done', text: '已封鎖', at: 300 },
    },
    whitelist: ['friend'],
    lastAction: 300,
  });

  const merged = core.mergeState(tabA, tabB);
  assert.deepEqual(
    merged.queue.map((q) => q.handle).sort(),
    ['a', 'b', 'c']
  );
  assert.equal(merged.queue.find((q) => q.handle === 'b').note, 'from A');
  assert.equal(merged.done.a.status, 'done'); // newer timestamp wins
  assert.equal(merged.done.c.status, 'done'); // preserved from remote tab
  assert.deepEqual(merged.whitelist.sort(), ['friend', 'me']);
  assert.equal(merged.lastAction, 300);
});

test('retryFailed only clears failed entries and preserves completed/skipped ones', () => {
  const done = {
    a: { status: 'done', text: '已封鎖', at: 1 },
    b: { status: 'failed', text: '失敗：timeout', at: 2 },
    c: { status: 'skipped', text: '已略過', at: 3 },
    d: '自動失敗：舊格式失敗',
  };
  const res = core.retryFailed(done);
  assert.equal(res.retried, 2);
  assert.deepEqual(Object.keys(res.done).sort(), ['a', 'c']);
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

test('i18n reason resolution and multilingual text matching', () => {
  assert.equal(core.resolveReason('scam').id, 'scam');
  assert.equal(core.resolveReason('詐騙或詐欺').id, 'scam');
  assert.equal(core.resolveReason('Scam or fraud').id, 'scam');
  assert.equal(core.resolveReason('unknown').id, 'age');

  assert.equal(core.matchTextAgainst('Report', core.UI_TEXT.report), true);
  assert.equal(core.matchTextAgainst('举报', core.UI_TEXT.report), true);
  assert.equal(core.matchTextAgainst('檢舉', core.UI_TEXT.report), true);
  assert.equal(core.matchTextAgainst('Unblock', core.UI_TEXT.unblock), true);
  assert.equal(core.UI_TEXT.followersPattern.test('1,234 followers'), true);
  assert.equal(core.UI_TEXT.followersPattern.test('88 位粉絲'), true);
  assert.equal(core.UI_TEXT.followersPattern.test('12 位粉丝'), true);
});
