import path from "node:path";
import { realpath } from "node:fs/promises";

const SECRET_BASENAMES = new Set([
  ".env", ".npmrc", ".pypirc", ".netrc", "credentials.json", "id_rsa", "id_ed25519",
]);
const SECRET_SEGMENTS = new Set([".ssh", ".aws", ".gnupg", ".git", "keychains", "browser profiles"]);

/**
 * Parse the explicit workspace registry. Each entry is { id, path, label? }.
 * Workspace paths are canonicalized on startup so aliases and symlinks cannot
 * broaden a grant later.
 */
export async function loadWorkspaces(raw = process.env.MYCO_WORKSPACES ?? "") {
  if (!raw.trim()) return [];
  let configured;
  try {
    configured = JSON.parse(raw);
  } catch {
    throw new Error("MYCO_WORKSPACES must be a JSON array of { id, path, label? } entries.");
  }
  if (!Array.isArray(configured)) throw new Error("MYCO_WORKSPACES must be a JSON array.");

  const ids = new Set();
  return Promise.all(configured.map(async (workspace) => {
    if (!workspace || typeof workspace.id !== "string" || !/^[a-z][a-z0-9_-]{0,63}$/.test(workspace.id)) {
      throw new Error("Every workspace needs a lowercase id using letters, numbers, _ or -.");
    }
    if (ids.has(workspace.id)) throw new Error(`Duplicate workspace id: ${workspace.id}`);
    ids.add(workspace.id);
    if (typeof workspace.path !== "string" || !path.isAbsolute(workspace.path)) {
      throw new Error(`Workspace ${workspace.id} needs an absolute path.`);
    }
    return { id: workspace.id, label: typeof workspace.label === "string" ? workspace.label : workspace.id, path: await realpath(workspace.path) };
  }));
}

export function findWorkspace(workspaces, id) {
  const workspace = workspaces.find((entry) => entry.id === id);
  if (!workspace) throw new Error("Unknown workspace.");
  return workspace;
}

/** Paths excluded even when their parent workspace is approved. */
export function assertNotSensitivePath(targetPath) {
  const segments = path.resolve(targetPath).split(path.sep).filter(Boolean).map((segment) => segment.toLowerCase());
  const basename = segments.at(-1) ?? "";
  if (SECRET_BASENAMES.has(basename) || basename.startsWith(".env.")) {
    throw new Error("Access denied: sensitive file paths are never exposed.");
  }
  if (segments.some((segment) => SECRET_SEGMENTS.has(segment))) {
    throw new Error("Access denied: sensitive directories are never exposed.");
  }
}

export function publicWorkspace(workspace) {
  return { id: workspace.id, label: workspace.label };
}
