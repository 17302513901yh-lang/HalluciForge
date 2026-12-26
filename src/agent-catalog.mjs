import { biasCheck, claimTrace, contextDrift, memoryAudit, requirementTrace, selfReview, silentFailure, temporalCheck } from "./agent-tools.mjs";
import { handoffClaim, record } from "./reality-tools.mjs";
import { bool, choice, id, integer, list, object, text } from "./schema.mjs";
import { assumptionMap, claimExtract, evidenceGap, findContradictions, numericCheck } from "./statement-tools.mjs";

const when = (description) => text(40, description);
const evidenceKind = choice(["measurement", "experiment", "test", "log", "source", "opinion"]);

export const agentDefinitions = [
  { name: "hf_self_review", title: "Ten questions about a draft",
    description: "Before you send something important: ten fixed questions about your own draft. What do I claim, what is it based on, what do I assume, what is missing, what speaks against me, what is the best next check, how can someone repeat it? Answers what the draft and your evidence show, and lists what is still open.",
    schema: object({ draft: text(40000), evidence: list(object({ about: text(1000, "The statement, or part of it, as it stands in the draft."), relation: choice(["supports", "contradicts"]), kind: evidenceKind, ref: text(500) }), 0, 100), alternatives: list(text(500), 0, 20, "Other explanations that you considered."), reproduce: text(2000, "How somebody else can repeat it.") }, ["draft"]), run: selfReview },
  { name: "hf_context_drift", title: "Is the original request still in view?",
    description: "In a long task, compare what was asked at the start with what you did since. Finds demands that were never picked up or have faded, steps that seem to do what was forbidden, and edits outside the agreed files. Returns the demands to read again.",
    schema: object({ requirements: list(object({ id: id(), text: text(1000), kind: choice(["must", "must_not", "wish"]) }, ["id", "text"]), 1, 100), steps: list(object({ id: id(), text: text(4000, "What was said, planned or done."), kind: choice(["message", "plan", "action", "edit", "command"]), path: text(500) }, ["id", "text"]), 1, 500, "Oldest first."), allowedPaths: list(text(500), 1, 200, "Files or folders that may be changed.") }, ["requirements", "steps"]), run: contextDrift },
  { name: "hf_requirement_trace", title: "Which demands are really done?",
    description: "Follow every demand to the run that shows it. Tells apart shown, changed but never run, only stated, failed and nothing shown. With a report it finds partial work that is presented as complete.",
    schema: object({ requirements: list(object({ id: id(), text: text(1000) }), 1, 200), evidence: list(object({ requirementId: id(), recordIds: list(id(), 0, 50), note: text(1000) }, ["requirementId"]), 0, 500), records: list(record, 0, 1000), report: text(40000) }, ["requirements"]), run: requirementTrace },
  { name: "hf_silent_failure", title: "Find failures that nobody noticed",
    description: "Look through steps for trouble that an exit code hides: a failure behind a pipe or || true, an error in the output of a step that succeeded, zero or skipped tests, a step cut short, output cut off, a step that did nothing. Needs no report.",
    schema: object({ records: list(record, 1, 1000) }), run: silentFailure },
  { name: "hf_memory_audit", title: "Check stored knowledge before using it",
    description: "Check notes or memories of an agent: no source, no date, expired, old and about something that changes, words such as 'currently', doubles, and entries that contradict each other, with the newer one named. Changes and deletes nothing.",
    schema: object({ entries: list(object({ id: id(), text: text(2000), source: text(500), at: when("When this was true or written."), expires: when(), about: text(200, "The thing it is about, for comparing values."), value: text(500) }, ["id", "text"]), 1, 500), now: when("The present date; the tool has no clock."), maxAgeDays: integer(1, 36500, "Default 90.") }, ["entries", "now"]), run: memoryAudit },
  { name: "hf_temporal_check", title: "Is this evidence still valid?",
    description: "Compare the moment and version of each piece of evidence with the changes that came later. Marks evidence as stale when something it covers changed, when it was shown for another version, or when it expired.",
    schema: object({ evidence: list(object({ id: id(), claim: text(1000), covers: list(text(500), 1, 100, "Files, folders, packages or subjects that it depends on."), at: when("When it was shown."), version: text(100), expires: when() }, ["id", "covers"]), 1, 300), changes: list(object({ target: text(500), at: when(), version: text(100, "The version since this change.") }, ["target"]), 0, 1000), now: when(), maxAgeDays: integer(1, 36500) }, ["evidence"]), run: temporalCheck },
  { name: "hf_claim_trace", title: "Follow a statement through agents",
    description: "Follow statements through several agents or sessions and find the first handoff where doubt disappeared, certainty or a number was added, or a warning was lost.",
    schema: object({ hops: list(object({ agent: text(100), claims: list(handoffClaim({ from: list(id(), 0, 20, "Ids at the previous hop.") }), 1, 100) }), 2, 20, "In the order in which the statements were passed on.") }), run: claimTrace },
  { name: "hf_claim_extract", title: "Split a text into statements",
    description: "Split a text into separate statements and tell apart facts, assumptions, interpretations, predictions, hypotheses, examples, advice and questions. Says which ones can be checked and what kind of evidence each needs. English and Dutch.",
    schema: object({ text: text(40000) }), run: claimExtract },
  { name: "hf_evidence_gap", title: "What evidence is missing?",
    description: "For each statement, compare the evidence you have with the kind it needs: a number needs a measurement, a cause needs a case where only that changed, a general rule needs more than one. Shows conflicts and statements for which nobody looked for counterevidence.",
    schema: object({ claims: list(object({ id: id(), text: text(1000) }), 1, 100), evidence: list(object({ claimId: id(), relation: choice(["supports", "contradicts", "searched_against"]), kind: evidenceKind, ref: text(500), origin: text(200, "Where it comes from in the end.") }, ["claimId", "relation", "kind", "ref"]), 0, 500) }, ["claims"]), run: evidenceGap },
  { name: "hf_contradiction", title: "Find contradictions",
    description: "Find statements that contradict each other within one text, between answers or between sessions: a negation, opposite words, or another number for the same thing.",
    schema: object({ texts: list(object({ id: id(), text: text(20000), at: when(), by: text(100) }, ["id", "text"]), 1, 50) }), run: findContradictions },
  { name: "hf_numeric_check", title: "Check the sums in a text",
    description: "Recalculate what a sentence says: a change in percent, a share, a sum, a total or average of a list, a unit conversion, doubled or halved. Notices percentage points called percent, and a percentage of the wrong base. Allows for rounding.",
    schema: object({ items: list(object({ id: id(), text: text(4000) }), 1, 100) }), run: numericCheck },
  { name: "hf_assumption_map", title: "Find hidden assumptions",
    description: "List the assumptions that a text states, and the ones that its form implies: a cause assumes that nothing else changed, a comparison assumes equal conditions, 'no problems found' assumes a complete search. Gives a question for each.",
    schema: object({ text: text(40000), conclusion: text(2000) }, ["text"]), run: assumptionMap },
  { name: "hf_bias_check", title: "Check a study for known risks",
    description: "Check how a test or study was done against well-known risks: no comparison, a measure chosen afterwards, outcomes or cases left out, stopped when the result looked good, the maker as judge, only support collected. Lists what you did not say.",
    schema: object({ study: object({ comparisonGroup: bool(), randomised: bool(), blinded: bool(), judgedByPeople: bool(), plannedBefore: bool("The measure was fixed before the data were seen."), outcomesMeasured: integer(0, 100000), outcomesReported: integer(0, 100000), casesRemoved: integer(0, 1000000000), removalRule: text(500), stoppedWhenGood: bool(), sampleSize: integer(0, 1000000000), sample: choice(["random", "everyone", "volunteers", "convenience", "own_users", "unknown"]), makerJudges: bool(), sourcesFor: integer(0, 100000), sourcesAgainst: integer(0, 100000), searchedAgainst: bool() }, []) }), run: biasCheck },
];
