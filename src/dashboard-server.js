import { createServer } from "node:http";
import { realpath } from "node:fs/promises";
import path from "node:path";
import { readFile } from "node:fs/promises";
import {
  listDirectory, readTextFile, writeTextFile, createDirectory, movePath, searchFiles,
} from "./mycocommander-tools.js";

const HOST = "127.0.0.1";
const PORT = Number(process.env.MYCO_PORT ?? 4327);
const configured = (process.env.MYCO_APPROVED_DIRS ?? "")
  .split(path.delimiter).map((x) => x.trim()).filter(Boolean);
if (!configured.length) {
  process.stderr.write("MycoCommander Dashboard: set MYCO_APPROVED_DIRS to approved absolute directories.\\n");
  process.exit(1);
}
const roots = [];
for (const item of configured) {
  if (!path.isAbsolute(item)) throw new Error(`Approved directory must be absolute: ${item}`);
  roots.push(await realpath(item));
}
const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}
async function bodyJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_100_000) throw new Error("Request body too large.");
  }
  return raw ? JSON.parse(raw) : {};
}
function assertLocal(req) {
  const host = req.headers.host ?? "";
  if (!["127.0.0.1:" + PORT, "localhost:" + PORT].includes(host)) throw new Error("Local dashboard requests only.");
  const origin = req.headers.origin;
  if (origin && ![`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`].includes(origin)) {
    throw new Error("Cross-origin request blocked.");
  }
}
const server = createServer(async (req, res) => {
  try {
    assertLocal(req);
    const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/status") return send(res, 200, {
      name: "MycoCommander", version: "0.3.0", host: HOST, port: PORT, roots,
      capabilities: ["browse", "read", "create", "edit", "move", "search"],
      limitations: ["No shell execution", "No remote access", "No GUI automation"],
    });
    if (req.method === "GET" && url.pathname === "/api/list") {
      const target = url.searchParams.get("path") || roots[0];
      return send(res, 200, { path: target, entries: await listDirectory(target, roots) });
    }
    if (req.method === "GET" && url.pathname === "/api/read") {
      const target = url.searchParams.get("path");
      if (!target) return send(res, 400, { error: "path is required" });
      return send(res, 200, { path: target, content: await readTextFile(target, roots) });
    }
    if (req.method === "GET" && url.pathname === "/api/search") {
      const target = url.searchParams.get("path") || roots[0], query = url.searchParams.get("q") || "";
      if (!query.trim()) return send(res, 400, { error: "q is required" });
      return send(res, 200, await searchFiles(target, query, roots));
    }
    if (req.method === "POST") {
      const data = await bodyJson(req);
      if (url.pathname === "/api/write") return send(res, 200, await writeTextFile(data.path, data.content, data.overwrite === true, roots));
      if (url.pathname === "/api/mkdir") return send(res, 200, { path: await createDirectory(data.path, roots) });
      if (url.pathname === "/api/move") return send(res, 200, await movePath(data.source, data.destination, roots));
    }
    send(res, 404, { error: "Not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    send(res, /Access denied|Local dashboard|Cross-origin|absolute/.test(message) ? 403 : 400, { error: message });
  }
});
server.listen(PORT, HOST, () => {
  process.stderr.write(`MycoCommander Dashboard listening at http://${HOST}:${PORT}\\n`);
});
