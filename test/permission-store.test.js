import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const state = await mkdtemp(path.join(os.tmpdir(), "mycocommander-state-"));
process.env.MYCO_STATE_DIR = state;
const { createWriteRequest, approveWriteRequest, consumeApprovedWriteRequest } = await import("../src/security/permission-store.js");
test.after(() => rm(state, { recursive: true, force: true }));

test("a write cannot be consumed before local approval and is single-use", async () => {
  const request = await createWriteRequest({ path: "/tmp/project/note.txt", content: "planned change" });
  await assert.rejects(consumeApprovedWriteRequest(request.id), /not been approved/);
  const approved = await approveWriteRequest(request.id);
  assert.ok(approved.approvedAt);
  const consumed = await consumeApprovedWriteRequest(request.id);
  assert.equal(consumed.content, "planned change");
  await assert.rejects(consumeApprovedWriteRequest(request.id));
});
