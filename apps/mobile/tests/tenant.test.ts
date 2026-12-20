import assert from "node:assert/strict";
import test from "node:test";
import { cleanCode, showCode } from "../lib/tenant-code.ts";
import { reportFileProblem, reportState, reportStep } from "../lib/tenant-report.ts";

test("a code is accepted however it is typed", () => {
  assert.equal(cleanCode(" k7mp-4qxd "), "K7MP4QXD");
  assert.equal(showCode("K7MP4QXD"), "K7MP-4QXD");
});

test("anything that cannot be a code is not sent", () => {
  for (const bad of ["", "1234", "K7MP4QX", "K7MP4QXDD", "K7MP4QX0", "K7MP4QXI"]) assert.equal(cleanCode(bad), "");
});

test("a report is described by where its repair has got to", () => {
  assert.equal(reportState({ status: "waiting", repair_status: null }), "Waiting for approval");
  assert.equal(reportState({ status: "approved", repair_status: "awaiting_approval" }), "Approved, finding a pro");
  assert.equal(reportState({ status: "approved", repair_status: "scheduled" }), "Visit booked");
  assert.equal(reportState({ status: "approved", repair_status: "completed" }), "Completed");
  assert.equal(reportState({ status: "declined", repair_status: null }), "Declined");
  assert.equal(reportState({ status: "withdrawn", repair_status: null }), "Withdrawn");
});

test("the progress steps follow the repair, and stop for a report that ended", () => {
  assert.equal(reportStep({ status: "waiting", repair_status: null }), 1);
  assert.equal(reportStep({ status: "approved", repair_status: "awaiting_quotes" }), 2);
  assert.equal(reportStep({ status: "approved", repair_status: "in_progress" }), 3);
  assert.equal(reportStep({ status: "approved", repair_status: "completed" }), 4);
  assert.equal(reportStep({ status: "approved", repair_status: "cancelled" }), null);
  assert.equal(reportStep({ status: "declined", repair_status: null }), null);
});

test("only photos and videos up to 25 MB can be attached to a report", () => {
  assert.equal(reportFileProblem({ type: "image/jpeg", size: 100, name: "a.jpg" }), null);
  assert.match(reportFileProblem({ type: "application/pdf", size: 100, name: "a.pdf" })!, /photo or a video/);
  assert.match(reportFileProblem({ type: null, size: 100, name: "mystery" })!, /photo or a video/);
  assert.match(reportFileProblem({ type: "video/mp4", size: 30 * 1024 * 1024, name: "a.mp4" })!, /25 MB/);
  // A phone sometimes does not say how big a file is; that is allowed.
  assert.equal(reportFileProblem({ type: "image/png", size: null, name: "b.png" }), null);
});
