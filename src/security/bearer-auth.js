import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time comparison for a bearer token after fixed-size hashing. */
export function isAuthorized(header, expectedToken) {
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  if (!supplied || typeof expectedToken !== "string" || !expectedToken) return false;
  const suppliedHash = createHash("sha256").update(supplied).digest();
  const expectedHash = createHash("sha256").update(expectedToken).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}
