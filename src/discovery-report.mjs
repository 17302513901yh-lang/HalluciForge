import { assertUnique } from "./schema.mjs";
import { excerpt } from "./text.mjs";

// Walks through one round of research, from observation to the next question, and says what is missing, what is out
// of order and which tool helps. It runs nothing: the experiment belongs to a host that somebody authorised.
const STAGES = [
  ["observation", "hf_capture", "What was seen, where and by whom?"],
  ["question", "hf_unexpected_result", "Which question does this observation raise?"],
  ["hypotheses", "hf_generate", "What could explain it? Give each explanation a prediction."],
  ["alternatives", "hf_abduce", "Which other explanation fits the same observation?"],
  ["counterevidence", "hf_counter", "Where did you look for results that speak against each explanation?"],
  ["plan", "hf_experiment_register", "Which test decides between the explanations, and which result ends each one?"],
  ["execution", "hf_preflight", "Who authorised the run, and who carried it out?"],
  ["results", "hf_record", "What came out of every planned test, also when it was disappointing?"],
  ["analysis", "hf_assess", "What does each explanation look like after these results?"],
  ["replication", "hf_verify", "Did somebody else get the same result?"],
  ["nextQuestion", "hf_information_value", "What is the most useful thing to find out next?"],
];

export function discoveryReport(cycle) {
  const { hypotheses = [], counterevidence = [], tests = [], results = [], conclusions = [], replications = [], execution } = cycle;
  assertUnique(hypotheses, "hypothesis");
  assertUnique(tests, "test");
  assertUnique(results, "result");
  const hypothesis = new Map(hypotheses.map((entry) => [entry.id, entry]));
  const test = new Map(tests.map((entry) => [entry.id, entry]));
  const known = (map, id, what) => { if (!map.has(id)) throw new Error(`${what} names unknown id "${id}"`); };
  counterevidence.forEach((entry) => known(hypothesis, entry.hypothesisId, "Counterevidence"));
  tests.forEach((entry) => entry.about.forEach((id) => known(hypothesis, id, `Test "${entry.id}"`)));
  results.forEach((entry) => { if (entry.testId) known(test, entry.testId, `Result "${entry.id}"`); });
  conclusions.forEach((entry) => known(hypothesis, entry.hypothesisId, "Conclusion"));
  const resultIds = new Map(results.map((entry) => [entry.id, entry]));
  replications.forEach((entry) => known(resultIds, entry.resultId, "Replication"));

  const problems = [];
  const add = (stage, code, detail, severity = "error") => problems.push({ stage, code, severity, detail });
  for (const entry of hypotheses) {
    if (!entry.prediction) add("hypotheses", "no_prediction", `"${entry.id}" predicts nothing, so no result can speak against it.`);
    if (!counterevidence.some((other) => other.hypothesisId === entry.id)) add("counterevidence", "not_searched", `Nobody looked for results against "${entry.id}".`, "warning");
    if (tests.length && !tests.some((other) => other.about.includes(entry.id))) add("plan", "untested", `No test is about "${entry.id}".`, "warning");
  }
  if (tests.length && hypotheses.length > 1 && !tests.some((entry) => entry.about.length > 1)) add("plan", "no_deciding_test", "No test is about two explanations at once, so the results cannot choose between them.", "warning");
  for (const entry of tests) {
    if (!entry.endsIf) add("plan", "no_stop_rule", `Test "${entry.id}" does not say which result ends the idea.`);
    const starts = execution?.startedAt;
    if (starts && entry.registeredAt && time(entry.registeredAt) > time(starts)) add("plan", "registered_after_start", `Test "${entry.id}" was written down after the run had started.`);
    if (starts && !entry.registeredAt) add("plan", "not_registered", `Nothing shows that test "${entry.id}" was written down before the run.`, "warning");
    if (results.length && !results.some((other) => other.testId === entry.id)) add("results", "result_missing", `Test "${entry.id}" was planned, and its result is not reported.`);
  }
  if (results.length && !execution?.authorisedBy) add("execution", "no_authorisation", "There are results, and nobody is named who allowed the run.");
  for (const entry of results) {
    if (!entry.testId) add("results", "unplanned", `Result "${entry.id}" belongs to no planned test. Use it for a new question, not as support.`, "warning");
  }
  for (const entry of conclusions) {
    const about = results.filter((other) => other.testId && test.get(other.testId).about.includes(entry.hypothesisId));
    const count = (outcome) => about.filter((other) => (other.outcomeFor?.find((part) => part.hypothesisId === entry.hypothesisId)?.outcome ?? other.outcome) === outcome).length;
    const [pro, con] = [count("for"), count("against")];
    if (entry.standing === "supported" && con) add("analysis", "against_ignored", `"${entry.hypothesisId}" is called supported, and ${con} result${con === 1 ? " speaks" : "s speak"} against it.`);
    if (entry.standing === "supported" && !pro) add("analysis", "no_support", `"${entry.hypothesisId}" is called supported without a planned result for it.`);
    if (entry.standing === "rejected" && !con) add("analysis", "rejected_without_result", `"${entry.hypothesisId}" is rejected without a planned result against it.`);
    const own = about.filter((other) => other.observer && other.observer === hypothesis.get(entry.hypothesisId).proposer);
    if (entry.standing === "supported" && pro && own.length === about.length) add("analysis", "own_results_only", `Every result for "${entry.hypothesisId}" comes from the one who proposed it.`, "warning");
  }
  for (const entry of replications) if (entry.by === resultIds.get(entry.resultId).observer) add("replication", "same_observer", `"${entry.resultId}" was repeated by the same observer.`, "warning");

  const filled = {
    observation: Boolean(cycle.observation), question: Boolean(cycle.question), hypotheses: hypotheses.length > 0, alternatives: hypotheses.length > 1,
    counterevidence: hypotheses.length > 0 && hypotheses.every((entry) => counterevidence.some((other) => other.hypothesisId === entry.id)),
    plan: tests.length > 0, execution: Boolean(execution?.authorisedBy && execution?.by), results: tests.length > 0 && tests.every((entry) => results.some((other) => other.testId === entry.id)),
    analysis: hypotheses.length > 0 && hypotheses.every((entry) => conclusions.some((other) => other.hypothesisId === entry.id)), replication: replications.length > 0, nextQuestion: Boolean(cycle.nextQuestion),
  };
  const stages = STAGES.map(([name]) => ({ stage: name, state: problems.some((entry) => entry.stage === name && entry.severity === "error") ? "problem" : filled[name] ? "done" : "open" }));
  const at = stages.findIndex((entry) => entry.state !== "done");
  const next = at < 0 ? null : { stage: STAGES[at][0], tool: STAGES[at][1], ask: problems.find((entry) => entry.stage === STAGES[at][0] && entry.severity === "error")?.detail ?? STAGES[at][2] };
  const errors = problems.filter((entry) => entry.severity === "error").length;
  return {
    schemaVersion: 1,
    id: cycle.id,
    status: errors ? "repair_first" : next ? "in_progress" : "round_complete",
    stages,
    next,
    problems,
    handoff: handoff(cycle, { hypotheses, counterevidence, tests, results, conclusions, replications, problems, next }),
    executionAuthorized: false,
    verified: false,
    limitations: ["The report shows what you supplied. It does not check that a result, a date or a name is real.", "A complete round is a tidy round, not a proven conclusion."],
  };
}

const time = (value) => { const at = Date.parse(value); if (Number.isNaN(at)) throw new Error(`"${value}" is not a date that can be read; use 2026-01-31T12:00:00Z`); return at; };

// Short text for the next agent or person. Doubt and gaps come before the conclusions.
function handoff(cycle, { hypotheses, counterevidence, tests, results, conclusions, replications, problems, next }) {
  const line = (value) => excerpt(value.replace(/\s+/g, " "), 240);
  const out = [`# ${cycle.id}`, "", `Question: ${cycle.question ? line(cycle.question) : "not written down"}`, `Observation: ${cycle.observation ? line(cycle.observation) : "not written down"}`];
  if (problems.length) out.push("", "Read this first:", ...problems.slice(0, 12).map((entry) => `- ${entry.detail}`));
  if (hypotheses.length) out.push("", "Explanations:", ...hypotheses.map((entry) => {
    const said = conclusions.find((other) => other.hypothesisId === entry.id);
    const against = counterevidence.filter((other) => other.hypothesisId === entry.id && other.found).length;
    return `- ${entry.id} (${said ? said.standing : "no conclusion"}${against ? `, ${against} against` : ""}): ${line(entry.claim)}`;
  }));
  if (tests.length) out.push("", "Tests:", ...tests.map((entry) => { const own = results.filter((other) => other.testId === entry.id); return `- ${entry.id}: ${own.length ? own.map((other) => `${other.outcome}${replications.some((again) => again.resultId === other.id) ? ", repeated" : ""}`).join("; ") : "no result"}`; }));
  if (cycle.limits?.length) out.push("", "Known limits:", ...cycle.limits.map((entry) => `- ${line(entry)}`));
  out.push("", next ? `Next: ${next.ask} (${next.tool})` : `Next question: ${line(cycle.nextQuestion)}`);
  return out.join("\n");
}
