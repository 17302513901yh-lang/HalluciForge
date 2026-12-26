// hf_contradiction on sentence pairs that other people wrote and labelled. Nothing is copied into this repository.
//   git clone https://github.com/BIU-NLP/Breaking_NLI          (unzip breaking_nli_dataset.zip)
//   git clone https://github.com/mosharafhossain/negation-and-nli
// Run: node bench/external-pairs.mjs breaking <dataset.jsonl> dev|test
//      node bench/external-pairs.mjs negation <RTE.txt|SNLI.txt|MNLI.txt> dev|test
// "dev" is one pair in five, chosen by a hash of the pair. Only dev may be read (--mistakes).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { run } from "../src/core.mjs";

const [kind, file, part = "dev"] = process.argv.slice(2);
const rows = readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
const pairs = kind === "breaking"
  ? rows.map((row) => JSON.parse(row)).map((row) => ({ a: row.sentence1, b: row.sentence2, label: row.gold_label, group: row.category }))
  : (() => { const head = rows[0].split("\t"); const at = (name) => head.findIndex((column) => column.toLowerCase().includes(name)); const [a, b, label] = [at("sentence1") < 0 ? at("text") : at("sentence1"), at("sentence2") < 0 ? at("hypothesis") : at("sentence2"), at("label")]; return rows.slice(1).map((row) => row.split("\t")).map((cells) => ({ a: cells[a], b: cells[b], label: cells[label].trim().toLowerCase().replace("not_entailment", "other"), group: "all" })); })();
const isDev = (pair) => parseInt(createHash("sha256").update(`${pair.a}|${pair.b}`).digest("hex").slice(0, 8), 16) % 5 === 0;
const chosen = pairs.filter((pair) => pair.a && pair.b && isDev(pair) === (part === "dev"));
const count = {};
const mistakes = [];
for (const pair of chosen) {
  const out = run("hf_contradiction", { texts: [{ id: "a", text: pair.a }, { id: "b", text: pair.b }] });
  const said = out.conflicts.length > 0;
  const unsure = !said && Boolean(out.lookYourself?.length);
  const row = (count[pair.group] ??= { contradiction: 0, found: 0, askedToLook: 0, other: 0, falseAlarm: 0, askedForNothing: 0 });
  if (pair.label === "contradiction") { row.contradiction += 1; if (said) row.found += 1; if (unsure) row.askedToLook += 1; } else { row.other += 1; if (said) row.falseAlarm += 1; if (unsure) row.askedForNothing += 1; }
  if (part === "dev" && said !== (pair.label === "contradiction")) mistakes.push([pair.group, pair.label, pair.a, pair.b]);
}
const total = Object.values(count).reduce((sum, row) => Object.fromEntries(Object.keys(row).map((key) => [key, (sum[key] ?? 0) + row[key]])), {});
const rate = (row) => ({ ...row, recall: row.contradiction ? Math.round((row.found / row.contradiction) * 1000) / 1000 : null, falseAlarmRate: row.other ? Math.round((row.falseAlarm / row.other) * 1000) / 1000 : null });
console.log(JSON.stringify({ set: kind, part, pairs: chosen.length, total: rate(total), byGroup: Object.keys(count).length > 1 ? Object.fromEntries(Object.entries(count).map(([name, row]) => [name, rate(row)])) : undefined }, null, 1));
if (process.argv.includes("--mistakes")) for (const row of mistakes) console.log(row.join(" | "));
