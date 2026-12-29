# Architecture map

Text-only map of HalluciForge 0.9.0, checked against the files in `src/`. All entry points call the same `run(name, args)` dispatcher.

```text
 SDK                         CLI (src/cli.mjs)
 import { run }              ├─ halluciforge <tool>          JSON on stdin ───────────► run()
   from "halluciforge"       ├─ halluciforge tools           src/tools.mjs, src/tool-formats.mjs
 (package exports            ├─ halluciforge mcp             src/mcp.mjs ─────────────► run()
  src/core.mjs)              │                                ├─ 2026-07-28: version in each request, server/discover
      │                      │                                └─ older: initialize first, or error -32002
      │                      ├─ halluciforge check <folder>  src/check.mjs ► src/workspace.mjs (starts git and Python, reads files)
      │                      │                                  ├─ src/python-names.py, src/script-names.mjs (names that do not exist)
      │                      │                                  ├─ src/packages.mjs (added packages; asks a registry only with --online)
      │                      │                                  └─► the same audit, with the diff and these facts
      │                      ├─ halluciforge audit <file>    src/transcript.mjs ──────► hf_audit_report
      │                      ├─ halluciforge hook <client>    src/stop-hook.mjs ──────► the same audit, with src/workspace.mjs in a git folder
      │                      ├─ halluciforge scan <folder>   src/import-scan.mjs (reads files, offline)
      │                      ├─ halluciforge names <file>    src/api-names.mjs ───────► hf_check_refs
      │                      ├─ halluciforge measure         reports of repeated runs ► hf_measure_check
      │                      └─ halluciforge misses <file>   src/transcript.mjs ► src/miss-extract.mjs
      └───────────────┬────────────────────────────────────────────────┘
                      ▼
 src/core.mjs  run(name, args): stateless, no network, no files
 ├─ hf_capture, hf_plan, hf_record, hf_assess, hf_compare, hf_harvest   (inline)
 ├─ hf_source_ingest ─────────► src/source-evidence.mjs
 ├─ hf_experiment_register ───► src/experiment-register.mjs
 ├─ checks and ideas ─────────► src/reality-tools.mjs  (schemas, validation in src/schema.mjs)
 │    ├─ hf_audit_report  ► src/report-audit.mjs ► src/report-claims.mjs (wording), src/execution-record.mjs (facts),
 │    │                                               src/diff-evidence.mjs, src/behaviour-diff.mjs (the diff, passed as text)
 │    ├─ hf_check_quotes  ► src/quote-check.mjs       ├─ hf_mine  ► src/miss-mining.mjs, src/miss-extract.mjs
 │    ├─ hf_check_calls   ► src/call-check.mjs        ├─ hf_forge ► src/idea-forge.mjs
 │    ├─ hf_check_refs    ► src/ref-check.mjs         └─ hf_gate  ► src/claim-gate.mjs
 │    ├─ hf_check_handoff ► src/handoff-check.mjs
 │    └─ hf_group_answers ► src/consensus.mjs         shared text helpers: src/text.mjs
 ├─ research ───────────────► src/research-tools.mjs  (schemas, validation in src/schema.mjs)
 │    ├─ hf_evidence_graph ► src/evidence-graph.mjs   └─ hf_information_value ► src/information-value.mjs
 │    ├─ hf_hypothesis_tree ► src/hypothesis-tree.mjs  └─ hf_unexpected_result ► src/unexpected-result.mjs
 │    └─ hf_discovery_report ► src/discovery-report.mjs  └─ hf_regression_case ► src/regression-case.mjs (replays the checks through run)
 ├─ agent ──────────────────► src/agent-catalog.mjs  (schemas) ► src/agent-tools.mjs, src/statement-tools.mjs
 ├─ ideas ──────────────────► src/idea-catalog.mjs   (schemas) ► src/idea-tools.mjs
 ├─ review ─────────────────► src/review-catalog.mjs (schemas) ► src/review-tools.mjs
 ├─ hf_finding, hf_migrate ─► src/findings.mjs
 ├─ hf_route with a need ───► src/tool-search.mjs, src/tool-asks.mjs     hf_use calls any tool through the same run()
 ├─ other names for a tool ─► src/tool-names.mjs
 └─ any other name ───────────► src/innovation.mjs  runInnovation()
                                ├─ hf_epistemic_split ► src/epistemic-split.mjs
                                └─ hf_provenance links ► src/evidence-links.mjs

 src/tools.mjs: 8 core + 13 innovation + 9 check and idea + 6 research + 13 agent + 11 idea + 5 review + 2 finding schemas + hf_use = 68 tools, and the --tools profiles
 src/paired-summary.mjs: internal helper for bench/frozen-pairs.mjs, not a tool
```

## Trust boundary

- Callers supply every input. The core validates and structures it, and never fetches, executes or stores anything.
- Assessments return `verified: false`. Reported support is not verification.
- The MCP server is a stdio transport over the same dispatcher, not a separate implementation. It opens no files.
- A client of revision 2026-07-28 names its version in every request. Without that, `initialize` must come before `tools/list` or `tools/call`; otherwise the server answers `-32002 "Initialize first"` (`src/mcp.mjs`).
- `audit` (with `--report` and `--diff`), `hook`, `scan`, `names`, `measure`, `misses`, `mine`, `replay` and `--ledger` read or write only the files you name on the command line.

## Check it yourself

```sh
node src/cli.mjs tools | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).length))'   # 68
echo '{"id":"h1","domain":"education","observation":"long practice sessions","claim":"shorter sessions improve completion","proposer":"researcher"}' | node src/cli.mjs hf_capture
node -e 'import("./src/core.mjs").then(m=>console.log(Object.keys(m)))'   # [ 'run' ]
npm test
```
