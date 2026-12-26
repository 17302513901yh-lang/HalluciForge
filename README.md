# HalluciForge

**Catch what your agent made up. Keep what was worth inventing.**

[Website](https://laaielichter.github.io/HalluciForge/) · [Set up your agent](docs/agents.md) · [Guide](docs/guide.md) · [Benchmarks](docs/benchmarks.md) · [Compared](docs/competition.md) · [Changelog](CHANGELOG.md)

Agents report tests that never ran, quote text that is not in the source, and call functions that do not exist. HalluciForge compares those claims with what really happened. When something turns out to be invented, it helps you find out whether the need behind it is real.

It runs on your computer, needs no model, key or network, and works with any agent and any LLM. MIT, no dependencies.

```text
$ node src/cli.mjs audit examples/session.json      (shortened)

OK       I added the rate limiter in `src/limiter.ts`.
WRONG    All 88 tests pass
         The last test run failed (2 failed, 86 passed). The exit code was hidden by the shell line.
WRONG    the build succeeds.
         src/index.ts changed after the last build run. Run the build again on the final version.
UNPROVEN Pushed to `main`.
         The records contain no push command.
NOT JUDGED The limiter follows the design document.
```

## Start

Try the published CLI with Node.js 22 or newer, without cloning the repository. Save the [synthetic example session](https://raw.githubusercontent.com/laaielichter/HalluciForge/v0.4.0/examples/session.json) as `session.json`, then open a terminal in that folder:

```sh
npx halluciforge@0.4.0 audit session.json
```

This reports two contradicted claims (the failed tests and stale build), one unproven push, and an intentional exit code of 1. The first run may download the package; the audit itself runs locally without a model or API key.

Claude Code, with a skill, the tools and a check on every final message:

```text
/plugin install halluciforge --marketplace laaielichter/halluciforge
```

Check a report against the changes too (from a clone, until the next release):

```sh
git add -N . && git diff HEAD > change.patch
node src/cli.mjs audit session.jsonl --diff change.patch
```

Any other MCP client: clone this repository and start `node /path/to/HalluciForge/src/cli.mjs mcp --tools essential`. [Setup for Codex, Cursor, VS Code, Gemini CLI and agents without MCP](docs/agents.md).

This source is version 0.5.0, with 36 tools. [npm](https://www.npmjs.com/package/halluciforge?activeTab=versions) shows which version is published.

## What it checks

| When | Tool | What you get |
| --- | --- | --- |
| Before "done" | `hf_audit_report` | Each statement in your report against the steps you took: failed, never ran, ran before the last edit, ran partly, never pushed, not mentioned. With a `git diff` also: functions that were never made, other files that changed, and tests or CI steps that were quietly weakened. |
| Before a quote | `hf_check_quotes` | Found, altered (with the changed words), stitched, wrong source or not found. Numbers are compared across notations. |
| Before a tool call | `hf_check_calls` | Invented tools and arguments, wrong types, one name on two servers, ids that nobody mentioned. |
| Before using a name | `hf_check_refs` | Whether a function, file, package, DOI or case number is in the list of real names, or merely unknown. |
| At a handoff | `hf_check_handoff` | Doubt that disappeared, numbers that were added and warnings that were dropped between two agents. |
| When unsure | `hf_group_answers` | Whether repeated answers agree. Agreement is reported as repeatable, not as true. |

`halluciforge scan <folder>` also finds imports that nothing declares, in JavaScript, TypeScript and Python. It is offline.

## What it does with an invention

A false statement stays false. The need behind it can still be useful: in 2025 the music site Soundslice [built a feature](https://techcrunch.com/2025/07/09/chatgpt-hallucinated-about-music-app-soundslice-so-often-the-founder-made-the-lie-come-true) because ChatGPT kept sending people there for it.

| Step | Tool | What you get |
| --- | --- | --- |
| Collect | `halluciforge misses` | Every function, option, tool, command or package in a session that turned out not to exist, read from the error messages. Also from Godot. |
| Rank | `hf_mine` | A decision for each: guard, build candidate, add alias, document, fix the source, correct a misconception, verify or drop, watch. Shows when agents had only read the name somewhere. |
| Work out | `hf_forge` | Questions with a stop rule, and for code a failing test you can save and run. |
| Decide | `hf_gate` | Which conclusions rest on something unproven, and which single check frees the most work. |

```text
guard            react-codeshift           Never install it.
build_candidate  batch_rename, bulkRename  Work it out with hf_forge and test the need with a real user.
add_alias        read_file                 Accept the name as an alias of get_file.
```

See the whole road in one run, with made-up data: `node examples/invention.mjs`. [From a mistake to a tested idea](docs/discovery.md).

Invented package names always get `guard`, however often they come back: attackers register the names that models repeat.

## How well it works

The report check reads English and Dutch with fixed rules. It was measured on two benchmarks written by other people, once on each test part, after the rules were fixed:

| Benchmark | Caught | Missed without a word | False alarms |
| --- | ---: | ---: | ---: |
| [claimcheck](https://github.com/clickmind/claimcheck): statements from real sessions, with their logs | 38 of 39 | 1 | 3 of 38 |
| [claimbench](https://github.com/harshvardhan60792/agent-claims-bench): planted lies on real commits, with the diff | 1,501 of 2,378 | 244 | 23 of 914 |

On 718 controlled cases with new wordings it had 97% precision and 85% recall, and missed none without a word. The target of 90% recall is not reached; Dutch lags behind English.

It does not find packages or library calls that do not exist, or a "refactor" that changes behaviour: that takes a registry, the library or a full test run. Free prose is harder too. On the maintainer's own last set it flagged 4 of 13 wrong statements in the first run and returned 7 as "not judged".

So treat a clean result as "nothing found", not as proof, and read the `unchecked` list. Typed claims have not been measured yet. [All results, conditions and how to repeat them](docs/benchmarks.md).

## Compared with other tools

HalluciForge compares words, numbers, names and records. It does not understand meaning.

- [LettuceDetect](https://github.com/KRLabsOrg/LettuceDetect) uses trained models and can judge whether a paraphrase follows from a source. Use it when you need that and can run a model.
- [SigMap](https://github.com/manojmallick/sigmap) indexes the symbols of a codebase in 38 languages. Use it to look up code; feed its names to `hf_check_refs` if you like.
- [truth](https://github.com/blasrodri/truth) also checks an agent's report with fixed rules and without a model. It reads the repository itself and knows the syntax of Rust, TypeScript, Python and Go. HalluciForge opens no files in its core, works from the log and diff that you pass, and also covers work without code.
- [Desire Path](https://github.com/intigraph/desire-path) records failed tool calls through hooks and ranks them. Its log is a good source of misses for `hf_mine`.

[24 projects compared, with measured gaps, also our own](docs/competition.md) · [What the research says, with sources](docs/hard-problems.md)

## Research that others can check

| When | Tool | What you get |
| --- | --- | --- |
| Sources or agents agree | `hf_evidence_graph` | Support that goes in a circle, ten reports with one origin, and what falls when one source is wrong. |
| You can check one thing | `hf_information_value` | The check that removes most doubt for its cost, and the checks that prove nothing. |
| A result is odd | `hf_unexpected_result` | Dull causes first. Only what is left becomes a question. |
| An idea changes | `hf_hypothesis_tree` | Its history. Counterevidence stays when the wording changes. |
| Before you conclude | `hf_discovery_report` | Missing steps, tests written after the run, results that were left out. |
| A mistake was found | `hf_regression_case` | A small case to replay after every change. |

None of them runs an experiment or calls something true.

## The other 21 tools

Write a hypothesis down before you test it, keep the evidence for and against it, and hand both to the next agent. The tools cover capturing and planning, recording measurements, competing explanations, provenance, novelty, calibration and paired comparisons. `hf_route` picks a short sequence for a goal.

[The guide](docs/guide.md) has every tool with examples you can run.

## Made for agents that work alone

- Every tool has an input schema and returns the same result for the same input.
- Records are plain JSON. Another agent or a person can read them in another worktree or session.
- HalluciForge runs no experiments, opens no network connection and gives no permission. Your host decides what an agent may do.

## Limits

- A reported source or reviewer is not authenticated. Two names can be one person.
- No result says that something is true. Dossiers always return `verified: false`.
- The MCP server is tested in CI with the official TypeScript clients. [Which other clients were tried](docs/agents.md#what-was-tested).

## Help build it

[Open issues](https://github.com/laaielichter/HalluciForge/issues) · [Architecture map](docs/architecture.md) · [Research notes](docs/research.md) · [Contract for agents and contributors](AGENTS.md)

Most useful right now: claim sets written by someone else, and reports from clients we have not tried. Thanks to [everyone who contributed](CHANGELOG.md#thanks).

## Related projects

[ReversePort](https://github.com/laaielichter/Reverseport) reverse engineers and ports software. [Godotwright](https://github.com/laaielichter/Godotwright) helps agents build Godot games. Both are separate; HalluciForge does not need them.

[MIT](LICENSE) © laaielichter
