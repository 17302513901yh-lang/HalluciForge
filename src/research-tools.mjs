import { EDGE_KINDS, evidenceGraph, NODE_KINDS } from "./evidence-graph.mjs";
import { hypothesisTree, STEP_KINDS } from "./hypothesis-tree.mjs";
import { informationValue } from "./information-value.mjs";
import { bool, choice, id, integer, list, number, object, text, validate } from "./schema.mjs";
import { CAUSES, unexpectedResult } from "./unexpected-result.mjs";

const step = (extra = {}) => object({
  id: id(),
  type: choice(STEP_KINDS, "propose, refine, narrow, variant and merge make an idea; refine, narrow and merge replace the old one. support and counter add evidence. answer closes counterevidence: put its id in text. retract and restore need a reason."),
  on: list(id(), 1, 20, "The idea or ideas that this step is about."),
  text: text(2000), prediction: text(1000, "What would be seen if the idea holds, and not otherwise."), reason: text(1000), evidence: list(text(500), 1, 20), by: text(100), at: text(40, "Your own time stamp; it is not checked."), ...extra,
}, ["id", "type"]);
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
];

const byName = new Map(DEFINITIONS.map((entry) => [entry.name, entry]));
export const researchTools = DEFINITIONS.map(({ name, title, description, schema }) => ({ name, title, description, inputSchema: schema, annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));
export const isResearchTool = (name) => byName.has(name);

// "run" is the shared dispatcher, for the tool that replays other tools.
export function runResearchTool(name, args, run) {
  const definition = byName.get(name);
  validate(args, definition.schema);
  return definition.run(args, run);
}
