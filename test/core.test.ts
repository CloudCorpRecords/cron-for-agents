import { test } from "node:test";
import assert from "node:assert/strict";
import { MACROS, explainCron, nextRuns, parseCron } from "../src/core.js";

test("parses steps, ranges and weekday ranges", () => {
  const parsed = parseCron("*/15 9-17 * * 1-5");
  assert.deepEqual(parsed.minute, [0, 15, 30, 45]);
  assert.deepEqual(parsed.hour, [9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(parsed.dayOfMonth, Array.from({ length: 31 }, (_, i) => i + 1));
  assert.deepEqual(parsed.month, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(parsed.dayOfWeek, [1, 2, 3, 4, 5]);
});

test("parses lists and stepped ranges", () => {
  const parsed = parseCron("0,30 9-17/2 * * *");
  assert.deepEqual(parsed.minute, [0, 30]);
  assert.deepEqual(parsed.hour, [9, 11, 13, 15, 17]);
});

test("parses month and weekday names case-insensitively", () => {
  const parsed = parseCron("0 0 1 jan *");
  assert.deepEqual(parsed.minute, [0]);
  assert.deepEqual(parsed.hour, [0]);
  assert.deepEqual(parsed.dayOfMonth, [1]);
  assert.deepEqual(parsed.month, [1]);
  const named = parseCron("0 9 * * Mon-Fri");
  assert.deepEqual(named.dayOfWeek, [1, 2, 3, 4, 5]);
  const jan = parseCron("0 0 * JAN *");
  assert.deepEqual(jan.month, [1]);
});

test("day-of-week 7 normalizes to Sunday 0", () => {
  assert.deepEqual(parseCron("0 0 * * 7").dayOfWeek, [0]);
  assert.deepEqual(parseCron("0 0 * * sun").dayOfWeek, [0]);
  assert.deepEqual(parseCron("0 0 * * 0,7").dayOfWeek, [0]);
});

test("invalid field value throws naming the field and value", () => {
  assert.throws(() => parseCron("61 * * * *"), /minute/);
  assert.throws(() => parseCron("61 * * * *"), /61/);
  assert.throws(() => parseCron("0 25 * * *"), /hour/);
  assert.throws(() => parseCron("0 0 32 * *"), /dayOfMonth/);
  assert.throws(() => parseCron("0 0 * 13 *"), /month/);
  assert.throws(() => parseCron("0 0 * * 8"), /dayOfWeek/);
});

test("nextRuns for daily 09:00 from 10:00 gives next day 09:00 first", () => {
  const from = new Date(2026, 11, 7, 10, 0, 0);
  const runs = nextRuns("0 9 * * *", from, 3);
  assert.deepEqual(runs[0], new Date(2026, 11, 8, 9, 0, 0));
  assert.deepEqual(runs[1], new Date(2026, 11, 9, 9, 0, 0));
  assert.deepEqual(runs[2], new Date(2026, 11, 10, 9, 0, 0));
});

test("nextRuns is strictly after from", () => {
  const from = new Date(2026, 11, 7, 9, 0, 0);
  const runs = nextRuns("0 9 * * *", from, 1);
  assert.deepEqual(runs[0], new Date(2026, 11, 8, 9, 0, 0));
});

test("nextRuns uses OR semantics when both dom and dow are restricted", () => {
  // 2026-12-14 is a Monday (not the 15th), 2026-12-15 is the 15th (a Tuesday, not a Monday),
  // 2026-12-21 is a Monday. All three must fire for "0 0 15 * 1".
  const from = new Date(2026, 11, 8, 0, 0, 0);
  const runs = nextRuns("0 0 15 * 1", from, 3);
  assert.deepEqual(runs[0], new Date(2026, 11, 14, 0, 0, 0));
  assert.deepEqual(runs[1], new Date(2026, 11, 15, 0, 0, 0));
  assert.deepEqual(runs[2], new Date(2026, 11, 21, 0, 0, 0));
});

test("nextRuns with only dom restricted requires the dom match", () => {
  const from = new Date(2026, 11, 8, 0, 0, 0);
  const runs = nextRuns("0 0 15 * *", from, 2);
  assert.deepEqual(runs[0], new Date(2026, 11, 15, 0, 0, 0));
  assert.deepEqual(runs[1], new Date(2027, 0, 15, 0, 0, 0));
});

test("macro expansion matches the expanded expression", () => {
  assert.equal(MACROS["@daily"], "0 0 * * *");
  assert.equal(MACROS["@hourly"], "0 * * * *");
  assert.equal(MACROS["@weekly"], "0 0 * * 0");
  assert.equal(MACROS["@monthly"], "0 0 1 * *");
  assert.equal(MACROS["@yearly"], "0 0 1 1 *");
  assert.equal(MACROS["@annually"], "0 0 1 1 *");
  assert.equal(MACROS["@midnight"], "0 0 * * *");
  assert.deepEqual(parseCron("@monthly"), parseCron("0 0 1 * *"));
});

test("@daily nextRuns equals 0 0 * * *", () => {
  const from = new Date(2026, 11, 7, 10, 0, 0);
  assert.deepEqual(nextRuns("@daily", from, 3), nextRuns("0 0 * * *", from, 3));
});

test("explainCron mentions minute, hour and the weekday span", () => {
  const text = explainCron("30 9 * * 1-5");
  assert.match(text, /30/);
  assert.match(text, /9/);
  assert.match(text, /weekday/i);
  assert.match(text, /Mon-Fri/);
});

test("explainCron describes common shapes plainly", () => {
  assert.match(explainCron("@daily"), /minute 0/);
  assert.match(explainCron("0 0 1 jan *"), /January/);
  assert.match(explainCron("0 9 * * 0,6"), /weekends/);
  assert.match(explainCron("*/15 9-17 * * 1-5"), /9 through 17/);
});
