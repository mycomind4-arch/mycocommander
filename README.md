# MycoCommander

**An independent, local-first MCP server for ChatGPT and MycoMind.**

MycoCommander is its own project. It does **not** use Desktop Commander, its npm package, its remote service, its account, or its transport.

## Current milestone

MycoCommander includes two independent local interfaces: a stdio MCP server for compatible local hosts, and a browser dashboard for direct workspace management. Both use the same approved-directory filesystem tools.

The local stdio MCP server exposes controlled filesystem tools inside directories explicitly approved by the Mac owner:

- `list_directory` — list files and folders
- `read_file` — read UTF-8 text files
- `write_file` — create or update text files
- `create_directory` — create a directory
- `move_path` — move or rename a file/directory without overwriting
- `search_files` — bounded text search through approved directories

All filesystem paths must be inside configured approved directories. Symlink entries are not traversed during search. Search is bounded by file count and file size.

This is a local MCP stdio server. A compatible local MCP host launches it as a child process. A separate authenticated bridge is required for remote ChatGPT access; this repository does not pretend that a local stdio process is directly reachable from ChatGPT over the internet.

## Requirements

- macOS
- Node.js 22.12.0 or newer
- npm

## Install

```bash
npm install
npm run check
```

## Launch the local dashboard

Start the browser-based workspace dashboard on your Mac:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects:$HOME/MycoMind XX1" npm run dashboard
```

Then open `http://127.0.0.1:4327`. The dashboard supports browsing approved folders, reading and editing UTF-8 text files, creating folders, moving/renaming paths, and bounded text search. It binds only to `127.0.0.1` and is not exposed to your network. Writes are explicit actions in the UI.

This milestone excludes shell commands, process control, remote access, and GUI automation. It is a working local file workspace, not yet a full remote-computer-control product.

## Configure approved directories

Set one or more absolute directories. On macOS, separate multiple paths with a colon:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects:$HOME/MycoMind XX1" npm start
```

For a persistent local MCP host configuration, use the absolute path to this repository and set `MYCO_APPROVED_DIRS` in that host's environment. Example command:

```bash
MYCO_APPROVED_DIRS="$HOME/Projects" node /absolute/path/to/mycocommander/src/mycocommander-server.js
```

The server communicates over standard input/output. Do not print logs to stdout; MCP protocol messages use that stream.

## Security boundary

The approved-directory list is an application-level boundary, not an operating-system sandbox. It does not protect against every filesystem race or constrain unrelated processes. Keep approved roots narrow and do not include folders containing credentials, browser profiles, SSH keys, or private data unless required.

The first milestone deliberately does not expose arbitrary shell execution, unrestricted process control, remote access, or GUI automation. Those require separate permission and approval controls and will be added only after this local filesystem core is tested.

## Architecture

- MycoCommander-owned MCP server and tool implementations
- Node.js built-ins for filesystem operations
- MCP SDK for the protocol
- Zod for input validation
- No Desktop Commander dependency or service

## Next milestones

1. [x] Remove Desktop Commander dependency and launcher scripts.
2. [x] Implement independent local filesystem MCP tools.
3. [x] Add initial unit tests for path containment, symlinks, writes, moves, and search (execution still required on the Mac).
4. [x] Add a localhost-only browser dashboard for filesystem operations.
5. [ ] Add explicit per-action approval for terminal execution and process management.
6. [ ] Add authenticated remote transport for ChatGPT and MycoMind.
7. [ ] Add GUI/computer interaction only if required, with a visible approval boundary.

## License

MycoCommander-owned code in this repository is maintained as an independent project.
