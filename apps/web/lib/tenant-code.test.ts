import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanCode, showCode } from "./tenant-code.ts";

test("a code is accepted however it is typed", () => {
  assert.equal(cleanCode(" k7mp-4qxd "), "K7MP4QXD");
  assert.equal(showCode("K7MP4QXD"), "K7MP-4QXD");
});

test("anything that cannot be a code is not sent", () => {
  for (const bad of ["", "1234", "K7MP4QX", "K7MP4QXDD", "K7MP4QX0", "K7MP4QXI"]) assert.equal(cleanCode(bad), "");
});
