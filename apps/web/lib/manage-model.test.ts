import assert from "node:assert/strict";
import { test } from "node:test";
import { filterProperties, photoProblem, planUnits, propertyPhotoPath, readableError, type Property } from "./manage-model.ts";

const property = (name: string, over: Partial<Property> = {}): Property => ({
  id: name, name, kind: "residential", address: "1 Main St", city: "Akron, OH",
  description: null, photo_path: null, archived_at: null, ...over,
});

test("archived properties are only shown when asked for", () => {
  const list = [property("Oak"), property("Elm", { archived_at: "2026-11-01T00:00:00Z" })];
  assert.deepEqual(filterProperties(list, { search: "", kind: "all", archived: false }).map((p) => p.name), ["Oak"]);
  assert.deepEqual(filterProperties(list, { search: "", kind: "all", archived: true }).map((p) => p.name), ["Elm"]);
});

test("search looks at name, address and city, and the kind filter applies", () => {
  const list = [property("Oak", { city: "Kent, OH" }), property("Maple", { kind: "apartment", address: "9 Elm Road" })];
  assert.deepEqual(filterProperties(list, { search: "kent", kind: "all", archived: false }).map((p) => p.name), ["Oak"]);
  assert.deepEqual(filterProperties(list, { search: "elm road", kind: "apartment", archived: false }).map((p) => p.name), ["Maple"]);
  assert.deepEqual(filterProperties(list, { search: "", kind: "commercial", archived: false }), []);
});

test("a photo path starts with the organization", () => {
  assert.equal(propertyPhotoPath("org", "prop", "House.JPG", 5), "org/properties/prop-5.jpg");
});

test("only pictures of a sensible size are accepted", () => {
  assert.equal(photoProblem({ type: "image/png", size: 1000 }), null);
  assert.match(photoProblem({ type: "application/pdf", size: 1000 }) ?? "", /JPG/);
  assert.match(photoProblem({ type: "image/png", size: 9 * 1024 * 1024 }) ?? "", /8 MB/);
});

test("many units at once: each building gets the numbers, ones already there are skipped", () => {
  const plan = planUnits({ fromBuilding: "a", toBuilding: "c", first: "1", last: "2" }, ["B-1"]);
  assert.deepEqual(plan.labels, ["A-1", "A-2", "B-2", "C-1", "C-2"]);
  assert.equal(plan.skipped, 1);
  assert.equal(plan.problem, null);
});

test("many units at once: no building letters gives plain numbers", () => {
  assert.deepEqual(planUnits({ fromBuilding: "", toBuilding: "", first: "9", last: "11" }, []).labels, ["9", "10", "11"]);
});

test("many units at once: mistakes add nothing and say why", () => {
  const bad = [
    { fromBuilding: "F", toBuilding: "A", first: "1", last: "2" },
    { fromBuilding: "", toBuilding: "B", first: "1", last: "2" },
    { fromBuilding: "AB", toBuilding: "", first: "1", last: "2" },
    { fromBuilding: "A", toBuilding: "", first: "5", last: "1" },
    { fromBuilding: "A", toBuilding: "", first: "1", last: "" },
    { fromBuilding: "A", toBuilding: "Z", first: "1", last: "100" },
  ];
  for (const range of bad) {
    const plan = planUnits(range, []);
    assert.deepEqual(plan.labels, []);
    assert.ok(plan.problem);
  }
});

test("a signed-out refusal is said plainly, other errors are left alone", () => {
  assert.equal(readableError("permission denied for table property_units"), "You are signed out. Please log in again.");
  assert.equal(readableError("That repair is not yours to change."), "That repair is not yours to change.");
});
