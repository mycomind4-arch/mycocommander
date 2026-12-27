import test from "node:test";
import assert from "node:assert/strict";
import { isAuthorized } from "../src/security/bearer-auth.js";

test("bearer authorization accepts the exact configured token", () => {
  const token = "a".repeat(40);
  assert.equal(isAuthorized("Bearer " + token, token), true);
});

test("bearer authorization rejects missing, malformed, and incorrect tokens", () => {
  const token = "b".repeat(40);
  assert.equal(isAuthorized(undefined, token), false);
  assert.equal(isAuthorized("Basic " + token, token), false);
  assert.equal(isAuthorized("Bearer " + "c".repeat(40), token), false);
  assert.equal(isAuthorized("Bearer ", token), false);
});
