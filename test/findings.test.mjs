import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const start = () => run("hf_plan", { dossier: run("hf_capture", { id: "h1", domain: "teaching", observation: "pupils stop early", claim: "shorter lessons help", proposer: "ann" }), tests: [{ id: "t1", procedure: "compare", metric: "finished", unit: "percent", operator: ">=", threshold: 10 }] });
const add = (dossier, finding) => run("hf_finding", { dossier, finding: { kind: "interview", observer: "bob", source: "notes-1", ...finding } });

test("findings in words show both sides, unknown speakers and one person twice, without a score", () => {
  let out = add(start(), { id: "f1", relation: "supports", said: "I finally finished one.", speaker: "Pupil 3" });
  out = add(out.dossier, { id: "f2", relation: "contradicts", said: "Too short to learn anything.", speaker: "pupil 3" });
  out = add(out.dossier, { id: "f3", relation: "supports", noted: "Liked it.", observer: "ann" });
  assert.equal(out.dossier.schemaVersion, 2);
  assert.deepEqual([out.findings.status, out.findings.onBothSides, out.findings.speakerUnknown, out.findings.onlyInOwnWords, out.findings.writtenDownByProposer], ["voices_on_both_sides", ["pupil 3"], ["f3"], ["f3"], ["f3"]]);
  assert.equal(/score|confidence/i.test(JSON.stringify(out.findings)), false);
  const assessed = run("hf_assess", { dossier: out.dossier });
  assert.deepEqual([assessed.status, assessed.findings.for, assessed.verified], ["insufficient_evidence", ["f1", "f3"], false]);
  // A measurement can still be added, and the findings stay.
  const more = run("hf_record", { dossier: out.dossier, evidence: { id: "e1", testId: "t1", observer: "bob", source: "s", method: "m", value: 12, unit: "percent" } });
  assert.deepEqual([more.findings.length, run("hf_assess", { dossier: more }).status], [3, "support_reported_for_all_tests"]);
});

test("a finding refuses a number for its strength, a missing text, a double id and an unknown test", () => {
  const one = add(start(), { id: "f1", relation: "mixed", said: "Yes and no." }).dossier;
  assert.throws(() => add(one, { id: "f2", relation: "supports", said: "x", confidence: 0.8 }), /no "confidence"/);
  assert.throws(() => add(one, { id: "f2", relation: "supports" }), /"said".*"noted"/);
  assert.throws(() => add(one, { id: "f1", relation: "supports", said: "x" }), /Duplicate evidence ID/);
  assert.throws(() => add(one, { id: "f2", relation: "supports", said: "x", testId: "t9" }), /unknown test/);
});

test("version 1 to 2 and back gives the same file, with unknown fields in their place", () => {
  const old = { ...run("hf_record", { dossier: start(), evidence: { id: "e1", testId: "t1", observer: "bob", source: "s", method: "m", value: 3, unit: "percent" } }), labNumber: 7 };
  old.evidence[0] = { ...old.evidence[0], room: { floor: 2 } };
  old.hypothesis = { ...old.hypothesis, nickname: "short" };
  const before = JSON.stringify(old);
  const up = run("hf_migrate", { dossier: old });
  assert.equal(JSON.stringify(old), before);
  assert.deepEqual([up.from, up.to, up.keptAside], [1, 2, "labNumber, hypothesis.nickname, evidence.0.room"]);
  assert.deepEqual(run("hf_migrate", { dossier: up.dossier, to: 1 }).dossier, old);
  assert.equal(run("hf_assess", { dossier: up.dossier }).status, "counterevidence_reported");
  assert.equal(run("hf_migrate", { dossier: up.dossier }).changed, false);
});

test("a migration refuses a newer version, a loss and an unsafe name", () => {
  assert.throws(() => run("hf_migrate", { dossier: { ...start(), schemaVersion: 3 } }), /version 1 and 2, not 3.*newer/s);
  assert.throws(() => run("hf_migrate", { dossier: { hypothesis: {}, evidence: [] } }), /without a version/);
  const full = add(start(), { id: "f1", relation: "supports", said: "x" }).dossier;
  assert.throws(() => run("hf_migrate", { dossier: full, to: 1 }), /cannot hold findings \(f1\)/);
  const bad = { ...run("hf_migrate", { dossier: start() }).dossier, extra: [{ path: ["__proto__", "x"], value: "1" }] };
  assert.throws(() => run("hf_migrate", { dossier: bad, to: 1 }), /not an allowed name/);
  assert.equal({}.x, undefined);
});
