import { createHash } from "node:crypto";
import { scoreReportCases } from "./report-audit.mjs";
import { PROSE } from "./prose-cases.mjs";

export const proseCases = (part) => PROSE.map((item, index) => ({ ...item, id: `${item.part}-${index + 1}` })).filter((item) => !part || item.part === part);
export const digestProse = () => createHash("sha256").update(JSON.stringify(PROSE)).digest("hex");

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/prose.mjs")) {
  const out = { sha256: digestProse() };
  for (const part of ["dev", "eval", "second"]) {
    out[part] = scoreReportCases(proseCases(part));
    // Reading the mistakes of the last part turns it into a dev part.
    if (part === "second" || !process.argv.includes("--mistakes")) { delete out[part].misses; delete out[part].alarms; }
  }
  console.log(JSON.stringify(out, null, 1));
}
