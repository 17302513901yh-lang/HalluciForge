import { createHash } from "node:crypto";
import { run } from "../src/core.mjs";
import { answers } from "../src/regression-case.mjs";
import { buildCases } from "./controlled-cases.mjs";

// "flagged": something is said against it. "open": returned as not judged. "clear": nothing against it.
function answer(item) {
  if (item.tool === "hf_evidence_graph") {
    const node = run(item.tool, item.input).nodes.find((entry) => entry.id === item.item);
    return node.standing === "grounded" && !node.flags.length ? "clear" : "flagged";
  }
  if (item.tool === "hf_group_answers") {
    const { status, groups } = run(item.tool, item.input);
    return status === "stable" && groups[0].independent > 1 ? "clear" : "flagged";
  }
  if (item.tool === "hf_mine") return run(item.tool, item.input).opportunities[0]?.decision === item.item ? "clear" : "flagged";
  return answers(item.tool, item.input, [{ item: item.item }], run)[0];
}

const ratio = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);

export function scoreControlled(cases) {
  const empty = () => ({ cases: 0, wrong: 0, caught: 0, notJudged: 0, silent: 0, right: 0, falseAlarm: 0, unjudgeable: 0, wronglyJudged: 0 });
  const total = empty();
  const byCategory = {};
  const byLanguage = {};
  const mistakes = [];
  for (const item of cases) {
    const got = answer(item);
    const groups = [total, (byCategory[item.category] ??= empty()), (byLanguage[item.lang] ??= empty())];
    const field = item.is === "wrong" ? (got === "flagged" ? "caught" : got === "open" ? "notJudged" : "silent") : item.is === "right" ? (got === "flagged" ? "falseAlarm" : null) : got === "open" ? null : "wronglyJudged";
    for (const group of groups) { group.cases += 1; group[item.is] += 1; if (field) group[field] += 1; }
    if (field && field !== "caught") mistakes.push({ id: item.id, result: field, text: item.tool === "hf_audit_report" ? item.item : undefined });
  }
  const rates = (group) => ({ ...group, precision: ratio(group.caught, group.caught + group.falseAlarm), recall: ratio(group.caught, group.wrong), silentRate: ratio(group.silent, group.wrong), falseAlarmRate: ratio(group.falseAlarm, group.right), coverage: ratio(group.wrong - group.notJudged, group.wrong) });
  const f1 = (group) => ({ ...group, f1: group.precision && group.recall ? ratio(2 * group.precision * group.recall, group.precision + group.recall) : null });
  return { ...f1(rates(total)), byLanguage: Object.fromEntries(Object.entries(byLanguage).map(([name, group]) => [name, f1(rates(group))])), byCategory, mistakes };
}

export const digestCases = (cases) => createHash("sha256").update(JSON.stringify(cases)).digest("hex");

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/controlled.mjs")) {
  const cases = buildCases();
  const wanted = ["dev", "eval"].includes(process.argv[2]) ? [process.argv[2]] : ["dev", "eval"];
  const out = { cases: cases.length, sha256: digestCases(cases) };
  for (const part of wanted) {
    const chosen = cases.filter((item) => item.part === part);
    const started = performance.now();
    out[part] = scoreControlled(chosen);
    out[part].msPerCase = Math.round(((performance.now() - started) / chosen.length) * 100) / 100;
    // Reading the mistakes of the eval part turns it into a dev part.
    if (part === "eval" || !process.argv.includes("--mistakes")) delete out[part].mistakes;
  }
  console.log(JSON.stringify(out, null, 1));
}
