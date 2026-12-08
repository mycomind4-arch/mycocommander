import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createSafeFilesystemTools } from "./safe-filesystem-tools.js";

const approvedDirectories = (process.env.MYCO_APPROVED_DIRS ?? "")
  .split(pathDelimiter())
  .map((entry) => entry.trim())
  .filter(Boolean);

if (approvedDirectories.length === 0) {
  process.stderr.write(
    "MycoCommander safe filesystem server: set MYCO_APPROVED_DIRS to one or more absolute directories.\n",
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
