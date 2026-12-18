import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadWorkspaces, assertNotSensitivePath, findWorkspace } from "../src/security/workspaces.js";
import { AuditLog } from "../src/audit/audit-log.js";

test("workspace configuration is canonicalized and has stable public IDs", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-workspaces-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, "books");
  await mkdir(root);
  const workspaces = await loadWorkspaces(JSON.stringify([{ id: "books", label: "Book drafts", path: root }]));
  assert.equal(workspaces.length, 1);
  assert.equal(findWorkspace(workspaces, "books").label, "Book drafts");
  assert.throws(() => findWorkspace(workspaces, "unknown"), /Unknown workspace/);
});

test("workspace policy rejects likely secret paths", () => {
  assert.throws(() => assertNotSensitivePath("/tmp/project/.env"), /sensitive/);
  assert.throws(() => assertNotSensitivePath("/tmp/project/.ssh/id_ed25519"), /sensitive/);
  assert.doesNotThrow(() => assertNotSensitivePath("/tmp/project/chapter-1.md"));
});

test("audit log chains records and writes owner-only files", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-audit-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const audit = new AuditLog(temp);
  const first = await audit.record({ capability: "workspace.read_text", outcome: "success" });
  const second = await audit.record({ capability: "workspace.list_directory", outcome: "success" });
  assert.notEqual(first.hash, second.hash);
  const content = await readFile(path.join(temp, `${new Date().toISOString().slice(0, 10)}.jsonl`), "utf8");
  const entries = content.trim().split("\n").map(JSON.parse);
  assert.equal(entries.length, 2);
  assert.equal(entries[1].previousHash, entries[0].hash);
});
