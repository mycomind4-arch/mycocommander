import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, mkdir, writeFile, symlink, rm, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";

async function freePort() {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

test("local web server serves a read-only approved workspace", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "myco-web-"));
  const approved = path.join(temp, "workspace");
  const outside = path.join(temp, "outside.txt");
  await mkdir(approved);
  await writeFile(path.join(approved, "hello.md"), "# Hello MycoCommander");
  await writeFile(path.join(approved, ".env"), "DO_NOT_EXPOSE=secret");
  await writeFile(outside, "outside");
  await symlink(outside, path.join(approved, "outside-link.txt"));

  const port = await freePort();
  const server = spawn(process.execPath, ["src/local-web-server.js"], {
    cwd: path.resolve(""),
    env: { ...process.env, MYCO_APPROVED_DIRS: approved, MYCO_PORT: String(port), MYCO_AUDIT_LOG: path.join(temp, "audit.jsonl") },
    stdio: "ignore",
  });
  t.after(async () => {
    server.kill("SIGTERM");
    await rm(temp, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(base + "/api/status");
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(ready, true, "local web server should start");

  const home = await fetch(base + "/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /MycoCommander/);

  const status = await (await fetch(base + "/api/status")).json();
  assert.equal(status.mode, "local-approval-log");
  assert.equal(status.writeActionsEnabled, false);
  assert.equal(status.roots[0].path, await realpath(approved));

  const listing = await (await fetch(base + "/api/files?path=" + encodeURIComponent(approved))).json();
  assert.ok(listing.entries.some((entry) => entry.name === "hello.md"));
  assert.ok(!listing.entries.some((entry) => entry.name === ".env"));
  assert.ok(!listing.entries.some((entry) => entry.name === "outside-link.txt"));

  const preview = await fetch(base + "/api/file?path=" + encodeURIComponent(path.join(approved, "hello.md")));
  assert.equal(preview.status, 200);
  assert.match((await preview.json()).content, /Hello MycoCommander/);

  const hidden = await fetch(base + "/api/file?path=" + encodeURIComponent(path.join(approved, ".env")));
  assert.equal(hidden.status, 403);

  const escape = await fetch(base + "/api/file?path=" + encodeURIComponent(outside));
  assert.equal(escape.status, 403);

  const post = await fetch(base + "/api/status", { method: "POST" });
  assert.equal(post.status, 405);

  const proposal = await fetch(base + "/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: "Review file", target: path.join(approved, "hello.md"), project: "test", reason: "Verify approval flow" }) });
  assert.equal(proposal.status, 201);
  const item = await proposal.json();
  assert.equal(item.status, "pending");
  const decision = await fetch(base + "/api/approvals/" + item.id + "/decision", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "approved", reason: "Test only" }) });
  assert.equal(decision.status, 200);
  assert.equal((await decision.json()).status, "approved");
  assert.equal((await (await fetch(base + "/api/approvals")).json()).items[0].status, "approved");

  const crossOrigin = await fetch(base + "/api/status", { headers: { Origin: "https://untrusted.example" } });
  assert.equal(crossOrigin.status, 403);
});
