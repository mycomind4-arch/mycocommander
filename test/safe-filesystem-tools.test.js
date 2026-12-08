import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  readApprovedFile,
  listApprovedDirectory,
} from "../src/safe-filesystem-tools.js";

test("read-only filesystem tools read and list inside an approved directory", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-tools-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "workspace");
  await mkdir(approved);
  await writeFile(path.join(approved, "hello.txt"), "hello from workspace");

  assert.equal(
    await readApprovedFile(path.join(approved, "hello.txt"), [approved]),
    "hello from workspace",
  );
  assert.deepEqual(
    await listApprovedDirectory(approved, [approved]),
    [{ name: "hello.txt", type: "file" }],
  );
});

test("read-only filesystem tools reject files outside approved directories", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-tools-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "workspace");
  const outside = path.join(temp, "private.txt");
  await mkdir(approved);
  await writeFile(outside, "private");

  await assert.rejects(
    readApprovedFile(outside, [approved]),
    /outside approved directories/,
  );
});

test("read-only filesystem tools reject symlink escapes", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-tools-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "workspace");
  const outside = path.join(temp, "private.txt");
  await mkdir(approved);
  await writeFile(outside, "private");
  const link = path.join(approved, "escape.txt");
  await symlink(outside, link);

  await assert.rejects(
    readApprovedFile(link, [approved]),
    /outside approved directories/,
  );
});
