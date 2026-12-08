import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { resolveApprovedPath } from "./security/approved-paths.js";

export async function readApprovedFile(filePath, approvedDirectories) {
  const resolved = await resolveApprovedPath(filePath, approvedDirectories);
  const statPath = resolved;
  const { stat } = await import("node:fs/promises");
  const info = await stat(statPath);
  if (!info.isFile()) throw new Error("Access denied: requested path is not a regular file.");
  return readFile(statPath, "utf8");
}

export async function listApprovedDirectory(directoryPath, approvedDirectories) {
  const resolved = await resolveApprovedPath(directoryPath, approvedDirectories);
  const { stat } = await import("node:fs/promises");
  const info = await stat(resolved);
  if (!info.isDirectory()) throw new Error("Requested path is not a directory.");
  const entries = await readdir(resolved, { withFileTypes: true });
  return entries.map((entry) => ({
    name: entry.name,
    type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other",
  }));
}

export function createSafeFilesystemTools(server, approvedDirectories) {
  server.registerTool(
    "safe_read_file",
    {
      description: "Read a UTF-8 text file inside a configured approved directory. Read-only.",
      inputSchema: { path: (awaitImportZodString()) },
    },
    async ({ path: filePath }) => ({
      content: [{ type: "text", text: await readApprovedFile(filePath, approvedDirectories) }],
    }),
  );
  server.registerTool(
    "safe_list_directory",
    {
      description: "List entries in a directory inside a configured approved directory. Read-only.",
      inputSchema: { path: (awaitImportZodString()) },
    },
    async ({ path: directoryPath }) => ({
      content: [{
        type: "text",
        text: (await listApprovedDirectory(directoryPath, approvedDirectories))
          .map((entry) => `${entry.type}\t${entry.name}`)
          .join("\n"),
      }],
    }),
  );
}

function awaitImportZodString() {
  // Kept synchronous so MCP tool schemas are available before transport starts.
  return z.string().min(1);
}

import { z } from "zod";
