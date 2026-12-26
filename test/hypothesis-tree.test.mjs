import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const tree = (args) => run("hf_hypothesis_tree", args);
const idea = (result, id) => result.ideas.find((entry) => entry.id === id);
const start = [
  { id: "h1", type: "propose", text: "The cache makes loading faster", prediction: "Second load below 100 ms" },
  { id: "k1", type: "counter", on: ["h1"], evidence: ["run 12: second load 180 ms"] },
];

test("counterevidence survives a new wording until a step answers it", () => {
  const first = tree({ add: start });
  assert.deepEqual(idea(first, "h1").openCounterevidence, ["k1"]);
  const second = tree({ history: first.history, add: [{ id: "h2", type: "refine", on: ["h1"], text: "The cache helps for large files", prediction: "Files above 5 MB load below 100 ms", reason: "Run 12 used a small file" }] });
  assert.deepEqual([idea(second, "h1").state, idea(second, "h2").openCounterevidence, idea(second, "h2").lineage], ["replaced", ["k1"], ["h1"]]);
  assert.deepEqual(second.flags, []);
  const third = tree({ history: second.history, add: [{ id: "a1", type: "answer", on: ["h2"], text: "k1", evidence: ["run 14: 8 MB file 70 ms"] }] });
  assert.deepEqual(idea(third, "h2").openCounterevidence, []);
  assert.deepEqual(idea(third, "h2").inheritedCounterevidence, ["k1"]);
});

test("changing an idea to escape counterevidence is flagged when it predicts nothing new", () => {
  for (const prediction of [undefined, "second load below 100 ms"]) {
    const result = tree({ add: [...start, { id: "h2", type: "refine", on: ["h1"], text: "The cache makes loading faster in most cases", reason: "Exception", ...(prediction ? { prediction } : {}) }] });
    assert.deepEqual(result.flags.map((flag) => flag.code), ["rescued_without_new_prediction"]);
  }
});

test("retract and restore keep the reason, and descendants show the loss", () => {
  const steps = [{ id: "h1", type: "propose", text: "A" }, { id: "v", type: "variant", on: ["h1"], text: "B", reason: "Other mechanism" }, { id: "r", type: "retract", on: ["h1"], reason: "No battery was light enough" }];
  const gone = tree({ add: steps });
  assert.deepEqual([idea(gone, "h1").state, idea(gone, "h1").retractedFor, idea(gone, "v").retractedAncestors], ["retracted", "No battery was light enough", ["h1"]]);
  const back = tree({ history: gone.history, add: [{ id: "b", type: "restore", on: ["h1"], reason: "New cells weigh half" }], since: gone.head });
  assert.deepEqual(back.changes.stateChanged, [{ id: "h1", from: "retracted", to: "open" }]);
  assert.deepEqual(back.flags.map((flag) => flag.code), ["restored_without_evidence"]);
});

test("a rewritten history is refused at the step where it was changed", () => {
  const { history, head } = tree({ add: start });
  const forged = structuredClone(history);
  forged[0].prediction = "Second load below 200 ms";
  assert.throws(() => tree({ history: forged }), /from step 1 \("h1"\)/);
  assert.throws(() => tree({ history: history.slice(1) }), /from step 1/);
  assert.equal(tree({ history }).head, head);
  assert.equal(tree({ add: start }).head, head);
});

test("steps that make no sense are refused with the reason", () => {
  assert.throws(() => tree({}), /pass "history", "add", or both/);
  assert.throws(() => tree({ add: [{ id: "x", type: "refine", on: ["nope"], text: "t", reason: "r" }] }), /unknown idea "nope"/);
  assert.throws(() => tree({ add: [...start, { id: "m", type: "merge", on: ["h1"], text: "t", reason: "r" }] }), /at least two/);
  assert.throws(() => tree({ add: [...start, { id: "s", type: "support", on: ["h1"] }] }), /needs evidence/);
  assert.throws(() => tree({ add: [...start, { id: "h1", type: "propose", text: "again" }] }), /used before/);
  assert.throws(() => tree({ add: [...start, { id: "r", type: "retract", on: ["h1"], reason: "x" }, { id: "n", type: "refine", on: ["h1"], text: "t", reason: "r" }] }), /is retracted/);
});

const sort = (results, extra = {}) => run("hf_unexpected_result", { results: [].concat(results), ...extra });
const others = ["instrument", "data_entry", "selection", "changed_conditions", "chance"].map((cause) => ({ cause, how: "checked" }));

test("a surprise that fits after a unit change is a measurement to check, not a discovery", () => {
  for (const [values, words] of [[[2.1, 2.2, 2.15], /factor 1000/], [[0.35, 0.36, 0.34], /percentage/], [[-20, -21, -19], /opposite sign/]]) {
    const expected = words.source.includes("1000") ? { low: 2000, high: 2400 } : words.source === "percentage" ? { low: 30, high: 40 } : { low: 15, high: 25 };
    const [result] = sort({ id: "r", expected, values, excluded: others }).results;
    assert.equal(result.status, "check_measurement");
    assert.match(result.suspects[0].detail, words);
  }
});

test("only a repeated surprise with every dull cause ruled out becomes a question", () => {
  const base = { id: "yield", metric: "crop yield", unit: "kg", domain: "agriculture", expected: { low: 40, high: 50 }, values: [71, 69, 73, 70] };
  const early = sort(base);
  assert.equal(early.results[0].status, "rule_out_causes");
  assert.deepEqual(early.results[0].stillOpen.map((entry) => entry.cause), others.map((entry) => entry.cause));
  const ready = sort({ ...base, excluded: others });
  assert.equal(ready.results[0].status, "open_question");
  assert.equal(ready.discoveryEstablished, false);
  const { tool, arguments: args } = ready.results[0].dossierInput;
  assert.equal(run(tool, args).hypothesis.domain, "agriculture");
});

test("few, scattered, identical or single odd values are not a finding", () => {
  const expected = { low: 40, high: 50 };
  const status = (values) => sort({ id: "r", expected, values, excluded: others }).results[0].status;
  assert.equal(status([70]), "repeat_first");
  assert.equal(status([70, 20, 71, 45, 72]), "repeat_first");
  assert.equal(status([70, 70, 70]), "check_measurement");
  assert.equal(status([70, 71, 45]), "repeat_first");
  assert.equal(status([70, 45]), "check_measurement");
  assert.equal(status([45, 46, 70]), "within_expectation");
  assert.throws(() => sort({ id: "r", expected: { low: 5, high: 1 }, values: [1] }), /above expected.high/);
});

test("many comparisons come with a warning, and the most promising surprise comes first", () => {
  const plain = Array.from({ length: 11 }, (_, index) => ({ id: `m${index}`, expected: { low: 0, high: 10 }, values: [5, 5.1, 5.2] }));
  const result = sort([...plain, { id: "odd", expected: { low: 1, high: 2 }, values: [3.1, 3.2, 3.15], excluded: others }]);
  assert.equal(result.results[0].id, "odd");
  assert.match(result.limitations[1], /You looked at 12 results/);
});
