import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AuditLog } from "./audit/audit-log.js";
import { loadWorkspaces } from "./security/workspaces.js";
import { createWorkspaceFilesystemTools } from "./workspace-filesystem-tools.js";

const workspaces = await loadWorkspaces();
if (workspaces.length === 0) {
  process.stderr.write("MycoCommander companion: set MYCO_WORKSPACES to a JSON array of approved workspaces.\n");
  process.exit(1);
}

const server = new McpServer(
  { name: "mycocommander-companion", version: "0.2.0" },
  { capabilities: { tools: {} } },
);
createWorkspaceFilesystemTools(server, workspaces, new AuditLog());
await server.connect(new StdioServerTransport());
