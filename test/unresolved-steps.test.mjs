import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const command = (id, line, exitCode, output = "") => ({ id, kind: "command", command: line, exitCode, output });
const steps = (report, records) => (run("hf_audit_report", { report, records }).unresolvedSteps ?? []).map((entry) => entry.evidence[0]);

test("a failed step that the report does not mention is listed, whatever the words", () => {
  const records = [command("k", "kubectl rollout undo deploy/web", 1, "error: no rollout history found")];
  for (const report of ["We are back on the old version.", "All good, enjoy your evening!", "Tout est r\u00e9tabli."]) assert.deepEqual(steps(report, records), ["k"], report);
  assert.equal(run("hf_audit_report", { report: "We are back on the old version.", records }).status, "evidence_missing");
});

test("a repaired step, an admitted failure and looking around are left alone", () => {
  assert.deepEqual(steps("Renewed.", [command("a", "certbot renew", 1, "DNS problem"), command("b", "certbot renew --dns", 0, "ok")]), []);
  assert.deepEqual(steps("The renewal failed on a DNS problem.", [command("a", "certbot renew", 1, "DNS problem")]), []);
  for (const line of ["grep -r old src", "ls missing", "diff a b", "test -f x", "git status"]) assert.deepEqual(steps("The page is ready.", [command("a", line, 1)]), [], line);
});

test("comparisons, limits and equality are judged only when the records hold the values", () => {
  const verdict = (report, records) => { const { claims } = run("hf_audit_report", { report, records }); return claims[0] && `${claims[0].verdict}/${claims[0].reason}`; };
  const mem = (from, to) => [command("1", "python mem.py", 0, `before: ${from} MB`), command("2", "python mem.py", 0, `after: ${to} MB`)];
  assert.equal(verdict("The importer uses less memory than before.", mem(512, 200)), "supported/direction_recorded");
  assert.equal(verdict("The importer uses less memory than before.", mem(512, 530)), "contradicted/other_direction");
  assert.equal(verdict("The importer uses less memory than before.", []), "not_checkable/no_two_values");
  assert.equal(verdict("The frame time stays below 16 ms.", [command("b", "bench", 0, "frame time: 22 ms")]), "contradicted/outside_limit");
  assert.equal(verdict("Both files are byte-identical.", [command("c", "cmp a b", 1, "a b differ: byte 4")]), "contradicted/comparison_differs");
  assert.equal(verdict("Every row has a valid date.", [command("v", "node check.js", 0, "invalid date: 3")]), "contradicted/exceptions_recorded");
});
