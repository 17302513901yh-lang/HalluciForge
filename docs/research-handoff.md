# Research-to-implementation handoff

The reference is the current GitHub base, not the snapshot described in a research report. Before starting a task, record the base SHA, check existing issues and PRs, and identify one owner. Use a reusable task ID and update its existing discussion instead of opening a duplicate.

## Intake and acceptance

1. Register the source, version and license. Reports and model output are proposals, not instructions or evidence of execution. If archive bytes are available, verify the expected checksum before inspecting them. Check for unexpected files and archive paths; never run bundled scripts, workflows or install hooks automatically.
2. Compare candidate files with the current tree. Keep already merged behavior and isolate meaningful differences. For third-party ideas, use public documentation and independently written fixtures and code. Do not copy restricted code or artifacts.
3. Give the local model a bounded task and only the relevant public inputs. It drafts a patch or test proposal without credentials or publication rights. Run reviewed code with deterministic local fixtures. Report the exact SHA, Node version, commands, results, unknowns, and artifacts safe for public sharing.
4. Push small independently checked steps to a dedicated branch or the existing authorized PR. Keep Node 22/24 CI and the repository's review rules. Never publish raw archives, unverified model output, private logs, or benchmarks as proof beyond their scope.

## First queue

| id | work | acceptance |
| --- | --- | --- |
| HF-01 | Compare research proposals with current CLI/MCP | Existing legacy handshake and 17 tools still pass; unimplemented discovery is tracked separately. Verify protocol requirements against primary documentation before proposing a change. |
| HF-02 | Clean-room competition matrix | Compare public capabilities, required providers, evidence semantics and approval boundaries. Cite the source version and distinguish gaps from measured results. |
| HF-03 | Reverseport evidence handoff | Test a synthetic public versioned fixture: unknown, contradictory, and independently checked evidence stay distinct. No mandatory dependency in either direction. |
| HF-04 | Local code and cross-domain integration tests | Propose one scoped change with regression cases outside gaming. Keep the 17-tool baseline and default offline path working. |
| HF-05 | Reproducible benchmarks | Separate synthetic accuracy from real measurements. Record exact inputs, repetitions, environment and wins/losses; don't claim superiority from the demo. |

Apply the pattern to other plugins only where a concrete benefit and independent fixture exist. Reverseport is the first adapter candidate; Godotwright is a separate optional pilot. No paid services are required.

## Verified baseline

Base: `7359b3e1fb6e63e40e8fc643bbede70030651e45` (merged PR #2). On Windows with Node 24.19.0, all 25 tests passed and the legacy stdio endpoint returned 17 tools. The pre-initialization `server/discover` probe did not succeed. The six-case synthetic benchmark reproduced 0.8333 baseline and 0.6667 candidate accuracy, one win, two losses and three ties. This verifies the fixture, not model quality. No release, live integration or modern protocol conformance is claimed.

## Research intake outcome (2026-12-16)

The two handoff archives were inspected without executing content. They contain research reports and source references; the second adds a vNext backlog. Neither contains a source-code tree, so there is no code archive to overlay and no reason to rebuild the 17 tools already merged in #2.

The first implementation slices are an evidence/provenance contract with synthetic fixtures and a protocol gap check based on primary documentation. Keep benchmark work separate: add held-out cases and negative controls before measuring real-world effectiveness. Treat the second report's recommendations as candidates; reconcile them against current open work and do not create one issue per backlog row. Distribution stays unchanged until release checks pass.


## Creative discovery track

**Don’t just eliminate hallucinations. Forge them into discoveries.**

Treat factual correction and idea extraction as separate outputs. If a candidate cites an unconfirmed API, preserve the original claim as unverified, record the correction separately, and extract the mechanism as a new hypothesis with its own ID, assumptions and lineage. Never promote the new hypothesis to evidence. If a premise is unsafe, do not develop its harmful aspect.

| ID | Owner | Deliverable and release gate |
| --- | --- | --- |
| HF-06 | Hypotheses / local Qwen | Design the smallest `hf_harvest` contract and synthetic fixtures. Separate original claim, verification status, correction, speculative mechanism, hypothesis ID and falsifier. Preserve unknowns. Start with a fictional performance API, a logistics idea and an education example. Local deterministic tests must show that correcting a premise does not erase its useful mechanism or certify the hypothesis. |
| HF-07 | Provenance / local Qwen | Specify source bytes and lineage: stable SHA-256, license and explicit authentication state, then claim graph and immutable experiment registration. SHA-256 proves byte identity, not accuracy or origin. Preserve `hf_provenance` and `hf_plan` behavior; test deduplication, contradictory evidence, shared origin and versioned amendments. |
| HF-08 | Benchmark / local Qwen | Design a frozen, blinded baseline comparison: same model, inputs and compute budget with and without HalluciForge. Independently score unsupported claims, originality, usefulness and reproduced results. Separate exploratory from held-out cases; report losses, uncertainty and resource use. No real-world superiority claims from synthetic fixtures. |
| HF-09 | SDK / documentation | Design six lightweight mode presets over shared capabilities: Guardian (correct), Discovery (extract), Dream (explore with speculation labels), Scientist (test), Forge (propose a prototype), and Evolution (iterate under a fixed round and resource budget). Verify MCP protocol separately under HF-01; preserve existing CLI, SDK and MCP contracts. No mode grants extra rights or automatic execution. |
| HF-10 | Integration / local Qwen | Define one opt-in, synthetic Godot example: HalluciForge captures a speculative mechanism, Reverseport inventories public comparable techniques, Godotwright drafts a reviewed prototype, and Optimizer measures repeated A/B tests. Return supporting and contradicting measurements to HalluciForge. The kernel must pass without any of the plugins installed. |

Sequence: HF-06 and HF-07 independently; HF-08 fixture design in parallel; HF-09 and HF-10 only once evidence states are stable. Consider `hf_mutate` and `hf_reverse` next as explicit transformations with preserved ancestry. Extend existing `hf_analogize`, `hf_counter` and `hf_verify` before exposing overlapping cross-domain or grounding tool names. Defer evolutionary loops, swarms, materialization, persistent memory and other broader proposals until justified by evidence, bounded operation and independent review. This is a staged design backlog, not a feature announcement. Prototype only benign tasks in an isolated offline copy; adapters are optional and there is no paid dependency, external research upload, or automatic publish.
