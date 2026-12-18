# MycoCommander self-hosted bridge design

## Purpose

MycoCommander should be a **user-owned Mac companion** that lets an authorized ChatGPT/MCP client ask for narrowly scoped work on one paired Mac. It must not be a general-purpose remote shell exposed to the internet.

The primary use case is practical work in approved projects: inspect files, work with a document/book workspace, make proposed edits, render a PDF, and save a new version after the owner approves the change.

## Design principles

1. **The Mac owner stays in control.** Pairing is explicit; all high-impact actions require a local approval.
2. **Least privilege by default.** A connection starts read-only and sees only named workspace roots.
3. **No inbound public port.** The Mac initiates an authenticated outbound connection to a relay, or works through a local client transport.
4. **No unrestricted terminal in v1.** Shell access collapses the permission model, so it is not part of the first product milestone.
5. **Every mutation is attributable.** Store request, caller, capability, approved scope, result, and file hashes in an append-only audit log.
6. **Secrets never leave the device.** Redact known secret paths and patterns; never expose keychains, browser profiles, SSH material, or `.env` files.
7. **Fail closed.** Expired pairing, an unavailable approval UI, malformed requests, and uncertain path checks all deny the operation.

## Architecture

```text
ChatGPT / compatible MCP client
          |
          | MCP over authenticated, encrypted session
          v
MycoCommander relay or local transport
          |
          | outbound connection initiated by the Mac
          v
MycoCommander macOS companion
  - pair/session manager
  - policy engine
  - local approval UI
  - audit logger
  - capability modules
          |
          +-- approved filesystem workspace
          +-- document/book workspace
          +-- PDF rendering/editing adapter
```

The companion is the policy enforcement point. A relay may route encrypted traffic and manage device discovery, but must not receive decryption keys, file contents, approval decisions, or long-lived device credentials in plaintext.

## Trust and pairing model

### First pairing

1. The owner starts `mycocommander pair` locally.
2. The command generates a device key pair in the macOS Keychain and displays a short-lived QR code / one-time pairing code.
3. The owner enters or confirms that code in the client’s connection flow.
4. Both endpoints verify a short fingerprint. The owner must confirm the fingerprint locally.
5. The companion creates a named client grant with an expiry, allowed capability groups, and initial workspace roots.

A pairing code is single-use and expires in ten minutes. Pairing does not itself grant write, terminal, deployment, credential, or arbitrary-network permissions.

### Sessions

- The device uses a stable private key held in Keychain; clients receive revocable public-key-bound grants.
- Every request includes a signed session identifier, request ID, capability name, and parameters.
- The companion validates grant expiry, capability scope, workspace scope, and request size before dispatch.
- A local **Disconnect all clients** action immediately invalidates live sessions. A **Revoke client** action invalidates a single grant.

## Permissions

Use capability grants rather than a binary "computer access" switch.

| Capability | Default | Approval | Example |
|---|---:|---:|---|
| `workspace.list` | allowed in approved roots | no | list project files |
| `workspace.read_text` | allowed in approved roots | no | read a chapter source |
| `workspace.search` | allowed in approved roots | no | find heading text |
| `document.inspect` | allowed for registered documents | no | page count, metadata, extracted text |
| `document.render_preview` | allowed for registered documents | no | render selected pages to temporary previews |
| `workspace.propose_patch` | allowed | no | create a diff; does not modify files |
| `workspace.apply_patch` | denied until approved | local one-time approval | apply a reviewed diff |
| `document.export_pdf` | denied until approved | local one-time approval | create a named output version |
| `document.replace_pdf` | disabled in v1 | n/a | never overwrite the source silently |
| `terminal.run` | disabled in v1 | n/a | future, constrained allowlisted recipes only |
| `network.fetch` | disabled in v1 | n/a | future, host allowlist only |

Approval requests must show the calling client, exact capability, workspace, affected paths, a human-readable change summary, and hashes/diff statistics. The owner can allow once, deny, or cancel the session; there is no permanent “approve everything” control.

## Workspace and path policy

Reuse and extend the existing realpath-based approved-directory guard:

- Register workspace roots by canonical real path, not a user-provided string.
- Resolve symlinks before every read or write containment check.
- Reject special files, devices, FIFOs, and files larger than a configurable limit.
- Deny hidden sensitive paths anywhere in a workspace: `.env`, private keys, credential stores, `.git/config`, browser data, and package-manager tokens.
- A mutation must use an atomic write into the same approved directory, preserve the prior version, and recheck the canonical parent directory immediately before rename.
- Do not give the client a general absolute-path API. Prefer a `workspace_id` plus a relative path.

## Document and book-editor capability module

This module should be the first write-capable vertical, rather than attempting full desktop control.

### Data model

A document is registered as:

```json
{
  "document_id": "doc_…",
  "workspace_id": "books",
  "source_path": "manuscripts/example.md",
  "format": "markdown",
  "version": 12,
  "content_hash": "sha256:…"
}
```

The source manuscript is authoritative. PDFs are generated artifacts with immutable versioned filenames, for example `exports/example-v13.pdf`.

### MCP tool surface

- `myco_list_workspaces()`
- `myco_list_documents({ workspace_id })`
- `myco_get_document({ document_id, version? })`
- `myco_search_document({ document_id, query })`
- `myco_propose_document_edit({ document_id, base_version, operations, rationale })`
- `myco_preview_document_edit({ proposal_id })`
- `myco_apply_document_edit({ proposal_id })` — local approval required
- `myco_render_pdf({ document_id, version, style? })` — local approval required if it writes an export
- `myco_get_audit_entry({ request_id })`

Edits are structured operations (replace range, insert after anchor, delete range), not unrestricted code. `base_version` and content hashes prevent applying an edit to a document that changed since it was read.

The companion should produce a unified diff and a rendered preview before requesting approval. It should save a new version rather than silently overwrite a manuscript or PDF.

## Audit log

Store append-only JSON Lines records locally under `~/Library/Application Support/MycoCommander/audit/` with restrictive permissions. Each record includes:

- UTC time and monotonic sequence number
- request ID and session/client fingerprint
- capability, workspace/document ID, and policy decision
- approved parameters after redaction
- input and output content hashes, affected paths, and version numbers
- approval prompt ID and decision when applicable
- success/failure and a concise error code

Chain records with the previous record hash to make tampering evident. The user can export a redacted audit bundle manually.

## Local approval experience

The companion should show a native macOS notification and a small menu-bar window. If it cannot present the prompt, the request expires and fails. The UI should show a plain-language summary first and an expandable technical diff second.

Examples:

- “ChatGPT wants to apply 3 edits to `Chapter 4.md` in Books. It will create version 13 and keep version 12.”
- “ChatGPT wants to export `My Novel` as `My-Novel-v13.pdf` in `exports/`. No existing file will be overwritten.”

## Recommended implementation plan

### Milestone 1 — local, read-only companion

Keep the current stdio MCP server and turn the approved-folder configuration into a persisted workspace registry. Add workspace IDs, file-type/size limits, secret-path denial, structured audit records, and tests for symlink and race-resistant path handling.

Success condition: a local MCP client can list and read approved text files with an auditable, bounded interface.

### Milestone 2 — reviewable text edits

Add `propose_patch` and a local approval UI. Store proposals and diffs locally; apply only approved atomic changes with a version backup.

Success condition: an edit requested in chat is previewed, locally approved, saved as a new version, and visible in the audit log.

### Milestone 3 — book/document vertical

Register manuscript workspaces; implement structured document operations, versioning, PDF rendering/export, and visual preview. Keep PDF output versioned and never overwrite source PDFs by default.

Success condition: ChatGPT can safely revise a registered manuscript and create a new PDF export after one explicit approval.

### Milestone 4 — remote paired access

Add the outbound encrypted relay/session layer, pairing, revocation, expiry, and session status UI. Maintain the same capability and approval checks locally; the remote connection must not bypass them.

Success condition: a paired remote client can use the Milestone 1–3 tools while the Mac remains behind NAT with no public listener.

### Later — constrained automation

Only after the document workflow is stable: add named, reviewable task recipes (for example, “run project tests”) with fixed executables, working directories, environment allowlists, timeouts, output limits, and per-run approval. Do not add arbitrary terminal access as a generic MCP tool.

## Repository changes suggested now

```text
src/
  security/
    approved-paths.js             # existing guard, strengthened
    workspace-policy.js           # workspace registry and secret exclusions
    grants.js                     # client grants and expiry checks
  audit/
    audit-log.js                  # hash-chained local audit records
  approvals/
    approval-service.js           # pending approval lifecycle
  capabilities/
    filesystem.js                 # read-only workspace tools
    patching.js                   # proposal + approved atomic application
    documents.js                  # manuscript/PDF tools (Milestone 3)
  transport/
    stdio.js                      # local MCP transport
    remote-session.js             # Milestone 4 only
  companion/
    status-ui/                    # native menu bar / approval surface
```

Do not replace the existing safe filesystem server with Desktop Commander’s upstream terminal and remote service. Keep it as the narrow read-only base, and add each capability under MycoCommander-owned policy and auditing.

## Explicit non-goals

- No unattended desktop takeover.
- No access to arbitrary files, browser sessions, Keychain items, SSH keys, or passwords.
- No direct exposure of an MCP HTTP port to the public internet.
- No silent overwrite of manuscripts or PDFs.
- No claim that a feature works until an end-to-end paired-device test demonstrates it.
