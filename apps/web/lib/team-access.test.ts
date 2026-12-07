import assert from "node:assert/strict";
import { test } from "node:test";
import { accessFor } from "./team-access.ts";

test("the owner is offered everything", () => {
  assert.deepEqual(accessFor("owner", true), { run: true, answerPrices: true, seeMoney: true, changeMoney: true, addProperties: true });
});

test("a coordinator runs repairs but answers no prices and sees no money", () => {
  const access = accessFor("coordinator", true);
  assert.equal(access.run, true);
  assert.equal(access.answerPrices, false);
  assert.equal(access.seeMoney, false);
});

test("a property manager sees money without changing it", () => {
  const access = accessFor("property_manager", true);
  assert.equal(access.answerPrices, true);
  assert.equal(access.seeMoney, true);
  assert.equal(access.changeMoney, false);
});

test("accounting records money and changes nothing else", () => {
  assert.deepEqual(accessFor("accounting", true), { run: false, answerPrices: false, seeMoney: true, changeMoney: true, addProperties: false });
});

test("read-only and unknown roles are offered no changes", () => {
  for (const role of ["read_only", "somebody", null, undefined]) {
    const access = accessFor(role, true);
    assert.equal(access.run || access.answerPrices || access.changeMoney || access.addProperties, false, String(role));
  }
});

test("someone limited to chosen properties cannot add one", () => {
  assert.equal(accessFor("property_manager", false).addProperties, false);
  assert.equal(accessFor("administrator", false).addProperties, true);
});
