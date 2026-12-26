import { assertUnique } from "./schema.mjs";

// Turns a mistake that somebody found into a small case that can be replayed. The case holds the input and what a
// person says about each statement. Replaying runs the same check again: no model, no guess about what was meant.
export const REPLAYABLE = ["hf_audit_report", "hf_check_quotes", "hf_check_calls", "hf_check_refs", "hf_check_handoff"];

// One answer per labelled item: flagged, open (not judged) or clear, and the reason for it.
export const answers = (tool, args, labels, run) => judged(tool, args, labels, run).map(([answer]) => answer);
function judged(tool, args, labels, run) {
  const result = run(tool, args);
  const byText = tool === "hf_audit_report";
  return labels.map((label) => {
    if (byText) {
      const report = args.report ?? "";
      const start = report.indexOf(label.item);
      if (start < 0 && !(args.claims ?? []).some((claim) => claim.id === label.item)) throw new Error(`"${label.item}" is not in the report and not the id of a typed claim`);
      const end = start + label.item.length;
      const over = (part) => part.id === label.item || (start >= 0 && part.start !== undefined && part.start < end && part.end > start);
      const claims = result.claims.filter(over);
      const why = claims.map((claim) => `${claim.verdict}/${claim.reason}`).join(" ");
      if (claims.some((claim) => claim.severity === "error" || claim.severity === "warning")) return ["flagged", why];
      return [claims.some((claim) => claim.verdict === "not_checkable") || result.unchecked.some(over) || !claims.length ? "open" : "clear", why];
    }
    if (tool === "hf_check_handoff") {
      if (!args.passed.some((claim) => claim.id === label.item)) throw new Error(`"${label.item}" is not the id of a passed claim`);
      const why = result.findings.filter((finding) => finding.claimId === label.item).map((finding) => finding.code).join(" ");
      return [why ? "flagged" : "clear", why];
    }
    const found = result.results.find((entry) => entry.id === label.item);
    if (!found) throw new Error(`"${label.item}" is not an id in the input of ${tool}`);
    if (tool === "hf_check_calls") return [found.resolves && !found.issues.length && !found.unseenValues.length ? "clear" : "flagged", found.issues.map((issue) => issue.code).join(" ")];
    if (tool === "hf_check_quotes") return [found.quote?.verdict === "not_checkable" ? "open" : found.usable ? "clear" : "flagged", [found.quote?.verdict, ...(found.quote?.meaningRisks ?? [])].filter(Boolean).join(" ")];
    return [found.verdict === "unknown" ? "open" : found.verdict === "exists" ? "clear" : "flagged", found.verdict];
  });
}

const wanted = (label) => (label.is === "wrong" ? "flagged" : "clear");
// A right statement that is not judged is no mistake. A wrong one that is not judged is a gap, but not a silent one.
const grade = (label, answer) => (answer === wanted(label) ? "right" : answer === "open" ? (label.is === "wrong" ? "not_judged" : "right") : label.is === "wrong" ? "missed" : "false_alarm");

const LISTS = { hf_audit_report: ["records"], hf_check_quotes: ["items"], hf_check_calls: ["calls", "tools", "seen"], hf_check_refs: ["refs"], hf_check_handoff: ["received", "passed"] };

// Leaves out every part of the input that does not matter for the answers and their reasons, in blocks that get smaller.
function shrink(tool, args, labels, run) {
  const goal = JSON.stringify(judged(tool, args, labels, run));
  let budget = 400;
  let kept = args;
  const holds = (candidate) => { budget -= 1; try { return JSON.stringify(judged(tool, candidate, labels, run)) === goal; } catch { return false; } };
  for (const key of LISTS[tool]) {
    for (let size = Math.ceil((kept[key]?.length ?? 0) / 2); size >= 1 && budget > 0; size = size === 1 ? 0 : Math.ceil(size / 2)) {
      for (let at = 0; at < (kept[key]?.length ?? 0) && budget > 0;) {
        const candidate = { ...kept, [key]: [...kept[key].slice(0, at), ...kept[key].slice(at + size)] };
        if (holds(candidate)) kept = candidate; else at += size;
      }
    }
  }
  return kept;
}

export function regressionCase({ make, replay }, run) {
  if (!make === !replay) throw new Error('Invalid arguments: pass either "make" or "replay"');
  if (make) {
    const { id, tool, input, labels, note, minimise = true } = make;
    const reasons = judged(tool, input, labels, run);
    const before = reasons.map(([answer]) => answer);
    const small = minimise ? shrink(tool, input, labels, run) : input;
    const grades = labels.map((label, index) => ({ item: label.item, is: label.is, answer: before[index], ...(reasons[index][1] ? { why: reasons[index][1] } : {}), grade: grade(label, before[index]) }));
    const gaps = grades.filter((entry) => entry.grade !== "right");
    const made = { schemaVersion: 1, id, tool, ...(note ? { note } : {}), input: small, labels, recorded: before };
    const size = (value) => JSON.stringify(value).length;
    return {
      schemaVersion: 1,
      case: made,
      line: JSON.stringify(made),
      grades,
      size: { before: size(input), after: size(small) },
      status: gaps.length ? "known_gap" : "guarded",
      nextAction: gaps.length ? "The check does not handle this case yet. Keep it: replay shows when that changes." : "Add the line to a file of cases, and replay the file after every change of the check or its rules.",
      limitations: ["The labels are yours. A wrong label makes a wrong test.", "The input can hold private text, such as commands and paths. Read the line before you share it."],
    };
  }
  assertUnique(replay, "case");
  const results = replay.map((entry) => {
    let now;
    try { now = answers(entry.tool, entry.input, entry.labels, run); } catch (error) { return { id: entry.id, status: "cannot_run", detail: error.message }; }
    const items = entry.labels.map((label, index) => ({ item: label.item, is: label.is, before: entry.recorded?.[index] ?? null, now: now[index], grade: grade(label, now[index]) }));
    const worse = items.filter((item) => item.before !== null && item.grade !== "right" && grade({ is: item.is }, item.before) === "right");
    const better = items.filter((item) => item.before !== null && item.grade === "right" && grade({ is: item.is }, item.before) !== "right");
    const wrong = items.filter((item) => item.grade !== "right");
    return { id: entry.id, status: worse.length ? "regressed" : better.length ? "improved" : wrong.length ? "known_gap" : "holds", items: worse.length || wrong.length || better.length ? items : undefined };
  });
  const counts = {};
  for (const entry of results) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
  const all = results.flatMap((entry) => entry.items ?? []);
  const bad = (counts.regressed ?? 0) + (counts.cannot_run ?? 0);
  return {
    schemaVersion: 1,
    status: bad ? "regressed" : "no_regression",
    counts,
    silentMisses: all.filter((item) => item.grade === "missed").length,
    falseAlarms: all.filter((item) => item.grade === "false_alarm").length,
    results: results.map((entry) => { if (!entry.items) delete entry.items; return entry; }),
    nextAction: bad ? "Look at the cases that got worse before you keep the change." : counts.improved ? "Record the improved cases again with make, so that the better answer is guarded too." : "Nothing got worse.",
    limitations: ["Only the cases that you supply are checked. No regression here says nothing about other input."],
  };
}
