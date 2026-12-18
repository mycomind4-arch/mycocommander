# MycoCommander

**A personal, self-hosted Mac control agent built around the Model Context Protocol (MCP).**

MycoCommander is the foundation for a Desktop Commander-style tool that will connect ChatGPT and MycoMind to an explicitly approved Mac workspace.

## Current implementation

This first milestone bootstraps the project around the MIT-licensed upstream Desktop Commander MCP engine instead of reimplementing its mature local tools.

The upstream engine currently provides:
- Terminal commands and long-running process sessions
- File and directory operations
- Search and surgical text editing
- Process inspection and management
- MCP connectivity for compatible clients

Upstream project: https://github.com/wonderwhy-er/DesktopCommanderMCP  
Upstream license: MIT  
This project is an independent integration effort and is not affiliated with the upstream author.

## Requirements

- macOS
- Node.js 22.12.0 or newer
- npm

## Install

```bash
npm install
npm run check
```

## Run the local MCP server

```bash
npm start
```

This starts the upstream Desktop Commander MCP server over standard input/output (stdio). Connect a compatible local MCP client to the command `npm start` from this repository.

For the upstream Claude Desktop setup helper, run:

```bash
npm run setup:upstream
```

That helper configures Claude Desktop, not ChatGPT. ChatGPT's remote MCP connection and MycoMind integration are separate milestones and are not claimed to work yet.

## Connect your Mac to ChatGPT (remote mode)

MycoCommander includes the upstream Desktop Commander Remote Device launcher. This is the fastest available route to a working ChatGPT-to-Mac connection while we build a MycoCommander-owned remote service.

After installing dependencies on the Mac, start the authenticated remote device with:

```bash
npm run start:remote
```

On first launch, the upstream service opens an OAuth device-authorization flow. Confirm the displayed code, sign in, and authorize the computer. Then open [Desktop Commander Remote MCP](https://mcp.desktopcommander.app) and follow its ChatGPT connection instructions. Keep the local remote process running while you want ChatGPT to control the Mac.

This gives the remote client the upstream Desktop Commander tools, including file operations, terminal/process sessions, and editing, running locally as the macOS user. It is powerful access: protect the ChatGPT account and remote-device account, review destructive commands, and stop the local process when you do not want remote access.

**Important distinction:** this remote route uses the upstream Desktop Commander remote service and account, not a MycoMind-owned bridge. The separate read-only server remains a local test mode. A native MycoCommander ↔ MycoMind connector and independently operated remote transport are still future work.

## Read-only approved-folder MCP mode

A separate, minimal MCP server is available for testing filesystem access without enabling the upstream terminal or write tools.

Set `MYCO_APPROVED_DIRS` to one or more absolute directories, separated by the platform path delimiter, then launch:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects" npm run start:safe-filesystem
```

Folders selected in the safe folder picker are used automatically the next time this server starts. `MYCO_APPROVED_DIRS` remains available for unattended or scripted launches.

This server exposes only:
- `safe_list_directory`
- `safe_read_file`

It refuses to start when no approved directory is configured. It is intentionally separate from `npm start`, which still launches the upstream Desktop Commander engine. This read-only server is an initial permission boundary, not an OS sandbox; do not expose it to an untrusted network or treat it as protection against local filesystem races.

## Safe folder picker

On macOS, run `npm run config:ui` and open the printed `127.0.0.1` link. It is protected with a one-time random URL token and binds only to your local machine. Click **Choose a folder** to use the native macOS picker; selected folders are saved in `~/.mycocommander/config.json` with owner-only permissions. This UI adds read scope only—it does not enable writes, shell access, or remote networking.

## Local write approvals

The safe filesystem server stays read-only. The new permission store is a foundation for future write tools: a client can propose a text write, but it cannot apply it until you approve its request locally with `npm run approve:write -- <request-id>`. Approval records are stored in `MYCO_STATE_DIR` (default `~/.mycocommander`), mode 0700/0600, and are consumed after one use. This is a deliberate human checkpoint—not a substitute for macOS permissions or an OS sandbox.

## Security

MycoCommander can expose powerful local capabilities. Treat terminal execution as privileged access.

- Do not expose a local MCP stdio process directly to the public internet.
- Configure the upstream `allowedDirectories` setting to the smallest set of folders needed.
- Review commands before execution; never assume an AI-generated shell command is safe.
- Keep credentials, SSH keys, browser profiles, and secrets outside approved workspaces.
- Do not enable unattended destructive actions.
- Remote access must use authenticated pairing, encrypted transport, scoped permissions, and an audit trail before it is enabled.

The upstream engine's directory allowlist does not by itself sandbox terminal commands. It is not a complete security boundary.

## Roadmap

1. [x] Establish the independent MycoCommander repository and upstream engine dependency.
2. [ ] Add a MycoCommander-owned configuration and permission layer.
3. [ ] Add authenticated remote pairing for ChatGPT and MycoMind.
4. [x] Add a local, single-use approval ledger for proposed file writes.
5. [ ] Add explicit approval for shell execution, installs, deletes, Git pushes, and deployments.
5. [ ] Add a lightweight Mac status/control interface.
6. [ ] Test on a dedicated project workspace before granting broader access.

## License

MycoCommander integration code is being developed in this repository. The upstream Desktop Commander dependency is distributed under the MIT License; see its repository for the upstream license and notices.
