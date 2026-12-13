import http from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveApprovedPath } from "./security/approved-paths.js";
import { createApprovalStore } from "./approval-store.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.MYCO_PORT || 4317);
const HOST = "127.0.0.1";
const DEFAULT_ROOTS = [path.join(os.homedir(), "Projects"), ROOT].join(path.delimiter);
const approvedDirectories = (process.env.MYCO_APPROVED_DIRS || DEFAULT_ROOTS).split(path.delimiter).map((entry) => entry.trim()).filter(Boolean);
const approvalStore = createApprovalStore(process.env.MYCO_AUDIT_LOG || undefined);
const HIDDEN_NAMES = new Set([".git", "node_modules", ".next", ".nuxt", ".turbo", "dist", "build", ".cache"]);
const SECRET_NAMES = /(^\.env($|\.)|\.pem$|\.key$|\.p12$|\.pfx$|id_rsa|id_ed25519|credentials|secrets?)/i;
const TEXT_EXTENSIONS = new Set([".txt", ".md", ".mdx", ".json", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".css", ".html", ".yml", ".yaml", ".toml", ".py", ".sh", ".sql", ".xml", ".csv", ".log", ".gitignore", ".example"]);
const MAX_FILE_BYTES = 512 * 1024;
function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(JSON.stringify(value));
}
function safeError(error) {
  if (error?.code === "ENOENT") return "That path no longer exists.";
  if (error?.code === "EACCES" || error?.code === "EPERM") return "The Mac denied access to that path.";
  if (/Access denied|hidden and sensitive/.test(error?.message || "")) return error.message;
  if (/required|too long|Invalid|already|not found|must be/.test(error?.message || "")) return error.message;
  return "Unable to complete that local request.";
}
function isSecret(name) { return SECRET_NAMES.test(name); }
async function getRoots() {
  const roots = [];
  for (const candidate of approvedDirectories) {
    try {
      const real = await resolveApprovedPath(candidate, [candidate]);
      const info = await stat(real);
      if (info.isDirectory()) roots.push({ path: real, name: path.basename(real) || real });
    } catch {}
  }
  return roots;
}
async function listDirectory(target) {
  const resolved = await resolveApprovedPath(target, approvedDirectories);
  if (!(await stat(resolved)).isDirectory()) throw new Error("That path is not a directory.");
  const entries = await readdir(resolved, { withFileTypes: true });
  const visible = entries.filter((entry) => !entry.isSymbolicLink() && !entry.name.startsWith(".") && !HIDDEN_NAMES.has(entry.name) && !isSecret(entry.name));
  const mapped = await Promise.all(visible.slice(0, 300).map(async (entry) => {
    const fullPath = path.join(resolved, entry.name);
    let modified = null; let bytes = null;
    try { const details = await stat(fullPath); modified = details.mtime.toISOString(); bytes = details.isFile() ? details.size : null; } catch {}
    return { name: entry.name, path: fullPath, type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other", modified, bytes };
  }));
  mapped.sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === "directory" ? -1 : 1);
  return { path: resolved, parent: path.dirname(resolved) === resolved ? null : path.dirname(resolved), entries: mapped, truncated: visible.length > 300 };
}
async function readTextFile(target) {
  const resolved = await resolveApprovedPath(target, approvedDirectories);
  const name = path.basename(resolved); const ext = path.extname(name).toLowerCase();
  if (isSecret(name) || name.startsWith(".")) throw new Error("Access denied: hidden and sensitive files are not available in the browser.");
  if (!TEXT_EXTENSIONS.has(ext) && ![".gitignore", ".editorconfig", ".npmrc.example"].includes(name)) throw new Error("This file type is not available in the text preview.");
  const info = await stat(resolved);
  if (!info.isFile()) throw new Error("That path is not a regular file.");
  if (info.size > MAX_FILE_BYTES) throw new Error("This file is larger than the 512 KB preview limit.");
  const content = await readFile(resolved, "utf8");
  if (content.includes("\u0000")) throw new Error("Binary files cannot be previewed.");
  return { path: resolved, content, bytes: info.size };
}
async function readBody(req) {
  let body = ""; for await (const chunk of req) { body += chunk; if (body.length > 16384) throw new Error("Request body is too large."); }
  try { return JSON.parse(body || "{}"); } catch { throw new Error("Request body must be valid JSON."); }
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith("/api/")) {
      const origin = req.headers.origin;
      if (origin) {
        const parsed = new URL(origin);
        if (!["127.0.0.1", "localhost"].includes(parsed.hostname) || Number(parsed.port || 80) !== PORT) return json(res, 403, { error: "Cross-origin requests are not allowed." });
      }
      if (req.method === "GET" || req.method === "HEAD") {
        if (url.pathname === "/api/status") {
          const roots = await getRoots();
          return json(res, 200, { name: "MycoCommander", mode: "local-approval-log", host: HOST, port: PORT, roots, capabilities: ["workspace browsing", "text-file preview", "approval queue", "append-only audit log"], writeActionsEnabled: false, commandExecutionEnabled: false });
        }
        if (url.pathname === "/api/files") {
          const target = url.searchParams.get("path") || (await getRoots())[0]?.path;
          if (!target) return json(res, 400, { error: "No approved workspace is configured. Set MYCO_APPROVED_DIRS." });
          return json(res, 200, await listDirectory(target));
        }
        if (url.pathname === "/api/file") {
          const target = url.searchParams.get("path");
          if (!target) return json(res, 400, { error: "A file path is required." });
          return json(res, 200, await readTextFile(target));
        }
        if (url.pathname === "/api/approvals") return json(res, 200, { items: await approvalStore.list() });
        return json(res, 404, { error: "API route not found." });
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        if (url.pathname === "/api/approvals") return json(res, 201, await approvalStore.propose(body));
        const match = url.pathname.match(/^\/api\/approvals\/([0-9a-f-]{36})\/decision$/i);
        if (match) return json(res, 200, await approvalStore.decide(match[1], body.decision, body.reason));
        return json(res, 405, { error: "Only approval-specific POST requests are allowed." });
      }
      return json(res, 405, { error: "Only GET and approval-specific POST requests are allowed." });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed." });
    const requested = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (requested.includes("..") || requested.includes("\\")) return json(res, 400, { error: "Invalid path." });
    const filePath = path.join(PUBLIC, requested);
    if (!filePath.startsWith(PUBLIC + path.sep)) return json(res, 403, { error: "Access denied." });
    const ext = path.extname(filePath);
    const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };
    const body = await readFile(filePath);
    res.writeHead(200, { "content-type": types[ext] || "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    const status = /Access denied|hidden and sensitive/.test(error?.message || "") ? 403 : error?.code === "ENOENT" ? 404 : 400;
    json(res, status, { error: safeError(error) });
  }
});
server.listen(PORT, HOST, () => {
  process.stdout.write(`MycoCommander local workspace is running at http://${HOST}:${PORT}\n`);
  process.stdout.write(`Mode: local approval log (no execution) | Approved roots: ${approvedDirectories.join(path.delimiter)}\n`);
});
