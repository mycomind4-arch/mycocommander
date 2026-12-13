import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

const DEFAULT_DIR = path.join(os.homedir(), ".mycocommander", "audit");
const MAX_FIELD = 2000;

function clean(value, label, required = true) {
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const result = value.trim();
  if (required && !result) throw new Error(`${label} is required.`);
  if (result.length > MAX_FIELD) throw new Error(`${label} is too long.`);
  return result;
}

export function createApprovalStore(filePath = path.join(DEFAULT_DIR, "approval-events.jsonl")) {
  async function events() {
    try {
      const raw = await readFile(filePath, "utf8");
      return raw.split("\n").filter(Boolean).map((line) => JSON.parse(line));
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw new Error("The approval audit log could not be read.");
    }
  }

  async function record(event) {
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await appendFile(filePath, JSON.stringify({ ...event, recordedAt: new Date().toISOString() }) + "\n", { encoding: "utf8", mode: 0o600 });
  }

  async function list() {
    const log = await events();
    const proposals = new Map();
    for (const event of log) {
      if (event.type === "proposed") proposals.set(event.id, { ...event, status: "pending" });
      if (event.type === "decision" && proposals.has(event.id)) {
        const item = proposals.get(event.id);
        if (item.status === "pending") {
          item.status = event.decision;
          item.decidedAt = event.recordedAt;
          item.decisionReason = event.reason;
        }
      }
    }
    return [...proposals.values()].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }

  return {
    async propose(input) {
      const item = {
        type: "proposed",
        id: randomUUID(),
        operation: clean(input.operation, "Operation"),
        target: clean(input.target, "Target"),
        project: clean(input.project || "Unspecified", "Project"),
        reason: clean(input.reason, "Reason"),
        requestedBy: "local-user",
      };
      await record(item);
      return { ...item, status: "pending" };
    },
    async decide(id, decision, reason = "") {
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid approval ID.");
      if (!["approved", "denied"].includes(decision)) throw new Error("Decision must be approved or denied.");
      const current = (await list()).find((item) => item.id === id);
      if (!current) throw new Error("Approval request not found.");
      if (current.status !== "pending") throw new Error("This request has already been decided.");
      const event = { type: "decision", id, decision, reason: clean(reason || "No note provided.", "Decision note") };
      await record(event);
      return { ...current, status: decision, decidedAt: new Date().toISOString(), decisionReason: event.reason };
    },
    list,
    filePath,
  };
}
