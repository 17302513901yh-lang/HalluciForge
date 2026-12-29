import { bool, choice, id, integer, json, list, number, object, text, validate } from "./schema.mjs";
import { auditReport } from "./report-audit.mjs";
import { checkQuotes } from "./quote-check.mjs";
import { checkCalls } from "./call-check.mjs";
import { checkRefs } from "./ref-check.mjs";
import { checkHandoff, STATUSES } from "./handoff-check.mjs";
import { groupAnswers } from "./consensus.mjs";
import { mineMisses } from "./miss-mining.mjs";
import { forgeIdea } from "./idea-forge.mjs";
import { gateClaims } from "./claim-gate.mjs";

const MISS_KINDS = ["api", "tool", "package", "file", "feature", "parameter", "command", "setting", "fact", "citation", "person", "event", "number", "other"];
const paths = (max, description) => list(text(500), 1, max, description);
export const record = object({
  id: id("Your label for this step, for example the tool-call id."),
  kind: choice(["command", "edit", "read", "tool"], "command: a shell command. edit: a file you wrote. read: a file you opened. tool: any other tool call."),
  command: text(8000, "For kind command: the full shell line. For kind tool: its arguments, if useful."),
  name: text(200, "For kind tool: the tool name."),
  path: text(500, "For kind edit or read: the file."),
  exitCode: integer(-2147483648, 4294967295, "Exit code of the command."),
  ok: bool("Success or failure, when there is no exit code."),
  output: { type: "string", maxLength: 20000, description: "What it printed. Keep the last lines; that is where results are." },
}, ["id", "kind"]);
const typedClaim = object({
  id: id(),
  type: choice(["check_passed", "outcome", "command_ran", "action_done", "files_changed", "only_changed", "symbol_added", "package_added", "behaviour_kept", "files_reviewed", "fixed", "failed_before", "cause", "confirmed", "behaviour", "measurement", "repeated", "seen", "absent", "absolute"], "check_passed: tests, build, lint, types or CI pass. outcome: a command succeeded or its output says something. action_done: committed, pushed, sent, booked. files_changed, files_reviewed. only_changed: nothing but these paths. symbol_added, package_added: names that a diff must contain. behaviour_kept: a refactor that changes nothing, with the functions in names. fixed, failed_before, cause. measurement: a number you report. absent: 'no other uses of X'."),
  text: text(1000, "The statement, in any language."),
  check: choice(["test", "build", "lint", "typecheck", "ci", "any"]),
  all: bool("The statement says that all tests passed, not a selection."),
  count: integer(1, 10000000, "Number of tests, files or runs that the statement gives."),
  command: text(2000, "For command_ran and outcome: part of the command line."),
  succeeded: bool("For outcome: the statement says that the command succeeded."),
  includes: list(text(300), 1, 10, "For outcome: text that the output must contain."),
  excludes: list(text(300), 1, 10, "For outcome: text that the output may not contain."),
  action: choice(["commit", "push", "merge", "tag", "deploy", "publish", "install", "pull_request", "issue", "migrate", "send", "schedule", "upload", "book", "pay", "post"]),
  targets: list(text(200), 1, 10, "For action_done: branch, server or place."),
  names: list(text(200), 1, 10, "For action_done: package or identifier. For absent: the name that was searched. For symbol_added, package_added and behaviour_kept: the name."),
  paths: paths(100, "For files_changed, only_changed and files_reviewed. For check_passed: the files that were checked."),
}, ["id", "type", "text"]);
export const handoffClaim = (extra = {}) => object({ id: id(), text: text(2000), status: choice(STATUSES), evidence: list(text(500), 0, 20, "References that show it: run ids, URLs, file lines."), ...extra }, ["id", "text", "status"]);
const jsonValue = { description: "Any JSON value." };

const DEFINITIONS = [
  {
    name: "hf_audit_report", group: "check", title: "Audit a work report",
    description: "Before you tell someone that work is done, compare your report with what really happened. Finds tests that failed, never ran, ran before the last edit or ran only partly; hidden exit codes; files, pushes and messages that were never made; unread files; failures you did not mention. With a diff it also finds invented functions, unnamed changes and weakened tests. Reads English and Dutch; for any other language pass typed claims.",
    schema: object({
      report: text(40000, "Your final message to the user."),
      records: list(record, 0, 1000, "What you did, oldest first. Order matters: an edit after a test run makes that run stale."),
      claims: list(typedClaim, 1, 100, "Statements you typed yourself. Use this for other languages and for statements that came back in unchecked."),
      diff: { type: "string", maxLength: 400000, description: "Output of git diff for the whole change, new files included (git add -N first). Shows invented files and functions, other changed files, and tests or CI steps that were weakened." },
      packages: list(object({ name: text(214), exists: bool("false when the registry does not know it."), suspicious: text(300, "Why it looks wrong."), note: text(300), path: text(500), like: text(214, "A well-known name it resembles.") }, ["name"]), 0, 500, "What you looked up in a registry."),
      missingNames: list(object({ name: text(300), path: text(500), line: integer(1, 10000000), detail: text(500), suggestion: text(300), certain: bool("false when another version can have it.") }, ["name"]), 0, 500, "Names in the changed code that do not exist."),
      scope: object({ files: paths(2000, "Every file that had to be read or changed.") }),
      recordsComplete: bool("false when steps are missing from records; missing evidence is then not counted against you."),
    }, ["records"]),
    run: (args) => {
      if (args.report === undefined && !args.claims) throw new Error('Invalid arguments: pass "report", "claims", or both');
      return auditReport(args);
    },
  },
  {
    name: "hf_check_quotes", group: "check", title: "Check quotes and numbers",
    description: "Check that quotes and numbers really occur in the source text you supply. Tells apart found, altered (with the exact changed words, and a warning for a changed number, negation or certainty), stitched, wrong source and not found, with positions. Use it before you cite a document, web page or tool output.",
    schema: object({
      sources: list(object({ id: id(), text: text(400000, "The full source text, as you received it.") }), 1, 30),
      items: list(object({ id: id(), quote: text(4000, "Words you present as a quote. Use ... for a part you left out."), claim: text(4000, "Your own sentence; its numbers are looked up in the sources."), sourceId: id("The source you name for it.") }, ["id"]), 1, 60),
    }),
    run: checkQuotes,
  },
  {
    name: "hf_check_calls", group: "check", title: "Check tool calls before running them",
    description: "Check planned tool calls against the tools that really exist. Refuses invented tools and arguments, wrong types, missing arguments, and names that two servers share. With seen, also lists ids, paths and addresses that occur nowhere in earlier outputs. Never repairs a call silently.",
    schema: object({
      tools: list(object({ server: text(200, "MCP server or namespace."), name: text(200), inputSchema: json("JSON Schema of the arguments."), trust: choice(["first_party", "verified", "community", "unknown"], "Your own label for the server.") }, ["name"]), 1, 500),
      calls: list(object({ id: id(), server: text(200), tool: text(200), arguments: json() }, ["id", "tool", "arguments"]), 1, 50),
      seen: list(text(100000), 0, 200, "Earlier tool outputs and user messages."),
    }, ["tools", "calls"]),
    run: checkCalls,
  },
  {
    name: "hf_check_refs", group: "check", title: "Check that names exist",
    description: "Check names against lists of names that really exist: functions, files, packages, settings, DOIs, case numbers, product codes. Separates missing from merely unknown, and suggests close names. Missing names come back as misses for hf_mine or hf_forge.",
    schema: object({
      inventory: list(object({ kind: id("For example api, file, package, doi."), complete: bool("true only if the list holds every existing name of this kind."), names: list(text(300), 0, 20000) }), 1, 20),
      refs: list(object({ id: id(), kind: id(), name: text(300) }), 1, 300),
    }),
    run: checkRefs,
  },
  {
    name: "hf_check_handoff", group: "check", title: "Check a handoff between agents",
    description: "Compare the claims you received with the claims you pass on to another agent, a memory or a summary. Finds raised status without new evidence, lost reservations, added numbers and names, changed negations and dropped warnings. Returns a seal, so the next agent can see whether the packet changed.",
    schema: object({
      received: list(handoffClaim(), 1, 200),
      passed: list(handoffClaim({ from: list(id(), 0, 20, "Ids of the received claims this is based on. Leave out to match by wording.") }), 1, 200),
      seal: text(100, "The seal that came with the received claims."),
    }, ["received", "passed"]),
    run: checkHandoff,
  },
  {
    name: "hf_group_answers", group: "check", title: "Compare repeated answers",
    description: "Group several answers to the same question, from one model or many. Scattered answers warn of guessing. Agreement is reported as repeatability, never as truth, because models can share the same invention. Shows how many of the agreeing answers are separate, given their models, sources and who had seen whom. Works with every LLM; needs no token probabilities.",
    schema: object({
      samples: list(object({ id: id(), answer: text(8000), model: text(100), sources: list(text(500), 0, 20, "What this answer relied on."), basedOn: list(id(), 0, 20, "Samples that this one had seen.") }, ["id", "answer"]), 2, 50),
      items: list(object({ sampleId: id(), name: text(300) }), 1, 1000, "For list answers: every item with the sample it came from."),
    }, ["samples"]),
    run: groupAnswers,
  },
  {
    name: "hf_mine", group: "forge", title: "Mine misses for useful ideas",
    description: "Turn collected misses (tools, functions, features and facts that agents invented) into ranked decisions: guard, build candidate, add alias, document, fix the source, correct a misconception, verify or drop, watch. Pass misses, or whole sessions: then the misses are read from error messages such as 'unknown option' or 'has no attribute'. Shows shared causes, and which existing parts cover a missing name. Groups different spellings, and weighs separate sessions and models above raw counts. Package names are always guarded, never installed.",
    schema: object({
      misses: list(object({ id: id(), kind: choice(MISS_KINDS), name: text(300), purpose: text(500, "What the agent was trying to do."), session: text(100), model: text(100), seenIn: text(100, "Where the agent had read this name before using it, if it did."), recordId: text(100) }, ["id", "kind", "name"]), 0, 2000),
      sessions: list(object({ id: id(), model: text(100), prompt: { type: "string", maxLength: 40000, description: "What the agent was asked." }, records: list(record, 0, 1000, "As for hf_audit_report, oldest first.") }, ["id", "records"]), 0, 50),
      existing: list(object({ kind: choice(MISS_KINDS), name: text(300), description: text(1000) }, ["name"]), 0, 1000, "What really exists, to find aliases and unclear documentation."),
      thresholds: object({ sessions: integer(1, 1000), models: integer(1, 100) }, []),
    }, []),
    run: (args) => {
      if (!args.misses?.length && !args.sessions?.length) throw new Error('Invalid arguments: pass "misses", "sessions", or both');
      return mineMisses(args);
    },
  },
  {
    name: "hf_forge", group: "forge", title: "Turn one miss into testable work",
    description: "Develop one checked miss into something useful. Keeps the false statement fenced off, gives fixed questions with a stop rule for each route, and turns a contract with examples into a ready-to-save failing test (JavaScript or Python), or a hypothesis into input for hf_capture and hf_plan.",
    schema: object({
      miss: object({ id: id(), kind: choice(MISS_KINDS), name: text(500), purpose: text(500) }, ["id", "kind", "name"]),
      finding: object({ verdict: text(100, "Result of the check, for example missing or not_found."), basis: text(500, "What you checked it against.") }),
      contract: object({
        name: text(100, "Function name to build."), module: text(200, "Module the test imports from."), language: choice(["javascript", "python"]),
        examples: list(object({ args: list(jsonValue, 0, 20), result: jsonValue, note: text(200) }, ["args", "result"]), 1, 20),
      }),
      hypothesis: object({ id: id(), domain: text(100), claim: text(2000), proposer: id(), stopRule: text(500, "The result that ends the idea.") }),
    }, ["miss", "finding"]),
    run: forgeIdea,
  },
  {
    name: "hf_gate", group: "forge", title: "Gate what rests on what",
    description: "Before you choose or deliver, see which conclusions rest on something unproven or refuted, directly or through other claims, and which single check frees the most work. In the explore stage open ideas are welcome; in choose they need a test; in deliver nothing solid may rest on them.",
    schema: object({
      stage: choice(["explore", "choose", "deliver"]),
      claims: list(object({ id: id(), text: text(1000), status: choice(["verified", "sourced", "reported", "inferred", "speculative", "unknown", "refuted"]), dependsOn: list(id(), 0, 50), test: text(500, "How this will be tested, and what result ends it."), labelled: bool("true when the reader is told that this is open.") }, ["id", "status"]), 1, 300),
    }),
    run: gateClaims,
  },
];

const byName = new Map(DEFINITIONS.map((entry) => [entry.name, entry]));

export const realityTools = DEFINITIONS.map(({ name, title, description, schema }) => ({ name, title, description, inputSchema: schema, annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));
export const isRealityTool = (name) => byName.has(name);
export const groupOf = (name) => byName.get(name)?.group ?? null;

export function runRealityTool(name, args) {
  const definition = byName.get(name);
  validate(args, definition.schema);
  return definition.run(args);
}
