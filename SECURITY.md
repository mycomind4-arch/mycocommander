# Security Policy

MycoCommander is intended to provide privileged access to a user's Mac. Security issues should be reported privately to the repository owner rather than posted with exploit details in a public issue.

## Current security posture

- The first milestone runs the upstream Desktop Commander MCP engine locally over stdio.
- The remote bridge is disabled and has not been implemented.
- The upstream directory allowlist is not a sandbox for shell commands.
- Do not expose the local process to an untrusted network.
- Do not use this project with unattended destructive permissions.

## Reporting

Until a dedicated security contact is configured, contact the repository owner through GitHub's private vulnerability reporting feature if it is enabled.
