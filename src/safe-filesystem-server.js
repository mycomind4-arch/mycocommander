import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createSafeFilesystemTools } from "./safe-filesystem-tools.js";
import { loadConfig } from "./security/config-store.js";

const environmentDirectories = (process.env.MYCO_APPROVED_DIRS ?? "")
  .split(pathDelimiter())
  .map((entry) => entry.trim())
  .filter(Boolean);
const storedDirectories = (await loadConfig()).approvedDirectories;
const approvedDirectories = [...new Set([...environmentDirectories, ...storedDirectories])];

if (approvedDirectories.length === 0) {
  process.stderr.write(
    "MycoCommander safe filesystem server: set MYCO_APPROVED_DIRS or add one through npm run config:ui.\n",
  );
  process.exit(1);
}

const server = new McpServer(
  { name: "mycocommander-safe-filesystem", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

createSafeFilesystemTools(server, approvedDirectories);
await server.connect(new StdioServerTransport());

function pathDelimiter() {
  return process.platform === "win32" ? ";" : ":";
}
