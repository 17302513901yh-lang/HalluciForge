import { checkpoint, hypothesisQuality, measureCheck, scienceReview, sourceCheck } from "./review-tools.mjs";
import { bool, choice, id, integer, json, list, number, object, text } from "./schema.mjs";

const value = number(-1e15, 1e15);
const bibliography = { title: text(500), authors: list(text(200), 1, 500), year: integer(-3000, 3000), doi: text(300), venue: text(300) };
const refs = list(id(), 0, 50, "Ids of inputs or facts that this rests on.");
const parts = {
  inputs: list(object({ id: id(), digest: text(200, "For example a SHA-256 of the file, or a commit."), where: text(500) }, ["id", "digest"]), 0, 500, "Files, sources and results that you used."),
  requirements: list(object({ id: id(), text: text(1000) }), 0, 100),
  facts: list(object({ id: id(), text: text(1000), restsOn: refs, status: choice(["supported", "contradicted", "stale", "overstated", "unsupported", "disclosed", "not_checkable"]) }, ["id", "text"]), 0, 500),
  decisions: list(object({ id: id(), text: text(1000), why: text(1000), restsOn: refs }, ["id", "text"]), 0, 200),
  open: list(object({ id: id(), text: text(1000) }), 0, 100, "Open questions and doubts."),
  steps: list(object({ id: id(), text: text(1000), state: choice(["todo", "busy", "done"]), owner: text(200) }, ["id", "text", "state"]), 0, 200),
};
const packed = json("A checkpoint that this tool returned, unchanged.");

export const reviewDefinitions = [
  { name: "hf_source_check", title: "Check references against records",
    description: "Compare references with bibliographic records that you looked up: title, authors, year, DOI and journal. Finds a DOI that belongs to another work, authors who did not write it, a wrong year, and retracted or replaced works. A reference without a record is unknown, not invented.",
    schema: object({ citations: list(object({ id: id(), recordId: id(), ...bibliography }, ["id"]), 1, 300), records: list(object({ id: id(), ...bibliography, status: choice(["current", "retracted", "superseded"]) }, ["id", "title"]), 0, 3000), complete: bool("true only when the records hold every work that exists here, such as a library or a project's own list.") }, ["citations", "records"]), run: sourceCheck },
  { name: "hf_measure_check", title: "Is it really faster?",
    description: "Check claims about a before-and-after measurement: faster, smaller, better quality, by how many percent. Compares repeated runs without assuming a normal distribution, separates a real change from noise, and names metrics that got worse without being mentioned and settings that also changed.",
    schema: object({ metrics: list(object({ id: id(), unit: text(50), better: choice(["higher", "lower"]), before: list(value, 1, 200), after: list(value, 1, 200) }), 1, 50), claims: list(object({ id: id(), metric: id(), says: choice(["better", "worse", "same"]), percent: number(0, 1e6, "The change that is claimed, without a sign.") }, ["id", "metric", "says"]), 0, 50), settings: object({ before: json("Machine, version, resolution and so on."), after: json(), changedOnPurpose: list(text(200), 0, 50) }, ["before", "after"]), failedRuns: object({ before: integer(0, 1e9), after: integer(0, 1e9) }, ["before", "after"], "Runs that crashed or gave no value.") }, ["metrics"]), run: measureCheck },
  { name: "hf_hypothesis_quality", title: "Is this hypothesis ready to test?",
    description: "Look at eight points of a hypothesis: a test, a result that would refute it, how specific it is, data, other explanations, cost, what the answer changes, and limits. Asks for what is missing. Gives no score for truth.",
    schema: object({ hypotheses: list(object({ id: id(), claim: text(2000), tests: list(text(1000), 0, 30), wrongWhen: text(1000, "The result that would make you give it up."), data: choice(["exists", "can_be_collected", "none"]), alternatives: list(text(1000), 0, 30), cost: number(0, 1e12), changesWhat: text(1000, "What you do differently, depending on the answer."), limits: list(text(500), 0, 30) }, ["id", "claim"]), 1, 50) }), run: hypothesisQuality },
  { name: "hf_science_review", title: "Look for the weak spot",
    description: "Review a conclusion as somebody who wants to refute it. Goes through eleven standard objections, takes your own, and keeps each one open until there is an answer with evidence. Shows when author and reviewer are the same.",
    schema: object({ work: object({ conclusion: text(2000), kind: choice(["cause", "comparison", "description", "prediction"]), author: text(200), measured: bool("false when nothing was measured."), controls: list(text(500), 0, 30), alternatives: list(object({ text: text(1000), ruledOutBy: text(1000) }, ["text"]), 0, 30), instrumentCheckedWith: text(500, "A case with a known answer."), repeats: integer(0, 1e9), counterevidence: list(text(1000), 0, 50, "Pass an empty list when you looked and found nothing."), testedOn: list(text(200), 0, 50), concludedFor: list(text(200), 0, 50), assumptions: list(object({ text: text(1000), checkedBy: text(500) }, ["text"]), 0, 50), plannedBefore: bool("Measure and limit were written down before the result."), materials: list(text(500), 0, 50, "Data, versions and steps that another person needs."), excluded: list(text(500), 0, 50, "What was left out and why. Empty when nothing was."), objections: list(object({ id: id(), text: text(1000), weight: choice(["high", "medium"]) }, ["id", "text"]), 0, 50, "Your own objections.") }, ["conclusion", "kind"]), reviewer: text(200), answers: list(object({ objection: id(), text: text(2000), evidence: text(1000) }, ["objection", "text"]), 0, 100) }, ["work", "reviewer"]), run: scienceReview },
  { name: "hf_checkpoint", title: "Save and resume work",
    description: "Keep what a next session or another agent needs: goal, requirements, facts with what they rest on, decisions, doubts and steps. On resume, shows only what must be looked at again because an input changed, and what still holds. Merges checkpoints of agents that worked side by side and shows conflicts. Stores nothing itself.",
    schema: object({ save: object({ goal: text(2000), owner: text(200), ...parts }, ["goal", "owner"]), resume: object({ checkpoint: packed, inputs: list(object({ id: id(), digest: text(200) }), 0, 500, "The digests as they are now.") }, ["checkpoint"]), merge: list(packed, 2, 10) }, []), run: checkpoint },
];
