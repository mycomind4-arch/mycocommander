import test from "node:test";
import assert from "node:assert/strict";
import { isAuthorized } from "../src/remote-http-server.js";

test("bearer authorization accepts the exact configured token", () => {
  assert.equal(isAuthorized("Bearer " + "a".repeat(40), "a".repeat(40)), true);
});

test("bearer authorization rejects missing, malformed, and incorrect tokens", () => {
  const token = "b".repeat(40);
  assert.equal(isAuthorized(undefined, token), false);
  assert.equal(isAuthorized("Basic " + token, token), false);
  assert.equal(isAuthorized("Bearer " + "c".repeat(40), token), false);
  assert.equal(isAuthorized("Bearer ", token), false);
});
