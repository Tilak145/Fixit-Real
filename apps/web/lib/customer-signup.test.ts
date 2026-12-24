import assert from "node:assert/strict";
import { test } from "node:test";
import { missingSignupField, type CustomerSignup } from "./customer-signup.ts";

const complete: CustomerSignup = {
  fullName: "Jamie Lee",
  email: "jamie@example.com",
  password: "longenough",
  phone: "(330) 555-0142",
  address: "123 Main St, Akron, OH",
  city: "Akron, OH",
};

test("a fully filled-in sign-up is accepted", () => {
  assert.equal(missingSignupField(complete), null);
});

test("every field is required, and a blank space does not count", () => {
  for (const field of ["fullName", "email", "phone", "address", "city"] as const) {
    assert.notEqual(missingSignupField({ ...complete, [field]: "" }), null, `${field} empty`);
    assert.notEqual(missingSignupField({ ...complete, [field]: "   " }), null, `${field} spaces`);
  }
  assert.notEqual(missingSignupField({ ...complete, password: "short" }), null);
});

test("a phone number needs ten digits", () => {
  assert.notEqual(missingSignupField({ ...complete, phone: "555-0142" }), null);
  assert.equal(missingSignupField({ ...complete, phone: "330 555 0142" }), null);
});
