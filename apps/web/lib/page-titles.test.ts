import assert from "node:assert/strict";
import { test } from "node:test";
import { homeDescription, homeTitle, proJoinTitle, requestTitle, serviceDescription, serviceTitle } from "./page-titles.ts";
import { placeName, placesPhrase } from "./markets.ts";

test("a service page is named by what people search for and where", () => {
  assert.equal(serviceTitle("plumbing", "Plumbing", "Akron, Ohio"), "Plumbers in Akron, Ohio — FixIt");
  assert.match(serviceDescription("roofing", "Roofing", "Akron and Cuyahoga Falls, Ohio"), /^Roofers in Akron and Cuyahoga Falls, Ohio/);
});

test("a service added later still gets a sensible title", () => {
  assert.equal(serviceTitle("painting", "Painting", "Akron, Ohio"), "Painting in Akron, Ohio — FixIt");
});

test("the place follows the city, so another state reads right and nothing names Akron by accident", () => {
  assert.equal(serviceTitle("plumbing", "Plumbing", placeName("Austin, TX")), "Plumbers in Austin, Texas — FixIt");
  assert.equal(homeTitle(placeName("Dallas, TX")), "FixIt — Home Repair Pros in Dallas, Texas");
  assert.equal(requestTitle(placeName(null)), "Free Home Repair Quotes in your area — FixIt");
  assert.equal(proJoinTitle("Akron, Ohio"), "Get Home Repair Jobs in Akron, Ohio — Join FixIt as a Pro");
  assert.doesNotMatch(homeDescription(placesPhrase("Austin, TX", ["Austin, TX", "Round Rock, TX", "Akron, OH"])), /Akron|Ohio/);
});

test("Ohio's search text is exactly what it was", () => {
  const open = ["Akron, OH", "Cuyahoga Falls, OH", "Kent, OH"];
  assert.equal(placesPhrase("Akron, OH", open), "Akron and Cuyahoga Falls, Ohio");
  assert.equal(homeTitle(placeName("Akron, OH")), "FixIt — Home Repair Pros in Akron, Ohio");
  assert.equal(
    homeDescription(placesPhrase("Akron, OH", open)),
    "Compare prices from local plumbers, electricians, HVAC, roofers, cleaners and more in Akron and Cuyahoga Falls, Ohio. Free to request.",
  );
  assert.equal(serviceTitle("garage-doors", "Garage Doors", "Akron, Ohio"), "Garage Door Repair & Openers in Akron, Ohio — FixIt");
  assert.equal(
    serviceDescription("appliance-repair", "Appliance Repair", "Akron and Cuyahoga Falls, Ohio"),
    "Appliance repair in Akron and Cuyahoga Falls, Ohio: refrigerators, ovens, stoves, dishwashers, washers and dryers. Describe the problem once and compare prices. Free to request.",
  );
});

test("a chosen city in another state keeps only its own state's neighbours", () => {
  assert.equal(placesPhrase("Kent, OH", ["Akron, OH", "Kent, OH", "Austin, TX"]), "Kent and Akron, Ohio");
  assert.equal(placesPhrase("Austin, TX", ["Akron, OH", "Austin, TX"]), "Austin, Texas");
});