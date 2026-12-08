import { realpath } from "node:fs/promises";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerLocalTools } from "./mycocommander-tools.js";

const configuredRoots = (process.env.MYCO_APPROVED_DIRS ?? "")
  .split(path.delimiter)
  .map((entry) => entry.trim())
  .filter(Boolean);

if (configuredRoots.length === 0) {
  process.stderr.write("MycoCommander: set MYCO_APPROVED_DIRS to one or more existing absolute directories.\n");
  process.exit(1);
}

const roots = [];
for (const entry of configuredRoots) {
  if (!path.isAbsolute(entry)) throw new Error(`Approved directory must be absolute: ${entry}`);
  const resolved = await realpath(entry);
  roots.push(resolved);
}

const server = new McpServer(
  { name: "mycocommander", version: "0.2.0" },
  { capabilities: { tools: {} } },
);

registerLocalTools(server, roots);
await server.connect(new StdioServerTransport());
