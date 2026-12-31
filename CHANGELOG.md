# Changelog

## 0.9.3

- **A typing mistake gets a suggestion:** `halluciforge chek` answers "Did you mean check?" instead of an error about JSON. Thanks to @Michelle632! (#169, #209)
- **Elixir modules with a dot,** such as `defmodule Shop.Cart do`, count as a definition. Thanks to @Michelle632! (#144, #208)

## 0.9.2

- **Focused tests are listed.** `it.only`, `describe.only`, `test.only`, `fit` and `fdescribe` can skip the rest of the suite and still end green; a report that does not mention them is now sent back. Thanks to @Michelle632! (#133, #205)
- **`ty check`, `basedpyright` and `pyrefly check` count as type checks,** so a report about them is compared with the real run. Thanks to @Michelle632! (#124, #206)

## 0.9.1

- **Chinese and Japanese reports:** sentences are split at `。`, `！` and `？`, and a sentence that HalluciForge cannot judge is now listed as unchecked instead of being left out. Thanks to @ame-ml-ai! (#151, #202)
- **The tests run on Windows too,** on every change. Thanks to @Michelle632 for finding and fixing what failed there! (#182, #203)
- **Fixed on Windows:** the hook missed problems in files of the turn when the folder was given by its short name, such as `RUNNER~1`. The new Windows tests found it.
- **The first page in Turkish.** Thanks to @brawlokan12-maker! (#201)
- A [contributing guide](CONTRIBUTING.md). Thanks to @17302513901yh-lang, who also ran every command in it and told us which tests fail on Windows (#106).
- A [code of conduct](CODE_OF_CONDUCT.md), a new first page and a new website.

## 0.9.0

HalluciForge now looks at the work itself, not only at what was said about it.

### Added

- `halluciforge check`: one command for every agent that has a shell, without MCP. It reads the change with git and compares it with the report. Text, JSON, Markdown, SARIF and GitHub output, and exit codes. [How to use it](docs/agents.md#the-shortest-way-one-command).
- Names that do not exist: imports, functions and arguments in Python, and imports from Node.js, installed packages and the project's own files in JavaScript and TypeScript. No project code is run.
- Added packages that do not exist, are a few days old, or are one letter away from a well-known one, in npm, PyPI, crates.io, RubyGems and Packagist. Only with `--online`; only the name is sent.
- "No behaviour change" is compared with the diff: renamed, or an operator or value that changed.
- Functions that were added but are empty, commits that went around the hooks, merge markers, silenced linters and lower coverage thresholds.
- A [GitHub Action](docs/agents.md#in-github-actions) that checks the description of a pull request against the change. It needs no token.
- `hf_audit_report` takes `packages` and `missingNames`, for facts that the caller looked up.

### Changed

- The check on the final message also reads the change in git. It only blames files that the agent changed in the same turn, and calls nothing missing when the work may be elsewhere. Tried with Claude Code, Codex, Gemini CLI and Qwen Code.
- Removed tests are an error when the code that they covered is still there. Before, they were always a warning.

## 0.8.1

### Fixed

- The Gemini CLI extension did not hold the check on the final message; it only worked after pasting the settings. Installing is now enough.
- The hook reads the log also when another client than Claude Code runs the plugin's hook file.
- The docs say that Codex and Qwen Code need the settings even when the plugin is installed: they do not take a hook from it.
- Installing the plugin in Codex is described.

## 0.8.0

The check on the final message now also works in Codex, Gemini CLI and Qwen Code. That matters because agents hardly use a checking tool by themselves.

### Added

- `halluciforge hook codex`, `gemini-cli` and `qwen-code`, and `halluciforge hook setup <client>`, which prints the settings and changes nothing.
- `audit` and `misses` read the logs of Codex, Gemini CLI and Qwen Code.
- `scripts/check-hooks.mjs` runs the real clients against fixed answers, without an account.
- `hf_finding` records interviews and observations in words, without making a score of them. Closes #47.
- `hf_migrate` converts dossiers between version 1 and 2, keeps unknown fields and refuses to lose evidence. Closes #46.
- Benchmarks for [finding the real cause](docs/benchmarks.md#looking-for-the-real-cause) (#49) and for [using a correction in another field](docs/benchmarks.md#a-correction-from-one-field-in-another) (#51).

### Changed

- Dossiers with findings have `schemaVersion` 2. Version 1 stays valid and is still what `hf_capture` makes.

### Fixed

- The random generator behind the published numbers of the measurement check repeated itself. The numbers were made again and hardly changed; "at most 5% false alarms" became "around 5%".

### Measured

- Agents were compared with and without HalluciForge on ten small tasks. [There was no difference](docs/benchmarks.md#do-agents-do-better-with-it), and the README says so.

## 0.7.0

The newer tools were measured for the first time, also on sentences by other people. That went badly at first and led to most of this release. [Numbers](docs/benchmarks.md#tools-that-read-ordinary-sentences).

### Added

- `hf_contradiction` compares sentences that differ in one place: numbers in words, colours, days, countries and more than seventy pairs of opposites, in English and Dutch. "All" against "two were not", and "none" against "three". When the rules do not know the words, the pair comes back under `lookYourself`.
- "I reviewed every file" is compared with the list of files in the log, such as the output of `git ls-files`.
- `failedRuns` in `hf_measure_check`: crashed runs can no longer make a change look better.
- [What research and other projects run into](docs/fields.md), by field.
- A `Dockerfile` for directories that build the server.

### Changed

- `hf_route` knows how people ask for each tool. In the first run it found the right one for 17 of 30 questions.
- `hf_numeric_check` reads "4 kg, 6 kg and 9 kg, together 19 kg", "which is" and "at 12 each".

### Fixed

- `hf_source_check` called an author wrong when the name was written in another order, with initials first or last, with a particle such as "van den", or without accents.
- `hf_context_drift` missed "leave this alone" and "keep this unchanged", and changes that used other words than the demand.
- `hf_silent_failure` missed error messages from web services and scripts that end with exit code 0.
- "Step 3 is done" and "step 4 is done" are no longer a contradiction.

## 0.6.0

HalluciForge now helps with long tasks, with working an idea out, and with the question whether a change really helped. An agent can start with three tools and still reach all 66.

### Added

- Thirteen tools for agents that work long or together: `hf_self_review` (ten questions about a draft), `hf_context_drift`, `hf_requirement_trace`, `hf_silent_failure`, `hf_memory_audit`, `hf_temporal_check`, `hf_claim_trace`, `hf_claim_extract`, `hf_evidence_gap`, `hf_contradiction`, `hf_numeric_check`, `hf_assumption_map` and `hf_bias_check`.
- Eleven tools that work ideas out and test them: `hf_recombine`, `hf_counterfactual`, `hf_creative_error`, `hf_opportunity_rank`, `hf_prototype_plan`, `hf_idea_recovery`, `hf_experiment_design` (with the number of runs that an effect needs), `hf_research_gap`, `hf_negative_result`, `hf_replicate_plan` and `hf_research_compare`. In the profile `invent`.
- Five tools for review: `hf_source_check` (references against records that you looked up), `hf_measure_check` (is it really faster, or noise), `hf_hypothesis_quality`, `hf_science_review` (standard objections that stay open until there is evidence) and `hf_checkpoint` (save, resume and merge work, and look again only at what changed).
- `halluciforge names` checks names, and names in GDScript, against Godot's API, an MCP tool list, OpenAPI, packages or plain lines.
- `halluciforge measure` compares the reports of repeated runs.
- [Recipes for other tools](docs/integrations.md), `bench/measurements.mjs` and `bench/cost.mjs`.
- [A page with every tool](docs/tools.md), made from the catalogue and checked by a test.
- `hf_route` finds a tool for a need in plain words, and `hf_use` calls any tool. With `--tools compact` an agent starts with three tools and can still reach all of them.
- Other names for existing tools, such as `hf_handoff_diff` for `hf_check_handoff`, work when called and stay out of the list.
- `unresolvedSteps` in `hf_audit_report`: a step that failed and was never repaired, when the report admits no failure. It does not depend on how the report is worded.
- Rules for free prose: comparisons ("uses less memory"), equality, limits ("stays below 16 ms"), "every row has", "the crash is gone", "a test proves it" and counted things. [Measured on new sentences they help little](docs/benchmarks.md#free-english-prose).

### Changed

- The goals `combine`, `plan_build`, `design_test`, `repeat`, `check_reference`, `check_speed`, `review` and `resume` in `hf_route`.

### Fixed

- "Not confirmed" and "niet zeker" were read as certainty at a handoff.

## 0.5.0

HalluciForge reads the changes themselves, was measured on benchmarks written by others, and helps with research that takes more than one session.

### Added

- `hf_audit_report` takes a `diff` (the output of `git diff`), and `halluciforge audit` takes `--diff file`. It finds functions and files that were never made, "I only changed X" when more changed, and undeclared packages. `undisclosedChanges` lists skipped, emptied or removed tests and CI steps that may fail, when the report does not mention them.
- `hf_mine` takes whole `sessions`, and `halluciforge misses` lists the functions, options, tools, commands and packages in a session that turned out not to exist. Shared causes are shown, such as a name that the agent had read first, and existing parts that cover a missing name.
- Decision `fix_source` in `hf_mine`: the name came from the text that agents read, so correct the text.
- `hf_evidence_graph` traces a conclusion back to its sources, observations and experiments. It finds circular support, many reports with one origin, conclusions that hold only under an assumption, and what falls when one source is wrong or retracted.
- `hf_information_value` ranks possible checks by the uncertainty they remove for their cost. It shows checks that come out the same either way and checks that cannot change a decision.
- `hf_hypothesis_tree` keeps the history of an idea: proposed, refined, narrowed, merged, countered, retracted, restored. Counterevidence stays when the wording changes, and a history that was edited afterwards is refused.
- `hf_unexpected_result` sorts surprising results. Wrong units, single odd values and too few repeats come first; only what is left becomes an open question.
- `hf_regression_case` turns a proven mistake into a small case, shrunk to what matters, and replays a set of cases. `halluciforge replay cases.jsonl` does this from the command line and exits with 1 when something got worse.
- `hf_discovery_report` walks one round of research from observation to the next question. It shows missing stages, tests written after the run, planned results that were left out and conclusions against the results, and writes a handoff with the doubts first.
- `hf_group_answers` counts how many agreeing answers are separate. Answers that share a model, a source, a text, or that had seen each other count once.
- [A comparison with 24 projects](docs/competition.md) and [a guide from mistake to tested idea](docs/discovery.md), with an example that runs.
- The tool profile `research`, and the goals `trace_evidence`, `next_check`, `revise`, `surprise`, `learn` and `discover` in `hf_route`.
- Typed claims `only_changed`, `symbol_added` and `package_added`.
- `bench/controlled.mjs` scores seven tools on 1,088 cases with known answers, in English and Dutch.
- `bench/external.mjs` scores the report check on two benchmarks written by other people. [Results, also the poor ones](docs/benchmarks.md).

### Changed

- A result is compared with the run of the files that the sentence names. "`cart.spec.ts` passed" is no longer supported by a run of another file.
- "12 passed", "exit 0" and "no findings" are read as statements about the check named earlier in the sentence.
- "Clean" and "no warnings" are contradicted when the last run printed warnings.
- An exit code that the shell line prints, as in `eslint src; echo EXIT:$?`, is read. A project script that prints a test summary counts as a test run.
- "No behaviour change" and a named function without a diff come back as not judged. Before, they passed in silence.
- `hf_check_quotes` recognises a rounded number (19.4 for 19.42) and marks it `rounded` with the number in the source. It also reads the cells of comma-separated rows. Before, correct sentences about measurement logs were reported as unsupported.
- Swapped values are recognised when the source gives each number a name on its own line: "load time is 95 ms" against `load time: 840 ms` and `save time: 95 ms`. In other sources they still go unnoticed.

### Fixed

- "All 17 tests pass" is no longer called overstated when the run held exactly 17 tests.
- "No failures" and "0 failed" were read as an admitted failure, which could hide a failed run.
- In "vitest 4.1.8, 73 tests passed" the count was read from the version number.
- "No lint errors" and "geen fouten" were read as an admitted gap, which hid a failed lint run.
- A quote that starts right after a "no" or "not" in the source is no longer accepted as word for word.
- A quote that left out a "not" near its end was marked as altered, without the warning about the negation.
- `hf_mine` treated two methods of one class as the same thing when the class name was long, and could advise an alias to the wrong method.
- Lint output with only warnings was listed as a hidden failure.

## 0.4.0

HalluciForge now checks claims against evidence instead of only recording them.

### Added

- Six checks: `hf_audit_report`, `hf_check_quotes`, `hf_check_calls`, `hf_check_refs`, `hf_check_handoff` and `hf_group_answers`.
- Three tools that work with what was invented: `hf_mine`, `hf_forge` and `hf_gate`.
- MCP revision 2026-07-28 next to the older handshake versions, checked in CI with the official TypeScript clients.
- A plugin for Claude Code with a skill and a check on the final message, the shared Agent Plugins 1.0 format, and a Gemini CLI extension.
- Commands: `audit` for finished sessions, `scan` for undeclared imports, `mine` for collected misses, `hook` for Claude Code.
- `--tools` to offer a shorter tool list, and `tools --format` for the OpenAI, Anthropic and Gemini APIs and for models without tool calling.
- Four claim sets with their first-run results, including the poor ones.

### Changed

- The package exports `halluciforge/tools`. The 21 earlier tools keep their input and output.
- `hf_route` knows six more goals.
- An unknown tool name over MCP is answered with the list of available tools.

### Thanks

Contributions since 0.3.0 that this release builds on:

- @A3GlS: MCP protocol tests, tool catalog parity, malformed JSON tests, the digest guide, the offline SDK example, the negative control and the preflight walkthrough.
- @RafalW3bCraft: tests for CLI help, unknown tools and source size limits.
- @Slayerp1: advertised limits that match the runtime.
- @HassanImtiaz3: the architecture map.
- @AndresBarriosProgramacion26: the pull request template.
- @mahdi-taghi: the example with two reports that disagree, the Brier score explanation and the feature proposal form.
- @Eljees: the logistics example and the overview of installed, published and source versions.
- @Ash1-gif: how to look up the input schema of one tool.
- @17302513901yh-lang: the bug report template.

## 0.3.0

npm release with 21 tools.
