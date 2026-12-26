import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";
import { tools } from "../src/tools.mjs";

const report = (cycle) => run("hf_discovery_report", { id: "round-1", ...cycle });
const codes = (result) => result.problems.map((entry) => entry.code);
const full = {
  observation: "Seedlings near the window grew 30% taller", question: "Is it the light?",
  hypotheses: [{ id: "light", claim: "More light", prediction: "Lamp group grows like the window group", proposer: "ann" }, { id: "warmth", claim: "More warmth", prediction: "Heated group grows like the window group", proposer: "ann" }],
  counterevidence: [{ hypothesisId: "light", where: "Three older trials" }, { hypothesisId: "warmth", where: "Three older trials", found: "One trial saw no effect of warmth" }],
  tests: [{ id: "trial", about: ["light", "warmth"], endsIf: "Lamp group within 5% of the dark group", registeredAt: "2026-03-01T09:00:00Z" }],
  execution: { authorisedBy: "greenhouse manager", by: "bob", startedAt: "2026-03-02T09:00:00Z" },
  results: [{ id: "r1", testId: "trial", outcome: "for", outcomeFor: [{ hypothesisId: "warmth", outcome: "against" }], observer: "bob" }],
  conclusions: [{ hypothesisId: "light", standing: "supported" }, { hypothesisId: "warmth", standing: "rejected" }],
  replications: [{ resultId: "r1", by: "cas", outcome: "for" }], nextQuestion: "How much light is enough?", limits: ["One plant species"],
};

test("a complete round has no problems and is still not proven", () => {
  const result = report(full);
  assert.deepEqual([result.status, result.problems, result.next, result.verified, result.executionAuthorized], ["round_complete", [], null, false, false]);
  assert.match(result.handoff, /light \(supported\)/);
  assert.match(result.handoff, /warmth \(rejected, 1 against\)/);
  assert.match(result.handoff, /trial: for, repeated/);
});

test("an empty round starts with the observation, and every advised tool exists", () => {
  const result = report({});
  assert.deepEqual([result.status, result.next.stage], ["in_progress", "observation"]);
  const known = new Set(tools.map((tool) => tool.name));
  let cycle = {};
  for (const [field, value] of Object.entries(full)) { const { next } = report(cycle); if (next) assert.ok(known.has(next.tool), next.tool); cycle = { ...cycle, [field]: value }; }
  assert.equal(report({ observation: "x", question: "y", hypotheses: [full.hypotheses[0]] }).next.stage, "alternatives");
});

test("order and honesty: late plans, missing results and ignored counterevidence are errors", () => {
  assert.ok(codes(report({ ...full, tests: [{ ...full.tests[0], registeredAt: "2026-03-05T09:00:00Z" }] })).includes("registered_after_start"));
  assert.ok(codes(report({ ...full, tests: [...full.tests, { id: "second", about: ["light"], endsIf: "x", registeredAt: "2026-03-01T09:00:00Z" }] })).includes("result_missing"));
  assert.ok(codes(report({ ...full, conclusions: [{ hypothesisId: "warmth", standing: "supported" }, full.conclusions[0]] })).includes("against_ignored"));
  assert.ok(codes(report({ ...full, conclusions: [{ hypothesisId: "light", standing: "rejected" }, full.conclusions[1]] })).includes("rejected_without_result"));
  assert.ok(codes(report({ ...full, execution: { by: "bob" } })).includes("no_authorisation"));
  assert.ok(codes(report({ ...full, hypotheses: [{ ...full.hypotheses[0], prediction: undefined }, full.hypotheses[1]].map((entry) => JSON.parse(JSON.stringify(entry))) })).includes("no_prediction"));
});

test("weak but honest rounds get warnings, not errors", () => {
  const own = report({ ...full, results: [{ ...full.results[0], observer: "ann" }], replications: [{ resultId: "r1", by: "ann", outcome: "for" }] });
  assert.deepEqual(codes(own).sort(), ["own_results_only", "same_observer"]);
  assert.equal(own.status, "round_complete");
  assert.ok(codes(report({ ...full, results: [...full.results, { id: "r2", outcome: "for" }] })).includes("unplanned"));
  assert.throws(() => report({ ...full, conclusions: [{ hypothesisId: "magic", standing: "open" }] }), /unknown id "magic"/);
});
