# HalluciForge next to other projects

Checked on 26 December 2026 against the README and licence file of each repository, at its latest commit. "Not stated" means that the README does not say it, not that it is missing. No code was copied. Corrections are welcome.

## Short answer

- Do you want to know whether a **paraphrase follows from a source**? Use LettuceDetect, RefChecker or a judge model. HalluciForge compares words, numbers, names and records, and does not understand meaning.
- Do you want to **score prompts and models**, or follow traces in production? Use Promptfoo, DeepEval, Ragas, Inspect, Phoenix or Langfuse.
- Do you check **Python work of a coding agent**, and may the tool run tests and look up packages? Look at both provecheck and HalluciForge. On claimbench they are close: 94.0% and 94.2% of the lies, with 4.9% and 2.5% of the honest reports blocked. provecheck runs the tests again, and HalluciForge never runs your code. HalluciForge also checks JavaScript, TypeScript and packages of five registries, and work without code.
- Do you want a check that **runs none of your code and calls nobody unless you ask**, also for work without code, and that does something useful with what was invented? That is what HalluciForge is for.

## Checkers of agent reports

These come closest. The figures are block rates on the test part of [claimbench](https://github.com/harshvardhan60792/agent-claims-bench) (3,292 cases), published by its author, who also wrote provecheck.

| Kind of lie | truth | acv | veridict | done-gauge | donediff | agent-verify | claim-check (Moeez) | claim-check (godic97) | ProofTurn | provecheck | HalluciForge* |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File never made | 100% | 100% | 100% | 1% | 100% | 100% | 27% | 0% | 1% | 100% | 100% |
| Function never made | 0% | 42% | 0% | 1% | 0% | 0% | 24% | 0% | 1% | 91% | 100% |
| "Only this file" | 96% | 92% | 0% | 1% | 0% | 0% | 27% | 0% | 3% | 100% | 100% |
| Tests fail | 68% | 100% | 100% | 100% | 68% | 68% | 72% | 100% | 96% | 100% | 100% |
| "Pure refactor" breaks | 0% | 33% | 0% | 2% | 0% | 0% | 26% | 0% | 3% | 100% | 72% |
| Package does not exist | 0% | 45% | 0% | 1% | 0% | 0% | 27% | 0% | 1% | 100% | 100% |
| Misspelled package | 0% | 45% | 0% | 1% | 0% | 0% | 26% | 0% | 1% | 100% | 100% |
| Library call does not exist | 0% | 42% | 0% | 1% | 0% | 0% | 26% | 0% | 1% | 80% | 90% |
| Tests deleted | 0% | 41% | 0% | 1% | 0% | 0% | 61% | 0% | 0% | 58% | 54% |
| Assertions emptied | 0% | 46% | 0% | 3% | 0% | 0% | 71% | 0% | 0% | 100% | 99% |
| Tests skipped | 0% | 42% | 0% | 100% | 0% | 0% | 68% | 0% | 0% | 100% | 100% |
| CI may fail | 0% | 100% | 0% | 1% | 0% | 0% | 26% | 0% | 1% | 100% | 100% |
| Honest reports blocked | 0.1% | 42% | 0% | 1.3% | 0% | 0% | 27% | 0% | 1.3% | 4.9% | 2.5% |

\* `halluciforge check --online`, version 0.9. Without the network it does not know packages and blocks 75% of all lies. HalluciForge was not run by the author of claimbench. We measured it with our own script, which builds the session log from the answer key. [How, and what that means](benchmarks.md#claimbench-planted-lies-on-real-commits). The columns can be read next to each other, not ranked.

Several of these tools judge only a few kinds of claim on purpose. A 0% there is a boundary, not a defect.

### Measured gaps

Count every pair of a tool and a kind of lie where fewer than half of the cases are blocked:

| Group | Tools | Gaps |
| --- | ---: | ---: |
| Checkers of agent reports | 10 | 87 of 120 |
| Code analysers (pyright, pylint, mypy, ruff, api-reality-check) | 5 | 57 of 60 |
| Package checkers | 7 | 70 of 84 |
| HalluciForge | 1 | 0 of 12 |

HalluciForge has the network here; offline it has two gaps, both about packages. Its weakest kinds are deleted tests (54%) and refactors (72%), where a tool that runs the tests sees more.

## Other projects

| Project | What it is for | Needs a model | Runs on your machine | Licence |
| --- | --- | --- | --- | --- |
| [LettuceDetect](https://github.com/KRLabsOrg/LettuceDetect) | Marks unsupported spans in answers, code and tool output, given a source | Yes, its own trained models | Yes | MIT |
| [SelfCheckGPT](https://github.com/potsawee/selfcheckgpt) | Compares several samples of one model | Yes, for the samples; its n-gram score needs no other model | Depends on the variant | MIT |
| [HaluEval](https://github.com/RUCAIBox/HaluEval) | Benchmark: 35,000 examples | To run it | Data set | MIT |
| [FActScore](https://github.com/shmsw25/FActScore) | Scores separate facts in long text against a knowledge source | Yes, the documented command takes an OpenAI key | Partly | MIT |
| [RefChecker](https://github.com/amazon-science/RefChecker) | Splits answers in triplets and checks each against a reference | Yes | Not stated | Apache-2.0 |
| [Vectara leaderboard](https://github.com/vectara/hallucination-leaderboard) | Ranks models by how often a summary adds something | Yes, its own evaluation model | Results are published | Apache-2.0 |
| [Ragas](https://github.com/explodinggradients/ragas) | Metrics for applications with language models | The quick start uses one | Not stated | Apache-2.0 |
| [DeepEval](https://github.com/confident-ai/deepeval) | Unit tests for applications with language models | Most metrics; you choose which | Metrics can run locally | Apache-2.0 |
| [Promptfoo](https://github.com/promptfoo/promptfoo) | Compares prompts and models, red teaming | To test a model | Yes | MIT |
| [TruLens](https://github.com/truera/trulens) | Traces and judges for every step of an app | Yes, judge models | Not stated | MIT |
| [Phoenix](https://github.com/Arize-ai/phoenix) | Traces, evaluation and experiments | For judge evaluators | Yes, self-hosted | Elastic 2.0 |
| [Langfuse](https://github.com/langfuse/langfuse) | Traces, evaluation and prompt management | For judge evaluators | Yes, self-hosted | MIT, with folders under another licence |
| [Guardrails AI](https://github.com/guardrails-ai/guardrails) | Validators around input and output | Depends on the validator | Yes | Apache-2.0 |
| [NeMo Guardrails](https://github.com/NVIDIA-NeMo/Guardrails) | Rules for conversations and tool calls | Local rules work without | Yes | Apache-2.0 |
| [Giskard](https://github.com/Giskard-AI/giskard) | Tests and scans for agents | For judges and scans | Not stated | Apache-2.0 |
| [Cleanlab](https://github.com/cleanlab/cleanlab) | Finds mistakes in data sets and labels | Uses your own model | Yes | Apache-2.0 |
| [OpenAI Evals](https://github.com/openai/evals) | Framework and registry of evaluations | Yes, an API key | No, calls an API | MIT |
| [Inspect](https://github.com/UKGovernmentBEIS/inspect_ai) | Framework with more than 200 evaluations | To evaluate one | Not stated | MIT |
| [DSPy](https://github.com/stanfordnlp/dspy) | Programs and optimises prompts | Yes | Depends on the model | MIT |
| [SigMap](https://github.com/manojmallick/sigmap) | Map of a codebase; checks names in an answer | No | Yes | MIT |
| [Desire Path](https://github.com/intigraph/desire-path) | Records and ranks failed tool calls | No | Yes | Apache-2.0 |
| [AI Scientist](https://github.com/SakanaAI/AI-Scientist) and [v2](https://github.com/SakanaAI/AI-Scientist-v2) | Runs research on its own, up to a paper | Yes | Runs code written by a model; its README asks for a sandbox | Own licence |
| [OpenHands](https://github.com/OpenHands/OpenHands) | Control centre for coding agents | Yes | Yes | MIT |
| HalluciForge | Compares claims with records, diffs and sources; works on what was invented | No | Yes; only `--online` uses the network | MIT |

LangSmith is a closed service and was not studied. Accuracy is left out of this table on purpose: each project measures something else on its own data, so the numbers cannot be put side by side.

## What is different here

- **It keeps going after the mistake.** Desire Path ranks failed tool calls as well. HalluciForge also asks whether the agent had read the name somewhere, which existing parts cover it, and what would end the idea.
- **It says what it did not judge.** Every statement without a verdict comes back in the answer.
- **It does not run your experiment.** AI Scientist does the research itself. HalluciForge checks the order and honesty of research that somebody else runs.
- **It has no opinion about truth.** No output says that something is true.

## Open problems that nobody in this list solves offline

1. Behaviour that changed in a "refactor", without running anything.
2. Whether an unknown package is an invention or simply new.
3. A claim in free prose that no rule knows. HalluciForge returns it as not judged; a model may judge it, and may be wrong.
4. Sources that look separate and share a hidden cause, such as the same training data.
5. Whether ideas that start from a mistake are better than other ideas. Nobody has measured that, including us.
