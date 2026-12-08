import { realpath } from "node:fs/promises";
import path from "node:path";

/**
 * Resolve an existing path only when its real filesystem location is inside
 * one of the explicitly approved directories. Resolving symlinks before the
 * containment check prevents a link inside an approved folder from escaping it.
 *
 * This is a read-path guard, not an operating-system sandbox. It does not make
 * arbitrary shell commands safe.
 */
export async function resolveApprovedPath(targetPath, approvedDirectories) {
  if (typeof targetPath !== "string" || !path.isAbsolute(targetPath)) {
    throw new TypeError("Target path must be an absolute path.");
  }
  if (!Array.isArray(approvedDirectories) || approvedDirectories.length === 0) {
    throw new Error("No approved directories have been configured.");
  }

  const targetRealPath = await realpath(targetPath);
  const approvedRealPaths = await Promise.all(
    approvedDirectories.map(async (directory) => {
      if (typeof directory !== "string" || !path.isAbsolute(directory)) {
        throw new TypeError("Every approved directory must be an absolute path.");
      }
      return realpath(directory);
    }),
  );

  const isWithin = (root, candidate) => {
    const relative = path.relative(root, candidate);
    return relative === "" || (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    );
  };

  if (!approvedRealPaths.some((root) => isWithin(root, targetRealPath))) {
    throw new Error("Access denied: path is outside approved directories.");
  }

  return targetRealPath;
}
