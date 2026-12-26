import { agentDefinitions } from "./agent-catalog.mjs";
import { discoveryReport } from "./discovery-report.mjs";
import { EDGE_KINDS, evidenceGraph, NODE_KINDS } from "./evidence-graph.mjs";
import { hypothesisTree, STEP_KINDS } from "./hypothesis-tree.mjs";
import { ideaDefinitions } from "./idea-catalog.mjs";
import { findingDefinitions } from "./findings.mjs";
import { reviewDefinitions } from "./review-catalog.mjs";
import { informationValue } from "./information-value.mjs";
import { regressionCase, REPLAYABLE } from "./regression-case.mjs";
import { bool, choice, id, integer, json, list, number, object, text, validate } from "./schema.mjs";
import { CAUSES, unexpectedResult } from "./unexpected-result.mjs";

const step = (extra = {}) => object({
  id: id(),
  type: choice(STEP_KINDS, "propose, refine, narrow, variant and merge make an idea; refine, narrow and merge replace the old one. support and counter add evidence. answer closes counterevidence: put its id in text. retract and restore need a reason."),
  on: list(id(), 1, 20, "The idea or ideas that this step is about."),
  text: text(2000), prediction: text(1000, "What would be seen if the idea holds, and not otherwise."), reason: text(1000), evidence: list(text(500), 1, 20), by: text(100), at: text(40, "Your own time stamp; it is not checked."), ...extra,
}, ["id", "type"]);
const labels = list(object({ item: text(1000, "For hf_audit_report: the statement, exactly as it stands in the report, or the id of a typed claim. For the other checks: the id of the item."), is: choice(["right", "wrong"], "What a person or a run established.") }), 1, 50);
const caseFields = { id: id(), tool: choice(REPLAYABLE), note: text(500), input: json("The arguments of that tool."), labels };
const outcome = choice(["for", "against", "inconclusive"]);
const value = number(-1e15, 1e15);

const DEFINITIONS = [
  {
    name: "hf_evidence_graph", title: "Trace evidence to its origin",
    description: "See what a conclusion really rests on. Follows support, derivation, copying and assumptions back to sources, observations and experiments. Finds circular support, many reports with one origin, agreement by one maker, conclusions that hold only under an assumption, and what falls when one source is wrong or retracted. Use it when several agents or sources agree.",
    schema: object({
      nodes: list(object({ id: id(), kind: choice(NODE_KINDS), text: text(1000), by: text(100, "Who or which model made it."), retracted: bool("true when it was withdrawn or refuted.") }, ["id", "kind"]), 1, 300),
      edges: list(object({ from: id(), to: id(), type: choice(EDGE_KINDS, "supports: from is a reason for to. contradicts: from speaks against to. derived_from, copies, assumes: from needs to.") }), 0, 1500),
      focus: list(id(), 1, 100, "Judge only these nodes. Default: every claim and conclusion."),
    }, ["nodes", "edges"]),
    run: evidenceGraph,
  },
  {
    name: "hf_information_value", title: "Choose the next check",
    description: "Rank possible checks by the uncertainty they are expected to remove for their cost, and plan them within a budget. Shows checks that prove nothing because they come out the same either way, and checks that cannot change your decision. You supply the estimates.",
    schema: object({
      claims: list(object({ id: id(), text: text(1000), belief: number(0, 1, "How likely you think it is, from 0 to 1."), importance: number(0.01, 100, "Weight of this claim. Default 1."), actAbove: number(0, 1, "You would act on the claim from this belief upwards.") }, ["id", "belief"]), 1, 50),
      checks: list(object({ id: id(), claimId: id(), text: text(1000), ifTrue: number(0, 1, "Chance of a positive result when the claim is true."), ifFalse: number(0, 1, "Chance of a positive result when the claim is false."), cost: number(0.001, 1000000, "Time or money, one unit for all checks.") }, ["id", "claimId", "ifTrue", "ifFalse", "cost"]), 1, 60),
      budget: number(0.001, 1000000000, "Most that the plan may cost."),
    }, ["claims", "checks"]),
    run: informationValue,
  },
  {
    name: "hf_hypothesis_tree", title: "Keep the history of ideas",
    description: "Version control for hypotheses and conclusions. Add steps (propose, refine, narrow, variant, merge, support, counter, answer, retract, restore) to a history that you keep yourself. Counterevidence stays with an idea when its wording changes. Flags an idea that was changed to escape counterevidence without a new prediction. Shows what changed since an earlier version, and refuses a history that was edited afterwards.",
    schema: object({
      history: list(step({ digest: text(64) }), 0, 500, "The history from the previous call. Leave out for a new one."),
      add: list(step(), 0, 100, "New steps, oldest first."),
      since: { type: "string", maxLength: 64, description: "Digest of an earlier step: returns what changed after it. An empty string means from the start." },
    }, []),
    run: (args) => {
      if (!args.history?.length && !args.add?.length) throw new Error('Invalid arguments: pass "history", "add", or both');
      return hypothesisTree(args);
    },
  },
  {
    name: "hf_unexpected_result", title: "Sort surprises",
    description: "Compare results with what was expected beforehand, and decide which surprise deserves a new question. Looks first for dull causes: a wrong unit or scale, one odd value, values that never change, too few repeats. Asks for the other causes to be ruled out one by one, and only then turns the result into an open question.",
    schema: object({
      results: list(object({ id: id(), metric: text(200), unit: text(50), domain: text(100), observer: id(), expected: object({ low: value, high: value }, undefined, "The range you expected before you saw the result."), values: list(value, 1, 500, "Every repeat, nothing left out."), excluded: list(object({ cause: choice(CAUSES), how: text(500, "How you ruled this out.") }), 0, 8) }, ["id", "expected", "values"]), 1, 100),
      minRepeats: integer(2, 100, "Repeats needed before a surprise counts. Default 3."),
    }, ["results"]),
    run: unexpectedResult,
  },
  {
    name: "hf_regression_case", title: "Turn a mistake into a test",
    description: "Turn a proven mistake of an agent into a small case that can be replayed. Give the input of a check and say which statements were right or wrong; the case is shrunk to what matters. Replay a set of cases after a change to see what got worse, what improved and what is missed without a word. Runs only the check tools of HalluciForge.",
    schema: object({
      make: object({ ...caseFields, minimise: bool("Leave out input that does not change the answers. Default true.") }, ["id", "tool", "input", "labels"]),
      replay: list(object({ schemaVersion: integer(1, 1), ...caseFields, recorded: list(choice(["flagged", "open", "clear"]), 1, 50) }, ["id", "tool", "input", "labels"]), 1, 500),
    }, []),
    run: regressionCase,
  },
  {
    name: "hf_discovery_report", title: "Check one round of research",
    description: "Walk one round of research from observation to the next question. Shows which stage is missing, what is out of order (a test written after the run, a planned result left out, support claimed against the results), which tool helps next, and writes a short handoff with the doubts first. Runs no experiment.",
    schema: object({
      id: id(), observation: text(2000), question: text(1000),
      hypotheses: list(object({ id: id(), claim: text(2000), prediction: text(1000), proposer: id() }, ["id", "claim", "proposer"]), 0, 30),
      counterevidence: list(object({ hypothesisId: id(), where: text(500, "Where you looked."), found: text(1000, "What you found against it. Leave out when the search found nothing.") }, ["hypothesisId", "where"]), 0, 100),
      tests: list(object({ id: id(), about: list(id(), 1, 30, "The hypotheses that this test speaks about."), procedure: text(2000), endsIf: text(500, "The result that ends an idea."), registeredAt: text(40), digest: text(80, "Digest from hf_experiment_register.") }, ["id", "about"]), 0, 50),
      execution: object({ authorisedBy: text(100), by: text(100), startedAt: text(40) }, []),
      results: list(object({ id: id(), testId: id(), outcome, outcomeFor: list(object({ hypothesisId: id(), outcome }), 1, 30, "When a test speaks for one idea and against another."), observer: id(), source: text(500) }, ["id", "outcome"]), 0, 200),
      conclusions: list(object({ hypothesisId: id(), standing: choice(["supported", "rejected", "open"]) }), 0, 30),
      replications: list(object({ resultId: id(), by: id(), outcome }), 0, 100),
      nextQuestion: text(1000), limits: list(text(500), 0, 20),
    }, ["id"]),
    run: discoveryReport,
  },
];

const byName = new Map([...DEFINITIONS, ...agentDefinitions, ...ideaDefinitions, ...reviewDefinitions].map((entry) => [entry.name, entry]));
const advertise = (definitions) => definitions.map(({ name, title, description, schema }) => ({ name, title, description, inputSchema: schema, annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));
export const researchTools = advertise(DEFINITIONS);
export const agentTools = advertise(agentDefinitions);
export const ideaTools = advertise(ideaDefinitions);
export const reviewTools = advertise(reviewDefinitions);
export const findingTools = advertise(findingDefinitions);
export const isResearchTool = (name) => byName.has(name);

// "run" is the shared dispatcher, for the tool that replays other tools.
export function runResearchTool(name, args, run) {
  const definition = byName.get(name);
  validate(args, definition.schema);
  return definition.run(args, run);
}
