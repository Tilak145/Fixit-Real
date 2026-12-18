import assert from "node:assert/strict";
import test from "node:test";
import { inviteMessage, inviteProgress, monthsLine, normalizeInviteCode, type InviteSummary } from "../lib/invites.ts";

const base: InviteSummary = {
  code: "FIX-ABC123",
  counted: 0,
  joined: 0,
  per_month: 5,
  months_earned: 0,
  months_applied: 0,
  months_cap: 3,
};

test("progress counts toward the next free month", () => {
  const p = inviteProgress({ ...base, counted: 3, joined: 4 });
  assert.equal(p.toward, 3);
  assert.equal(p.percent, 60);
  assert.equal(p.waiting, 1);
  assert.match(p.headline, /3 of 5 invited pros have finished a job/);
});

test("progress restarts after each free month", () => {
  assert.equal(inviteProgress({ ...base, counted: 7, joined: 7, months_earned: 1 }).toward, 2);
  assert.equal(inviteProgress({ ...base, counted: 10, joined: 10, months_earned: 2 }).toward, 0);
});

test("at the cap the screen says so instead of promising more", () => {
  const p = inviteProgress({ ...base, counted: 15, joined: 20, months_earned: 3, months_applied: 3 });
  assert.equal(p.atCap, true);
  assert.match(p.headline, /most free months/);
});

test("months line is honest about what is applied and what FixIt still credits", () => {
  assert.equal(monthsLine(base), null);
  assert.match(monthsLine({ ...base, months_earned: 1, months_applied: 1 })!, /added to your free period/);
  assert.match(monthsLine({ ...base, months_earned: 2, months_applied: 1 })!, /credit the other 1 to your plan/);
});

test("the shareable message carries the code", () => {
  assert.match(inviteMessage("FIX-ABC123", "https://fixitls.com"), /FIX-ABC123/);
});

test("typed codes are cleaned the way the database reads them", () => {
  assert.equal(normalizeInviteCode("  fix-abc123 "), "FIX-ABC123");
  assert.equal(normalizeInviteCode("akron launch"), "AKRON-LAUNCH");
});
