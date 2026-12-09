import {
  lstat, mkdir, open, readdir, realpath, rename, stat,
} from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const MAX_SEARCH_FILES = 2000;
const MAX_SEARCH_FILE_BYTES = 256 * 1024;
const IGNORED_DIRS = new Set([".git", "node_modules", ".next", "dist", "build"]);

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" || (
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

async function approvedExisting(target, roots) {
  if (typeof target !== "string" || !path.isAbsolute(target)) {
    throw new TypeError("Path must be absolute.");
  }
  const resolved = await realpath(target);
  if (!roots.some((root) => inside(root, resolved))) {
    throw new Error("Access denied: path is outside approved directories.");
  }
  return resolved;
}

async function approvedParent(target, roots) {
  if (typeof target !== "string" || !path.isAbsolute(target)) {
    throw new TypeError("Path must be absolute.");
  }
  const parent = await realpath(path.dirname(target));
  if (!roots.some((root) => inside(root, parent))) {
    throw new Error("Access denied: parent directory is outside approved directories.");
  }
  const resolved = path.join(parent, path.basename(target));
  if (!roots.some((root) => inside(root, resolved))) {
    throw new Error("Access denied: path is outside approved directories.");
  }
  return resolved;
}

export async function listDirectory(target, roots) {
  const resolved = await approvedExisting(target, roots);
  const info = await stat(resolved);
  if (!info.isDirectory()) throw new Error("Path is not a directory.");
  const entries = await readdir(resolved, { withFileTypes: true });
  return entries.map((entry) => ({
    name: entry.name,
    type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : entry.isSymbolicLink() ? "symlink" : "other",
  }));
}

export async function readTextFile(target, roots) {
  const resolved = await approvedExisting(target, roots);
  const info = await stat(resolved);
  if (!info.isFile()) throw new Error("Path is not a regular file.");
  if (info.size > 2 * 1024 * 1024) throw new Error("File exceeds the 2 MiB read limit.");
  return (await import("node:fs/promises")).readFile(resolved, "utf8");
}

export async function writeTextFile(target, content, overwrite, roots) {
  const resolved = await approvedParent(target, roots);
  try {
    const existing = await lstat(resolved);
    if (existing.isSymbolicLink()) throw new Error("Refusing to write through a symbolic link.");
    if (!existing.isFile()) throw new Error("Target exists and is not a regular file.");
    if (!overwrite) throw new Error("Target already exists; set overwrite=true to replace it.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const flags = overwrite ? "w" : "wx";
  const handle = await open(resolved, flags, 0o600);
  try {
    await handle.writeFile(content, "utf8");
  } finally {
    await handle.close();
  }
  return { path: resolved, bytes: Buffer.byteLength(content, "utf8") };
}

export async function createDirectory(target, roots) {
  const resolved = await approvedParent(target, roots);
  await mkdir(resolved, { mode: 0o700 });
  return resolved;
}

export async function movePath(source, destination, roots) {
  const from = await approvedExisting(source, roots);
  const to = await approvedParent(destination, roots);
  try {
    await lstat(to);
    throw new Error("Destination already exists; refusing to overwrite.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await rename(from, to);
  return { from, to };
}

export async function searchFiles(rootPath, query, roots) {
  const root = await approvedExisting(rootPath, roots);
  if (!(await stat(root)).isDirectory()) throw new Error("Search root must be a directory.");
  const needle = query.toLocaleLowerCase();
  const matches = [];
  let scanned = 0;
  let truncated = false;

  async function walk(directory) {
    if (scanned >= MAX_SEARCH_FILES) { truncated = true; return; }
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (scanned >= MAX_SEARCH_FILES) { truncated = true; return; }
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) await walk(fullPath);
      } else if (entry.isFile()) {
        scanned += 1;
        try {
          const info = await stat(fullPath);
          if (info.size > MAX_SEARCH_FILE_BYTES) continue;
          const body = await (await import("node:fs/promises")).readFile(fullPath, "utf8");
          const lines = body.split(/\\r?\\n/);
          for (let index = 0; index < lines.length; index += 1) {
            if (lines[index].toLocaleLowerCase().includes(needle)) {
              matches.push({ path: fullPath, line: index + 1, text: lines[index].slice(0, 500) });
              if (matches.length >= 100) { truncated = true; return; }
            }
          }
        } catch { /* Skip unreadable or non-text files. */ }
      }
    }
  }

  await walk(root);
  return { scannedFiles: scanned, truncated, matches };
}

export function registerLocalTools(server, roots) {
  server.registerTool("list_directory", {
    description: "List entries in a directory inside a MycoCommander-approved root.",
    inputSchema: { path: z.string().min(1) },
  }, async ({ path: target }) => ({
    content: [{ type: "text", text: (await listDirectory(target, roots)).map((x) => `${x.type}\\t${x.name}`).join("\\n") }],
  }));

  server.registerTool("read_file", {
    description: "Read a UTF-8 text file (maximum 2 MiB) inside an approved root.",
    inputSchema: { path: z.string().min(1) },
  }, async ({ path: target }) => ({
    content: [{ type: "text", text: await readTextFile(target, roots) }],
  }));

  server.registerTool("write_file", {
    description: "Create or replace a UTF-8 text file inside an approved root. Replacing requires overwrite=true.",
    inputSchema: {
      path: z.string().min(1),
      content: z.string(),
      overwrite: z.boolean().default(false),
    },
  }, async ({ path: target, content, overwrite }) => ({
    content: [{ type: "text", text: JSON.stringify(await writeTextFile(target, content, overwrite, roots)) }],
  }));

  server.registerTool("create_directory", {
    description: "Create one new directory inside an approved root; its parent must already exist.",
    inputSchema: { path: z.string().min(1) },
  }, async ({ path: target }) => ({
    content: [{ type: "text", text: await createDirectory(target, roots) }],
  }));

  server.registerTool("move_path", {
    description: "Move or rename a file or directory between approved locations. Does not overwrite.",
    inputSchema: { source: z.string().min(1), destination: z.string().min(1) },
  }, async ({ source, destination }) => ({
    content: [{ type: "text", text: JSON.stringify(await movePath(source, destination, roots)) }],
  }));

  server.registerTool("search_files", {
    description: "Search text in files under an approved directory. Skips symlinks and common dependency/build folders; bounded to 2,000 files and 100 matches.",
    inputSchema: { path: z.string().min(1), query: z.string().min(1) },
  }, async ({ path: target, query }) => ({
    content: [{ type: "text", text: JSON.stringify(await searchFiles(target, query, roots), null, 2) }],
  }));
}
