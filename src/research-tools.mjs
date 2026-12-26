import { EDGE_KINDS, evidenceGraph, NODE_KINDS } from "./evidence-graph.mjs";
import { informationValue } from "./information-value.mjs";
import { bool, choice, id, list, number, object, text, validate } from "./schema.mjs";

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
