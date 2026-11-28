import assert from "node:assert/strict";
import { test } from "node:test";
import { serviceDescription, serviceTitle } from "./page-titles.ts";

test("a service page is named by what people search for and where", () => {
  assert.equal(serviceTitle("plumbing", "Plumbing"), "Plumbers in Akron, Ohio — FixIt");
  assert.match(serviceDescription("roofing", "Roofing"), /^Roofers in Akron and Cuyahoga Falls, Ohio/);
});

test("a service added later still gets a sensible title", () => {
  assert.equal(serviceTitle("painting", "Painting"), "Painting in Akron, Ohio — FixIt");
});
