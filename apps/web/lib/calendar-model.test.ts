import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, calendarEvents, monthGrid, overdue, weekOf, type CalendarRepair, type CalendarVisit } from "./calendar-model.ts";

const repair = (id: string, over: Partial<CalendarRepair> = {}): CalendarRepair => ({
  id, title: id, status: "assigned", preferred_date: null, quote_request_id: `job-${id}`, ...over,
});
const visit = (id: string, job: string, at: Date, status = "scheduled"): CalendarVisit => ({
  id, quote_request_id: `job-${job}`, scheduled_for: at.toISOString(), status, provider_name: "Pro",
});

test("weeks run Sunday to Saturday and a month grid has whole weeks", () => {
  assert.deepEqual(weekOf("2026-12-01"), ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  const grid = monthGrid("2026-12-15");
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0], "2026-11-29");
  assert.equal(grid.at(-1), "2027-01-02");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addMonths("2026-12-31", 1), "2027-01-01");
});

test("a booked visit replaces the wanted date, and cancelled things are left off", () => {
  const events = calendarEvents(
    [
      repair("booked", { preferred_date: "2026-12-03" }),
      repair("wanted", { preferred_date: "2026-12-05", quote_request_id: null }),
      repair("gone", { preferred_date: "2026-12-06", status: "cancelled" }),
    ],
    [visit("v1", "booked", new Date(2026, 11, 4, 9, 30)), visit("v2", "booked", new Date(2026, 11, 2, 9, 30), "cancelled")],
  );
  assert.deepEqual(events.map((e) => [e.day, e.kind, e.repairId]), [["2026-12-04", "visit", "booked"], ["2026-12-05", "wanted", "wanted"]]);
});

test("overdue means unfinished and past its latest date", () => {
  const events = calendarEvents(
    [
      repair("late", { preferred_date: "2026-11-20", quote_request_id: null }),
      repair("done", { preferred_date: "2026-11-20", status: "completed", quote_request_id: null }),
      repair("rebooked", { preferred_date: null }),
      repair("today", { preferred_date: "2026-12-01", quote_request_id: null }),
    ],
    [visit("a", "rebooked", new Date(2026, 10, 10, 9)), visit("b", "rebooked", new Date(2026, 11, 10, 9))],
  );
  assert.deepEqual(overdue(events, "2026-12-01").map((e) => e.repairId), ["late"]);
});
