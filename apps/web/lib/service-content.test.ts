import assert from "node:assert/strict";
import { test } from "node:test";
import { SERVICE_CONTENT } from "./service-content.ts";
import { serviceDescription, serviceTitle } from "./page-titles.ts";

test("the pages Google already shows us for use the words people searched", () => {
  assert.match(serviceTitle("garage-doors", "Garage Doors", "Akron, Ohio"), /Garage Door Repair & Openers in Akron/);
  assert.match(serviceDescription("appliance-repair", "Appliance Repair", "Akron, Ohio"), /refrigerators, ovens/);
});

test("no page promises a price or a time", () => {
  assert.doesNotMatch(JSON.stringify(SERVICE_CONTENT), /\$\d|same[- ]day|24\/7|guarantee/i);
});