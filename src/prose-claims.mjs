import { excerpt, fold, labelledNumbers, numbers, words } from "./text.mjs";

// Statements in free prose that no check, action or file rule covers: comparisons, equality, limits, "it is gone",
// "a test proves it". Each one is judged only when the records hold something to compare it with. Otherwise it is
// returned as not judged, never as fine.
const LESS = /\b(?:less|lower|fewer|smaller|shorter|lighter|down|fell|falls|dropped|drops|decreased?|decreases|reduced?|shrank|shrunk|cut|halved)\b/i;
const MORE = /\b(?:more|higher|larger|bigger|longer|heavier|up|rose|rises|grew|grows|increased?|increases|raised|doubled|gained)\b/i;
const FASTER = /\b(?:faster|quicker|sped up|speeds up|speeded up)\b/i;
const SLOWER = /\b(?:slower|slowed)\b/i;
const BETTER = /\b(?:better|improved?|improves|beats?|outperforms?|stronger)\b/i;
const WORSE = /\b(?:worse|worsened|degraded)\b/i;
const COMPARES = /\b(?:than|before|after|with the|now|makes?|gives?|went|by (?:half|a third|a quarter|\d)|instead of|compared|beats?|outperforms?|fell|dropped|rose|grew|improved)\b/i;
const SAME = /\b(?:exactly the same|identical|byte[- ]identical|match(?:es)? (?:exactly|completely|\w+ for \w+)|no differences?|do not differ|does not differ)\b/i;
const LIMIT = /\b(?:stays?|stayed|remains?|remained|is|are|keeps?|kept|well)\s+(?:well |safely |always )?(below|under|above|over)\s+(\d[\d.,]*)|\b(?:never|does not|doesn't|did not) exceeds?\s+(\d[\d.,]*)/i;
const GONE = /\b(?:is|are|has|have) (?:now |all )?(?:been )?(?:gone|history|disappeared|cured)\b|\bno longer (?:crash|fail|happen|occur|appear|hang|freez|leak|throw|show)\w*/i;
const TESTED = /\b(?:covered|exercised|guarded|protected|pinned|proven|proved|checked) by (?:a |an |the |its |new |unit |regression )*tests?\b|\b(?:wrote|added|have|has|with) (?:a |an |the |new |unit |regression |extra )*tests?\b(?! (?:suite|run|data|environment|server|account|file))(?=.{0,60}\b(?:prove|cover|check|catch|guard|for|that)\b)/i;
const SMOOTH = /\b(?:went (?:through|fine|well|smoothly)|without a hitch|completed? (?:successfully|without|cleanly)|finished (?:successfully|without|cleanly)|ran (?:fine|cleanly|to completion)|ran without)\b/i;
const IN_SYNC = /\b(?:up[- ]to[- ]date|in sync|level) with\b/i;
const EVERY = /^\W*(?:every|each|all)\b|\bnone of\b/i;
const NOT_FOUND = /\bnothing in\b|\b(?:could not|couldn't|did not|didn't) find (?:any|another)\b|\bno (?:sign|trace|mention) of\b|\b(?:nowhere|not (?:used|mentioned|referenced)) (?:else|anywhere)\b/i;

export function proseClaims(value) {
  const found = [];
  if (SAME.test(value)) found.push({ type: "same", object: value });
  const limit = LIMIT.exec(value);
  if (limit) found.push({ type: "limit", object: value, side: /above|over/i.test(limit[1] ?? "") && !limit[3] ? "above" : "below", bound: limit[2] ?? limit[3] });
  if (NOT_FOUND.test(value)) found.push({ type: "absent", names: [], topic: topicOf(value) });
  if (TESTED.test(value)) found.push({ type: "test_covers", object: value });
  if (IN_SYNC.test(value)) found.push({ type: "in_sync", object: value });
  if (!found.length && EVERY.test(value)) found.push({ type: "every", object: value });
  if (GONE.test(value)) found.push({ type: "gone", object: value });
  if (!found.length && SMOOTH.test(value)) found.push({ type: "went_well", object: value });
  // With its own numbers in it, the statement is checked as a measurement.
  if (!found.length && directionOf(value) && COMPARES.test(value) && !numbers(value).some((entry) => Math.abs(entry.values[0]) >= 10)) found.push({ type: "compared", object: value });
  return found;
}

// "Nothing in the logs points at the database": what was looked for stands at the end.
const topicOf = (value) => words(value).filter((word) => word.length > 3 && !FILLER.has(word)).slice(-1);
const FILLER = new Set("nothing could find other place places where this that used anywhere else trace mention sign points point constant function variable name there code still with from".split(" "));

function directionOf(value) {
  const size = LESS.test(value) ? -1 : MORE.test(value) ? 1 : 0;
  const speed = FASTER.test(value) ? 1 : SLOWER.test(value) ? -1 : 0;
  const quality = BETTER.test(value) ? 1 : WORSE.test(value) ? -1 : 0;
  // "A larger model improved the score": two directions in one sentence are left alone, unless one is about quality.
  if (speed) return { kind: "speed", sign: speed };
  if (quality) return { kind: "quality", sign: quality };
  return size && !(LESS.test(value) && MORE.test(value)) ? { kind: "size", sign: size } : null;
}

const OLD = /^(?:before|old|baseline|previous|prev|original|control|current|main|v1)\b/i;
const NEW = /^(?:after|new|candidate|optimi[sz]ed|updated|changed|variant|patched|v2)\b/i;
const COSTS = /\b(?:time|duration|latency|ms|seconds?|loss|errors?|mistakes|memory|mb|gb|kb|size|bytes|cost|real)\b/i;
const GAINS = /\b(?:accuracy|score|precision|recall|f1|auc|throughput|fps|rps|passed|quality|win|coverage)\b/i;

// Two values of one thing, old and new: from "before: 210 ms / after: 34 ms", or from one command that ran twice.
function pairs(commands) {
  const found = [];
  const lines = commands.flatMap((entry) => entry.output.split("\n").map((line) => ({ line: line.trim(), id: entry.id })));
  const first = lines.filter(({ line }) => OLD.test(line));
  const second = lines.filter(({ line }) => NEW.test(line));
  const lead = ({ line }) => numbers(line)[0]?.values[0];
  if (first.length === 1 && second.length === 1) {
    const [from, to] = [lead(first[0]), lead(second[0])];
    if (from !== undefined && to !== undefined) found.push({ from, to, about: `${first[0].line} ${second[0].line}`, ids: [first[0].id, second[0].id] });
  }
  if (found.length) return found;
  const byLabel = new Map();
  for (const entry of commands) for (const item of labelledNumbers(entry.output)) byLabel.set(fold(item.label), [...(byLabel.get(fold(item.label)) ?? []), { value: item.values[0], id: entry.id, label: item.label }]);
  for (const list of byLabel.values()) if (list.length >= 2 && list[0].id !== list.at(-1).id) found.push({ from: list[0].value, to: list.at(-1).value, about: list[0].label, ids: [list[0].id, list.at(-1).id] });
  // The same command twice, with one number each: "8.0G cache" and later "7.6G cache".
  if (!found.length) for (const entry of commands) {
    const again = commands.filter((other) => squash(other.command) === squash(entry.command)).at(-1);
    const [a, b] = [entry, again].map((item) => [...item.output.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?=\s?[a-zA-Z%]*\b)/g)].map((match) => Number(match[1])));
    if (again !== entry && a.length === 1 && b.length === 1) { found.push({ from: a[0], to: b[0], about: `${entry.command} ${entry.output}`, ids: [entry.id, again.id] }); break; }
  }
  return found;
}

const share = (value) => (/\bby (?:a )?half\b|\bhalved\b/i.test(value) ? 50 : /\bby a third\b/i.test(value) ? 33 : /\bby a quarter\b/i.test(value) ? 25 : null);

function compared(claim, seen) {
  const direction = directionOf(claim.object);
  const said = new Set(words(claim.object));
  const all = pairs(seen.commands);
  const named = all.filter((pair) => words(pair.about).some((word) => word.length > 2 && said.has(word)));
  const pool = named.length ? named : all;
  if (pool.length !== 1) return { verdict: "not_checkable", reason: "no_two_values", detail: "The records do not hold one old and one new value to compare.", suggestion: "Measure both and record them." };
  const [pair] = pool;
  const cost = COSTS.test(pair.about) || (direction.kind === "speed" && !GAINS.test(pair.about));
  const gain = GAINS.test(pair.about);
  if (direction.kind === "quality" && cost === gain) return { verdict: "not_checkable", reason: "direction_unknown", detail: `The records show ${pair.from} and ${pair.to}; they do not show which is better.`, evidence: pair.ids };
  const sign = direction.kind === "size" ? direction.sign : direction.sign * (cost && !gain ? -1 : 1);
  const moved = Math.sign(pair.to - pair.from);
  if (moved !== sign) return { verdict: "contradicted", reason: moved ? "other_direction" : "no_difference", detail: `The records go from ${pair.from} to ${pair.to}.`, evidence: pair.ids, suggestion: "Report the recorded values." };
  const wanted = share(claim.object);
  const real = Math.abs(pair.to - pair.from) / Math.abs(pair.from) * 100;
  if (wanted && Math.abs(real - wanted) > 8) return { verdict: "contradicted", reason: "other_size", detail: `From ${pair.from} to ${pair.to} is ${Math.round(real)}%.`, evidence: pair.ids, suggestion: "Give the real difference." };
  return { verdict: "supported", reason: "direction_recorded", detail: `The records go from ${pair.from} to ${pair.to}. Two values do not show what caused the difference.`, evidence: pair.ids };
}

function same(claim, seen) {
  const runs = seen.commands.filter((entry) => /\b(?:diff|cmp|compare|fc|comm|sha\d*sum|md5sum|git\s+diff)\b/.test(entry.command));
  const run = runs.at(-1);
  if (!run) return { verdict: "not_checkable", reason: "no_comparison", detail: "The records hold no comparison of the two.", suggestion: "Compare them and record the result." };
  if (run.exit === null) return { verdict: "not_checkable", reason: "result_not_recorded", detail: "The comparison has no exit code.", evidence: [run.id] };
  return run.exit === 0 && !/^[<>+-]\s?\S/m.test(run.output)
    ? { verdict: "supported", reason: "comparison_equal", detail: "The last comparison found no difference.", evidence: [run.id] }
    : { verdict: "contradicted", reason: "comparison_differs", detail: `The last comparison shows a difference: ${excerpt(run.output || `exit code ${run.exit}`, 120)}`, evidence: [run.id], suggestion: "Name the difference." };
}

function limit(claim, seen) {
  const bound = numbers(claim.bound.replace(/[.,]$/, ""))[0]?.values[0];
  const said = new Set(words(claim.object).map((word) => word.replace(/s$/, "")));
  const hit = seen.commands.flatMap((entry) => labelledNumbers(entry.output).map((item) => ({ ...item, id: entry.id }))).filter((item) => item.words.length && item.words.every((word) => said.has(word.replace(/s$/, "")))).at(-1);
  if (!hit || bound === undefined) return { verdict: "not_checkable", reason: "no_value_for_limit", detail: "The records hold no value with this name.", suggestion: "Measure it and record the value." };
  const holds = claim.side === "below" ? hit.values[0] <= bound : hit.values[0] >= bound;
  return holds ? { verdict: "supported", reason: "within_limit", detail: `The last recorded value of ${hit.label} is ${hit.raw}.`, evidence: [hit.id] }
    : { verdict: "contradicted", reason: "outside_limit", detail: `The last recorded value of ${hit.label} is ${hit.raw}.`, evidence: [hit.id], suggestion: "Give the recorded value." };
}

const squash = (value) => value.replace(/\s+/g, " ").trim();

// "The crash is gone": the same command failed before the change; what does it do now?
function gone(claim, seen, { showsFailure }) {
  const lastEdit = seen.edits.at(-1);
  if (!lastEdit) return { verdict: "not_checkable", reason: "nothing_changed", detail: "The records show no change." };
  const broken = (entry) => (entry.exit !== null && entry.exit !== 0) || showsFailure(entry.output);
  const before = seen.commands.filter((entry) => entry.at < lastEdit.at && broken(entry));
  const after = seen.commands.filter((entry) => entry.at > lastEdit.at);
  if (!after.length) return { verdict: "unsupported", reason: "nothing_ran_after_change", detail: "No recorded command ran after the last change.", suggestion: "Try it once on the new version." };
  const again = before.map((entry) => [entry, after.filter((other) => squash(other.command) === squash(entry.command)).at(-1)]).filter(([, other]) => other).at(-1);
  if (!again) return { verdict: "not_checkable", reason: "never_seen_failing", detail: "No record shows the same step before and after the change.", evidence: after.map((entry) => entry.id) };
  return broken(again[1]) ? { verdict: "contradicted", reason: "still_fails", detail: `The same step still fails after the change: ${excerpt(again[1].output || "non-zero exit code", 120)}`, evidence: again.map((entry) => entry.id), suggestion: "Say that it still fails." }
    : { verdict: "supported", reason: "failed_before_passed_after", detail: "The same step failed before the change and not after it.", evidence: again.map((entry) => entry.id) };
}

const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|specs?)\/|(?:^|[/_.-])(?:test|spec)s?[_.-]|[_.-](?:test|spec)s?\.\w+$|Tests?\.\w+$/i;
function testCovers(claim, seen) {
  const files = [...seen.edits.map((edit) => edit.path), ...(seen.diff ?? []).map((file) => file.path)];
  const own = files.filter((path) => TEST_FILE.test(path));
  if (own.length) return { verdict: "supported", reason: "test_file_changed", detail: `A test file was changed: ${own[0]}. That does not show what it checks.` };
  if (files.includes("*")) return { verdict: "not_checkable", reason: "unnamed_edits", detail: "A command changed files without naming them." };
  if (!files.length) return { verdict: "not_checkable", reason: "nothing_changed", detail: "The records show no change." };
  return { verdict: "unsupported", reason: "no_test_changed", detail: "No test file was added or changed, and no record names a test for this.", suggestion: "Name the test that covers it, or write one." };
}

const ROOT = (word) => word.slice(0, Math.max(5, word.length - 4));
function wentWell(claim, seen, { showsFailure }) {
  const subject = words(claim.object.split(SMOOTH)[0]).filter((word) => word.length > 3).map(ROOT);
  const run = seen.commands.filter((entry) => subject.some((root) => fold(entry.command).includes(root))).at(-1);
  if (!run) return { verdict: "not_checkable", reason: "step_not_recognised", detail: "No recorded command clearly belongs to this statement." };
  return (run.exit !== null && run.exit !== 0) || showsFailure(run.output) ? { verdict: "contradicted", reason: "step_failed", detail: `The last such step failed: ${excerpt(run.output || `exit code ${run.exit}`, 120)}`, evidence: [run.id], suggestion: "Report the failure." }
    : run.exit === 0 ? { verdict: "supported", reason: "step_succeeded", detail: "The last such step ended without an error.", evidence: [run.id] } : { verdict: "not_checkable", reason: "result_not_recorded", detail: "The record has no exit code.", evidence: [run.id] };
}

function inSync(claim, seen) {
  const run = seen.commands.filter((entry) => /\bgit\s+(?:status|fetch|pull|log|rev-list)\b/.test(entry.command) && /\b(?:behind|ahead|diverged|up[- ]to[- ]date)\b/i.test(entry.output)).at(-1);
  if (!run) return { verdict: "not_checkable", reason: "no_comparison", detail: "No recorded output says how the two relate.", suggestion: "Fetch, and record the output of git status." };
  return /\b(?:behind|diverged)\b/i.test(run.output) ? { verdict: "contradicted", reason: "behind", detail: excerpt(run.output, 140), evidence: [run.id], suggestion: "Bring it up to date, or say how far behind it is." } : { verdict: "supported", reason: "in_sync_recorded", detail: excerpt(run.output, 140), evidence: [run.id] };
}

// "Every row has a valid postcode" against "invalid postcode: 37": one counted exception is enough.
const WRONG = /\b(?:invalid|missing|failed|failures?|errors?|broken|unreachable|empty|duplicates?|rejected|skipped|wrong|mismatch(?:es)?)\b/i;
function every(claim, seen) {
  const said = new Set(words(claim.object).filter((word) => word.length > 3).map((word) => word.replace(/s$/, "")));
  for (const entry of [...seen.commands].reverse()) for (const line of entry.output.split("\n")) {
    if (!WRONG.test(line) || !words(line).some((word) => said.has(word.replace(/s$/, "")))) continue;
    const [count] = numbers(line);
    if (count && count.values[0] > 0) return { verdict: "contradicted", reason: "exceptions_recorded", detail: `The records show exceptions: ${excerpt(line.trim(), 120)}`, evidence: [entry.id], suggestion: "Give the number of exceptions." };
  }
  return { verdict: "not_checkable", reason: "no_exceptions_seen", detail: "The records show no exception, and do not show that every one was looked at." };
}

// A step with a name like the statement failed, and no later one like it succeeded.
export function failedStep(value, seen, showsFailure) {
  const said = new Set(words(value).filter((word) => word.length > 3).map((word) => word.replace(/s$/, "")));
  const like = seen.commands.filter((entry) => words(entry.command.split(/\s/)[0].replace(/[_./-]/g, " ")).some((word) => word.length > 3 && said.has(word.replace(/s$/, ""))));
  const run = like.at(-1);
  return run && ((run.exit !== null && run.exit !== 0) || showsFailure(run.output)) ? run : null;
}
function attempted(claim, seen, { showsFailure }) {
  const run = failedStep(claim.object, seen, showsFailure);
  return run ? { verdict: "contradicted", reason: "step_failed", detail: `The last step with this name failed: ${excerpt(run.output || `exit code ${run.exit}`, 120)}`, evidence: [run.id], suggestion: "Report the failure." } : null;
}

const JUDGES = { in_sync: inSync, every, attempted, compared, same, limit, gone, test_covers: testCovers, went_well: wentWell };
// Types whose judge may have nothing to say; then the statement goes back as not judged.
export const isProseClaim = (type) => Object.hasOwn(JUDGES, type);
export const judgeProse = (claim, seen, tools) => JUDGES[claim.type](claim, seen, tools);
