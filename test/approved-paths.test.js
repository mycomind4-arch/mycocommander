import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, symlink, rm, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveApprovedPath } from "../src/security/approved-paths.js";

test("allows an existing file inside an approved directory", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "approved");
  await mkdir(approved);
  const file = path.join(approved, "notes.txt");
  await writeFile(file, "safe");
  assert.equal(await resolveApprovedPath(file, [approved]), await realpath(file));
});

test("rejects a path outside every approved directory", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "approved");
  const outside = path.join(temp, "outside.txt");
  await mkdir(approved);
  await writeFile(outside, "private");
  await assert.rejects(
    resolveApprovedPath(outside, [approved]),
    /outside approved directories/,
  );
});

test("rejects a symlink inside an approved directory that points outside", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mycocommander-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const approved = path.join(temp, "approved");
  const outside = path.join(temp, "outside.txt");
  await mkdir(approved);
  await writeFile(outside, "private");
  const link = path.join(approved, "escape.txt");
  await symlink(outside, link);
  await assert.rejects(
    resolveApprovedPath(link, [approved]),
    /outside approved directories/,
  );
});

test("requires absolute paths and at least one approved directory", async () => {
  await assert.rejects(
    resolveApprovedPath("relative.txt", ["/tmp"]),
    /absolute path/,
  );
  await assert.rejects(
    resolveApprovedPath("/tmp/file.txt", []),
    /No approved directories/,
  );
});
