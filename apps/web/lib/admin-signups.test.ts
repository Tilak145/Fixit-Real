import assert from "node:assert/strict";
import { test } from "node:test";
import { dialable, isNew, matchesFilter, newestFirst, type Signup } from "./admin-signups.ts";

const row = (key: string, kind: Signup["kind"], joined: string): Signup => ({
  key, kind, name: key, contact: null, phone: null, email: null, status: null, joined,
});

test("the newest sign-up is listed first and a bad date goes last", () => {
  const sorted = newestFirst([
    row("old", "customer", "2026-12-01T10:00:00Z"),
    row("bad", "pro", "not a date"),
    row("new", "pro", "2026-12-24T10:00:00Z"),
  ]);
  assert.deepEqual(sorted.map((item) => item.key), ["new", "old", "bad"]);
});

test("a sign-up is new for 24 hours", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  assert.equal(isNew(row("a", "customer", "2026-12-24T01:00:00Z"), now), true);
  assert.equal(isNew(row("b", "customer", "2026-12-22T12:00:00Z"), now), false);
  assert.equal(isNew(row("c", "customer", "garbage"), now), false);
});

test("the filter buttons group landlords and property companies together", () => {
  const landlord = row("l", "landlord", "2026-12-24T00:00:00Z");
  const company = row("m", "company", "2026-12-24T00:00:00Z");
  const customer = row("c", "customer", "2026-12-24T00:00:00Z");
  assert.equal(matchesFilter(landlord, "property"), true);
  assert.equal(matchesFilter(company, "property"), true);
  assert.equal(matchesFilter(customer, "property"), false);
  assert.equal(matchesFilter(customer, "customer"), true);
  assert.equal(matchesFilter(customer, "pro"), false);
  assert.equal(matchesFilter(customer, "all"), true);
});

test("a phone number becomes a tap-to-call link", () => {
  assert.equal(dialable("(330) 555-0142"), "3305550142");
  assert.equal(dialable("+1 330 555 0142"), "+13305550142");
});
