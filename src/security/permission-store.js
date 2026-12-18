import crypto from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const DEFAULT_STATE_DIR = path.join(os.homedir(), ".mycocommander");

export function getStateDirectory() {
  const directory = process.env.MYCO_STATE_DIR || DEFAULT_STATE_DIR;
  if (!path.isAbsolute(directory)) throw new TypeError("MYCO_STATE_DIR must be an absolute path.");
  return directory;
}

async function ensureStateDirectory() {
  const directory = getStateDirectory();
  await mkdir(path.join(directory, "pending"), { recursive: true, mode: 0o700 });
  return directory;
}

function assertRequest(request) {
  if (!request || typeof request !== "object") throw new TypeError("A write request is required.");
  if (typeof request.path !== "string" || !path.isAbsolute(request.path)) {
    throw new TypeError("Write path must be absolute.");
  }
  if (typeof request.content !== "string") throw new TypeError("Write content must be text.");
}

export async function createWriteRequest(request) {
  assertRequest(request);
  const directory = await ensureStateDirectory();
  const id = crypto.randomUUID();
  const record = { id, path: request.path, content: request.content, createdAt: new Date().toISOString(), approvedAt: null };
  await writeFile(path.join(directory, "pending", `${id}.json`), JSON.stringify(record, null, 2), { mode: 0o600 });
  return { id, path: record.path, createdAt: record.createdAt };
}

async function requestPath(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new TypeError("Invalid approval request id.");
  const directory = await ensureStateDirectory();
  return path.join(directory, "pending", `${id}.json`);
}

export async function approveWriteRequest(id) {
  const file = await requestPath(id);
  const record = JSON.parse(await readFile(file, "utf8"));
  if (record.approvedAt) return record;
  record.approvedAt = new Date().toISOString();
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(record, null, 2), { mode: 0o600 });
  await rename(temp, file);
  return record;
}

export async function consumeApprovedWriteRequest(id) {
  const file = await requestPath(id);
  const record = JSON.parse(await readFile(file, "utf8"));
  if (!record.approvedAt) throw new Error("Write request has not been approved locally.");
  await rename(file, `${file}.consumed`);
  return record;
}
