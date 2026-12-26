import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { digest, scoreTools } from "../bench/tool-check.mjs";
import { buildToolCases } from "../bench/tool-cases.mjs";

test("the frozen cases did not change, and the tools do no worse on them", () => {
  const first = JSON.parse(readFileSync(new URL("../bench/tool-first-run.json", import.meta.url), "utf8"));
  const cases = buildToolCases();
  assert.equal(digest(cases), first.sha256);
  const { total } = scoreTools(cases);
  assert.ok(total.caught >= 137 && total.falseAlarm === 0, JSON.stringify(total));
});
