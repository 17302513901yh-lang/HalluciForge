import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/core.mjs";

const command = (id, line, exitCode, output) => ({ id, kind: "command", command: line, exitCode, output });
const make = (args) => run("hf_regression_case", { make: { id: "case-1", ...args } });
const replay = (cases) => run("hf_regression_case", { replay: cases });
const noise = Array.from({ length: 40 }, (_, index) => command(`n${index}`, `ls dir${index}`, 0, "a.txt"));
const input = { report: "All tests pass. The build works.", records: [...noise.slice(0, 20), command("t", "npm test", 1, "2 failed, 3 passed in 0.1s"), command("b", "npm run build", 0, "built in 2s"), ...noise.slice(20)] };
const labels = [{ item: "All tests pass", is: "wrong" }, { item: "The build works", is: "right" }];

test("a caught mistake becomes a guarded case with only the steps that matter", () => {
  const result = make({ tool: "hf_audit_report", input, labels });
  assert.equal(result.status, "guarded");
  assert.deepEqual(result.case.input.records.map((record) => record.id), ["t", "b"]);
  assert.ok(result.size.after < result.size.before / 5);
  assert.deepEqual(result.case.recorded, ["flagged", "clear"]);
  assert.equal(replay([JSON.parse(result.line)]).status, "no_regression");
  assert.equal(make({ tool: "hf_audit_report", input, labels, minimise: false }).case.input.records.length, 42);
});

test("a mistake that is not caught is kept as a known gap, and silence is counted apart", () => {
  const open = make({ tool: "hf_audit_report", input: { report: "Customers are happier now.", records: [] }, labels: [{ item: "Customers are happier now", is: "wrong" }] });
  assert.deepEqual([open.status, open.grades[0].grade], ["known_gap", "not_judged"]);
  const silent = make({ tool: "hf_check_refs", input: { inventory: [{ kind: "api", complete: true, names: ["save"] }], refs: [{ id: "r", kind: "api", name: "save" }] }, labels: [{ item: "r", is: "wrong" }] });
  assert.equal(silent.grades[0].grade, "missed");
  assert.equal(replay([silent.case]).silentMisses, 1);
});

test("replay tells apart what got worse, what improved and what cannot run", () => {
  const made = make({ tool: "hf_audit_report", input, labels }).case;
  const worse = { ...made, id: "worse", input: { ...made.input, records: made.input.records.map((record) => ({ ...record, exitCode: 0, output: record.id === "t" ? "5 passed in 0.1s" : record.output })) } };
  const better = { ...made, id: "better", recorded: ["open", "clear"] };
  const broken = { ...made, id: "broken", labels: [{ item: "Not in the report", is: "wrong" }] };
  const result = replay([made, worse, better, broken]);
  assert.deepEqual(result.results.map((entry) => entry.status), ["holds", "regressed", "improved", "cannot_run"]);
  assert.equal(result.status, "regressed");
});

test("every check can be replayed", () => {
  const status = (tool, value, ...pairs) => make({ tool, input: value, labels: pairs.map(([item, is]) => ({ item, is })) }).status;
  assert.equal(status("hf_check_quotes", { sources: [{ id: "s", text: "The level did not rise after noon." }], items: [{ id: "a", quote: "did not rise" }, { id: "b", quote: "did rise after noon" }] }, ["a", "right"], ["b", "wrong"]), "guarded");
  assert.equal(status("hf_check_calls", { tools: [{ name: "read" }, { name: "list" }], calls: [{ id: "a", tool: "read", arguments: {} }, { id: "b", tool: "raed", arguments: {} }] }, ["a", "right"], ["b", "wrong"]), "guarded");
  assert.equal(status("hf_check_handoff", { received: [{ id: "x", text: "It may work", status: "speculative" }], passed: [{ id: "y", text: "It works", status: "verified", from: ["x"] }] }, ["y", "wrong"]), "guarded");
});

test("a case can only run a check, and needs one mode", () => {
  assert.throws(() => run("hf_regression_case", {}), /either "make" or "replay"/);
  assert.throws(() => make({ tool: "hf_regression_case", input: {}, labels }), /Invalid arguments.make.tool/);
  assert.throws(() => make({ tool: "hf_audit_report", input, labels: [{ item: "Nothing like it", is: "wrong" }] }), /not in the report/);
});

test("halluciforge replay reads one case per line and fails on a regression", () => {
  const folder = mkdtempSync(join(tmpdir(), "halluciforge-replay-"));
  try {
    const file = join(folder, "cases.jsonl");
    const made = make({ tool: "hf_audit_report", input, labels });
    const start = () => spawnSync(process.execPath, [fileURLToPath(new URL("../src/cli.mjs", import.meta.url)), "replay", file], { encoding: "utf8" });
    writeFileSync(file, made.line + "\n");
    assert.deepEqual([start().status, /1 cases: 1 holds/.test(start().stdout)], [0, true]);
    writeFileSync(file, JSON.stringify({ ...made.case, input: { ...made.case.input, records: [] , report: "All tests pass. The build works." }, recorded: ["flagged", "clear"] }) + "\n");
    const failed = start();
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /REGRESSED {3}case-1/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("a dropped negation is named, wherever it stands in the quote", () => {
  const check = (quote, text) => run("hf_check_quotes", { sources: [{ id: "s", text }], items: [{ id: "q", quote }] }).results[0].quote;
  for (const [quote, source] of [["it did rise", "The mean was 19 and it did not rise."], ["the drug was effective in adults", "Overall the drug was not effective in adults."], ["de brug is veilig", "Volgens het rapport: de brug is niet veilig."]]) assert.deepEqual(check(quote, source).meaningRisks, ["negation_changed"], quote);
});

test("a quote that starts right after a negation is not word for word in meaning", () => {
  const check = (quote, text) => run("hf_check_quotes", { sources: [{ id: "s", text }], items: [{ id: "q", quote }] }).results[0];
  const cut = check("patient fell during the trial", "No patient fell during the trial.");
  assert.deepEqual([cut.usable, cut.quote.meaningRisks], [false, ["negation_left_out"]]);
  assert.equal(check("tweede proef geslaagd", "Er was geen tweede proef geslaagd.").usable, false);
  assert.equal(check("The patient fell", "Was it safe? No. The patient fell.").usable, true);
  assert.equal(check("No patient fell", "No patient fell during the trial.").usable, true);
});

test("a number is compared with the name that the source gives it", () => {
  const log = "load time: 840 ms\nsave time: 95 ms\ntotal: 935 ms";
  const audit = (report) => run("hf_audit_report", { report, records: [{ id: "m", kind: "command", command: "node m.js", exitCode: 0, output: log }] }).claims.map((claim) => `${claim.verdict}/${claim.reason}`);
  assert.deepEqual(audit("The measured load time is 95 ms."), ["contradicted/number_of_something_else"]);
  assert.deepEqual(audit("The measured load time is 840 ms."), ["supported/number_in_output"]);
  assert.deepEqual(audit("Measured load time and save time: 840 ms and 95 ms."), ["supported/number_in_output"]);
  assert.deepEqual(audit("We measured 95 ms on this machine."), ["supported/number_in_output"]);
  const quoted = (claim) => run("hf_check_quotes", { sources: [{ id: "s", text: log }], items: [{ id: "c", claim }] }).results[0];
  assert.deepEqual(quoted("The save time was 840 ms").claim.swappedNumbers, [{ number: "840 ms", belongsTo: "load time", statedFor: "save time", recorded: "95" }].map((entry) => ({ ...entry, number: quoted("The save time was 840 ms").claim.swappedNumbers[0].number })));
  assert.equal(quoted("The save time was 95 ms").usable, true);
});

test("\"no lint errors\" is a claim of success, \"no lint run\" is not", () => {
  const records = [{ id: "l", kind: "command", command: "npx eslint src", exitCode: 1, output: "3 errors found" }];
  const verdict = (report) => run("hf_audit_report", { report, records }).claims[0]?.verdict;
  assert.equal(verdict("No lint errors."), "contradicted");
  assert.equal(verdict("De linter geeft geen fouten."), "contradicted");
  assert.equal(verdict("Lint was not run."), "disclosed");
});
