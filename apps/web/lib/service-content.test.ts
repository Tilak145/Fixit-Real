import assert from "node:assert/strict";
import { test } from "node:test";
import { SERVICE_CONTENT } from "./service-content.ts";
import { serviceDescription, serviceTitle } from "./page-titles.ts";

test("the pages Google already shows us for use the words people searched", () => {
  assert.match(serviceTitle("garage-doors", "Garage Doors"), /Garage Door Repair & Openers in Akron/);
  assert.match(serviceDescription("appliance-repair", "Appliance Repair"), /refrigerators, ovens/);
});

const SERVICES = ["plumbing", "electrical", "hvac", "garage-doors", "roofing", "appliance-repair", "handyman", "cleaning", "pest-control", "landscaping", "snow-removal"];

test("every service has its own page text, title and description", () => {
  const titles = new Set<string>();
  for (const slug of SERVICES) {
    const page = SERVICE_CONTENT[slug];
    assert.ok(page, `${slug} has page text`);
    assert.match(page.title, /Akron, Ohio.*FixIt$/, `${slug} title names the place and the site`);
    assert.ok(page.title.length <= 72, `${slug} title is short enough to read in Google (${page.title.length})`);
    assert.match(page.description, /Akron and Cuyahoga Falls, Ohio/, `${slug} description names both cities`);
    assert.ok(page.description.length >= 90 && page.description.length <= 190, `${slug} description length (${page.description.length})`);
    assert.ok(page.jobs.length >= 5 && page.tips.length >= 3, `${slug} has jobs and questions`);
    titles.add(page.title);
  }
  assert.equal(titles.size, SERVICES.length, "no two pages share a title");
});

test("no page promises a price or a time", () => {
  assert.doesNotMatch(JSON.stringify(SERVICE_CONTENT), /\$\d|same[- ]day|24\/7|guarantee/i);
});