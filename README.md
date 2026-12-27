# MycoCommander

**A personal, self-hosted Mac control agent built around the Model Context Protocol (MCP).**

MycoCommander is the foundation for a Desktop Commander-style tool that will connect ChatGPT and MycoMind to an explicitly approved Mac workspace.

## Current implementation

The primary implementation is the MycoCommander-owned, permission-scoped companion. The upstream Desktop Commander package remains an optional legacy integration and is not used by the native companion or HTTP bridge.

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

## Run the MycoCommander-owned local MCP server

```bash
export MYCO_WORKSPACES='[{"id":"projects","label":"Projects","path":"/Users/you/Projects"}]'
npm start
```

The default command starts the MycoCommander-owned, read-only STDIO companion. It does **not** launch Desktop Commander. The available tools are `myco_list_workspaces`, `myco_list_workspace_directory`, and `myco_read_workspace_text`.

For a local MCP client that needs Streamable HTTP instead of STDIO, use the authenticated loopback server described below. The upstream Desktop Commander engine remains optional and is available only through the explicitly named `npm run start:upstream` command. Its remote service is available only through `npm run start:upstream:remote`; neither is part of the MycoCommander-owned connection.

## MycoCommander-owned HTTP MCP bridge (read-only)

The native HTTP bridge exposes the same read-only workspace tools over MCP Streamable HTTP. It binds to loopback only; it never opens a public listener.

```bash
export MYCO_WORKSPACES='[{"id":"projects","label":"Projects","path":"/Users/you/Projects"}]'
export MYCO_REMOTE_TOKEN="$(openssl rand -hex 32)"
npm run start:http
```

The endpoint is `http://127.0.0.1:4392/mcp`; the health check is `http://127.0.0.1:4392/health`. Every MCP request requires `Authorization: Bearer $MYCO_REMOTE_TOKEN`. Configure `MYCO_REMOTE_ALLOWED_HOSTS` with the exact host header(s) used by your local tunnel if they differ from the loopback defaults.

To make this reachable remotely, use an outbound-only Cloudflare Tunnel (or another authenticated tunnel) to the loopback endpoint. Do not bind this server to a LAN or public interface. Keep the token out of source control and shell history; production pairing, device-key storage, token rotation/revocation, and a ChatGPT OAuth-compatible authorization flow are still required before this should be treated as a production remote-control connection.

**This milestone is intentionally read-only.** It does not expose terminal, arbitrary file writes, keyboard/mouse control, or GUI automation. Those capabilities require a separate local approval system and dedicated end-to-end tests.

## MycoCommander-owned companion (recommended starting point)

`npm run start:companion` runs the MycoCommander-owned STDIO MCP surface. It is **local and read-only**: it exposes only explicitly registered workspaces, blocks common secret paths, limits text reads to 2 MiB, and appends local audit records. It does not open a network listener, edit files, execute shell commands, or provide remote pairing.

Configure workspaces with a JSON environment value. The workspace ID is what the MCP client uses; the absolute path is never returned by the list command.

```bash
export MYCO_WORKSPACES='[{"id":"books","label":"Book drafts","path":"/Users/you/Projects/Books"}]'
npm run start:companion
```

The initial tool set is:
- `myco_list_workspaces`
- `myco_list_workspace_directory`
- `myco_read_workspace_text`

Audit records are written locally to `~/Library/Application Support/MycoCommander/audit/` by default. Set `MYCO_AUDIT_DIR` only to a local, owner-controlled directory. See [`docs/SELF_HOSTED_BRIDGE_DESIGN.md`](docs/SELF_HOSTED_BRIDGE_DESIGN.md) for the permission model and the planned approval-gated editing and document workflow.

## Read-only approved-folder MCP mode

A separate, minimal MCP server is available for testing filesystem access without enabling the upstream terminal or write tools.

Set `MYCO_APPROVED_DIRS` to one or more absolute directories, separated by the platform path delimiter, then launch:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects" npm run start:safe-filesystem
```

This server exposes only:
- `safe_list_directory`
- `safe_read_file`

It refuses to start when no approved directory is configured. It is intentionally separate from the native companion and the optional upstream engine. This read-only server is an initial permission boundary, not an OS sandbox; do not expose it to an untrusted network or treat it as protection against local filesystem races.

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
4. [ ] Add explicit approval for writes, shell execution, installs, deletes, Git pushes, and deployments.
5. [ ] Add a lightweight Mac status/control interface.
6. [ ] Test on a dedicated project workspace before granting broader access.

## License

MycoCommander integration code is being developed in this repository. The upstream Desktop Commander dependency is distributed under the MIT License; see its repository for the upstream license and notices.
