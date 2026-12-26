import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";
import { ALIASES } from "../src/tool-names.mjs";
import { PROFILES, selectTools, tools } from "../src/tools.mjs";

const best = (need) => run("hf_route", { need }).tools.map((entry) => entry.name);

test("a need in plain words leads to the right tool", () => {
  const cases = [
    ["I want to know if my notes are outdated", "hf_memory_audit"], ["did I forget the original instructions in this long task", "hf_context_drift"],
    ["two sources contradict each other", "hf_contradiction"], ["check a percentage calculation", "hf_numeric_check"],
    ["which quote is not in the source text", "hf_check_quotes"], ["are these sources independent of each other", "hf_evidence_graph"],
    ["does this function exist in the api", "hf_check_refs"], ["what test should I do next with little time", "hf_information_value"],
    ["did a command fail without anyone noticing, hidden exit code", "hf_silent_failure"], ["the result is a strange outlier", "hf_unexpected_result"],
  ];
  for (const [need, name] of cases) assert.ok(best(need).slice(0, 3).includes(name), `${need}: ${best(need)}`);
  assert.deepEqual(best("zzz qqq"), []);
  assert.throws(() => run("hf_route", {}), /goal or a need/);
});

test("route gives the input schema, and hf_use calls the tool with the same checks", () => {
  const [first] = run("hf_route", { need: "calculate a percentage" }).tools;
  assert.ok(first.inputSchema.properties.items);
  const args = { items: [{ id: "a", text: "3 + 4 = 8" }] };
  assert.deepEqual(run("hf_use", { tool: "hf_numeric_check", arguments: args }), run("hf_numeric_check", args));
  assert.throws(() => run("hf_use", { tool: "hf_numeric_check", arguments: {} }), /missing required field "items"/);
  assert.throws(() => run("hf_use", { tool: "hf_use", arguments: {} }), /cannot call itself/);
  assert.throws(() => run("hf_use", { tool: "hf_nope", arguments: {} }), /Unknown tool/);
});

test("other names work, lead to tools that exist, and are not in the list", () => {
  const known = new Set(tools.map((entry) => entry.name));
  for (const [alias, name] of Object.entries(ALIASES)) { assert.ok(known.has(name), name); assert.ok(!known.has(alias), alias); }
  assert.equal(run("hf_execution_check", { report: "Tests pass.", records: [] }).claims[0].verdict, "unsupported");
});

test("the compact profile costs a fraction of the whole list", () => {
  const size = (selection) => JSON.stringify(selectTools(selection)).length;
  assert.deepEqual(PROFILES.compact, ["hf_route", "hf_use", "hf_audit_report"]);
  assert.ok(size("compact") * 6 < size("all"), `${size("compact")} of ${size("all")}`);
});

test("a wrong field in hf_use says what to pass", () => {
  assert.throws(() => run("hf_use", { tool: "hf_numeric_check", input: {} }), /no field "input"; pass .*"arguments"/);
});

test("docs/tools.md matches the catalogue", async () => {
  const { readFileSync } = await import("node:fs");
  const { toolReference } = await import("../scripts/tool-reference.mjs");
  assert.equal(readFileSync(new URL("../docs/tools.md", import.meta.url), "utf8"), toolReference(), "Run: node scripts/tool-reference.mjs");
});
