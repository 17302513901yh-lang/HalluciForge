import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const records = [
  { id: "r1", title: "Growth of maize under drought stress", authors: ["Jansen, Maria", "Okafor, Chidi"], year: 2019, doi: "10.1000/abc", venue: "Field Studies" },
  { id: "r2", title: "Sleep and memory in shift workers", authors: ["Ana Silva"], year: 2021, doi: "10.1000/xyz", status: "retracted" },
];
const cite = (citation, extra = {}) => run("hf_source_check", { citations: [{ id: "c", ...citation }], records, ...extra }).results[0];
test("references: right, mixed from two works, wrong author, retracted and unknown", () => {
  assert.equal(cite({ title: "Growth of Maize under Drought Stress", authors: ["M. Jansen", "et al."], year: 2019, doi: "https://doi.org/10.1000/ABC" }).verdict, "supported");
  const mixed = cite({ title: "Sleep and memory in shift workers", doi: "10.1000/abc" });
  assert.deepEqual([mixed.verdict, mixed.reason, mixed.titleFoundAs], ["contradicted", "doi_belongs_to_another_work", "r2"]);
  const author = cite({ title: "Growth of maize under drought stress", authors: ["Maria Jansen", "P. de Vries"], year: 2020 });
  assert.deepEqual(author.fields.filter((entry) => entry.state === "different").map((entry) => entry.field), ["year", "authors"]);
  assert.deepEqual(author.fields.at(-1).notAnAuthor, ["P. de Vries"]);
  assert.equal(cite({ title: "Sleep and memory in shift workers" }).reason, "retracted");
  assert.equal(cite({ title: "Quantum tides of the northern lakes" }).verdict, "not_checkable");
  assert.equal(cite({ title: "Quantum tides of the northern lakes" }, { complete: true }).verdict, "contradicted");
  assert.equal(cite({ recordId: "r2", venue: "Somewhere" }).verdict, "stale");
});

const frames = (before, after, extra = {}) => ({ id: "frame", unit: "ms", better: "lower", before, after, ...extra });
const slow = [16.2, 16.5, 16.1, 16.8, 16.3, 16.4];
const fast = [12.1, 12.4, 12.0, 12.6, 12.2, 12.3];
const say = (claim, metrics = [frames(slow, fast)], extra = {}) => run("hf_measure_check", { metrics, claims: [{ id: "c", metric: "frame", ...claim }], ...extra });
test("speed claims: supported, overstated, reversed, noise and too few runs", () => {
  assert.equal(say({ says: "better", percent: 25 }).claims[0].verdict, "supported");
  assert.equal(say({ says: "better", percent: 50 }).claims[0].verdict, "overstated");
  assert.equal(say({ says: "better", percent: 5 }).claims[0].verdict, "contradicted");
  assert.equal(say({ says: "better" }, [frames(fast, slow)]).claims[0].verdict, "contradicted");
  assert.equal(say({ says: "better" }, [frames([16, 17, 15, 18, 16.5], [15.9, 17.1, 15.2, 17.7, 16.4])]).claims[0].reason, "within_noise");
  assert.equal(say({ says: "better" }, [frames([16, 16.1, 16.2], [12, 12.1, 12.2])]).claims[0].reason, "too_few_runs");
  assert.equal(say({ says: "same" }, [frames([16, 17, 15, 18, 16.5], [15.9, 17.1, 15.2, 17.7, 16.4])]).claims[0].verdict, "not_checkable");
});
test("one odd run does not make or hide a change, and a loss elsewhere is named", () => {
  assert.equal(say({ says: "better" }, [frames([...slow, 90], fast)]).metrics[0].change.percent < -20, true);
  const memory = { id: "memory", unit: "MB", better: "lower", before: [100, 101, 102, 99, 100, 101], after: [180, 181, 179, 182, 180, 183] };
  const result = say({ says: "better" }, [frames(slow, fast), memory]);
  assert.deepEqual([result.worse, result.notMentioned], [["memory"], ["memory"]]);
  const other = say({ says: "better" }, [frames(slow, fast)], { settings: { before: { shadows: "on", resolution: "4K" }, after: { shadows: "off", resolution: "1080p" }, changedOnPurpose: ["shadows"] } });
  assert.deepEqual([other.claims[0].reason, other.otherSettingsThatDiffer], ["more_changed", ["resolution"]]);
});
test("the interval matches the rank tables: 4 and 4 can decide, 3 and 3 cannot", () => {
  const interval = (n) => run("hf_measure_check", { metrics: [{ id: "m", unit: "s", better: "higher", before: Array.from({ length: n }, (_, i) => i - 100), after: Array.from({ length: n }, (_, i) => i) }] }).metrics[0].change;
  assert.equal(interval(3).interval95, null);
  assert.deepEqual(interval(4), { absolute: 100, interval95: [97, 103] });
  // The known critical value is 13 for 8 and 8 at 5%: the 14th difference from each side.
  assert.deepEqual(interval(8), { absolute: 100, interval95: [97, 103] });
  assert.ok(run("hf_measure_check", { metrics: [{ id: "m", unit: "s", better: "higher", before: Array.from({ length: 200 }, (_, i) => i % 17), after: Array.from({ length: 200 }, (_, i) => i % 17) }] }).metrics[0].state === "no_clear_difference");
});

test("a hypothesis without a test or a way to fail is not ready", () => {
  const good = { id: "good", claim: "Watering at night saves 10% water", tests: ["water per m2, 10% less"], wrongWhen: "less than 5% saved", data: "can_be_collected", alternatives: ["cooler week", "other soil"], cost: 200, changesWhat: "the watering schedule", limits: ["sandy soil"] };
  const result = run("hf_hypothesis_quality", { hypotheses: [{ id: "vague", claim: "Music might help" }, good] });
  assert.deepEqual(result.results.map((entry) => [entry.id, entry.state]), [["good", "ready_to_test"], ["vague", "not_testable_yet"]]);
  assert.equal(result.results[1].points.find((entry) => entry.point === "specific").state, "weak");
});

test("objections stay open until there is evidence, and a self-review is called that", () => {
  const work = { conclusion: "Night watering always saves water", kind: "cause", author: "Ann", repeats: 1, testedOn: ["sand"], concludedFor: ["sand", "clay"] };
  const result = run("hf_science_review", { work, reviewer: "ann", answers: [{ objection: "once", text: "We are sure" }, { objection: "instrument", text: "Checked", evidence: "scale-check.csv" }] });
  assert.deepEqual([result.status, result.independent], ["serious_objections_open", false]);
  const state = Object.fromEntries(result.objections.map((entry) => [entry.id, entry.state]));
  assert.deepEqual([state.once, state.instrument, state.no_comparison], ["answered_without_evidence", "answered_with_evidence", "open"]);
  assert.deepEqual(result.objections.find((entry) => entry.id === "wider_than_tested").about, ["clay"]);
  assert.throws(() => run("hf_science_review", { work, reviewer: "bob", answers: [{ objection: "nonsense", text: "x" }] }), /not an open objection/);
  const clean = { conclusion: "In this field, night watering used 10% less water", kind: "cause", author: "Ann", repeats: 6, testedOn: ["sand"], concludedFor: ["sand"], controls: ["day plot"], alternatives: [{ text: "rain", ruledOutBy: "covered plots" }], instrumentCheckedWith: "10 l bucket", counterevidence: [], plannedBefore: true, materials: ["data.csv"], excluded: [] };
  assert.equal(run("hf_science_review", { work: clean, reviewer: "Bob" }).status, "standard_objections_answered");
});

const save = (extra = {}) => run("hf_checkpoint", { save: { goal: "Port the parser", owner: "agent-a", inputs: [{ id: "spec", digest: "1" }, { id: "code", digest: "2" }], facts: [{ id: "f1", text: "The spec wants UTF-8", restsOn: ["spec"] }, { id: "f2", text: "The parser is slow", restsOn: ["code"] }], decisions: [{ id: "d1", text: "Rewrite the loop", restsOn: ["f2"] }], steps: [{ id: "s1", text: "Read", state: "done" }, { id: "s2", text: "Rewrite", state: "todo" }], ...extra } }).checkpoint;
test("after a lost context only what rests on a changed input is looked at again", () => {
  const same = run("hf_checkpoint", { resume: { checkpoint: save(), inputs: [{ id: "spec", digest: "1" }, { id: "code", digest: "2" }] } });
  assert.deepEqual([same.stillValid, same.checkAgain, same.nextStep.id], [["f1", "f2", "d1"], [], "s2"]);
  const changed = run("hf_checkpoint", { resume: { checkpoint: save(), inputs: [{ id: "spec", digest: "1" }, { id: "code", digest: "3" }] } });
  assert.deepEqual([changed.stillValid, changed.checkAgain.map((entry) => [entry.id, entry.because])], [["f1"], [["f2", "rests_on:code"], ["d1", "rests_on:f2"]]]);
  assert.deepEqual(run("hf_checkpoint", { resume: { checkpoint: save() } }).stillValid, []);
  assert.throws(() => run("hf_checkpoint", { resume: { checkpoint: { ...save(), goal: "Something else" } } }), /was changed after it was saved/);
  assert.throws(() => run("hf_checkpoint", { resume: { checkpoint: { ...save(), schemaVersion: 2 } } }), /schemaVersion 2/);
  assert.throws(() => save({ facts: [{ id: "f", text: "t", restsOn: ["nothing"] }] }), /unknown id/);
});
test("parallel work is merged, and a conflict is shown instead of solved", () => {
  const other = save({ owner: "agent-b", facts: [{ id: "f1", text: "The spec wants UTF-8", restsOn: ["spec"] }, { id: "f3", text: "There are 40 tests", restsOn: ["code"] }], decisions: [] });
  const merged = run("hf_checkpoint", { merge: [save(), other] });
  assert.deepEqual([merged.status, merged.checkpoint.facts.map((entry) => entry.id), merged.checkpoint.owner], ["merged", ["f1", "f2", "f3"], "agent-a+agent-b"]);
  const clash = run("hf_checkpoint", { merge: [save(), save({ owner: "agent-b", inputs: [{ id: "spec", digest: "1" }, { id: "code", digest: "9" }] })] });
  assert.deepEqual([clash.status, clash.conflicts[0].id, clash.checkpoint], ["conflicts", "code", undefined]);
  assert.throws(() => run("hf_checkpoint", {}), /exactly one/);
});
test("a plain question finds the new tools", () => {
  for (const [need, name] of [["is my game really faster after the change", "hf_measure_check"], ["continue after the context was lost", "hf_checkpoint"], ["check the authors and year of a paper", "hf_source_check"], ["find weak spots in my conclusion like a peer reviewer", "hf_science_review"]]) assert.ok(run("hf_route", { need }).tools.slice(0, 3).some((tool) => tool.name === name), `${need}: ${run("hf_route", { need }).tools.map((tool) => tool.name)}`);
});

test("one author in many notations, and another author with the same surname", () => {
  const book = [{ id: "r", title: "Night work", authors: ["Garcia Lopez, Elena", "O'Brien, Sean", "van den Berg, Tim", "Müller, Jürgen"] }];
  const verdict = (author) => run("hf_source_check", { citations: [{ id: "c", recordId: "r", authors: [author] }], records: book }).results[0].verdict;
  for (const author of ["Elena Garcia Lopez", "E. Garcia Lopez", "Garcia Lopez E", "Garcia Lopez, E.", "Sean O’Brien", "Berg, T. van den", "Tim van den Berg", "Muller J", "J. Müller"]) assert.equal(verdict(author), "supported", author);
  for (const author of ["P. O'Brien", "Elena Garcia Marquez", "Lopez, P.", "Anna Schmidt", "Bergman, T."]) assert.equal(verdict(author), "contradicted", author);
});

test("runs that crashed cannot make a change look better", () => {
  const input = { metrics: [frames(slow, fast)], claims: [{ id: "c", metric: "frame", says: "better" }] };
  assert.equal(run("hf_measure_check", { ...input, failedRuns: { before: 0, after: 4 } }).claims[0].reason, "more_runs_failed");
  assert.equal(run("hf_measure_check", { ...input, failedRuns: { before: 2, after: 2 } }).claims[0].verdict, "supported");
});
