import process from "node:process";
import { readFile } from "node:fs/promises";

const required = [22, 12, 0];
const actual = process.versions.node.split(".").map(Number);
const supported = actual[0] > required[0]
  || (actual[0] === required[0] && actual[1] > required[1])
  || (actual[0] === required[0] && actual[1] === required[1] && actual[2] >= required[2]);

if (!supported) {
  console.error(`MycoCommander requires Node.js >= 22.12.0. Found ${process.versions.node}.`);
  process.exitCode = 1;
} else {
  console.log(`Node.js ${process.versions.node}: supported.`);
}

try {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  if (pkg.name !== "mycocommander") throw new Error("Unexpected package name.");
  console.log("Project metadata: valid.");
} catch (error) {
  console.error("Project metadata check failed:", error.message);
  process.exitCode = 1;
}
