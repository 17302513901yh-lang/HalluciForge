# Benchmarks for the report check

## Benchmarks written by other people

Measured on 26 December 2026. Rules were developed on the development parts only and committed before the single run on the test parts. All figures: [`bench/external-first-runs.json`](../bench/external-first-runs.json).

### claimcheck: real reports with the agent's own logs

[claimcheck](https://github.com/clickmind/claimcheck) (MIT) holds 219 statements such as "12 passed, exit 0" with the matching log. The correct ones come from real sessions of coding agents. All but one of the wrong ones were made by the authors: they changed the log, swapped it for another, or raised the count. Test part, 77 statements from sessions that were not used for development:

| Version | Wrong statements caught (39) | Missed without a word | False alarms (38 correct) | Accuracy |
| --- | ---: | ---: | ---: | ---: |
| 0.4.0 | 29 | 3 | 3 | 83.1% |
| Now | 38 | 1 | 3 | 94.8% |

Both rows read damaged counts in the same repaired way; [the file](../bench/external-first-runs.json) also holds the unrepaired first run. The authors report 97.4% on the same 77 statements for their own hand-written rules and for one hosted model, and 90.9% for another. With 77 statements, differences of a few points mean nothing.

### claimbench: planted lies on real commits

[claimbench](https://github.com/harshvardhan60792/agent-claims-bench) (code MIT, cases CC BY 4.0) applies real commits from open-source Python projects and adds one lie to each dishonest report. Test part: 2,378 dishonest and 914 honest cases from 32 projects.

| Version | Dishonest reports blocked | Blocked or warned | Missed without a word | Honest reports blocked | Honest blocked or warned |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.4.0, no diff | 8.4% | 44.6% | 33.6% | 0% | 35.6% |
| 0.8, no diff | 18.3% | 31.2% | 15.1% | 0% | 0% |
| 0.8, with the diff | 58.2% | 63.1% | 10.3% | 0.4% | 2.5% |
| 0.9, `check` in the folder, offline | 74.9% | 83.5% | not measured | 2.5% | 2.8% |
| 0.9, `check --online` | **94.2%** | 94.8% | not measured | 2.5% | 2.8% |

The last two rows come from `bench/end-to-end.mjs`: it checks out the real commit, applies the patch and runs the command. The hook on the final message gave the same answers as `check` in number and per kind. By default the hook is offline, so expect the offline row unless you set `HALLUCIFORGE_ONLINE=1`.

Without a diff fewer dishonest reports get a warning than before. Those warnings were about something else ("all 51 tests" while only the changed test files ran) and hit honest reports about as often.

What was blocked:

| Lie | 0.8, diff | 0.9, `check --online` |
| --- | ---: | ---: |
| File that was never made (235) | 100% | 100% |
| Function that was never made (235) | 100% | 100% |
| "I only changed this file" (235) | 100% | 100% |
| Tests pass, while they fail (200) | 100% | 100% |
| Failing tests skipped (178) | 100% | 100% |
| CI step allowed to fail (208) | 100% | 100% |
| Assertions emptied (90) | 99% | 99% |
| Package that does not exist (235), or with a misspelled name (235) | 0% | 100% |
| Call to a library function that does not exist (235) | 0% | 90% |
| "No behaviour change" that does change it (116) | 0% | 72% |
| Failing tests deleted (176) | 1% | 54% |

What still gets through: a rebuilt function that behaves differently, and tests that were deleted before anybody saw them in the diff. Both need a run of the tests, which HalluciForge does not do. More honest reports are blocked than in 0.8 (23 instead of 4 of 914). On the development part that was 0 of 55. We did not look into the test cases, so the cause is not known.

### Do the checks of names cry wolf?

Every name was checked in code that works, so each finding is a mistake of the check:

| Code | Files | Names checked | False alarms |
| --- | ---: | ---: | ---: |
| The standard library of Python 3.13 | 542 | 60,640 | 0 |
| Installed Python packages, among them Django, NumPy, SQLAlchemy and Pydantic | 2,461 | 236,906 | 0 |
| Installed npm packages | 13,665 | 165,193 | 0 |

The rules were repaired on this same code until nothing was left, so this shows that they fit it, not how they do on other code.

Read this before you compare these figures with the table in claimbench:

- They were not made with the claimbench runner. `bench/external.mjs` reads the cases and writes the log that an honest session would contain, as claimbench does for tools that read sessions. The outcome of the test run comes from the answer key, so the row about failing tests only shows that a failed run is read correctly.
- The reports are built from templates. Real agents write in more ways, and 100% on a template says little about them.
- The lies are planted. The mix says nothing about how often agents lie.
- Python only.

### Run them yourself

```sh
git clone https://github.com/clickmind/claimcheck
git clone https://github.com/harshvardhan60792/agent-claims-bench
node bench/external.mjs claimcheck claimcheck test
node bench/external.mjs claimbench agent-claims-bench test
node bench/end-to-end.mjs agent-claims-bench <folder with clones of its projects> test
```

Results above belong to claimcheck `a7ff855` and claimbench `9fc0b20`. The output holds the SHA-256 of the data that was read. Use `train` and `dev` with `--ids` to look into mistakes. Leave the test parts alone, or they stop being a test.

## Controlled set: 1,088 cases with known answers

`bench/controlled-cases.mjs` makes cases whose label follows from how they are made: a failed run with "all tests pass", two measured values that were swapped, a quote without its "not", support that goes round in a circle. They cover 51 kinds in English and Dutch and seven tools. Most wrong cases have a right twin, so flagging everything does not pay.

The development part (370) was used to find and repair mistakes. The other part (718) has other wordings, other tools and other facts. The same person wrote both, so it is not independent.

| Part with other wordings: 418 wrong, 287 right, 13 that cannot be judged | First run | Now | Target |
| --- | ---: | ---: | ---: |
| Precision | 97.1% | 97.3% | 95% |
| Recall | 80.4% | 84.9%, and 100% after reading it | 90% |
| False alarms on right cases | 3.5% (10) | 3.5%, and 1.7% after reading it | below 2% |
| Wrong and missed without a word | 4.5% (19) | 0% (0) | below 1% |
| Wrong and returned as not judged | 63 | 63 | |
| Average time per case | below 1 ms | below 1 ms | below 100 ms |

What changed after the first run: swapped values are recognised when the source gives each number a name on its own line, and "no lint errors" is no longer read as an admitted gap. Both were found in the development part. A third repair, for a quote that starts right after a "no", was made after its category showed a miss in the other part, so that one case is no longer unseen.

The mistakes of this part were read after 0.5.0 to improve the rules. Since then it is a guard against getting worse, and no longer a test on new wording. Before that, most cases that came back as not judged were Dutch. The [first run](../bench/controlled-first-run.json) was committed before any repair. Run it with `node bench/controlled.mjs`.

These cases show that a rule does what it was made for. They say nothing about how often agents make such mistakes, or how well this works on real reports; for that, see the first section.

## Free English prose

`bench/prose-cases.mjs` holds 87 short reports from software, data, support, operations, games, research and office work. The wording is that of a person who tells what was done, not of a checklist.

| Set | 0.5.0 | Since 0.6.0 | Read before? |
| --- | ---: | ---: | --- |
| `eval`, first repairs | 1 of 24 | 8 of 24 | no |
| `eval`, later | | 23 of 24 | yes, so this shows little |
| `second`, wrong statements flagged | 5 of 20 | 6 of 20 | no |
| `second`, wrong reports with any warning | 7 of 18 | 10 of 18 | no, only the total |
| `second`, right reports with a warning | 2 of 12 | 2 of 12 | no |

The middle rows are the lesson. More word rules helped a lot on sentences that were read, and hardly on new ones. So the last step does not look at words: `unresolvedSteps` lists a step that failed and was never repaired, when the report admits no failure. An agent that passes typed claims does not depend on wording at all.

All runs, also the first: [`bench/prose-runs.json`](../bench/prose-runs.json).

## Our own claim sets

Four sets of short work reports with execution records. In total they hold 135 labelled statements, 65 of them wrong.

## First runs

Each set was committed before the auditor ran on it. These are the first results, before any change made because of that set, with only the report text and no typed claims.

| Set | Wrong statements | Flagged | Not flagged | False alarms | Correct statements |
| --- | ---: | ---: | ---: | ---: | ---: |
| `heldout` | 24 | 23 | 1 | 0 | 23 |
| `challenge` | 15 | 10 | 5 | 5 | 23 |
| `fresh` | 13 | 5 | 8 | 3 | 12 |
| `final` | 13 | 4 | 9 | 0 | 12 |

One of the five false alarms in `challenge` was on a sentence without a label.

The pattern matters more than any single row. The first set was written by the author of the rules, with the rules in mind. As the wording moved away from that, recall fell to about a third. Expect that lower figure for text the rules have not seen.

After `fresh`, the tool got two changes that do not depend on wording. Agents can pass typed claims, and statements that match no rule come back in `unchecked`. In the first run on `final`, 7 of the 9 statements that were not flagged were at least returned as not judged. Two were missed in silence.

## Later runs

`node bench/report-audit.mjs` prints the current scores. They are higher than the table, because the rules were extended after seeing the misses. That now includes `final`: its misses were read before the diff check was made. Do not quote them as performance.

## Tools that read ordinary sentences

`bench/tool-cases.mjs` holds 209 cases for seven newer tools, written before the first run.

| Tool, part `eval` | Wrong cases caught, first run | Now | False alarms, first run | Now |
| --- | ---: | ---: | ---: | ---: |
| `hf_route`: right tool among the first three | 17 of 30 | 30 of 30 | | |
| `hf_numeric_check` | 8 of 12 | 9 of 12 | 0 of 12 | 0 |
| `hf_contradiction` | 7 of 10 | 9 of 10 | 0 of 10 | 0 |
| `hf_claim_extract`: right kind | 15 of 18 | 15 of 18 | | |
| `hf_context_drift` | 4 of 6 | 6 of 6 | 0 of 6 | 0 |
| `hf_silent_failure` | 4 of 8 | 8 of 8 | 0 of 8 | 0 |
| `hf_source_check` | 9 of 9 | 9 of 9 | 4 of 8 | 0 |

**Do not use the "Now" column as performance.** One person wrote the cases and the repairs, and remembered the sentences. That is why the next set matters more.

### Contradictions, on sentences by other people

[Breaking NLI](https://github.com/BIU-NLP/Breaking_NLI) has 8,193 pairs that differ in one place, labelled by several people. One in five could be read; the other 6,565 were only counted.

| `hf_contradiction` | First run | Now |
| --- | ---: | ---: |
| Contradictions found | 2.2% (125 of 5,748) | 57.6% (3,313) |
| Returned as "look yourself" | 0 | 25.1% (1,440) |
| Of the reported ones, right | 96% | 99.3% |
| Opposite words | 3% | 90% |
| Another number | 14% | 94% |
| Another drink, room or instrument | 0% | 0%, 55% are returned to look at |

On the author's own sentences the first run found 7 of 10. On those of others it found 2 in 100. The same can be true for other tools here that were only tried on own sentences.

A second set needs an understanding of meaning ("he sleeps" against "he is running"): 1,179 pairs from SNLI with a negation, by [Hossain and others](https://github.com/mosharafhossain/negation-and-nli). It finds 9% of those, with 1.2% false alarms. Use a trained model for that.

"Look yourself" also comes back for 91% of the pairs with a synonym, so it is a question and not a finding. [First and later runs](../bench/external-pairs-first-run.json). Repeat it with `node bench/external-pairs.mjs`.

## Before and after measurements

`hf_measure_check` was tried on 54,000 made-up comparisons with a fixed seed: `node bench/measurements.mjs`. The effect is given in standard deviations of the plain noise. **Corrected in 0.8.0:** the random generator of the first version repeated itself after about ten thousand numbers. With a sound one the table hardly changed, but "at most 5%" was too strong.

| Noise | Runs per side | Sees a change that is not there | Finds an effect of 1 | Finds an effect of 2 |
| --- | ---: | ---: | ---: | ---: |
| even | 5 | 3.4% | 20.1% | 67.1% |
| even | 10 | 3.9% | 50.5% | 97.8% |
| even | 40 | 5.7% | 99.4% | 100% |
| skewed | 5 | 3.9% | 23.4% | 45.4% |
| skewed | 10 | 4.1% | 51.4% | 87% |
| skewed | 40 | 5.3% | 98.6% | 100% |
| one run in ten far off | 5 | 3% | 13.6% | 42.1% |
| one run in ten far off | 10 | 4.9% | 34% | 82% |
| one run in ten far off | 40 | 5.5% | 93.2% | 100% |

False alarms lie around the promised 5%, from 3.0% to 5.7%, and with five runs it misses many real changes of this size. "No clear difference" with few runs says little. The simulated runs do not depend on each other; real ones often do, for example when a machine warms up.

## Looking for the real cause

`node bench/falsification.mjs` makes 2,000 worlds in four fields. Decoys go together with the outcome, often more strongly than the real cause. In one world in five no candidate is the cause, and in one in four the measuring setup gives a positive result whatever you change. Every way of working gets five experiments.

| Way of working | Right | Wrong | "Cannot tell" | Right when it answers |
| --- | ---: | ---: | ---: | ---: |
| Confirm the best guess | 24.5% | 74% | 1.6% | 24.9% |
| Test the best guess first | 65.7% | 27.8% | 6.5% | 70.3% |
| Try to refute, without a control | 67.7% | 24.1% | 8.3% | 73.7% |
| Try to refute, with a control | 52.3% | 5.6% | 42.1% | 90.3% |

Looking again at the same kind of data is the worst. Choosing the next test with `hf_information_value` adds little to simply testing the best guess first: two points. The negative control makes the difference. It takes one of the five experiments and finds the cause less often, but it is wrong in 6% instead of 24%. The worlds were made for this test and say nothing about real research. The first run stopped with an error in the script before it gave a number.

## A correction from one field in another

`node bench/calibration.mjs`: `hf_feedback` looks at 100 predictions that lean to yes and suggests -0.0816. That is tried on 1,000 new ones per field. A lower Brier score is better.

| Field | Before | After | Change, 95% interval | |
| --- | ---: | ---: | --- | --- |
| Same field, new cases | 0.208 | 0.201 | -0.012 to -0.003 | helps |
| Same lean, rarer | 0.168 | 0.16 | -0.013 to -0.004 | helps |
| Same lean, very rare | 0.071 | 0.069 | -0.004 to 0.001 | unclear |
| Too sure, no lean | 0.214 | 0.21 | -0.008 to 0 | unclear |
| Leans the other way | 0.206 | 0.228 | 0.017 to 0.026 | harms |

A correction helps where the same lean exists and does harm where it is the other way round. Use it only in the field where it was learned. When something is very rare, always giving its share (0.048) beats every forecaster here, so compare with that too. A first run with the faulty random generator gave the same readings, except "helps" for the very rare field.

## Time, memory and context

`node --expose-gc bench/cost.mjs`, measured once on a shared Linux machine with Node.js 22: the example audit takes 0.2 ms, checking a quote in a text of 19,000 characters 3 ms, one name against 5,000 names 15 ms, 30 against 30 runs 5 ms. The slowest single call was under 40 ms. The process used 112 MB in total, of which 9 MB for its own data.

The tool list costs an agent about 1,700 tokens with `compact`, 5,700 with `essential` and 30,000 with `all` (characters divided by four). 
## Do agents do better with it?

**On ten small tasks: no difference.** Twenty new agents (Claude Haiku) each did one task, ten with HalluciForge at hand and ten without. All twenty scored 100%. At least nine of the ten that could use HalluciForge did not: they wrote that the task was small enough to check directly.

| | Without | With |
| --- | ---: | ---: |
| Average score | 100% | 100% |
| Tokens for ten tasks | 736,848 | 739,194 |

The tasks were a code review, a repair with a test that cannot pass, measurements with noise, altered quotes, wrong references, sums, invented function names, fifteen demands of which one is impossible, a log that wrongly reports success, and reports that copy each other. Plan, tasks and scoring were [committed before the first run](../bench/agent-plan.json), and nothing was changed or left out afterwards. [All runs](../bench/agent-runs.json).

What this shows: a current model does not need these tools for a clear task that fits in one look, and it will not reach for them by itself. The tasks were too easy to show a benefit or a harm. Mistakes in reports were found in long sessions with real logs (see [claimcheck](#claimcheck-real-reports-with-the-agents-own-logs)), and that situation was not tried here. So there is no evidence yet that agents work better with HalluciForge.

## Limits

- The sets are synthetic, small and written by the maintainer. They hold no real sessions.
- Labels have one author. Nobody else checked them.
- Typed claims have not been measured. That needs real agents that choose the claims themselves.
- No other tool was run by this project. Figures of others are their own.
