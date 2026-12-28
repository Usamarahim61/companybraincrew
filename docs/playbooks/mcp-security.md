# MCP Security Playbook

- [ ] `node .companybraincrew/brain.mjs scan .mcp.json` reports nothing high.
- [ ] Every server is pinned to an exact version, never `@latest`.
- [ ] Access is limited by an option that the server documents, and a test write was refused. For the filesystem server that is the `--read-only` argument; it ignores a `READ_ONLY` environment variable.
- [ ] `mcp-server-git` can commit and change branches. Leave it out if the agent only needs to read.
- [ ] Each server has its own token with the least access, separate for each environment.
- [ ] Secrets come from environment variables, and the real `.mcp.json` is not committed if it holds any.
- [ ] Destructive tools need a person's approval.
- [ ] No single agent combines private data, untrusted input and a way to send data out.
