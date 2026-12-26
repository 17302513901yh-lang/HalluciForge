import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";
import { tools } from "../src/tools.mjs";

test("parts are chained when one gives what the next needs, across fields", () => {
  const parts = [
    { id: "microphone", needs: ["sound"], gives: ["signal"], domain: "audio", limit: "not above 40 kHz" },
    { id: "filter", needs: ["signal"], gives: ["clean signal"], domain: "electronics" },
    { id: "classifier", needs: ["clean signal"], gives: ["species"], domain: "biology" },
    { id: "camera", needs: ["light"], gives: ["species"], domain: "optics" },
  ];
  const result = run("hf_recombine", { parts, have: ["sound"], want: "species" });
  assert.equal(result.status, "complete_chain");
  assert.deepEqual(result.combinations[0].parts, ["microphone", "filter", "classifier"]);
  assert.deepEqual(result.combinations[0].limits, ["microphone: not above 40 kHz"]);
  assert.deepEqual(result.combinations.find((entry) => entry.parts.join() === "camera").missing, ["light"]);
  assert.equal(run("hf_recombine", { parts, want: "gold" }).status, "no_part_gives_this");
  const many = Array.from({ length: 60 }, (_, index) => ({ id: `p${index}`, needs: ["a", "b"], gives: ["a", "b"] }));
  assert.ok(run("hf_recombine", { parts: many, want: "a", maxParts: 6 }).combinations.length <= 10);
});

test("what it would take: order, blockers, unknowns and loops", () => {
  const conditions = [
    { id: "app", text: "The app shows it", holds: "no", after: ["sensor"], effort: 3 }, { id: "sensor", text: "A sensor measures it", holds: "no", after: ["power"], effort: 5 },
    { id: "power", text: "There is power", holds: "no" }, { id: "need", text: "People want it", holds: "yes" },
  ];
  const result = run("hf_counterfactual", { goal: "Show soil moisture", conditions });
  assert.deepEqual([result.status, result.change.map((entry) => entry.id), result.effort], ["possible_if_changed", ["power", "sensor", "app"], { known: 8, withoutEstimate: 1 }]);
  const stuck = run("hf_counterfactual", { goal: "g", conditions: [...conditions.slice(0, 2), { ...conditions[2], canChange: false }] });
  assert.deepEqual([stuck.status, stuck.change.map((entry) => entry.waitsForBlocker)], ["blocked", [true, true]]);
  assert.equal(run("hf_counterfactual", { goal: "g", conditions: [{ id: "a", text: "t", holds: "unknown" }] }).status, "depends_on_unknowns");
  assert.throws(() => run("hf_counterfactual", { goal: "g", conditions: [{ id: "a", text: "t", holds: "no", after: ["b"] }, { id: "b", text: "t", holds: "no", after: ["a"] }] }), /wait for each other/);
});

test("an invented name is taken apart, and stays non-existent", () => {
  const concepts = [{ name: "rename_file" }, { name: "undo" }, { name: "open_door" }];
  const mix = run("hf_creative_error", { mistake: { name: "undoRename" }, concepts });
  assert.deepEqual([mix.status, mix.madeOf.map((entry) => entry.name).sort(), mix.ideaEstablished], ["mix_of_existing_things", ["rename_file", "undo"], false]);
  assert.match(mix.boundary, /does not exist/);
  assert.equal(run("hf_creative_error", { mistake: { name: "zorbify" }, concepts }).status, "no_known_part");
});

test("ideas without a user come after ideas with one, and a close race is called close", () => {
  const result = run("hf_opportunity_rank", { ideas: [
    { id: "agents-want", value: 100, effort: 1, confidence: 0.9, seenInSessions: 12 }, { id: "asked", value: 10, effort: 2, confidence: 0.8, askedByUsers: true },
    { id: "asked-too", value: 9, effort: 2, confidence: 0.8, askedByUsers: true }, { id: "stuck", value: 90, effort: 1, askedByUsers: true, blockers: ["no licence"] },
  ] });
  assert.deepEqual(result.ranking.map((entry) => entry.id), ["asked", "asked-too", "agents-want", "stuck"]);
  assert.equal(result.firstPlace, "close");
  assert.match(result.ranking[2].note, /not a user/);
  assert.ok(result.beatenOnEveryPoint.includes("asked-too"));
});

test("a plan names its gaps, keeps the mistake apart and guards an invented package", () => {
  const bare = run("hf_prototype_plan", { idea: { id: "i", title: "Fade" } });
  assert.equal(bare.gaps.length, 8);
  const idea = { id: "i", title: "Fade", fromMistake: "fade_out exists", problem: "Hard cut in the menu", hypothesis: "Players stop complaining", design: ["one function"], acceptance: ["7 of 10 prefer it"], tests: [{ text: "fades in 2 s", kind: "must_work" }, { text: "negative time", kind: "must_fail" }], counterevidence: ["nobody complained yet"], stopRules: ["5 of 10 or fewer"], maxDays: 2 };
  const full = run("hf_prototype_plan", { idea });
  assert.deepEqual([full.status, full.records.mistake.status, full.records.idea.status, full.executionAuthorized], ["ready_to_hand_over", "false_or_unproven", "speculative", false]);
  assert.match(full.plan, /That statement stays false/);
  assert.match(run("hf_prototype_plan", { idea: { ...idea, kind: "package" } }).guard, /Do not install/);
  assert.match(run("hf_prototype_plan", { idea: { ...idea, tests: idea.tests.slice(0, 1) } }).gaps[0].ask, /refused/);
});

test("a rejected idea is reopened only when the change is shown, and the step fits the history tool", () => {
  const conditions = [{ id: "battery", text: "Batteries were too heavy", now: "solved", evidence: "Cell of 2026 weighs half" }, { id: "price", text: "Too expensive", now: "still_there" }, { id: "law", text: "Not allowed", now: "solved" }];
  const result = run("hf_idea_recovery", { rejected: [{ id: "drone", because: ["battery"] }, { id: "ferry", because: ["battery", "price"] }, { id: "taxi", because: ["law"] }], conditions });
  assert.deepEqual(result.ideas.map((entry) => [entry.id, entry.state]), [["drone", "can_be_reopened"], ["taxi", "show_the_change_first"], ["ferry", "partly_unblocked"]]);
  const history = run("hf_hypothesis_tree", { add: [{ id: "drone", type: "propose", text: "Deliver by drone" }, { id: "r", type: "retract", on: ["drone"], reason: "Batteries were too heavy" }, result.ideas[0].historyStep.step] });
  assert.equal(history.ideas[0].state, "open");
  assert.deepEqual(history.flags, []);
});

const design = (extra = {}) => run("hf_experiment_design", { id: "e", hypothesis: "h", groups: ["old", "new"], outcome: { name: "time", unit: "ms", better: "lower" }, smallestEffect: 5, baseline: { spread: 10 }, ...extra });
test("the number of runs matches known values, and the order can be made again", () => {
  assert.equal(design().perGroup.needed, 64);
  assert.equal(design({ smallestEffect: 8 }).perGroup.needed, 26);
  const share = design({ outcome: { name: "sign-up", unit: "share", better: "higher" }, smallestEffect: 0.05, baseline: { share: 0.1 } });
  assert.ok(Math.abs(share.perGroup.needed - 685) <= 5, String(share.perGroup.needed));
  assert.deepEqual(design().order, design().order);
  assert.notDeepEqual(design().order.blocks, design({ seed: "2" }).order.blocks);
  for (const block of design().order.blocks) assert.deepEqual([...block].sort(), ["new", "old"]);
  assert.ok(design({ groups: ["old", "a", "b", "c"] }).perGroup.needed > 64);
});

test("too few runs, one group and open confounders give warnings, and the plan fits hf_plan", () => {
  const small = design({ maxPerGroup: 10, confounders: [{ name: "room temperature" }] });
  assert.ok(small.perGroup.chanceToFindEffect < 0.25);
  assert.equal(small.warnings.length, 2);
  assert.match(design({ groups: ["new"] }).warnings[0], /nothing to compare/);
  assert.throws(() => design({ baseline: { spread: 1, share: 0.5 } }), /baseline/);
  const dossier = run("hf_capture", { id: "h1", domain: "speed", observation: "slow", claim: "new is faster", proposer: "ann" });
  assert.equal(run("hf_plan", { dossier, tests: [design().planInput.test] }).hypothesis.tests[0].threshold, -5);
});

test("the frontier puts first what much rests on and nobody looked at", () => {
  const result = run("hf_research_gap", { questions: [{ id: "base", for: 0, against: 0 }, { id: "top", for: 4, against: 0, origins: 3, needs: ["base"] }, { id: "fight", for: 2, against: 3 }, { id: "thin", for: 5, against: 0, origins: 1 }] });
  assert.equal(result.frontier[0].id, "base");
  assert.deepEqual(result.map, { unknown: ["base"], contested: ["fight"], thin: ["thin"], supported_so_far: ["top"] });
});

test("failures: a shared setting, a repeated attempt and a plan that failed before", () => {
  const attempts = [{ id: "1", setup: { glue: "A", heat: 20 }, outcome: "failed" }, { id: "2", setup: { glue: "A", heat: 40 }, outcome: "failed" }, { id: "3", setup: { glue: "B", heat: 40 }, outcome: "worked" }, { id: "4", setup: { glue: "A", heat: 20 }, outcome: "failed" }];
  const result = run("hf_negative_result", { attempts, planned: { glue: "A", heat: 20 } });
  assert.deepEqual([result.suspects[0].key, result.suspects[0].value, result.suspects[0].inShareOfFailures], ["glue", "A", 1]);
  assert.deepEqual(result.repeatedFailures, [["1", "4"]]);
  assert.deepEqual([result.status, result.planned.triedBefore], ["failed_before", ["1", "4"]]);
  const other = run("hf_negative_result", { attempts, planned: { glue: "B", heat: 20 } });
  assert.deepEqual([other.status, other.planned.triedBefore, other.planned.hasSuspect], ["has_a_suspect", [], ["heat = 20"]]);
  assert.equal(run("hf_negative_result", { attempts, planned: { glue: "B", heat: 60 } }).status, "pattern_seen");
});

test("a repeat is judged against a margin, never without one", () => {
  const original = { id: "r", value: 100, unit: "ms", spread: 5, repeats: 10, observer: "ann", procedure: "p", parameters: { size: 1 }, environment: { os: "x" }, inputDigest: "sha256:1" };
  const repeat = (result, extra = {}) => run("hf_replicate_plan", { original: { ...original, ...extra }, result: { unit: "ms", repeats: 10, ...result } }).comparison;
  assert.equal(repeat({ value: 103 }).verdict, "supported");
  assert.equal(repeat({ value: 120, parameters: { size: 2 } }).verdict, "contradicted");
  assert.deepEqual(repeat({ value: 120, parameters: { size: 2 } }).changed, ["size"]);
  assert.equal(run("hf_replicate_plan", { original: { id: "r", value: 1, unit: "s" }, result: { value: 1, unit: "s" } }).comparison.verdict, "not_checkable");
  assert.equal(run("hf_replicate_plan", { original: { id: "r", value: 1, unit: "s" } }).missing.length, 5);
  assert.throws(() => repeat({ value: 1, unit: "s" }), /Units differ/);
});

test("studies that differ are split by the trait that fits, without a winner", () => {
  const study = (id, value, season, extra = {}) => ({ id, question: "Does it grow?", measure: "height", unit: "cm", value, spread: 2, n: 40, traits: { season, country: "NL" }, ...extra });
  const [group] = run("hf_research_compare", { studies: [study("a", 20, "summer"), study("b", 20.3, "summer"), study("c", 12, "winter")] }).groups;
  assert.deepEqual([group.state, group.mayExplain], ["differ", ["season"]]);
  assert.equal(run("hf_research_compare", { studies: [study("a", 20, "s"), study("b", 20.2, "s", { data: "x" })] }).winner, null);
  assert.equal(run("hf_research_compare", { studies: [study("a", 20, "s"), { ...study("b", 20, "s"), spread: undefined, n: undefined }].map((entry) => JSON.parse(JSON.stringify(entry))) }).groups[0].state, "margin_missing");
  assert.equal(run("hf_research_compare", { studies: [study("a", 20, "s"), study("b", 20, "s", { unit: "mm" })] }).groups[0].state, "alone");
});

test("every tool refuses an unknown field and returns the same answer twice", () => {
  for (const tool of tools.filter((entry) => entry.inputSchema.additionalProperties === false)) assert.throws(() => run(tool.name, { surprise: 1 }), undefined, tool.name);
  const args = { ideas: [{ id: "a", value: 1, effort: 1 }, { id: "b", value: 1, effort: 1 }] };
  assert.equal(JSON.stringify(run("hf_opportunity_rank", args)), JSON.stringify(run("hf_opportunity_rank", args)));
});
