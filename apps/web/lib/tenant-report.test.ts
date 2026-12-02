import assert from "node:assert/strict";
import { test } from "node:test";
import { reportFileProblem, reportState } from "./tenant-report.ts";

test("a report is described by where its repair has got to", () => {
  assert.equal(reportState({ status: "waiting", repair_status: null }), "Waiting for approval");
  assert.equal(reportState({ status: "approved", repair_status: "awaiting_approval" }), "Approved, finding a pro");
  assert.equal(reportState({ status: "approved", repair_status: "completed" }), "Completed");
  assert.equal(reportState({ status: "declined", repair_status: null }), "Declined");
});

test("only photos and videos up to 25 MB can be attached to a report", () => {
  assert.equal(reportFileProblem({ type: "image/jpeg", size: 100, name: "a.jpg" }), null);
  assert.match(reportFileProblem({ type: "application/pdf", size: 100, name: "a.pdf" })!, /photo or a video/);
  assert.match(reportFileProblem({ type: "video/mp4", size: 30 * 1024 * 1024, name: "a.mp4" })!, /25 MB/);
});
