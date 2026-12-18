import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const state = await mkdtemp(path.join(os.tmpdir(), "mycocommander-config-")); process.env.MYCO_STATE_DIR = state;
const { addApprovedDirectory, loadConfig, removeApprovedDirectory } = await import("../src/security/config-store.js");
test.after(() => rm(state, { recursive: true, force: true }));
test("approved folders are persisted, deduplicated, and removable", async () => { await addApprovedDirectory("/Users/shane/Projects"); await addApprovedDirectory("/Users/shane/Projects"); assert.deepEqual((await loadConfig()).approvedDirectories,["/Users/shane/Projects"]); await removeApprovedDirectory("/Users/shane/Projects"); assert.deepEqual((await loadConfig()).approvedDirectories,[]); });
