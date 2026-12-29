---
name: halluciforge
description: Check claims before you make them and turn inventions into useful ideas. Use before you report that work is done, before you quote or cite a source, before you call an unfamiliar tool or use a name you are not sure exists, when you hand work to another agent, and when a tool, function, package or fact turns out not to exist.
---

# HalluciForge

The tools compare your words with material you supply. They run locally, cost nothing and need no key. Only `check --online` uses the network, to look up the names of added packages. They do not know whether something is true; they show what your material does and does not support.

## Before you say that work is done

In a git folder with a shell, start with one command. It needs no MCP server:

```sh
npx -y halluciforge check --report draft.md --json
```

`--report -` reads your draft from standard input. It finds names and imports that do not exist, statements that the change does not show, and tests that were weakened. Repair every `error`. For a `warning`, repair it or name it in your message. Add `--online` when you added a package and may use the network, and `--base main` when you already committed.

The steps you took are not in git. For those, or when there is no git folder:

Call `hf_audit_report` with your draft message and the steps you took, oldest first.

- Give every shell command with its exit code and the last lines of its output, and every file you wrote or read.
- Changed code? Also pass the output of `git diff HEAD` as `diff`, after `git add -N .` for new files. It shows functions that you name but did not add, other files that changed, and tests or CI steps that were weakened.
- Mention everything in `undisclosedChanges`, or undo it.
- Fix each `contradicted` and `stale` item: correct the sentence, or run the check again.
- For `unsupported` and `overstated`, run the missing check or say plainly that you did not.
- Look at `unchecked`. Those sentences were not judged. Pass the important ones again as typed `claims`.
- Writing in a language other than English or Dutch? Pass `claims` instead of relying on `report`.

Typed claim examples:

```json
{"id": "c1", "type": "check_passed", "check": "test", "all": true, "text": "Alle Tests laufen durch"}
{"id": "c2", "type": "outcome", "command": "swift build", "succeeded": true, "excludes": ["warning"], "text": "The build has no warnings"}
{"id": "c3", "type": "action_done", "action": "push", "targets": ["main"], "text": "Pushed to main"}
```

## Before you quote or give a number

Call `hf_check_quotes` with the source text and your quotes or sentences. Replace an `altered` quote with the source text. Never keep a quote with a `meaningRisks` entry.

For numbers from a log or table, pass only the lines that the sentence is about. In a whole log almost any number occurs somewhere. Swapped values are noticed only when each number stands on a line with its name.

## Before you use a tool or name you are not sure about

- Tool call: `hf_check_calls` with the real tool list. A refused call is not repaired for you; choose from the suggestions yourself.
- Function, file, package, setting, DOI, case number: `hf_check_refs` with a list of real names. Set `complete` to true only when the list holds all of them.

## When you pass work to another agent or a memory

Call `hf_check_handoff` with what you received and what you pass on. Keep every reservation. Send the returned seal along.

## When something turned out to be invented

An invention is never a fact, but the need behind it can be real.

1. Keep the misses that the checks return, or pass whole sessions to `hf_mine` as `sessions`: it reads the names from the error messages.
2. `hf_mine` ranks them: guard, build candidate, add alias, document, fix the source, correct a misconception, verify or drop, watch. Read `sharedCauses` before you call something a need.
3. `hf_forge` works one of them out: questions with a stop rule, a failing test for code, or input for `hf_capture` and `hf_plan`.
4. `hf_gate` shows which conclusions rest on something unproven. Use stage `explore` early, `choose` when you pick, `deliver` before you hand over.

Never install an invented package, also not to look at it.

## When sources, agents or results need a closer look

These six tools are in the profile `research`; without them in your tool list, use the command line.

- Several sources or agents agree: `hf_evidence_graph`. Agreement from one origin counts once.
- You can do only one check: `hf_information_value`. Skip a check that would come out the same if you were wrong.
- A result surprises you: `hf_unexpected_result`, with the range you expected before you saw it.
- An idea changes: add a step with `hf_hypothesis_tree`. Never reword an idea to lose counterevidence.
- Before you conclude: `hf_discovery_report`. Report every planned test, also the disappointing ones.
- A mistake was proven: `hf_regression_case`, so that it can be replayed.

## When you work out an idea or a test

In the profiles `invent` and `review`, or through `hf_use`.

- Before you build: `hf_prototype_plan`. Answer its open questions; it gives no permission to build.
- Before you measure: `hf_experiment_design`. Say it when you ran fewer than it asks for.
- After something failed: `hf_negative_result` with the setup of every attempt, before you try again.
- An idea was turned down earlier: `hf_idea_recovery`, with what shows that the obstacle is gone.
- You want to say that something got faster, smaller or better: `hf_measure_check` with every run, also the odd ones.
- You cite a paper: `hf_source_check` with the record that you looked up yourself.
- Evidence from an interview or observation: `hf_finding`, with the exact words. Do not turn it into a number.
- Before a firm conclusion: `hf_science_review`. An answer without evidence keeps the objection open.

## When a task takes long

- Save `hf_checkpoint` at every milestone, in a file outside the conversation. After a lost context, resume it with the digests of your inputs as they are now, and look again only at what it lists.
- `hf_context_drift` shows demands from the start that no step touched. `hf_requirement_trace` shows demands that are called done without evidence.

These are reachable with `hf_use`. Not sure which tool: `hf_route` with `need` in plain words.

## Without MCP

`node src/cli.mjs <tool-name> < arguments.json` runs any tool. `node src/cli.mjs tools --format openai` (or `anthropic`, `gemini`, `prompt`) prints the tool list for your model.
