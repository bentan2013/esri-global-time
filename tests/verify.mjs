import assert from 'node:assert/strict';
import { LOCATIONS, REFERENCE_LOCATION } from '../public/locations.js';
import {
  computeLocationSnapshot,
  findNextTransition,
  resolveLocalDateTime,
} from '../public/timezone.js';

function byId(id) {
  const loc = LOCATIONS.find((l) => l.id === id);
  assert.ok(loc, `Missing location: ${id}`);
  return loc;
}

console.log('=== 1. 验证地点配置数组顺序与数量 ===');
const expectedOrder = [
  'beijing',
  'redlands',
  'melbourne',
  'new-delhi',
  'zurich',
  'stuttgart',
  'vienna',
  'paris',
  'barcelona',
  'edinburgh',
  'cardiff',
  'ottawa',
  'arlington-dc',
  'portland-or',
];
assert.deepEqual(
  LOCATIONS.map((l) => l.id),
  expectedOrder,
  'Location ordering mismatch'
);
assert.equal(REFERENCE_LOCATION.id, 'beijing');
console.log(`PASS: ${LOCATIONS.length} 个地点配置顺序完全一致`);

console.log('\n=== 2. 验证冬季换算：北京 2026-12-29 09:00 ===');
const winterRes = resolveLocalDateTime('Asia/Shanghai', 2026, 12, 29, 9, 0, 0);
assert.equal(winterRes.status, 'unique');
const winterUtc = winterRes.matches[0].utcMs;

const winterRedlands = computeLocationSnapshot(byId('redlands'), winterUtc);
const winterZurich = computeLocationSnapshot(byId('zurich'), winterUtc);
const winterNewDelhi = computeLocationSnapshot(byId('new-delhi'), winterUtc);
const winterMelbourne = computeLocationSnapshot(byId('melbourne'), winterUtc);

assert.equal(winterRedlands.local.dateStr, '2026-12-28');
assert.equal(winterRedlands.local.hmStr, '17:00');
assert.equal(winterRedlands.dayDiff.label, '前一天');
assert.equal(winterRedlands.dst.label, '冬令时');
assert.equal(winterRedlands.work.label, '工作时间'); // Mon 17:00

assert.equal(winterZurich.local.dateStr, '2026-12-29');
assert.equal(winterZurich.local.hmStr, '02:00');
assert.equal(winterZurich.dst.label, '冬令时');

assert.equal(winterNewDelhi.local.dateStr, '2026-12-29');
assert.equal(winterNewDelhi.local.hmStr, '06:30');
assert.equal(winterNewDelhi.dst.label, '全年不变');
assert.equal(winterNewDelhi.nextTransition, null);

assert.equal(winterMelbourne.local.dateStr, '2026-12-29');
assert.equal(winterMelbourne.local.hmStr, '12:00');
assert.equal(winterMelbourne.dst.label, '夏令时');
assert.equal(winterMelbourne.work.label, '工作时间');

console.log(
  `PASS: 北京 2026-12-29 09:00 = 雷德兰兹 ${winterRedlands.local.dateStr} ${winterRedlands.local.hmStr} (${winterRedlands.dayDiff.label}) = 苏黎世 ${winterZurich.local.dateStr} ${winterZurich.local.hmStr} = 新德里 ${winterNewDelhi.local.hmStr} = 墨尔本 ${winterMelbourne.local.hmStr}`
);

console.log('\n=== 3. 验证夏季换算：北京 2027-07-01 09:00 ===');
const summerRes = resolveLocalDateTime('Asia/Shanghai', 2027, 7, 1, 9, 0, 0);
assert.equal(summerRes.status, 'unique');
const summerUtc = summerRes.matches[0].utcMs;

const summerRedlands = computeLocationSnapshot(byId('redlands'), summerUtc);
const summerZurich = computeLocationSnapshot(byId('zurich'), summerUtc);
const summerNewDelhi = computeLocationSnapshot(byId('new-delhi'), summerUtc);
const summerMelbourne = computeLocationSnapshot(byId('melbourne'), summerUtc);

assert.equal(summerRedlands.local.dateStr, '2027-06-30');
assert.equal(summerRedlands.local.hmStr, '18:00');
assert.equal(summerRedlands.dayDiff.label, '前一天');
assert.equal(summerRedlands.dst.label, '夏令时');

assert.equal(summerZurich.local.dateStr, '2027-07-01');
assert.equal(summerZurich.local.hmStr, '03:00');
assert.equal(summerZurich.dst.label, '夏令时');

assert.equal(summerNewDelhi.local.dateStr, '2027-07-01');
assert.equal(summerNewDelhi.local.hmStr, '06:30');
assert.equal(summerNewDelhi.dst.label, '全年不变');

assert.equal(summerMelbourne.local.dateStr, '2027-07-01');
assert.equal(summerMelbourne.local.hmStr, '11:00');
assert.equal(summerMelbourne.dst.label, '冬令时');

console.log(
  `PASS: 北京 2027-07-01 09:00 = 雷德兰兹 ${summerRedlands.local.dateStr} ${summerRedlands.local.hmStr} (${summerRedlands.dayDiff.label}) = 苏黎世 ${summerZurich.local.dateStr} ${summerZurich.local.hmStr} = 新德里 ${summerNewDelhi.local.hmStr} = 墨尔本 ${summerMelbourne.local.hmStr}`
);

console.log('\n=== 4. 验证下次夏令时切换推算（基准日期 2026-12-28） ===');
const baseNowMs = Date.UTC(2026, 11, 28, 8, 0, 0);

const nextRedlands = findNextTransition('America/Los_Angeles', baseNowMs);
assert.ok(nextRedlands);
assert.equal(nextRedlands.localDate, '2027-03-14');
assert.equal(nextRedlands.localTime, '02:00');
assert.equal(nextRedlands.directionZh, '拨快');
assert.equal(nextRedlands.shiftHoursStr, '1');
assert.equal(nextRedlands.newDiffLabel, '慢 15 小时');

const nextZurich = findNextTransition('Europe/Zurich', baseNowMs);
assert.ok(nextZurich);
assert.equal(nextZurich.localDate, '2027-03-28');
assert.equal(nextZurich.localTime, '02:00');
assert.equal(nextZurich.directionZh, '拨快');
assert.equal(nextZurich.shiftHoursStr, '1');
assert.equal(nextZurich.newDiffLabel, '慢 6 小时');

const nextMelbourne = findNextTransition('Australia/Melbourne', baseNowMs);
assert.ok(nextMelbourne);
assert.equal(nextMelbourne.localDate, '2027-04-04');
assert.equal(nextMelbourne.localTime, '03:00');
assert.equal(nextMelbourne.directionZh, '拨慢');
assert.equal(nextMelbourne.shiftHoursStr, '1');
assert.equal(nextMelbourne.newDiffLabel, '快 2 小时');

const nextBeijing = findNextTransition('Asia/Shanghai', baseNowMs);
const nextNewDelhi = findNextTransition('Asia/Kolkata', baseNowMs);
assert.equal(nextBeijing, null);
assert.equal(nextNewDelhi, null);

console.log(
  `PASS: 雷德兰兹 ${nextRedlands.localDateTime} ${nextRedlands.directionZh} (${nextRedlands.newDiffLabel})；苏黎世 ${nextZurich.localDateTime} ${nextZurich.directionZh} (${nextZurich.newDiffLabel})；墨尔本 ${nextMelbourne.localDateTime} ${nextMelbourne.directionZh} (${nextMelbourne.newDiffLabel})`
);

console.log('\n=== 5. 验证夏令时不存在时间与重复时间处理 ===');
// Spring forward nonexistent: Redlands 2027-03-14 02:30
const gapRedlands = resolveLocalDateTime('America/Los_Angeles', 2027, 3, 14, 2, 30, 0);
assert.equal(gapRedlands.status, 'nonexistent');
assert.equal(gapRedlands.transition.localDateTime, '2027-03-14 02:00');
assert.equal(gapRedlands.transition.afterLocalTime, '03:00');
assert.equal(gapRedlands.suggestions.length, 2);

// Spring forward nonexistent: Zurich 2027-03-28 02:15
const gapZurich = resolveLocalDateTime('Europe/Zurich', 2027, 3, 28, 2, 15, 0);
assert.equal(gapZurich.status, 'nonexistent');
assert.equal(gapZurich.transition.localDateTime, '2027-03-28 02:00');

// Fall back ambiguous: Melbourne 2027-04-04 02:30
const foldMelbourne = resolveLocalDateTime('Australia/Melbourne', 2027, 4, 4, 2, 30, 0);
assert.equal(foldMelbourne.status, 'ambiguous');
assert.equal(foldMelbourne.matches.length, 2);
assert.equal(foldMelbourne.matches[0].dst.label, '夏令时');
assert.equal(foldMelbourne.matches[0].utcOffsetLabel, 'UTC+11');
assert.equal(foldMelbourne.matches[1].dst.label, '冬令时');
assert.equal(foldMelbourne.matches[1].utcOffsetLabel, 'UTC+10');

// Fall back ambiguous: Redlands 2027-11-07 01:30
const foldRedlands = resolveLocalDateTime('America/Los_Angeles', 2027, 11, 7, 1, 30, 0);
assert.equal(foldRedlands.status, 'ambiguous');
assert.equal(foldRedlands.matches.length, 2);
assert.equal(foldRedlands.matches[0].dst.label, '夏令时');
assert.equal(foldRedlands.matches[1].dst.label, '冬令时');

console.log('PASS: 夏令时跳过（不存在时间）与回拨（重复出现两次）检测均完全通过！');
console.log('\nALL SELF-TESTS PASSED.');
