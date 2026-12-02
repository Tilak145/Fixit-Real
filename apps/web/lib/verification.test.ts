import assert from "node:assert/strict";
import { test } from "node:test";
import { linkOf, numberFits, patternWorks, rulesFor, safeUrl, type VerificationLink, type VerificationRule } from "./verification.ts";

const rule = (over: Partial<VerificationRule>): VerificationRule => ({
  id: "r", state: "OH", city: null, category_slug: null, kind: "license", title: "Licence", description: null,
  required: false, number_pattern: null, number_example: null, link_id: null, active: true, sort_order: 0, ...over,
});

test("a pro sees their state's rules, local ones for cities they serve, and only for their trades", () => {
  const rules = [
    rule({ id: "state" }),
    rule({ id: "austin", state: "TX", city: "Austin" }),
    rule({ id: "local", city: "Akron", sort_order: 2 }),
    rule({ id: "elec", category_slug: "electrical", sort_order: 3 }),
    rule({ id: "off", active: false }),
  ];
  const ids = (cities: string[], trades: string[]) => rulesFor(rules, { state: "oh", cities, trades }).map((r) => r.id);
  assert.deepEqual(ids([], ["plumbing"]), ["state"]);
  assert.deepEqual(ids(["Akron, OH"], ["plumbing"]), ["state", "local"]);
  assert.deepEqual(ids(["Kent, OH"], ["electrical"]), ["state", "elec"]);
  assert.deepEqual(rulesFor(rules, { state: "TX", cities: ["Austin, TX"], trades: [] }).map((r) => r.id), ["austin"]);
});

test("numbers are checked against the rule's pattern, and a bad pattern never locks anyone out", () => {
  assert.equal(numberFits(rule({}), "PL12345"), true);
  assert.equal(numberFits(rule({}), "ab"), false);
  assert.equal(numberFits(rule({ number_pattern: "^[0-9]{6}$" }), "123456"), true);
  assert.equal(numberFits(rule({ number_pattern: "^[0-9]{6}$" }), "12345"), false);
  assert.equal(numberFits(rule({ number_pattern: "([" }), "PL12345"), true);
  assert.equal(patternWorks("^[0-9]+$"), true);
  assert.equal(patternWorks("(["), false);
});

test("only https links are used", () => {
  assert.equal(safeUrl("https://elicense.ohio.gov/"), "https://elicense.ohio.gov/");
  assert.equal(safeUrl("http://example.com"), null);
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("not a url"), null);
});

test("a rule finds its own active link", () => {
  const links: VerificationLink[] = [
    { id: "a", state: "OH", city: null, kind: "license", label: "A", url: "https://a.gov", active: true, sort_order: 0 },
    { id: "b", state: "OH", city: null, kind: "license", label: "B", url: "https://b.gov", active: false, sort_order: 0 },
  ];
  assert.equal(linkOf(rule({ link_id: "a" }), links)?.label, "A");
  assert.equal(linkOf(rule({ link_id: "b" }), links), null);
  assert.equal(linkOf(rule({ link_id: null }), links), null);
});