<p align="center"><a href="https://laaielichter.github.io/HalluciForge/"><img src="https://laaielichter.github.io/HalluciForge/og.png" width="840" alt="An agent's report with its false statements marked in red: a refactor that changed an operator, a Python function that does not exist, a test that was removed and a misspelled package"></a></p>

<h1 align="center">HalluciForge</h1>

<p align="center"><b>Catch what your agent made up. Keep what was worth inventing.</b></p>

<p align="center">
<a href="https://www.npmjs.com/package/halluciforge"><img src="https://img.shields.io/npm/v/halluciforge?color=0a5ab8&label=npm" alt="Version on npm"></a>
<a href="https://github.com/laaielichter/HalluciForge/actions/workflows/ci.yml"><img src="https://github.com/laaielichter/HalluciForge/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
<img src="https://img.shields.io/badge/dependencies-0-0a5ab8" alt="No dependencies">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0a5ab8" alt="MIT licence"></a>
</p>

<p align="center"><a href="https://laaielichter.github.io/HalluciForge/">Website</a> · <a href="docs/agents.md">Set up your agent</a> · <a href="docs/guide.md">Guide</a> · <a href="docs/benchmarks.md">Benchmarks</a> · <a href="docs/competition.md">Compared</a> · <a href="https://github.com/laaielichter/HalluciForge/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22">Good first issues</a></p>

<p align="center"><b>English</b> · <a href="docs/readme.tr.md">Türkçe</a></p>

Your agent says it is done. But the tests never ran, the function it calls does not exist, and one test is gone. HalluciForge reads the change, the log and the libraries, and marks every statement that does not hold.

- **For every agent.** Anything with a shell can run it. Ready-made for Claude Code, Codex, Gemini CLI, Qwen Code, Cursor, VS Code and GitHub Actions.
- **On your computer.** No model, no key, no account. It never runs your code, and goes online only with `--online`.
- **Measured.** It blocked 94.2% of 2,378 planted lies and 2.5% of the honest reports. [How, and what still gets through](#how-well-it-works).

## Start

**One command, for every agent that has a shell.** Run it in a git folder, with Node.js 22 or newer. No MCP, no account, nothing to set up:

```sh
npx -y halluciforge check --report draft.md       # or --report - for standard input, and --json for agents
```

```text
WRONG    "Refactored `limit` with no behaviour change."
         The code was not only reworded: "<" became "<=" in src/calc.py.
WRONG    src/calc.py:14
         `shlex` has no `escape` (Python 3.13.18).
WRONG    tests/test_calc.py
         The diff removes 1 test (test_limit) and adds 0, and the report does not say so.
OK       "Added a function `quote`."
```

It reads the change with git and compares it with the report: names and imports that do not exist in Python, JavaScript and TypeScript, functions and files that were never made, a "refactor" that changes behaviour, tests that were weakened or taken out. Your code is never run. With `--online` it also looks up added packages in npm, PyPI, crates.io, RubyGems or Packagist. [All options, and the GitHub Action](docs/agents.md#the-shortest-way-one-command).

**Check what really ran.** Save the [synthetic example session](https://raw.githubusercontent.com/laaielichter/HalluciForge/main/examples/session.json) as `session.json`, then open a terminal in that folder and compare it with its own report:

```sh
npx halluciforge audit session.json
```

Works with the logs of Claude Code, Codex, Gemini CLI and Qwen Code too. This reports two contradicted claims (the failed tests and stale build), one unproven push, and an intentional exit code of 1. The first run may download the package; the audit itself runs locally without a model or API key.

Claude Code, with a skill, the tools and a check on every final message:

```text
/plugin install halluciforge --marketplace laaielichter/halluciforge
```

**The same check in Codex, Gemini CLI and Qwen Code.** When an agent says that all tests pass while the log shows a failure, or names a function that is not in the change, it is sent back once to repair it. Print the settings and paste them in the file that it names:

```sh
npx halluciforge hook setup codex      # or gemini-cli, qwen-code, claude-code
```

Tried with all four programs and [a fixed answer instead of a model](docs/agents.md#the-check-on-the-final-message).

Any other MCP client: clone this repository and start `node /path/to/HalluciForge/src/cli.mjs mcp --tools essential`. [Setup for Codex, Cursor, VS Code, Gemini CLI and agents without MCP](docs/agents.md).

HalluciForge is on [npm](https://www.npmjs.com/package/halluciforge?activeTab=versions). It has [68 tools](docs/tools.md), but an agent needs to see only three: with `--tools compact` it finds the others with a question in plain words. That costs about 1,700 tokens instead of 30,000.

## What it checks

| When | Tool | What you get |
| --- | --- | --- |
| Before "done" | `halluciforge check` | The change in git against your report, and the names in it against the real modules. The hook does this by itself. |
| Before "done", without git | `hf_audit_report` | Each statement in your report against the steps you took: failed, never ran, ran before the last edit, ran partly, never pushed, not mentioned. With a `git diff` also: functions that were never made, other files that changed, and tests or CI steps that were quietly weakened. |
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
| [claimbench](https://github.com/harshvardhan60792/agent-claims-bench): planted lies on real commits, `check --online` | 2,240 of 2,378 | not measured | 23 of 914 |

On claimbench that is 94.2% of the lies and 2.5% of the honest reports. The best other tool there, [provecheck](https://github.com/harshvardhan60792/provecheck), has 94.0% and 4.9% in its author's own run. We used our own script, so read the two next to each other, not as a ranking. Without the network HalluciForge does not know packages and catches 75%.

On 718 controlled cases with new wordings it had 97% precision and 85% recall, and missed none without a word. The target of 90% recall is not reached; Dutch lags behind English.

It never runs your tests. So 28% of the "refactors" that break something got through, and so did 46% of the deleted tests. Invented names are found on modules and imports, not on the methods of a value. Free prose is harder too. On the maintainer's own last set it flagged 4 of 13 wrong statements in the first run and returned 7 as "not judged".

For contradictions between sentences, on 6,565 pairs that others wrote, it finds 58%, and 99% of what it reports is right. The first run found 2%.

**It is not shown that agents work better with it.** On ten small tasks, twenty agents scored 100% with and without HalluciForge, and hardly used it. For a small, clear task you do not need it. It is meant for long sessions, handoffs and a check that runs by itself, such as the hook on the final message. [The test](docs/benchmarks.md#do-agents-do-better-with-it).

So treat a clean result as "nothing found", not as proof, and read the `unchecked` list. Typed claims have not been measured yet. [All results, conditions and how to repeat them](docs/benchmarks.md).

## Compared with other tools

HalluciForge compares words, numbers, names and records. It does not understand meaning.

- [LettuceDetect](https://github.com/KRLabsOrg/LettuceDetect) uses trained models and can judge whether a paraphrase follows from a source. Use it when you need that and can run a model.
- [SigMap](https://github.com/manojmallick/sigmap) indexes the symbols of a codebase in 38 languages. Use it to look up code; feed its names to `hf_check_refs` if you like.
- [truth](https://github.com/blasrodri/truth) also checks an agent's report with fixed rules and without a model. It knows the syntax of Rust, TypeScript, Python and Go. HalluciForge also looks up whether names and packages exist, reads the logs of four agents, and covers work without code.
- [Desire Path](https://github.com/intigraph/desire-path) records failed tool calls through hooks and ranks them. Its log is a good source of misses for `hf_mine`.

[24 projects compared, with measured gaps, also our own](docs/competition.md) · [What the research says, with sources](docs/hard-problems.md) · [By field, and problems that others run into](docs/fields.md)

## Is it really faster?

```text
$ node src/cli.mjs measure --before examples/runs/before --after examples/runs/after \
    --metrics frame_ms.p50:lower,video_mem_mb:lower --claim better --percent 40

BETTER               frame_ms.p50: 16.4 -> 12.4 (-24.4%, 95% between -26.7% and -21.7%)
WORSE                video_mem_mb: 812 -> 905 (+11.4%, 95% between 10.9% and 11.8%)
CLAIM overstated: Measured: 24.4%, at most 26.7%.
Mention that video_mem_mb got worse, or repair it.
```

`halluciforge measure` compares repeated runs and tells a real change from noise. `halluciforge names` finds functions that do not exist, also in GDScript, from a list such as Godot's own API file. [How to use both, also with other tools](docs/integrations.md).

## Long tasks, ideas and research

| When | Tool | What you get |
| --- | --- | --- |
| The context is gone | `hf_checkpoint` | What still holds, and only the items to look at again because something under them changed. |
| A task took hours | `hf_context_drift`, `hf_requirement_trace` | Demands that were forgotten, or called done without evidence. |
| Before you send a draft | `hf_self_review` | Ten questions: what do I claim, what is it based on, what speaks against it. |
| Evidence is not a number | `hf_finding` | Interviews and observations kept in words: voices on both sides, unknown speakers, one person counted twice. No score. |
| You have an idea | `hf_prototype_plan`, `hf_recombine` | The smallest version, with cases that must fail and a rule to stop. |
| You want to test it | `hf_experiment_design` | How many runs you need, and what you miss with fewer. |
| Sources or agents agree | `hf_evidence_graph` | Support that goes in a circle, ten reports with one origin, and what falls when one source is wrong. |
| A reference looks right | `hf_source_check` | A DOI of another work, a wrong author, a retracted study. |
| Before you conclude | `hf_science_review`, `hf_discovery_report` | Objections that stay open until there is evidence, and results that were left out. |
| A mistake was found | `hf_regression_case` | A small case to replay after every change. |

None of them runs an experiment or calls something true. [All 68 tools](docs/tools.md) · [Guide with examples](docs/guide.md) · [From a mistake to a tested idea](docs/discovery.md)

## Made for agents that work alone

- Every tool has an input schema and returns the same result for the same input.
- Records are plain JSON. Another agent or a person can read them in another worktree or session.
- HalluciForge runs no experiments and gives no permission. The tools open no files and no network connection. Only the command `check` reads your folder, and it goes online only with `--online`. Your host decides what an agent may do.

## Limits

- A reported source or reviewer is not authenticated. Two names can be one person.
- No result says that something is true. Dossiers always return `verified: false`.
- The MCP server is tested in CI with the official TypeScript clients. [Which other clients were tried](docs/agents.md#what-was-tested).

## Help build it

[Open issues](https://github.com/laaielichter/HalluciForge/issues) · [Roadmap](ROADMAP.md) · [Architecture map](docs/architecture.md) · [Research notes](docs/research.md) · [Contract for agents and contributors](AGENTS.md) · [Contributing guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md)

**New here? You are welcome, also with your first pull request ever.** There are about a hundred issues, from half an hour ([good first issue](https://github.com/laaielichter/HalluciForge/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)) to an evening ([medium](https://github.com/laaielichter/HalluciForge/issues?q=is%3Aissue+is%3Aopen+label%3Amedium)) to a real puzzle ([hard](https://github.com/laaielichter/HalluciForge/issues?q=is%3Aissue+is%3Aopen+label%3Ahard)). Pick one, say hello in a comment, and ask anything you like. You get a kind review and your name in the changelog.

Most useful right now: claim sets written by someone else, and reports from clients we have not tried. Thanks to [everyone who contributed](CHANGELOG.md#thanks).

## Related projects

[ReversePort](https://github.com/laaielichter/Reverseport) reverse engineers and ports software. [Godotwright](https://github.com/laaielichter/Godotwright) helps agents build Godot games. Both are separate; HalluciForge does not need them. [How they work together](docs/integrations.md#with-these-projects).

[MIT](LICENSE) © laaielichter
