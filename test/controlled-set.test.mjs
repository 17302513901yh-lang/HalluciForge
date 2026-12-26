import assert from "node:assert/strict";
import test from "node:test";
import { buildCases } from "../bench/controlled-cases.mjs";
import { digestCases, scoreControlled } from "../bench/controlled.mjs";

const cases = buildCases();

test("the controlled set is the frozen one, with more than 1,000 different cases", () => {
  assert.equal(digestCases(cases), "f0ff3ce90d128f484a92e35beac7432ea0213a781c9da95b97eed77c6c0f876c");
  assert.equal(cases.length, 1088);
  assert.equal(new Set(cases.map((item) => item.id)).size, cases.length);
});

test("the score of the controlled set does not get worse", () => {
  const score = (part) => scoreControlled(cases.filter((item) => item.part === part));
  const dev = score("dev");
  assert.deepEqual([dev.silent, dev.falseAlarm, dev.wronglyJudged], [0, 0, 0]);
  const unseen = score("eval");
  assert.ok(unseen.recall >= 0.98, `recall ${unseen.recall}`);
  assert.ok(unseen.falseAlarm <= 5, `false alarms ${unseen.falseAlarm}`);
  assert.ok(unseen.silent <= 0, `silent ${unseen.silent}`);
  assert.equal(unseen.wronglyJudged, 0);
});

test("the same input gives the same answer, byte for byte", () => {
  assert.equal(JSON.stringify(scoreControlled(cases)), JSON.stringify(scoreControlled(buildCases())));
});

test("free prose: the read sets keep their score, and a hidden failed step is found in any wording", async () => {
  const { digestProse, proseCases, scoreReports } = await import("../bench/prose.mjs");
  const { scoreReportCases } = await import("../bench/report-audit.mjs");
  assert.match(digestProse(), /^[0-9a-f]{64}$/);
  for (const part of ["dev", "eval"]) {
    const score = scoreReportCases(proseCases(part));
    assert.deepEqual([score.falseAlarm, score.silent], [0, 0], part);
    assert.ok(score.recall >= 0.95, `${part} ${score.recall}`);
  }
  assert.ok(scoreReports(proseCases("second")).warned >= 10);
});
