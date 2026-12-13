import assert from "node:assert/strict";
import test from "node:test";
import { STANDBY_PRO_TEXT, contactDetailsReleased, proMayChangeQuote, quoteState } from "./quote-release.ts";

test("contact details stay locked until the customer accepts a quote", () => {
  assert.equal(contactDetailsReleased({ status: "sent" }), false);
  assert.equal(contactDetailsReleased({ status: "declined" }), false);
  assert.equal(contactDetailsReleased({ status: "withdrawn" }), false);
  assert.equal(contactDetailsReleased({ status: "accepted" }), true);
});

test("a booked visit or a guest request is treated as already agreed", () => {
  // A live appointment means the two sides are meeting.
  assert.equal(contactDetailsReleased({ status: "sent", hasAppointment: true }), true);
  // A guest request has no customer account to answer a price.
  assert.equal(contactDetailsReleased({ status: "sent", guestRequest: true }), true);
  // No visit and no guest: still locked.
  assert.equal(contactDetailsReleased({ status: "sent", hasAppointment: false }), false);
});

test("a contact the database released is never hidden by the screen", () => {
  // The row shows what the database returned, so a released contact cannot be
  // hidden by a quote state the screen reads differently.
  assert.equal(contactDetailsReleased({ status: "sent", hasContactOnFile: true }), true);
});

test("the quote state reads as one of the four the product uses", () => {
  assert.equal(quoteState(null), "none");
  assert.equal(quoteState({ status: "sent" }), "sent");
  assert.equal(quoteState({ status: "accepted" }), "accepted");
  assert.equal(quoteState({ status: "declined" }), "declined");
});

test("a pro on standby never sees the customer's contact details", () => {
  assert.equal(quoteState({ status: "standby" }), "standby");
  assert.equal(contactDetailsReleased({ status: "standby" }), false);
});

test("a pro on standby is told they are still on the list, and cannot change the price", () => {
  assert.match(STANDBY_PRO_TEXT, /chosen another pro/);
  assert.match(STANDBY_PRO_TEXT, /still on the list/);
  assert.equal(proMayChangeQuote("standby"), false);
  assert.equal(proMayChangeQuote("accepted"), false);
  assert.equal(proMayChangeQuote("sent"), true);
  assert.equal(proMayChangeQuote("declined"), true);
  assert.equal(proMayChangeQuote(undefined), true);
});

test("contact access follows the choice: the first pro loses it when the quote is no longer accepted", () => {
  assert.equal(contactDetailsReleased({ status: "accepted" }), true);
  assert.equal(contactDetailsReleased({ status: "declined" }), false);
});
