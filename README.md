# MycoCommander

**A private, self-hosted Mac workspace companion for MycoMind and ChatGPT.**

MycoCommander is its own local service and interface. It is not the Desktop Commander website or account. The upstream Desktop Commander package remains an optional, separately named compatibility mode.

## Start MycoCommander

Requirements: macOS and Node.js 22.12.0 or newer.

```bash
npm install
npm run check
npm start
```

Open http://127.0.0.1:4317.

By default, the local browser can see `~/Projects` and the MycoCommander repository itself. It cannot browse the rest of your home folder or the full disk. To approve additional roots, set `MYCO_APPROVED_DIRS` to a colon-separated list of absolute paths before starting:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects:$HOME/mycocommander" npm start
```

The first web milestone supports local service status, approved-folder browsing, and preview of small text files. Hidden files, common dependency/build caches, and sensitive filenames are excluded.

The service binds only to `127.0.0.1`, accepts GET requests only, and does not expose a remote tunnel, execute shell commands, write or delete files, install packages, push Git, or deploy projects. Symlinks resolving outside an approved root are rejected. Text previews are limited to 512 KB.

## Optional upstream compatibility

The MIT-licensed upstream Desktop Commander MCP engine remains installed as an optional compatibility path:

```bash
npm run start:upstream
npm run start:remote
```

These commands use the upstream project/service. They are not the default MycoCommander service. MycoMind-owned remote pairing, ChatGPT connector integration, audited write approvals, and controlled command execution are not yet implemented.

## Roadmap

1. [x] MycoCommander-owned local web interface.
2. [x] Read-only approved workspace browser and text preview.
3. [ ] Tests for HTTP routes, origin checks, and file preview restrictions.
4. [ ] MycoCommander-owned approval queue and audit log.
5. [ ] Explicitly approved write operations, each scoped to one project.
6. [ ] Independent authenticated remote pairing and MycoMind connector.
7. [ ] Command execution only after approval design and isolated-workspace validation.

## License

MycoCommander integration code is developed in this repository. The upstream Desktop Commander dependency is MIT-licensed; see its repository for upstream notices.


## Local approval queue

The local web interface includes an approval queue backed by an append-only JSONL audit log at ~/.mycocommander/audit/approval-events.jsonl (override with MYCO_AUDIT_LOG for isolated testing).

Proposals record the requested operation, target, project, and reason. Approving or denying appends a separate decision event; the original proposal is never rewritten. Decisions are records only: this milestone does not execute shell commands or modify workspace files. The web service remains bound to 127.0.0.1; API writes are limited to creating proposals and recording one-time decisions.
