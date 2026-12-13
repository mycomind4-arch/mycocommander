import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApprovalStore } from "../src/approval-store.js";

test("approval queue records proposals and immutable decisions", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "myco-approval-"));
  const file = path.join(dir, "audit", "events.jsonl");
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = createApprovalStore(file);

  const proposal = await store.propose({ operation: "Edit file", target: "/Projects/demo/readme.md", project: "demo", reason: "Fix typo" });
  assert.equal(proposal.status, "pending");
  assert.equal((await store.list()).length, 1);

  const decision = await store.decide(proposal.id, "approved", "Reviewed scope");
  assert.equal(decision.status, "approved");
  await assert.rejects(() => store.decide(proposal.id, "denied"), /already been decided/);

  const lines = (await readFile(file, "utf8")).trim().split("\n");
  assert.equal(lines.length, 2, "a decision appends an event rather than rewriting the proposal");
  assert.equal(JSON.parse(lines[0]).type, "proposed");
  assert.equal(JSON.parse(lines[1]).type, "decision");
  assert.equal((await store.list())[0].status, "approved");
});

test("approval store validates proposal fields and decisions", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "myco-approval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = createApprovalStore(path.join(dir, "events.jsonl"));
  await assert.rejects(() => store.propose({ operation: "", target: "/tmp/x", reason: "test" }), /Operation is required/);
  await assert.rejects(() => store.decide("not-an-id", "approved"), /Invalid approval ID/);
  await assert.rejects(() => store.decide("00000000-0000-4000-8000-000000000000", "approved"), /not found/);
});
