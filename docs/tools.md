# All tools

<!-- Made by scripts/tool-reference.mjs. Change the tool, then run that script. -->

HalluciForge has 68 tools. Every one is called the same way: `run(name, input)` in JavaScript, `halluciforge <name>` with JSON on standard input, or over MCP. Required fields are bold. The full schema of a tool: `halluciforge tools`.

No tool opens a file or a connection, runs an experiment, gives permission or says that something is true.

## Check a claim

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_audit_report` | Before you tell someone that work is done, compare your report with what really happened. Finds tests that failed, never ran, ran before the last edit or ran only partly; hidden exit codes; files, pushes and messages that were never made; unread files; failures you did not mention. With a diff it also finds invented functions, unnamed changes and weakened tests. Reads English and Dutch; for any other language pass typed claims. | **records**, report, claims, diff, packages, missingNames, scope, recordsComplete |
| `hf_check_quotes` | Check that quotes and numbers really occur in the source text you supply. Tells apart found, altered (with the exact changed words, and a warning for a changed number, negation or certainty), stitched, wrong source and not found, with positions. Use it before you cite a document, web page or tool output. | **sources**, **items** |
| `hf_check_calls` | Check planned tool calls against the tools that really exist. Refuses invented tools and arguments, wrong types, missing arguments, and names that two servers share. With seen, also lists ids, paths and addresses that occur nowhere in earlier outputs. Never repairs a call silently. | **tools**, **calls**, seen |
| `hf_check_refs` | Check names against lists of names that really exist: functions, files, packages, settings, DOIs, case numbers, product codes. Separates missing from merely unknown, and suggests close names. Missing names come back as misses for hf_mine or hf_forge. | **inventory**, **refs** |
| `hf_check_handoff` | Compare the claims you received with the claims you pass on to another agent, a memory or a summary. Finds raised status without new evidence, lost reservations, added numbers and names, changed negations and dropped warnings. Returns a seal, so the next agent can see whether the packet changed. | **received**, **passed**, seal |
| `hf_group_answers` | Group several answers to the same question, from one model or many. Scattered answers warn of guessing. Agreement is reported as repeatability, never as truth, because models can share the same invention. Shows how many of the agreeing answers are separate, given their models, sources and who had seen whom. Works with every LLM; needs no token probabilities. | **samples**, items |

## Learn from something invented

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_mine` | Turn collected misses (tools, functions, features and facts that agents invented) into ranked decisions: guard, build candidate, add alias, document, fix the source, correct a misconception, verify or drop, watch. Pass misses, or whole sessions: then the misses are read from error messages such as 'unknown option' or 'has no attribute'. Shows shared causes, and which existing parts cover a missing name. Groups different spellings, and weighs separate sessions and models above raw counts. Package names are always guarded, never installed. | misses, sessions, existing, thresholds |
| `hf_forge` | Develop one checked miss into something useful. Keeps the false statement fenced off, gives fixed questions with a stop rule for each route, and turns a contract with examples into a ready-to-save failing test (JavaScript or Python), or a hypothesis into input for hf_capture and hf_plan. | **miss**, **finding**, contract, hypothesis |
| `hf_gate` | Before you choose or deliver, see which conclusions rest on something unproven or refuted, directly or through other claims, and which single check frees the most work. In the explore stage open ideas are welcome; in choose they need a test; in deliver nothing solid may rest on them. | **stage**, **claims** |

## Work an idea out and test it

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_recombine` | Find chains of existing parts that together give what you want: what one part gives is what the next one needs. Shows complete chains, chains with one missing link, and the limits that add up. Parts can come from different fields. | **parts**, **want**, have, maxParts |
| `hf_counterfactual` | Work out what would have to change to make something possible. Orders the conditions that do not hold yet, and shows blockers that cannot change, what must be found out first, and the known effort. | **goal**, **conditions** |
| `hf_creative_error` | See which existing things an invented name mixes, and which word is new. Gives questions to find out whether the mix is useful. The invented thing itself stays non-existent. | **mistake**, **concepts** |
| `hf_opportunity_rank` | Put ideas in order by value, confidence, effort and risk, with a range for how sure that order is. Keeps blocked ideas and ideas that no user asked for apart, and names ideas that another one beats on every point. | **ideas** |
| `hf_prototype_plan` | Turn an idea into a short plan for the smallest version: problem, expectation, parts, acceptance criteria, cases that must work and cases that must be refused, counterevidence, stop rules and limits. Asks for what is missing. Builds nothing and gives no permission. | **idea** |
| `hf_idea_recovery` | Compare the reasons for which ideas were turned down with how things are now. Shows which ideas can be tested again, which change still has to be shown, and which obstacle blocks most ideas. | **rejected**, **conditions** |
| `hf_experiment_design` | Design a comparison that somebody else can repeat: control group, number of runs per group, an order made by chance from a seed, expectation, success and stop rules, and what to keep the same. Calculates how many runs an effect of your size needs, and what you miss with fewer. Runs nothing. | **id**, **hypothesis**, **groups**, **outcome**, **smallestEffect**, **baseline**, power, falseAlarm, maxPerGroup, confounders, seed, observer |
| `hf_research_gap` | Sort questions into supported so far, contested, thin (one origin), against so far and unknown, and rank them by importance and by how many other questions rest on them. | **questions** |
| `hf_negative_result` | Find what failed attempts have in common that successes do not, attempts that were repeated without a change, and whether a planned attempt has failed before. | **attempts**, planned |
| `hf_replicate_plan` | Check whether a result is described well enough to repeat, set the margin within which it counts as the same, and compare the repeat with the original. | **original**, result |
| `hf_research_compare` | Compare results that answer the same question with the same measure. Shows which ones lie outside each other's margin, which difference in method fits that split, and whether they share data. Names no winner. | **studies** |

## Long tasks, memory and drafts

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_self_review` | Before you send something important: ten fixed questions about your own draft. What do I claim, what is it based on, what do I assume, what is missing, what speaks against me, what is the best next check, how can someone repeat it? Answers what the draft and your evidence show, and lists what is still open. | **draft**, evidence, alternatives, reproduce |
| `hf_context_drift` | In a long task, compare what was asked at the start with what you did since. Finds demands that were never picked up or have faded, steps that seem to do what was forbidden, and edits outside the agreed files. Returns the demands to read again. | **requirements**, **steps**, allowedPaths |
| `hf_requirement_trace` | Follow every demand to the run that shows it. Tells apart shown, changed but never run, only stated, failed and nothing shown. With a report it finds partial work that is presented as complete. | **requirements**, evidence, records, report |
| `hf_silent_failure` | Look through steps for trouble that an exit code hides: a failure behind a pipe or \|\| true, an error in the output of a step that succeeded, zero or skipped tests, a step cut short, output cut off, a step that did nothing. Needs no report. | **records** |
| `hf_memory_audit` | Check notes or memories of an agent: no source, no date, expired, old and about something that changes, words such as 'currently', doubles, and entries that contradict each other, with the newer one named. Changes and deletes nothing. | **entries**, **now**, maxAgeDays |
| `hf_temporal_check` | Compare the moment and version of each piece of evidence with the changes that came later. Marks evidence as stale when something it covers changed, when it was shown for another version, or when it expired. | **evidence**, changes, now, maxAgeDays |
| `hf_claim_trace` | Follow statements through several agents or sessions and find the first handoff where doubt disappeared, certainty or a number was added, or a warning was lost. | **hops** |
| `hf_claim_extract` | Split a text into separate statements and tell apart facts, assumptions, interpretations, predictions, hypotheses, examples, advice and questions. Says which ones can be checked and what kind of evidence each needs. English and Dutch. | **text** |
| `hf_evidence_gap` | For each statement, compare the evidence you have with the kind it needs: a number needs a measurement, a cause needs a case where only that changed, a general rule needs more than one. Shows conflicts and statements for which nobody looked for counterevidence. | **claims**, evidence |
| `hf_contradiction` | Find statements that contradict each other within one text, between answers or between sessions: a negation, opposite words, or another number for the same thing. | **texts** |
| `hf_numeric_check` | Recalculate what a sentence says: a change in percent, a share, a sum, a total or average of a list, a unit conversion, doubled or halved. Notices percentage points called percent, and a percentage of the wrong base. Allows for rounding. | **items** |
| `hf_assumption_map` | List the assumptions that a text states, and the ones that its form implies: a cause assumes that nothing else changed, a comparison assumes equal conditions, 'no problems found' assumes a complete search. Gives a question for each. | **text**, conclusion |
| `hf_bias_check` | Check how a test or study was done against well-known risks: no comparison, a measure chosen afterwards, outcomes or cases left out, stopped when the result looked good, the maker as judge, only support collected. Lists what you did not say. | **study** |

## Review, references, measurements and saved work

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_source_check` | Compare references with bibliographic records that you looked up: title, authors, year, DOI and journal. Finds a DOI that belongs to another work, authors who did not write it, a wrong year, and retracted or replaced works. A reference without a record is unknown, not invented. | **citations**, **records**, complete |
| `hf_measure_check` | Check claims about a before-and-after measurement: faster, smaller, better quality, by how many percent. Compares repeated runs without assuming a normal distribution, separates a real change from noise, and names metrics that got worse without being mentioned and settings that also changed. | **metrics**, claims, settings, failedRuns |
| `hf_hypothesis_quality` | Look at eight points of a hypothesis: a test, a result that would refute it, how specific it is, data, other explanations, cost, what the answer changes, and limits. Asks for what is missing. Gives no score for truth. | **hypotheses** |
| `hf_science_review` | Review a conclusion as somebody who wants to refute it. Goes through eleven standard objections, takes your own, and keeps each one open until there is an answer with evidence. Shows when author and reviewer are the same. | **work**, **reviewer**, answers |
| `hf_checkpoint` | Keep what a next session or another agent needs: goal, requirements, facts with what they rest on, decisions, doubts and steps. On resume, shows only what must be looked at again because an input changed, and what still holds. Merges checkpoints of agents that worked side by side and shows conflicts. Stores nothing itself. | save, resume, merge |

## Evidence and research

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_evidence_graph` | See what a conclusion really rests on. Follows support, derivation, copying and assumptions back to sources, observations and experiments. Finds circular support, many reports with one origin, agreement by one maker, conclusions that hold only under an assumption, and what falls when one source is wrong or retracted. Use it when several agents or sources agree. | **nodes**, **edges**, focus |
| `hf_information_value` | Rank possible checks by the uncertainty they are expected to remove for their cost, and plan them within a budget. Shows checks that prove nothing because they come out the same either way, and checks that cannot change your decision. You supply the estimates. | **claims**, **checks**, budget |
| `hf_hypothesis_tree` | Version control for hypotheses and conclusions. Add steps (propose, refine, narrow, variant, merge, support, counter, answer, retract, restore) to a history that you keep yourself. Counterevidence stays with an idea when its wording changes. Flags an idea that was changed to escape counterevidence without a new prediction. Shows what changed since an earlier version, and refuses a history that was edited afterwards. | history, add, since |
| `hf_unexpected_result` | Compare results with what was expected beforehand, and decide which surprise deserves a new question. Looks first for dull causes: a wrong unit or scale, one odd value, values that never change, too few repeats. Asks for the other causes to be ruled out one by one, and only then turns the result into an open question. | **results**, minRepeats |
| `hf_regression_case` | Turn a proven mistake of an agent into a small case that can be replayed. Give the input of a check and say which statements were right or wrong; the case is shrunk to what matters. Replay a set of cases after a change to see what got worse, what improved and what is missed without a word. Runs only the check tools of HalluciForge. | make, replay |
| `hf_discovery_report` | Walk one round of research from observation to the next question. Shows which stage is missing, what is out of order (a test written after the run, a planned result left out, support claimed against the results), which tool helps next, and writes a short handoff with the doubts first. Runs no experiment. | **id**, observation, question, hypotheses, counterevidence, tests, execution, results, conclusions, replications, nextQuestion, limits |

## Find and call a tool

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_route` | Find the right tool. Describe your need in plain words, or choose a goal. Returns the best tools with their input, so you can call them directly or through hf_use. | goal, need |
| `hf_use` | Call any HalluciForge tool by name, also one that is not in your tool list. Find the name and its input with hf_route. The input is checked in the same way. | **tool**, **arguments** |

## Hypotheses, records and evidence

| Tool | What it does | Input |
| --- | --- | --- |
| `hf_experiment_register` | Return a portable SHA-256 digest of declared experiment criteria. Time is caller-supplied, not independently verified. Nothing is stored, scheduled, executed or authorized. | **hypothesisId**, **metric**, **operator**, **threshold**, **maxRuns**, **registeredAt** |
| `hf_source_ingest` | Fingerprint caller-supplied canonical base64 bytes locally. Locator, license and media type are declarations, not authenticated evidence. Does not read URLs or paths, persist bytes, or authenticate sources. | **base64**, metadata |
| `hf_capture` | Capture an unverified hypothesis from an observation. Returns a portable dossier; does not establish facts. | **id**, **domain**, **observation**, **claim**, **proposer**, assumptions |
| `hf_harvest` | Separate an unverified original claim, a caller-reported correction and an optional speculative hypothesis with an explicit support criterion (failure counts against the hypothesis). Does not verify, generate ideas or run experiments. | **original**, correction, innovation |
| `hf_plan` | Define falsifiable numeric tests before recording evidence. Returns updated dossier. | **dossier**, **tests** |
| `hf_record` | Append a caller-reported measurement with source and observer identity. Does not authenticate evidence. | **dossier**, **evidence** |
| `hf_assess` | Assess reported support and counterevidence without asserting verification. | **dossier** |
| `hf_compare` | Compare alternative hypotheses under identical declared test definitions. Never auto-selects a winner. | **dossiers** |
| `hf_epistemic_split` | Validate and separate caller-labeled fragments. Provide 1-10 distinct sourceIds for sourced_claim only; omit sourceIds for every other kind. Does not infer truth, fetch citations or authorize actions. | **fragments** |
| `hf_generate` | Generate bounded speculative candidates by combining caller-supplied mechanisms and predictions; optional external model proposals remain unverified. | **domain**, **observation**, **mechanisms**, modelProposals |
| `hf_abduce` | Order candidate explanations by declared observation coverage and contradictions; no truth ranking. | **observations**, **candidates** |
| `hf_analogize` | Find structural motif overlaps and propose explicit cross-domain transfer hypotheses. | **targetDomain**, **target**, **motifs**, **analogues** |
| `hf_provenance` | Map claims to caller-reported source clusters. Set includeLinks to include deduplicated, caller-reported claim-to-source evidence links. Reports are not authenticated. | **claims**, **sources**, **reports**, includeLinks |
| `hf_verify` | Triage declared evidence with source-cluster and reviewer diversity checks; does not authenticate. | **claimId**, **proposer**, **sources**, **reports** |
| `hf_counter` | Build falsification, alternative mechanism, confounder and boundary test requests. | **claim**, **prediction**, **alternative**, **confounders**, **boundary** |
| `hf_novelty` | Compute transparent lexical overlap with supplied prior-art descriptions, not legal or scientific novelty. | **idea**, **priorArt** |
| `hf_feasibility` | Separate criterion estimates, confidence, unknowns and blockers without a truth score. | **criteria** |
| `hf_preflight` | Review declared workflow side effects and risks; advisory only, no execution or authority grant. | **steps** |
| `hf_feedback` | Compute Brier score and a bounded calibration suggestion from labeled predictions. | **cases** |
| `hf_benchmark` | Compare paired candidate and baseline labels against supplied expected outcomes. | **cases** |
| `hf_finding` | Add evidence in words to a hypothesis: an interview, an observation, a document or an open answer. Keeps the exact words apart from your own summary, shows voices on both sides, unknown speakers and one person counted twice. Makes no score of it. | **dossier**, **finding** |
| `hf_migrate` | Convert a hypothesis dossier from version 1 to 2 or back, offline. Unknown fields are kept with their place, and a conversion that would lose evidence is refused. | **dossier**, to |

## Other names

These names work when you call them. They are not in the list.

| Name | Calls |
| --- | --- |
| `hf_execution_check` | `hf_audit_report` |
| `hf_handoff_diff` | `hf_check_handoff` |
| `hf_agent_consistency` | `hf_group_answers` |
| `hf_source_dependency` | `hf_evidence_graph` |
| `hf_completion_audit` | `hf_requirement_trace` |
| `hf_partial_success` | `hf_requirement_trace` |
| `hf_claim_replay` | `hf_regression_case` |
| `hf_missing_feature` | `hf_mine` |
| `hf_invention_discover` | `hf_mine` |
| `hf_research_handoff` | `hf_discovery_report` |
| `hf_innovation_map` | `hf_opportunity_rank` |

## Profiles

`--tools <profile>` offers a part of the list, which saves context in every request.

| Profile | Tools |
| --- | --- |
| `compact` | `hf_route`, `hf_use`, `hf_audit_report` |
| `check` | `hf_audit_report`, `hf_check_quotes`, `hf_check_calls`, `hf_check_refs`, `hf_check_handoff`, `hf_group_answers` |
| `forge` | `hf_mine`, `hf_forge`, `hf_gate`, `hf_harvest`, `hf_capture`, `hf_plan`, `hf_record`, `hf_finding`, `hf_assess` |
| `agent` | `hf_self_review`, `hf_context_drift`, `hf_requirement_trace`, `hf_silent_failure`, `hf_memory_audit`, `hf_temporal_check`, `hf_claim_trace`, `hf_claim_extract`, `hf_evidence_gap`, `hf_contradiction`, `hf_numeric_check`, `hf_assumption_map`, `hf_bias_check`, `hf_checkpoint` |
| `review` | `hf_check_quotes`, `hf_source_check`, `hf_measure_check`, `hf_hypothesis_quality`, `hf_science_review`, `hf_bias_check`, `hf_numeric_check` |
| `invent` | `hf_mine`, `hf_forge`, `hf_gate`, `hf_recombine`, `hf_counterfactual`, `hf_creative_error`, `hf_opportunity_rank`, `hf_prototype_plan`, `hf_idea_recovery`, `hf_experiment_design`, `hf_research_gap`, `hf_negative_result`, `hf_replicate_plan`, `hf_research_compare` |
| `research` | `hf_evidence_graph`, `hf_information_value`, `hf_hypothesis_tree`, `hf_unexpected_result`, `hf_regression_case`, `hf_discovery_report`, `hf_harvest`, `hf_capture`, `hf_plan`, `hf_record`, `hf_finding`, `hf_assess` |
| `essential` | `hf_audit_report`, `hf_check_quotes`, `hf_check_calls`, `hf_check_refs`, `hf_check_handoff`, `hf_group_answers`, `hf_mine`, `hf_forge`, `hf_gate` |
| `all` | all of them |
