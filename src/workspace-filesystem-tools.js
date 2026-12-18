import { readdir, stat, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveApprovedPath } from "./security/approved-paths.js";
import { assertNotSensitivePath, findWorkspace, publicWorkspace } from "./security/workspaces.js";

const MAX_TEXT_BYTES = 2 * 1024 * 1024;

function resolveWorkspacePath(workspace, relativePath = ".") {
  if (typeof relativePath !== "string" || path.isAbsolute(relativePath)) {
    throw new Error("path must be a relative workspace path.");
  }
  const candidate = path.resolve(workspace.path, relativePath);
  return resolveApprovedPath(candidate, [workspace.path]);
}

export function createWorkspaceFilesystemTools(server, workspaces, audit) {
  server.registerTool("myco_list_workspaces", {
    description: "List explicitly approved MycoCommander workspaces. Read-only.",
    inputSchema: {},
  }, async () => {
    const result = workspaces.map(publicWorkspace);
    await audit.record({ capability: "workspace.list_workspaces", outcome: "success", workspaceCount: result.length });
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  });

  server.registerTool("myco_list_workspace_directory", {
    description: "List a directory in one approved workspace. Secret paths are excluded. Read-only.",
    inputSchema: { workspace_id: z.string().min(1), path: z.string().default(".") },
  }, async ({ workspace_id, path: relativePath }) => {
    const workspace = findWorkspace(workspaces, workspace_id);
    const resolved = await resolveWorkspacePath(workspace, relativePath);
    assertNotSensitivePath(resolved);
    const info = await stat(resolved);
    if (!info.isDirectory()) throw new Error("Requested path is not a directory.");
    const entries = await readdir(resolved, { withFileTypes: true });
    const safe = entries.filter((entry) => {
      try { assertNotSensitivePath(path.join(resolved, entry.name)); return true; } catch { return false; }
    }).map((entry) => ({ name: entry.name, type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other" }));
    await audit.record({ capability: "workspace.list_directory", outcome: "success", workspaceId: workspace.id, path: relativePath, entries: safe.length });
    return { content: [{ type: "text", text: JSON.stringify(safe) }] };
  });

  server.registerTool("myco_read_workspace_text", {
    description: "Read a UTF-8 text file up to 2 MiB from an approved workspace. Read-only.",
    inputSchema: { workspace_id: z.string().min(1), path: z.string().min(1) },
  }, async ({ workspace_id, path: relativePath }) => {
    const workspace = findWorkspace(workspaces, workspace_id);
    const resolved = await resolveWorkspacePath(workspace, relativePath);
    assertNotSensitivePath(resolved);
    const info = await stat(resolved);
    if (!info.isFile()) throw new Error("Requested path is not a regular file.");
    if (info.size > MAX_TEXT_BYTES) throw new Error("Access denied: file exceeds the 2 MiB text-read limit.");
    const text = await readFile(resolved, "utf8");
    await audit.record({ capability: "workspace.read_text", outcome: "success", workspaceId: workspace.id, path: relativePath, bytes: info.size });
    return { content: [{ type: "text", text }] };
  });
}

import { z } from "zod";
