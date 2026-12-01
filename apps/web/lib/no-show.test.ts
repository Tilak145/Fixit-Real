import assert from "node:assert/strict";
import { test } from "node:test";
import { canReportNoShow, noShowForCustomer } from "./no-show.ts";

const NOW = new Date("2026-11-29T15:00:00Z");

test("a missed visit can be reported from an hour after it, for 14 days", () => {
  const at = (scheduled_for: string, status = "scheduled") => canReportNoShow({ scheduled_for, status }, NOW);
  assert.equal(at("2026-11-29T14:30:00Z"), false);
  assert.equal(at("2026-11-29T14:00:00Z"), true);
  assert.equal(at("2026-11-29T10:00:00Z", "completed"), true);
  assert.equal(at("2026-11-29T10:00:00Z", "cancelled"), false);
  assert.equal(at("2026-11-01T10:00:00Z"), false);
  assert.equal(at("2026-12-01T10:00:00Z"), false);
});

test("the customer is told where their report stands", () => {
  assert.match(noShowForCustomer("open"), /checking/);
  assert.match(noShowForCustomer("confirmed"), /confirmed/);
  assert.match(noShowForCustomer("dismissed"), /did not record/);
});
