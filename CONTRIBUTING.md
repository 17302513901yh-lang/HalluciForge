# Contributing to HalluciForge

Thanks for helping build HalluciForge. Please read [AGENTS.md](AGENTS.md) first: it is the contract for both agents and people. In short — keep the core deterministic, local, model- and domain-independent; no invented measurements or sources; explicit uncertainty, provenance and counterevidence; no auto-execution and no mandatory paid API; CLI and MCP share one dispatcher.

## Prerequisites

- Node.js **22 or newer** (`node -v`; see `engines` in `package.json`).
- npm (ships with Node). There are no runtime dependencies to install.

## Fork and set up

```sh
git clone https://github.com/<your-account>/HalluciForge.git
cd HalluciForge
node -v
npm test
```

`npm test` runs `node --test` over `test/`. No `npm install` step is needed.

Other checks in `package.json`:

```sh
npm run pack:check   # exact archive, offline install, SDK, CLI and MCP
npm run hooks:check  # reports which local coding-agent CLIs are installed
```

`npm run mcp:check` is optional and takes the folder where `@modelcontextprotocol/client` and `@modelcontextprotocol/sdk` are installed as its argument:

```sh
npm run mcp:check /path/to/mcp-clients
```

## Make a change

1. Create a branch from `main` (for example `fix/short-description`).
2. Comment on the issue you want to take first, with the cause you found and the shape of the fix; one issue per PR.
3. Keep the change small and scoped. Add a focused regression test in `test/` (and a cross-domain fixture when the behaviour is domain-independent).
4. If you add or change a tool, keep the CLI and MCP dispatcher in sync, update `docs/tools.md` and the generated catalogues, and verify the documented examples against the current CLI.
5. Use synthetic inputs in examples. Never present synthetic or local results as real-world verification.

## Before you open a PR

- [ ] `npm test` passes (or you state exactly which checks failed and why).
- [ ] `npm run pack:check` passes.
- [ ] Any command or output you pasted into docs was actually run on this checkout.
- [ ] No secrets, personal data or local absolute paths in the diff.
- [ ] Do not edit `CHANGELOG.md` — the maintainer adds the entry with credit when the PR is merged.
- [ ] Do not weaken CI to make a check pass.
- [ ] Describe the root cause, the files changed, and how you verified the fix.

Open the pull request against `main` and link the issue it resolves. Reviews focus on correctness first; a maintainer reproduces the bug and checks the fix before merging.
