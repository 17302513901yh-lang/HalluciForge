// Writes docs/tools.md from the tool catalogue, so that the page cannot fall behind. Run: node scripts/tool-reference.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALIASES } from "../src/tool-names.mjs";
import { agentTools, ideaTools, researchTools, reviewTools } from "../src/research-tools.mjs";
import { PROFILES, tools } from "../src/tools.mjs";

const cell = (value) => String(value).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const names = (list) => list.map((tool) => tool.name);
export function toolReference() {
  const checks = PROFILES.check;
  const ideas = ["hf_mine", "hf_forge", "hf_gate"];
  const groups = [
    ["Check a claim", checks], ["Learn from something invented", ideas], ["Work an idea out and test it", names(ideaTools)], ["Long tasks, memory and drafts", names(agentTools)], ["Review, references, measurements and saved work", names(reviewTools)], ["Evidence and research", names(researchTools)], ["Find and call a tool", ["hf_route", "hf_use"]],
  ];
  const placed = new Set(groups.flatMap(([, list]) => list));
  groups.push(["Hypotheses, records and evidence", names(tools).filter((name) => !placed.has(name))]);
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const row = (name) => { const tool = byName.get(name); const required = tool.inputSchema.required ?? []; const optional = Object.keys(tool.inputSchema.properties ?? {}).filter((key) => !required.includes(key)); return `| \`${name}\` | ${cell(tool.description)} | ${[...required.map((key) => `**${key}**`), ...optional].join(", ") || "none"} |`; };
  return [
    "# All tools", "", `<!-- Made by scripts/tool-reference.mjs. Change the tool, then run that script. -->`, "",
    `HalluciForge has ${tools.length} tools. Every one is called the same way: \`run(name, input)\` in JavaScript, \`halluciforge <name>\` with JSON on standard input, or over MCP. Required fields are bold. The full schema of a tool: \`halluciforge tools\`.`, "",
    "No tool opens a file or a connection, runs an experiment, gives permission or says that something is true.",
    ...groups.flatMap(([title, list]) => ["", `## ${title}`, "", "| Tool | What it does | Input |", "| --- | --- | --- |", ...list.map(row)]),
    "", "## Other names", "", "These names work when you call them. They are not in the list.", "", "| Name | Calls |", "| --- | --- |", ...Object.entries(ALIASES).map(([from, to]) => `| \`${from}\` | \`${to}\` |`),
    "", "## Profiles", "", "`--tools <profile>` offers a part of the list, which saves context in every request.", "", "| Profile | Tools |", "| --- | --- |", ...Object.entries(PROFILES).map(([name, list]) => `| \`${name}\` | ${name === "all" ? "all of them" : list.map((entry) => `\`${entry}\``).join(", ")} |`), "",
  ].join("\n");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("../docs/tools.md", import.meta.url), toolReference());
