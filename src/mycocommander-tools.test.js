import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { registerLocalTools } from "./mycocommander-tools.js";

async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), "mycocommander-"));
  const root = path.join(base, "approved");
  const outside = path.join(base, "outside");
  await mkdir(root);
  await mkdir(outside);
  t.after(() => rm(base, { recursive: true, force: true }));
  return { root, outside };
}

function fakeServer() {
  const tools = new Map();
  return {
    tools,
    registerTool(name, _config, handler) { tools.set(name, handler); },
  };
}

test("registers MycoCommander-owned filesystem tools", () => {
  const server = fakeServer();
  registerLocalTools(server, ["/tmp"]);
  assert.deepEqual([...server.tools.keys()], [
    "list_directory", "read_file", "write_file", "create_directory", "move_path", "search_files",
  ]);
});

test("reads and lists only within approved roots", async (t) => {
  const { root, outside } = await fixture(t);
  await writeFile(path.join(root, "hello.txt"), "hello");
  const server = fakeServer();
  registerLocalTools(server, [root]);
  const read = await server.tools.get("read_file")({ path: path.join(root, "hello.txt") });
  assert.equal(read.content[0].text, "hello");
  await assert.rejects(
    server.tools.get("read_file")({ path: path.join(outside, "secret.txt") }),
    /outside approved directories|ENOENT/,
  );
});

test("creates files without overwriting by default and can explicitly replace", async (t) => {
  const { root } = await fixture(t);
  const target = path.join(root, "note.txt");
  const server = fakeServer();
  registerLocalTools(server, [root]);
  await server.tools.get("write_file")({ path: target, content: "one", overwrite: false });
  await assert.rejects(server.tools.get("write_file")({ path: target, content: "two", overwrite: false }));
  await server.tools.get("write_file")({ path: target, content: "two", overwrite: true });
  assert.equal(await readFile(target, "utf8"), "two");
});

test("does not follow a symlink outside the approved root", async (t) => {
  const { root, outside } = await fixture(t);
  const secret = path.join(outside, "secret.txt");
  await writeFile(secret, "private");
  await symlink(secret, path.join(root, "escape.txt"));
  const server = fakeServer();
  registerLocalTools(server, [root]);
  await assert.rejects(server.tools.get("read_file")({ path: path.join(root, "escape.txt") }), /outside approved directories/);
});

test("creates directories, moves paths without overwriting, and searches text", async (t) => {
  const { root } = await fixture(t);
  const server = fakeServer();
  registerLocalTools(server, [root]);
  const newDir = path.join(root, "workspace");
  await server.tools.get("create_directory")({ path: newDir });
  const source = path.join(newDir, "draft.txt");
  await server.tools.get("write_file")({ path: source, content: "MycoCommander local core", overwrite: false });
  const destination = path.join(newDir, "final.txt");
  await server.tools.get("move_path")({ source, destination });
  assert.equal(await readFile(destination, "utf8"), "MycoCommander local core");
  const results = JSON.parse((await server.tools.get("search_files")({ path: root, query: "local core" })).content[0].text);
  assert.equal(results.matches.length, 1);
  assert.equal(results.matches[0].path, destination);
});
