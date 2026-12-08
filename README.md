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
