import assert from "node:assert/strict";
import test from "node:test";
import { monthGrid, suggestVisitSlot, toDateTimeLocalValue } from "./visit-slots.ts";

const weekdays9to5 = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startMinute: 540, endMinute: 1020 }));

// Monday 2026-12-14, 07:00 local.
const mondayEarly = new Date(2026, 11, 14, 7, 0);

test("suggests the first slot inside working hours, an hour of notice ahead", () => {
  const slot = suggestVisitSlot(weekdays9to5, [], mondayEarly)!;
  assert.equal(toDateTimeLocalValue(slot), "2026-12-14T09:00");
  const noon = suggestVisitSlot(weekdays9to5, [], new Date(2026, 11, 14, 11, 10))!;
  assert.equal(toDateTimeLocalValue(noon), "2026-12-14T12:30");
});

test("skips a time the pro already has a visit", () => {
  const visits = [{ scheduled_for: new Date(2026, 11, 14, 9, 0).toISOString(), status: "scheduled" }];
  assert.equal(toDateTimeLocalValue(suggestVisitSlot(weekdays9to5, visits, mondayEarly)!), "2026-12-14T10:00");
});

test("a cancelled visit frees its time", () => {
  const visits = [{ scheduled_for: new Date(2026, 11, 14, 9, 0).toISOString(), status: "cancelled" }];
  assert.equal(toDateTimeLocalValue(suggestVisitSlot(weekdays9to5, visits, mondayEarly)!), "2026-12-14T09:00");
});

test("moves to the next working day when today is full or closed", () => {
  const saturday = new Date(2026, 11, 12, 10, 0);
  assert.equal(toDateTimeLocalValue(suggestVisitSlot(weekdays9to5, [], saturday)!), "2026-12-14T09:00");
  const lateFriday = new Date(2026, 11, 11, 16, 30);
  assert.equal(toDateTimeLocalValue(suggestVisitSlot(weekdays9to5, [], lateFriday)!), "2026-12-14T09:00");
});

test("never suggests a slot that runs past closing time", () => {
  const fourFifteen = new Date(2026, 11, 14, 15, 10);
  // 16:30 would end at 17:30, after closing, so tomorrow morning.
  assert.equal(toDateTimeLocalValue(suggestVisitSlot(weekdays9to5, [], fourFifteen)!), "2026-12-15T09:00");
});

test("a pro with no saved hours is treated as working the default week", () => {
  assert.equal(toDateTimeLocalValue(suggestVisitSlot([], [], mondayEarly)!), "2026-12-14T09:00");
});

test("returns null when no day is open", () => {
  const closedAllWeek = [{ weekday: 1, startMinute: 600, endMinute: 600 }];
  assert.equal(suggestVisitSlot(closedAllWeek, [], mondayEarly), null);
});

test("month grid places visits on their day, earliest first, and drops cancelled ones", () => {
  const visits = [
    { id: "b", scheduled_for: new Date(2026, 11, 14, 13, 0).toISOString(), status: "scheduled" },
    { id: "a", scheduled_for: new Date(2026, 11, 14, 9, 0).toISOString(), status: "scheduled" },
    { id: "x", scheduled_for: new Date(2026, 11, 15, 9, 0).toISOString(), status: "cancelled" },
  ];
  const weeks = monthGrid(2026, 11, visits);
  const days = weeks.flat();
  assert.equal(weeks[0][0].date.getDay(), 0);
  assert.deepEqual(days.find((d) => d.key === "2026-12-14")!.items.map((v) => v.id), ["a", "b"]);
  assert.equal(days.find((d) => d.key === "2026-12-15")!.items.length, 0);
  assert.ok(weeks.length >= 5 && weeks.length <= 6);
});
