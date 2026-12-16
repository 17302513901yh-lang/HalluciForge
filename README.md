# HalluciForge
Turn speculative AI ideas into testable, evidence-led innovation.

**Built for humans. Optimized for agents. Open to everyone.** MIT, local-first, model- and domain-independent.

## Experimental MVP
Five tools share one pure core across SDK, CLI and experimental legacy stdio MCP. The caller (human or AI) supplies observations, hypotheses and measurements. The engine does not generate ideas with an embedded model or authenticate external sources. No credentials, network calls, automatic code execution or paid API.

| Tool | Purpose |
| --- | --- |
| hf_capture | Convert an observation and proposed explanation into a portable unverified dossier |
| hf_plan | Declare falsifiable numeric tests before collecting evidence |
| hf_record | Append attributed measurements with source, method and exact unit |
| hf_assess | Surface missing tests, self-reports, support and counterevidence |
| hf_compare | Compare competing hypotheses without claiming a winner |

## Local use
Requires Node.js 22+; no runtime dependencies.
```sh
npm test
node src/cli.mjs tools
echo '{"id":"h1","domain":"education","observation":"long practice sessions","claim":"shorter sessions improve completion","proposer":"researcher"}' | node src/cli.mjs hf_capture
node src/cli.mjs mcp
```
For MCP clients configure the command `node` with arguments `["/absolute/path/to/HalluciForge/src/cli.mjs","mcp"]`. Experimental legacy protocol (2025-11-25 and earlier); client conformance and modern protocol support are not yet established. No npm or registry release is claimed.

SDK: `import { run } from "./src/core.mjs";` then `run("hf_capture", input)`. Pass returned dossier into the next call; the server does not retain state.

## Trust boundaries
Reported support is not truth. Caller-supplied identity and source are not authenticated; distinct observer labels do not establish actual independence. Every assessment returns verified:false. No autonomous high-risk experiments. Use qualified review where necessary. Hypothesis comparison is only comparable under identical declared tests; it does not establish experimental comparability or novelty.

## Related projects
[Reverseport](https://github.com/laaielichter/Reverseport) and [Godotwright](https://github.com/laaielichter/Godotwright) are independent MIT projects and potential optional integration partners, not dependencies. No runtime integration has been verified.

## Roadmap
Independent evidence adapters and authentication, hypothesis generation/refinement with caller-selected models, qualitative evidence, reproducible benchmark harnesses, modern MCP interoperability and optional Reverseport/Godotwright adapters. Keep integrations optional and prove utility across domains before claiming improvement.

[Research and design notes](docs/research.md) · [MIT](LICENSE)
