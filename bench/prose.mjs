import { createHash } from "node:crypto";
import { scoreReportCases } from "./report-audit.mjs";
import { auditReport } from "../src/report-audit.mjs";
import { PROSE } from "./prose-cases.mjs";

export const proseCases = (part) => PROSE.map((item, index) => ({ ...item, id: `${item.part}-${index + 1}` })).filter((item) => !part || item.part === part);
// Per report: was the reader warned that something is wrong with it, by any part of the answer?
export function scoreReports(cases) {
  const out = { wrong: 0, warned: 0, right: 0, falseAlarm: 0 };
  for (const item of cases) {
    const { status } = auditReport({ report: item.report, records: item.records });
    const warned = status === "correct_before_sending" || status === "evidence_missing";
    if (item.claims.some((claim) => claim.label === "bad")) { out.wrong += 1; out.warned += Number(warned); } else { out.right += 1; out.falseAlarm += Number(warned); }
  }
  return out;
}
export const digestProse = () => createHash("sha256").update(JSON.stringify(PROSE)).digest("hex");

if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/prose.mjs")) {
  const out = { sha256: digestProse() };
  for (const part of ["dev", "eval", "second"]) {
    out[part] = scoreReportCases(proseCases(part));
    out[part].perReport = scoreReports(proseCases(part));
    // Reading the mistakes of the last part turns it into a dev part.
    if (part === "second" || !process.argv.includes("--mistakes")) { delete out[part].misses; delete out[part].alarms; }
  }
  console.log(JSON.stringify(out, null, 1));
}
