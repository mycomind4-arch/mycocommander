import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const DEFAULT_DIR = path.join(os.homedir(), "Library", "Application Support", "MycoCommander", "audit");

export class AuditLog {
  constructor(directory = process.env.MYCO_AUDIT_DIR || DEFAULT_DIR) {
    this.directory = directory;
    this.lastHash = "";
  }

  async record(event) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const entry = {
      timestamp: new Date().toISOString(),
      requestId: crypto.randomUUID(),
      previousHash: this.lastHash || null,
      ...event,
    };
    const canonical = JSON.stringify(entry);
    const hash = crypto.createHash("sha256").update(canonical).digest("hex");
    const line = JSON.stringify({ ...entry, hash }) + "\n";
    const filename = `${entry.timestamp.slice(0, 10)}.jsonl`;
    await appendFile(path.join(this.directory, filename), line, { encoding: "utf8", mode: 0o600 });
    this.lastHash = hash;
    return { requestId: entry.requestId, hash };
  }
}
