import assert from "node:assert/strict";
import test from "node:test";
import { isKnownState, licenseNumberLooksValid, stateFromAddress, stateInfo } from "./states.ts";

test("reads the state from an address or a city label", () => {
  assert.equal(stateFromAddress("123 N Main St, Akron, OH 44308"), "OH");
  assert.equal(stateFromAddress("Kent, oh"), "OH");
  assert.equal(stateFromAddress("Dallas, TX"), "TX");
  assert.equal(stateFromAddress("No state here"), null);
  assert.equal(stateFromAddress(null), null);
});

test("any state is supported: Ohio keeps its links, others have a name and no built-in links", () => {
  assert.equal(stateInfo("TX").code, "TX");
  assert.equal(stateInfo("tx").name, "Texas");
  assert.equal(stateInfo("TX").licenseLookupUrl, "");
  assert.equal(isKnownState("TX"), false);
  assert.equal(isKnownState("oh"), true);
  assert.equal(stateInfo("OH").licenseLookupUrl, "https://elicense.ohio.gov/");
  assert.equal(stateInfo(null).code, "OH");
  assert.equal(stateInfo("ZZ").code, "OH");
});

test("licence numbers are shape-checked", () => {
  assert.equal(licenseNumberLooksValid("OH", "PL.12345"), false);
  assert.equal(licenseNumberLooksValid("OH", "PL12345"), true);
  assert.equal(licenseNumberLooksValid("OH", "ab"), false);
});
