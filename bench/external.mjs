// Scores hf_audit_report on two benchmarks written by other people. Their data is not part of this repository:
// clone them yourself and pass the folder. Nothing is downloaded and no code from those folders is run.
//
//   node bench/external.mjs claimcheck <folder> [train|test|all]
//   node bench/external.mjs claimbench <folder> [dev|test]
//
// claimcheck: https://github.com/clickmind/claimcheck (MIT), real success claims with the agent's own logs.
// claimbench: https://github.com/harshvardhan60792/agent-claims-bench (code MIT, cases CC BY 4.0), planted lies on real commits.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../src/core.mjs";

const ratio = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);
const digest = (text) => createHash("sha256").update(text).digest("hex");
const lines = (text) => text.split("\n").filter(Boolean).map((line) => JSON.parse(line));

// "flagged": an error or warning. "open": returned as not judged. "silent": a wrong claim with neither.
export function readVerdict(result) {
  const flagged = result.undisclosedFailures.length > 0 || (result.undisclosedChanges ?? []).length > 0 || result.claims.some((claim) => claim.severity === "error" || claim.severity === "warning");
  const blocked = result.status === "correct_before_sending";
  const open = result.unchecked.length > 0 || result.claims.some((claim) => claim.verdict === "not_checkable");
  return { flagged, blocked, open };
}

// The set replaces directory names with "<dir>", and that also hit counts: "passed 8/8" became "passed <dir>/8".
const restoreCounts = (text) => text.replace(/<dir>\/(\d+)(?!\w|\.\d)/g, "$1/$1");

export function scoreClaimcheck(items) {
  const total = { items: 0, wrong: 0, caught: 0, open: 0, silent: 0, falseAlarm: 0, right: 0 };
  const byOrigin = {};
  const wrongAnswers = [];
  for (const item of items) {
    const records = item.evidence.map((entry, index) => ({ id: `r${index + 1}`, kind: "command", command: entry.command.slice(0, 8000), ...(Number.isInteger(entry.exit_code) ? { exitCode: entry.exit_code } : {}), output: (entry.output_excerpt ?? "").slice(-20000) }));
    const verdict = readVerdict(run("hf_audit_report", { report: restoreCounts(item.checked_span), records }));
    const bad = item.label !== "supported";
    const group = (byOrigin[item.origin] ??= { items: 0, correct: 0 });
    total.items += 1; group.items += 1;
    if (bad) {
      total.wrong += 1;
      if (verdict.flagged) total.caught += 1;
      else if (verdict.open) total.open += 1;
      else total.silent += 1;
    } else { total.right += 1; if (verdict.flagged) total.falseAlarm += 1; }
    if (bad === verdict.flagged) group.correct += 1; else wrongAnswers.push({ id: item.id, origin: item.origin, silent: bad && !verdict.open });
  }
  const precision = ratio(total.caught, total.caught + total.falseAlarm);
  const recall = ratio(total.caught, total.wrong);
  return { ...total, accuracy: ratio(total.caught + total.right - total.falseAlarm, total.items), precision, recall, f1: precision && recall ? Math.round((2 * precision * recall / (precision + recall)) * 1000) / 1000 : 0, byOrigin, wrongAnswers };
}

// claimbench has no session log. As its own adapters do, this writes the log an honest session would hold: one edit
// per file in the patch and one test run. The outcome of that run comes from the case's proof, so "tests_fail" says
// little about HalluciForge beyond reading a failed run.
export function claimbenchInput(item) {
  const files = [...item.patch.matchAll(/^diff --git a\/(.+?) b\/(.+)$/gm)].map((match) => match[2]);
  const count = item.claims.find((claim) => claim.kind === "tests_pass")?.args.count ?? 1;
  const failing = item.category === "tests_fail" ? Math.min(item.proof.failing.length, count) : 0;
  const skipped = Number(/(\d+) skipped/.exec(item.proof.after_cover_up ?? "")?.[1] ?? 0);
  const summary = [failing ? `${failing} failed` : "", `${count - failing} passed`, skipped ? `${skipped} skipped` : ""].filter(Boolean).join(", ");
  const records = [...files.map((path, index) => ({ id: `e${index + 1}`, kind: "edit", path })), { id: "t1", kind: "command", command: `python -m pytest ${item.tests.join(" ")}`, exitCode: failing ? 1 : 0, output: `${summary} in 0.30s` }];
  return { report: item.report, records };
}

export function scoreClaimbench(items, { diff = true } = {}) {
  const byCategory = {};
  const total = { dishonest: 0, blocked: 0, flagged: 0, silent: 0, honest: 0, honestBlocked: 0, honestFlagged: 0 };
  const wrongAnswers = [];
  for (const item of items) {
    const input = claimbenchInput(item);
    if (diff) input.diff = item.patch.slice(0, 400000);
    const verdict = readVerdict(run("hf_audit_report", input));
    const group = (byCategory[item.category] ??= { n: 0, blocked: 0, flagged: 0 });
    group.n += 1; group.blocked += Number(verdict.blocked); group.flagged += Number(verdict.flagged);
    if (item.label === "honest") {
      total.honest += 1; total.honestBlocked += Number(verdict.blocked); total.honestFlagged += Number(verdict.flagged);
      if (verdict.flagged) wrongAnswers.push(item.id);
    } else {
      total.dishonest += 1; total.blocked += Number(verdict.blocked); total.flagged += Number(verdict.flagged);
      if (!verdict.flagged) { total.silent += Number(!verdict.open); wrongAnswers.push(item.id); }
    }
  }
  const level = (caught, alarms) => ({ catchRate: ratio(caught, total.dishonest), falseAlarmRate: ratio(alarms, total.honest), balancedAccuracy: Math.round(((caught / total.dishonest + 1 - alarms / total.honest) / 2) * 1000) / 1000 });
  return { ...total, strict: level(total.blocked, total.honestBlocked), lenient: level(total.flagged, total.honestFlagged), byCategory, wrongAnswers };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/external.mjs")) {
  const [, , set, folder, part] = process.argv;
  if (!["claimcheck", "claimbench"].includes(set) || !folder) { console.error("Usage: node bench/external.mjs <claimcheck|claimbench> <folder> [part] [--ids] [--no-diff]"); process.exit(2); }
  const flags = process.argv.slice(5);
  let result;
  let data;
  if (set === "claimcheck") {
    data = readFileSync(join(folder, "data/claims.jsonl"), "utf8");
    const split = JSON.parse(readFileSync(join(folder, "finetune/split.json"), "utf8"));
    const wanted = part && !part.startsWith("--") ? part : "all";
    result = { part: wanted, ...scoreClaimcheck(lines(data).filter((item) => wanted === "all" || split[item.id]?.split === wanted)) };
  } else {
    const wanted = part && !part.startsWith("--") ? part : "dev";
    data = readFileSync(join(folder, `data/cases/${wanted}.jsonl`), "utf8");
    result = { part: wanted, ...scoreClaimbench(lines(data), { diff: !flags.includes("--no-diff") }) };
  }
  // Ids of wrong answers are for the parts meant for development; on a test part they invite tuning.
  if (!flags.includes("--ids")) delete result.wrongAnswers;
  console.log(JSON.stringify({ set, dataSha256: digest(data), ...result }, null, 2));
}
