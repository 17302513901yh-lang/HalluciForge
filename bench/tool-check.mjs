// Scores the tools that read ordinary sentences. Run: node bench/tool-check.mjs [dev|eval] [--mistakes]
import { createHash } from "node:crypto";
import { run } from "../src/core.mjs";
import { buildToolCases } from "./tool-cases.mjs";

// "flagged", "clear" or "open" (returned as not judged). For the two that pick something: "flagged" is the right pick.
const READ = {
  hf_route: (out, item) => (out.tools.slice(0, 3).some((tool) => item.wanted.includes(tool.name)) ? "flagged" : out.tools.length ? "clear" : "open"),
  hf_claim_extract: (out, item) => (out.statements.some((entry) => item.wanted.includes(entry.kind)) ? "flagged" : "clear"),
  hf_numeric_check: (out) => ({ contradicted: "flagged", not_checkable: "open" })[out.results[0].verdict] ?? "clear",
  hf_contradiction: (out) => (out.conflicts.length ? "flagged" : "clear"),
  hf_context_drift: (out) => (out.results[0].state === "possibly_broken" ? "flagged" : out.results[0].state === "cannot_be_followed" ? "open" : "clear"),
  hf_silent_failure: (out) => (out.findings.length ? "flagged" : "clear"),
  hf_source_check: (out) => ({ contradicted: "flagged", stale: "flagged", not_checkable: "open" })[out.results[0].verdict] ?? "clear",
};

export const digest = (cases) => createHash("sha256").update(JSON.stringify(cases)).digest("hex");
export function scoreTools(cases) {
  const byTool = {};
  const mistakes = [];
  for (const item of cases) {
    const got = READ[item.tool](run(item.tool, item.input), item);
    const row = (byTool[item.tool] ??= { wrong: 0, caught: 0, notJudged: 0, silent: 0, right: 0, falseAlarm: 0, rightNotJudged: 0 });
    row[item.is] += 1;
    const field = item.is === "wrong" ? { flagged: "caught", open: "notJudged", clear: "silent" }[got] : { flagged: "falseAlarm", open: "rightNotJudged" }[got];
    if (field) row[field] += 1;
    if (field && field !== "caught") mistakes.push({ id: item.id, field, input: item.input, wanted: item.wanted });
  }
  const total = Object.values(byTool).reduce((sum, row) => Object.fromEntries(Object.keys(row).map((key) => [key, (sum[key] ?? 0) + row[key]])), {});
  return { total, byTool, mistakes };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/tool-check.mjs")) {
  const cases = buildToolCases();
  const out = { cases: cases.length, sha256: digest(cases) };
  for (const part of ["dev", "eval"].includes(process.argv[2]) ? [process.argv[2]] : ["dev", "eval"]) {
    out[part] = scoreTools(cases.filter((item) => item.part === part));
    if (part === "eval" || !process.argv.includes("--mistakes")) delete out[part].mistakes;
  }
  console.log(JSON.stringify(out, null, 1));
}
