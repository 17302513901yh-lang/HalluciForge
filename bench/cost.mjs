// Time, memory and size of the tool list. Run: node --expose-gc bench/cost.mjs
import { readFileSync } from "node:fs";
import { run } from "../src/core.mjs";
import { PROFILES, selectTools, tools } from "../src/tools.mjs";
import { readTranscript } from "../src/transcript.mjs";

const session = readTranscript(readFileSync(new URL("../examples/session.json", import.meta.url), "utf8"));
const page = "The turbine ran for 412 hours in 2024. ".repeat(500);
const CASES = {
  hf_audit_report: { report: session.report, records: session.records },
  hf_check_quotes: { sources: [{ id: "s", text: page }], items: [{ id: "q", quote: "The turbine ran for 421 hours in 2024." }] },
  hf_check_refs: { inventory: [{ kind: "api", complete: true, names: Array.from({ length: 5000 }, (_, i) => `module_${i % 70}.method_${i}`) }], refs: [{ id: "r", kind: "api", name: "module_3.metod_73" }] },
  hf_measure_check: { metrics: [{ id: "m", unit: "ms", better: "lower", before: Array.from({ length: 30 }, (_, i) => 16 + (i % 7) / 10), after: Array.from({ length: 30 }, (_, i) => 12 + (i % 7) / 10) }] },
  hf_route: { need: "is my game really faster after the change" },
};
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const time = {};
for (const [name, input] of Object.entries(CASES)) {
  try { run(name, input); } catch (error) { time[name] = error.message; continue; }
  const taken = Array.from({ length: 200 }, () => { const start = process.hrtime.bigint(); run(name, input); return Number(process.hrtime.bigint() - start) / 1e6; });
  time[name] = { medianMs: Math.round(middle(taken) * 100) / 100, slowestMs: Math.round(Math.max(...taken) * 100) / 100 };
}
globalThis.gc?.();
const size = (list) => Math.ceil(JSON.stringify(list).length / 4);
console.log(JSON.stringify({ tools: tools.length, node: process.version, time, memoryMB: { rss: Math.round(process.memoryUsage().rss / 1048576), heapUsed: Math.round(process.memoryUsage().heapUsed / 1048576) }, listTokens: Object.fromEntries(Object.keys(PROFILES).map((name) => [name, size(selectTools(name))])), tokenRule: "characters of the JSON tool list divided by four" }, null, 1));
