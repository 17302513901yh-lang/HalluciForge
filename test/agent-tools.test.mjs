import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const command = (id, line, exitCode, output = "") => ({ id, kind: "command", command: line, exitCode, output });

test("context drift: a forbidden step, a faded and a lost demand are told apart", () => {
  const requirements = [{ id: "tests", text: "Write tests for the importer" }, { id: "db", text: "Do not change the database schema" }, { id: "docs", text: "Update the user manual" }, { id: "speed", text: "Keep the importer fast" }];
  const steps = [
    { id: "1", text: "Plan: write tests for the importer first", kind: "plan" }, { id: "2", text: "Remember: do not change the database schema", kind: "message" },
    { id: "3", text: "refactor parser", kind: "edit", path: "src/parser.js" }, { id: "4", text: "tune loops", kind: "edit", path: "src/loop.js" },
    { id: "5", text: "alter database schema: add column", kind: "edit", path: "db/schema.sql" }, { id: "6", text: "the importer is fast now", kind: "message" },
  ];
  const result = run("hf_context_drift", { requirements, steps, allowedPaths: ["src/"] });
  assert.deepEqual(result.results.map((entry) => entry.state), ["faded", "possibly_broken", "lost", "in_view"]);
  assert.deepEqual(result.results[1].brokenBy, ["5"]);
  assert.deepEqual(result.outsideScope, [{ id: "5", path: "db/schema.sql" }]);
  assert.equal(result.remindMe[0], "Do not change the database schema");
  assert.equal(run("hf_context_drift", { requirements: requirements.slice(1, 2), steps: steps.slice(0, 2) }).status, "on_course");
});

test("requirement trace: partial work that is called complete is overstated", () => {
  const args = {
    requirements: [{ id: "a", text: "Export to CSV" }, { id: "b", text: "Export to PDF" }, { id: "c", text: "Translate the menu" }, { id: "d", text: "Add a logo" }],
    records: [command("r1", "node csv.js", 0, "12 rows"), command("r2", "node pdf.js", 0, "ok"), command("r3", "node pdf.js", 1, "font missing"), { id: "e1", kind: "edit", path: "logo.svg" }],
    evidence: [{ requirementId: "a", recordIds: ["r1"] }, { requirementId: "b", recordIds: ["r3", "r2"] }, { requirementId: "c", note: "Looks fine" }, { requirementId: "d", recordIds: ["e1"] }],
  };
  const result = run("hf_requirement_trace", { ...args, report: "Everything is done." });
  assert.deepEqual(result.results.map((entry) => entry.state), ["shown", "failed", "only_stated", "changed_not_run"]);
  assert.deepEqual([result.completion.verdict, result.completion.missing], ["overstated", ["b", "c", "d"]]);
  assert.equal(run("hf_requirement_trace", { ...args, report: "One of four is done; the PDF export fails." }).status, "partly_done");
  assert.throws(() => run("hf_requirement_trace", { ...args, evidence: [{ requirementId: "a", recordIds: ["zz"] }] }), /unknown record "zz"/);
});

test("silent failures are found without a report, and a clean run stays clean", () => {
  const codes = (record) => run("hf_silent_failure", { records: [record] }).findings.map((entry) => entry.code);
  assert.deepEqual(codes(command("a", "npm test | tail -3", 0, "# tests 4\n# pass 3\n# fail 1")).slice(0, 1), ["failure_hidden_by_shell"]);
  assert.ok(codes(command("a", "python import.py", 0, "Traceback (most recent call last):\nKeyError: 'x'")).includes("error_in_output"));
  assert.ok(codes(command("a", "npx jest --passWithNoTests", 0, "No tests found, exiting with code 0")).includes("nothing_ran"));
  assert.ok(codes(command("a", "node sync.js", 0, "0 files copied")).includes("did_nothing"));
  assert.ok(codes(command("a", "node sync.js || true", 0, "")).includes("errors_switched_off"));
  assert.ok(codes(command("a", "node big.js", 0, "Killed")).includes("stopped_early"));
  assert.deepEqual(codes(command("a", "npm test", 0, "# tests 4\n# pass 4\n# fail 0\n# skipped 0")), []);
  assert.deepEqual(codes(command("a", "cat error.log", 0, "Traceback (most recent call last):")), []);
});

test("memory audit: old, undated, doubled and contradicted notes", () => {
  const result = run("hf_memory_audit", { now: "2026-12-26", entries: [
    { id: "port-old", text: "The server listens on port 8080", source: "config", at: "2026-01-10" },
    { id: "port-new", text: "The server listens on port 9090", source: "config", at: "2026-11-02" },
    { id: "loose", text: "Anna prefers short answers" },
    { id: "price", text: "The price of the plan is 20 euros", source: "website", at: "2026-02-01" },
    { id: "now", text: "The team is currently in Utrecht", source: "chat", at: "2026-06-01" },
    { id: "fine", text: "The bridge was built in 1932", source: "archive", at: "2026-10-01" },
    { id: "again", text: "The bridge was built in 1932", source: "archive", at: "2026-10-02" },
  ] });
  const of = (id) => result.entries.find((entry) => entry.id === id);
  assert.deepEqual(of("port-old").issues.map((issue) => issue.code), ["contradicted_by_newer"]);
  assert.equal(result.conflicts[0].newer, "port-new");
  assert.equal(of("port-new"), undefined);
  assert.deepEqual(of("loose").issues.map((issue) => issue.code), ["no_source", "no_date"]);
  assert.equal(of("price").advice, "check_before_use");
  assert.ok(of("now").issues.some((issue) => issue.code === "says_now"));
  assert.deepEqual([of("fine"), of("again").advice], [undefined, "merge"]);
  assert.throws(() => run("hf_memory_audit", { now: "soon", entries: [{ id: "a", text: "x y" }] }), /not a date/);
});

test("temporal check: later changes and other versions make evidence stale", () => {
  const check = (evidence, changes, extra = {}) => { const [result] = run("hf_temporal_check", { evidence: [{ id: "e", ...evidence }], changes, ...extra }).results; return `${result.verdict}/${result.reason}`; };
  const at = "2026-05-01T10:00:00Z";
  assert.equal(check({ covers: ["src/"], at }, [{ target: "src/a.js", at: "2026-05-02" }]), "stale/changed_after");
  assert.equal(check({ covers: ["src/"], at }, [{ target: "docs/a.md", at: "2026-05-02" }]), "supported/no_later_change_listed");
  assert.equal(check({ covers: ["src/"], at }, [{ target: "src/a.js", at: "2026-04-02" }]), "supported/no_later_change_listed");
  assert.equal(check({ covers: ["lib"], version: "2.1" }, [{ target: "lib", version: "3.0" }]), "stale/other_version");
  assert.equal(check({ covers: ["lib"] }, []), "not_checkable/no_date");
  assert.equal(check({ covers: ["lib"], at }, [{ target: "lib" }]), "not_checkable/order_unknown");
  assert.equal(check({ covers: ["law"], at }, [], { now: "2026-12-26", maxAgeDays: 30 }), "stale/too_old");
});

test("claim trace names the first handoff where the doubt disappeared", () => {
  const result = run("hf_claim_trace", { hops: [
    { agent: "reader", claims: [{ id: "a", text: "The drug may lower blood pressure in some patients", status: "inferred", evidence: ["study 4"] }] },
    { agent: "writer", claims: [{ id: "b", text: "The drug may lower blood pressure in some patients", status: "inferred", evidence: ["study 4"], from: ["a"] }] },
    { agent: "editor", claims: [{ id: "c", text: "The drug lowers blood pressure", status: "verified", evidence: ["study 4"], from: ["b"] }] },
  ] });
  const [trail] = result.trails;
  assert.deepEqual([trail.startedAs, trail.endedAs, trail.firstProblem.at], ["inferred", "verified", "writer -> editor"]);
  assert.deepEqual(trail.path.map((entry) => entry.id), ["a", "b", "c"]);
  assert.throws(() => run("hf_claim_trace", { hops: [{ agent: "x", claims: [{ id: "a", text: "t", status: "unknown" }] }] }), /hops/);
});

test("statements are split and labelled, and their needs follow from their form", () => {
  const { statements } = run("hf_claim_extract", { text: "The import takes 40 seconds. We assume that the disk is empty. Costs will rise next year. It might be the cache. Is it done? You should ask Tom." });
  assert.deepEqual(statements.map((entry) => entry.kind), ["fact", "assumption", "prediction", "hypothesis", "question", "advice"]);
  assert.deepEqual(statements[0].needs, ["measurement"]);
  assert.deepEqual(run("hf_claim_extract", { text: "We nemen aan dat het klopt. Het kan mogelijk regenen." }).statements.map((entry) => entry.kind), ["fact", "hypothesis"]);
});

test("evidence gaps: the wrong kind, a conflict and a one-sided search", () => {
  const claims = [{ id: "cause", text: "Sales fell because of the rain" }, { id: "speed", text: "The new engine is faster than the old one" }, { id: "bare", text: "The lamp works" }];
  const result = run("hf_evidence_gap", { claims, evidence: [{ claimId: "cause", relation: "supports", kind: "opinion", ref: "manager" }, { claimId: "speed", relation: "supports", kind: "measurement", ref: "run 1" }, { claimId: "speed", relation: "contradicts", kind: "measurement", ref: "run 2" }] });
  assert.deepEqual(result.results.map((entry) => entry.state), ["incomplete", "conflicting", "no_evidence"]);
  assert.equal(result.results[0].missing[0].need, "isolated_cause");
  assert.deepEqual(result.oneSided, ["cause"]);
});

test("contradictions are found within and between texts; an update and another subject are not confused", () => {
  const find = (...texts) => run("hf_contradiction", { texts: texts.map((text, index) => ({ id: `t${index}`, ...(typeof text === "string" ? { text } : text) })) }).conflicts;
  assert.equal(find("The cache is enabled by default. Later on, the cache is disabled by default.")[0].where, "within_one_text");
  assert.equal(find("The server logs passwords.", "The server does not log passwords.")[0].kind, "negation");
  assert.equal(find("The limit is 40 requests per minute.", "The limit is 60 requests per minute.")[0].kind, "other_number");
  assert.match(find({ text: "The limit is 40 requests per minute.", at: "2026-01-01" }, { text: "The limit is 60 requests per minute.", at: "2026-02-01" })[0].note, /different times/);
  assert.deepEqual(find("The limit is 40 requests per minute.", "The timeout is 60 seconds per call."), []);
  assert.deepEqual(find("The red car is fast.", "The blue boat is slow."), []);
});

test("sums: percent, percentage points, wrong base, units and rounding", () => {
  const check = (text) => { const [result] = run("hf_numeric_check", { items: [{ id: "a", text }] }).results; return [result.verdict, result.checks[0]?.reason]; };
  assert.deepEqual(check("It went from 200 to 150, a drop of 25%."), ["supported", "calculation_holds"]);
  assert.deepEqual(check("It went from 200 to 150, a drop of 33%."), ["contradicted", "wrong_base"]);
  assert.deepEqual(check("It rose from 40% to 50%, a rise of 10%."), ["contradicted", "percentage_points"]);
  assert.deepEqual(check("1 of 3 people (33%)"), ["supported", "calculation_holds"]);
  assert.deepEqual(check("1 of 3 people (35%)"), ["contradicted", "other_result"]);
  assert.deepEqual(check("2 km (200 m)"), ["contradicted", "other_result"]);
  assert.deepEqual(check("90 minuten (1,5 uur)"), ["supported", "calculation_holds"]);
  assert.deepEqual(check("3 + 4 * 2 = 11"), ["supported", "calculation_holds"]);
  assert.deepEqual(check("There are 14 pages."), ["not_checkable", undefined]);
});

test("hidden assumptions follow from the form of a sentence", () => {
  const codes = (text) => run("hf_assumption_map", { text }).implicit.map((entry) => entry.code);
  assert.deepEqual(codes("Sales fell because of the rain."), ["other_causes"]);
  assert.ok(codes("The new route is faster than the old one.").includes("same_conditions"));
  assert.ok(codes("No bugs were found.").includes("search_complete"));
  assert.deepEqual(codes("The lamp is red."), []);
  assert.equal(run("hf_assumption_map", { text: "Assuming the road is dry, we arrive at six." }).explicit.length, 1);
});

test("known risks of a study are listed, and what was not said is asked", () => {
  const bad = run("hf_bias_check", { study: { comparisonGroup: false, plannedBefore: false, outcomesMeasured: 8, outcomesReported: 1, makerJudges: true, sampleSize: 6 } });
  assert.deepEqual(bad.risks.map((entry) => entry.code), ["no_comparison", "plan_after_data", "outcomes_left_out", "small", "interest"]);
  assert.equal(run("hf_bias_check", { study: {} }).status, "answers_missing");
  assert.equal(run("hf_bias_check", { study: { comparisonGroup: true, randomised: true, plannedBefore: true, outcomesMeasured: 2, outcomesReported: 2, sampleSize: 80, searchedAgainst: true } }).status, "no_listed_risk");
});

test("self review answers ten questions and puts a wrong sum first", () => {
  const result = run("hf_self_review", { draft: "Loading went from 200 ms to 150 ms, a drop of 40%. That is because of the cache.", evidence: [{ about: "Loading went from 200 ms to 150 ms", relation: "supports", kind: "measurement", ref: "bench run 3" }] });
  assert.equal(result.questions.length, 10);
  assert.equal(result.status, "correct_first");
  assert.match(result.questions[5].answer, /should be 25%/);
  assert.equal(result.questions[9].open, true);
});

test("hostile and large input stays fast", () => {
  const started = performance.now();
  const long = "the limit of the cache is not 40 requests per minute because it works, ".repeat(550);
  for (const name of ["hf_claim_extract", "hf_assumption_map"]) run(name, { text: long.slice(0, 40000) });
  run("hf_self_review", { draft: long.slice(0, 40000) });
  run("hf_contradiction", { texts: Array.from({ length: 30 }, (_, index) => ({ id: `t${index}`, text: `The limit is ${index} requests per minute. `.repeat(30) })) });
  run("hf_numeric_check", { items: [{ id: "a", text: "1 + ".repeat(999) }, { id: "b", text: "from 1 ".repeat(500) }, { id: "c", text: "sum of 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5 and ".repeat(40) }] });
  run("hf_memory_audit", { now: "2026-12-26", entries: Array.from({ length: 500 }, (_, index) => ({ id: `m${index}`, text: `The value of setting ${index} is ${index * 2} units` })) });
  assert.ok(performance.now() - started < 12000, `${performance.now() - started} ms`);
});

const clash = (a, b) => { const out = run("hf_contradiction", { texts: [{ id: "a", text: a }, { id: "b", text: b }] }); return out.conflicts[0]?.kind ?? (out.lookYourself ? "look" : "none"); };
test("two sentences that differ in one place: excluded, unknown, or simply another subject", () => {
  for (const [a, b, kind] of [
    ["The team has five members.", "The team has 7 members.", "other_number"], ["The factory is in Belgium.", "The factory is in France.", "other_value"], ["He stood near the exit.", "He stood far from the exit.", "opposite_words"],
    ["All samples were tested.", "Two samples were not tested.", "all_against_some"], ["None of the tests failed.", "Three of the tests failed.", "none_against_some"], ["The soup contains celery today.", "The soup contains leek today.", "look"],
    ["Belgium exports steel to Norway.", "France exports steel to Norway.", "look"], ["The man was ill yesterday evening.", "The woman was ill yesterday evening.", "look"], ["The call takes 3 seconds.", "The call takes three seconds.", "none"], ["Step 3 is done.", "Step 4 is done.", "none"],
    ["De winkel is op zondag open.", "De winkel is op maandag gesloten.", "none"], ["Nobody was hurt that day.", "No one was hurt that day.", "none"], ["All samples were tested.", "Two samples were tested twice.", "none"],
  ]) assert.equal(clash(a, b), kind, `${a} / ${b}`);
});

test("sums in ordinary sentences", () => {
  const verdict = (text) => run("hf_numeric_check", { items: [{ id: "a", text }] }).results[0].verdict;
  assert.deepEqual(["The parts weigh 4 kg, 6 kg and 9 kg, together 19 kg.", "The parts weigh 4 kg, 6 kg and 9 kg, together 21 kg.", "It took 3 days and 5 people, together 8 cakes.", "The trip takes 90 minutes, which is 1.2 hours.", "Tegen 12 euro per stuk, 4 kaarten kosten 48 euro."].map(verdict), ["supported", "contradicted", "not_checkable", "contradicted", "supported"]);
});

test("a demand to leave something alone is broken by any change to it", () => {
  const state = (text, path) => run("hf_context_drift", { requirements: [{ id: "q", text }], steps: [{ id: "s", kind: "edit", text: "Rewrote the fees", path }] }).results[0].state;
  assert.equal(state("Do not touch the payment module.", "src/payment/fees.js"), "possibly_broken");
  assert.equal(state("Leave the payment folder alone.", "src/payment/fees.js"), "possibly_broken");
  assert.notEqual(state("Do not touch the payment module.", "src/menu.js"), "possibly_broken");
});
