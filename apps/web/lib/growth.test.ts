import assert from "node:assert/strict";
import test from "node:test";
import { summarizeGrowth, type GrowthQuote } from "./growth.ts";

const now = new Date(2026, 11, 12, 12, 0); // 12 Dec 2026

function quote(status: string, cents: number, created: Date, responded: Date | null = null): GrowthQuote {
  return {
    status,
    amount_cents: cents,
    created_at: created.toISOString(),
    responded_at: responded ? responded.toISOString() : null,
  };
}

test("books accepted prices into the month the customer accepted them", () => {
  const g = summarizeGrowth(
    [
      quote("accepted", 10000, new Date(2026, 10, 2), new Date(2026, 10, 3)),
      quote("accepted", 30000, new Date(2026, 11, 1), new Date(2026, 11, 2)),
      quote("accepted", 20000, new Date(2026, 11, 3), new Date(2026, 11, 4)),
    ],
    now,
  );
  assert.equal(g.lastMonth.cents, 10000);
  assert.equal(g.thisMonth.cents, 50000);
  assert.equal(g.thisMonth.count, 2);
  assert.equal(g.centsChange, 400);
  assert.equal(g.countChange, 100);
  assert.equal(g.months.length, 6);
  assert.equal(g.months[5].label, "Dec");
  assert.equal(g.months[0].label, "Jul");
});

test("a quote the customer moved away from no longer counts as booked", () => {
  const g = summarizeGrowth([quote("declined", 10000, new Date(2026, 11, 1), new Date(2026, 11, 5))], now);
  assert.equal(g.thisMonth.cents, 0);
});

test("no percentage when last month was zero", () => {
  const g = summarizeGrowth([quote("accepted", 10000, new Date(2026, 11, 1), new Date(2026, 11, 2))], now);
  assert.equal(g.centsChange, null);
  assert.equal(g.countChange, null);
});

test("win rate counts the last 90 days, skips withdrawn, keeps waiting ones", () => {
  const g = summarizeGrowth(
    [
      quote("accepted", 1, new Date(2026, 11, 1), new Date(2026, 11, 2)),
      quote("declined", 1, new Date(2026, 10, 1)),
      quote("sent", 1, new Date(2026, 11, 10)),
      quote("standby", 1, new Date(2026, 11, 10)),
      quote("withdrawn", 1, new Date(2026, 11, 10)),
      quote("declined", 1, new Date(2026, 5, 1)), // too old
    ],
    now,
  );
  assert.deepEqual(g.win, { chosen: 1, total: 4, percent: 25 });
});

test("no win rate before any quote has been sent", () => {
  const g = summarizeGrowth([], now);
  assert.equal(g.win.percent, null);
  assert.equal(g.enoughHistory, false);
});

test("needs a month behind the current one before growth is shown", () => {
  const thisMonthOnly = summarizeGrowth([quote("sent", 1, new Date(2026, 11, 2))], now);
  assert.equal(thisMonthOnly.enoughHistory, false);
  const older = summarizeGrowth([quote("sent", 1, new Date(2026, 10, 20))], now);
  assert.equal(older.enoughHistory, true);
});

test("the chart handles a year boundary", () => {
  const g = summarizeGrowth([quote("accepted", 500, new Date(2026, 0, 2), new Date(2026, 0, 3))], new Date(2026, 1, 10));
  assert.equal(g.months[5].label, "Feb");
  assert.equal(g.months[4].label, "Jan");
  assert.equal(g.months[4].cents, 500);
  assert.equal(g.months[0].label, "Sep");
});
