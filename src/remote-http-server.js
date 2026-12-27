import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { AuditLog } from "./audit/audit-log.js";
import { loadWorkspaces } from "./security/workspaces.js";
import { createWorkspaceFilesystemTools } from "./workspace-filesystem-tools.js";

const HOST = process.env.MYCO_REMOTE_HOST ?? "127.0.0.1";
const PORT = Number.parseInt(process.env.MYCO_REMOTE_PORT ?? "4392", 10);
const TOKEN = process.env.MYCO_REMOTE_TOKEN ?? "";
const MAX_BODY_BYTES = 1024 * 1024;
const audit = new AuditLog();

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("MYCO_REMOTE_PORT must be a valid TCP port.");
}
if (HOST !== "127.0.0.1" && HOST !== "::1" && HOST !== "localhost") {
  throw new Error("MycoCommander remote HTTP must bind to loopback. Use an outbound tunnel for remote access.");
}
if (Buffer.byteLength(TOKEN, "utf8") < 32) {
  throw new Error("Set MYCO_REMOTE_TOKEN to a randomly generated secret of at least 32 bytes.");
}

const workspaces = await loadWorkspaces();
if (workspaces.length === 0) {
  throw new Error("Set MYCO_WORKSPACES to a JSON array of explicitly approved workspaces.");
}

const allowedHosts = (process.env.MYCO_REMOTE_ALLOWED_HOSTS ?? `127.0.0.1:${PORT},localhost:${PORT}`)
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

export function isAuthorized(header, expectedToken = TOKEN) {
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  if (!supplied || !expectedToken) return false;
  const suppliedHash = createHash("sha256").update(supplied).digest();
  const expectedHash = createHash("sha256").update(expectedToken).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large."), { statusCode: 413 });
    chunks.push(chunk);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { statusCode: 400 });
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(value));
}

const httpServer = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (url.pathname === "/health") {
    return sendJson(response, 200, { service: "mycocommander", mode: "read-only-http", ready: true });
  }
  if (url.pathname !== "/mcp") return sendJson(response, 404, { error: "Not found." });
  if (!isAuthorized(request.headers.authorization)) {
    response.setHeader("www-authenticate", 'Bearer realm="MycoCommander"');
    return sendJson(response, 401, { error: "Unauthorized." });
  }
  if (!allowedHosts.includes(String(request.headers.host ?? "").toLowerCase())) {
    return sendJson(response, 421, { error: "Unrecognized Host header." });
  }
  if (!["POST", "GET"].includes(request.method ?? "")) {
    response.setHeader("allow", "GET, POST");
    return sendJson(response, 405, { error: "Method not allowed." });
  }

  try {
    const body = request.method === "POST" ? await readJsonBody(request) : undefined;
    const server = new McpServer(
      { name: "mycocommander", version: "0.3.0" },
      { capabilities: { tools: {} } },
    );
    createWorkspaceFilesystemTools(server, workspaces, audit);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      enableDnsRebindingProtection: true,
      allowedHosts,
      allowedOrigins: [],
    });
    await server.connect(transport);
    await transport.handleRequest(request, response, body);
  } catch (error) {
    if (!response.headersSent) {
      const status = Number.isInteger(error?.statusCode) ? error.statusCode : 400;
      sendJson(response, status, { error: error instanceof Error ? error.message : "Request failed." });
    } else {
      response.destroy(error instanceof Error ? error : undefined);
    }
  }
});

httpServer.listen(PORT, HOST, () => {
  process.stderr.write(`MycoCommander read-only MCP HTTP listening on http://${HOST}:${PORT}/mcp\\n`);
});
