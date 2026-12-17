import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

// Two synthetic settings where a repeated key can save work but a unique key cannot.
const fixtures = [
  { domain: "software", rule: "Cache reads by key", unit: "reads" },
  { domain: "logistics", rule: "Combine deliveries by address", unit: "stops" }
];

for (const { domain, rule, unit } of fixtures) {
  test(`${domain}: savings on distinct keys count against the claim`, () => {
    const id = `${domain}-savings`;
    const dossier = run("hf_capture", {
      id, domain, proposer: "fixture-author", observation: "Some keys repeat.",
      claim: `${rule} to save ${unit} only when keys repeat.`
    });

    // Register both criteria before supplying either report.
    const register = (keys, operator, threshold) => run("hf_experiment_register", {
      hypothesisId: id, metric: `${unit} saved on ${keys}`, operator, threshold,
      maxRuns: 1, registeredAt: "2026-01-01T00:00:00.000Z"
    });
    const primary = register("ABAB", ">=", 2);
    const control = register("ABCD", "==", 0);
    assert.notEqual(primary.sha256, control.sha256);
    assert.equal(control.timestamp.verified, false);

    const criterion = (testId, { manifest: { metric, operator, threshold } }) => ({
      id: testId, metric, unit, operator, threshold,
      procedure: "Start empty. Compare the same four keys with and without grouping."
    });
    const plan = run("hf_plan", {
      dossier, tests: [criterion("primary", primary), criterion("control", control)]
    });

    const report = (dossier, testId, count) => run("hf_record", {
      dossier, evidence: {
        id: `report-${testId}`, testId, observer: "fixture-observer",
        source: `synthetic:${id}:${testId}`, method: "Baseline minus candidate",
        value: 4 - count, unit
      }
    });
    const targetMet = report(plan, "primary", 2);
    assert.equal(run("hf_assess", { dossier: targetMet }).status, "insufficient_evidence");

    // Alternative outcomes, not two runs of the same registration.
    const assess = count => run("hf_assess", { dossier: report(targetMet, "control", count) });
    const unchanged = assess(4);
    assert.equal(unchanged.status, "support_reported_for_all_tests");
    assert.equal(unchanged.verified, false);

    const changed = assess(3);
    assert.equal(changed.results[0].status, "support_reported");
    assert.deepEqual(changed.results[1].counterevidence, ["report-control"]);
    assert.equal(changed.status, "counterevidence_reported");
    assert.equal(changed.verified, false);
  });
}
