import assert from "node:assert/strict";
import { test } from "node:test";
import { citiesProCanPick, cleanZip, effectiveStatus, parseZips, stateOfLabel, type MarketCity, type MarketState } from "./markets.ts";

const states: MarketState[] = [
  { code: "OH", name: "Ohio", status: "active" },
  { code: "PA", name: "Pennsylvania", status: "coming_soon" },
  { code: "TX", name: "Texas", status: "inactive" },
];
const city = (label: string, status: MarketCity["status"]): MarketCity => ({ label, state: stateOfLabel(label) ?? "", status });

test("a city is only as open as its state allows", () => {
  assert.equal(effectiveStatus(city("Akron, OH", "active"), states), "active");
  assert.equal(effectiveStatus(city("Kent, OH", "coming_soon"), states), "coming_soon");
  assert.equal(effectiveStatus(city("Hudson, OH", "inactive"), states), "inactive");
  assert.equal(effectiveStatus(city("Erie, PA", "active"), states), "coming_soon");
  assert.equal(effectiveStatus(city("Austin, TX", "active"), states), "inactive");
  assert.equal(effectiveStatus(city("Nowhere, ZZ", "active"), states), "inactive");
});

test("a pro can pick cities only inside an active state", () => {
  const all = [city("Akron, OH", "active"), city("Kent, OH", "coming_soon"), city("Hudson, OH", "inactive"), city("Erie, PA", "active"), city("Austin, TX", "active")];
  assert.deepEqual(citiesProCanPick(all, states).map((c) => c.label), ["Akron, OH", "Kent, OH"]);
});

test("ZIP codes are read from typed lists", () => {
  assert.equal(cleanZip(" 44308 "), "44308");
  assert.equal(cleanZip("44308-1234"), "44308");
  assert.equal(cleanZip("4430"), null);
  assert.deepEqual(parseZips("44308, 44310 44308\n44311;abc"), { zips: ["44308", "44310", "44311"], bad: ["abc"] });
});

test("the state comes from the end of a label", () => {
  assert.equal(stateOfLabel("Akron, OH"), "OH");
  assert.equal(stateOfLabel("Akron"), null);
});