import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStateDirectory } from "./permission-store.js";

const CONFIG_FILE = "config.json";
const defaultConfig = () => ({ version: 1, approvedDirectories: [] });
function assertAbsoluteDirectory(directory) {
  if (typeof directory !== "string" || !path.isAbsolute(directory)) throw new TypeError("Approved folders must be absolute paths.");
}
async function configPath() {
  const state = getStateDirectory();
  await mkdir(state, { recursive: true, mode: 0o700 });
  return path.join(state, CONFIG_FILE);
}
export async function loadConfig() {
  const file = await configPath();
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    if (parsed.version !== 1 || !Array.isArray(parsed.approvedDirectories)) throw new Error("Invalid MycoCommander configuration.");
    parsed.approvedDirectories.forEach(assertAbsoluteDirectory);
    return { version: 1, approvedDirectories: [...new Set(parsed.approvedDirectories)].sort() };
  } catch (error) {
    if (error.code === "ENOENT") return defaultConfig();
    throw error;
  }
}
export async function saveConfig(config) {
  if (!config || config.version !== 1 || !Array.isArray(config.approvedDirectories)) throw new TypeError("Invalid MycoCommander configuration.");
  config.approvedDirectories.forEach(assertAbsoluteDirectory);
  const safe = { version: 1, approvedDirectories: [...new Set(config.approvedDirectories)].sort() };
  const file = await configPath(); const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(safe, null, 2)}\n`, { mode: 0o600 });
  await rename(temp, file); return safe;
}
export async function addApprovedDirectory(directory) {
  assertAbsoluteDirectory(directory); const config = await loadConfig();
  return saveConfig({ ...config, approvedDirectories: [...config.approvedDirectories, directory] });
}
export async function removeApprovedDirectory(directory) {
  const config = await loadConfig();
  return saveConfig({ ...config, approvedDirectories: config.approvedDirectories.filter((item) => item !== directory) });
}
