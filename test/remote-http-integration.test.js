import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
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

async function unusedPort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

test("HTTP bridge rejects unauthenticated requests and accepts an authenticated MCP initialize", async (t) => {
  const workspace = await mkdtemp(path.join(tmpdir(), "myco-bridge-test-"));
  const port = await unusedPort();
  const token = "integration-test-token-".repeat(3);
  const child = spawn(process.execPath, ["src/remote-http-server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      MYCO_REMOTE_HOST: "127.0.0.1",
      MYCO_REMOTE_PORT: String(port),
      MYCO_REMOTE_ALLOWED_HOSTS: `127.0.0.1:${port}`,
      MYCO_REMOTE_TOKEN: token,
      MYCO_WORKSPACES: JSON.stringify([{ id: "test", path: workspace }]),
      MYCO_AUDIT_DIR: path.join(workspace, ".audit"),
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  t.after(async () => {
    child.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => child.once("exit", resolve)),
      delay(1500),
    ]);
    await rm(workspace, { recursive: true, force: true });
  });

  const endpoint = `http://127.0.0.1:${port}/mcp`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) break;
    try {
      const health = await fetch(`http://127.0.0.1:${port}/health`);
      if (health.ok) { ready = true; break; }
    } catch {}
    await delay(100);
  }
  assert.equal(ready, true, `server failed to start: ${stderr}`);

  const unauthorized = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } } }),
  });
  assert.equal(unauthorized.status, 401);

  const authorized = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } } }),
  });
  assert.equal(authorized.status, 200);
  const payload = await authorized.json();
  assert.equal(payload.result?.serverInfo?.name, "mycocommander");
});
