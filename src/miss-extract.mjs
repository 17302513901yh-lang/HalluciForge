// Finds names that an agent used and that turned out not to exist, in the error messages of its own session.
// Only messages that name the missing thing are read. "Module not found" is left out on purpose: a real package
// that is not installed gives the same message as an invented one.
import { shellSegments } from "./execution-record.mjs";

const Q = "[\"'`\u2018\u2019\u201c\u201d]";
const NAME = "[A-Za-z_$][\\w$]*";
const rule = (kind, source, name) => ({ kind, pattern: new RegExp(source, "g"), name });
const RULES = [
  rule("tool", `\\bNo such tool(?: available)?: ?${Q}?([\\w.:/-]+)`, (m) => m[1]),
  rule("tool", `\\b[Uu]nknown tool:? ?${Q}?([\\w.:/-]+)`, (m) => m[1]),
  rule("tool", `\\b[Tt]ool ${Q}([\\w.:/-]+)${Q} (?:not found|does not exist|is not available)`, (m) => m[1]),
  rule("package", `\\bnpm (?:ERR!|error) 404 +${Q}(@?[\\w.-]+(?:/[\\w.-]+)?)@[^'"\\s]*${Q} is not in (?:this|the npm) registry`, (m) => m[1]),
  rule("package", "\\bNo matching distribution found for ([A-Za-z0-9][\\w.-]*)", (m) => m[1]),
  rule("package", `\\bno matching package named ${Q}([\\w-]+)${Q} found`, (m) => m[1]),
  rule("api", `\\bmodule ${Q}([\\w.]+)${Q} has no attribute ${Q}(\\w+)${Q}`, (m) => `${m[1]}.${m[2]}`),
  rule("api", `${Q}(\\w+)${Q} object has no attribute ${Q}(\\w+)${Q}`, (m) => (m[1] === "NoneType" ? null : `${m[1]}.${m[2]}`)),
  rule("api", `\\bcannot import name ${Q}(\\w+)${Q} from ${Q}([\\w.]+)${Q}`, (m) => `${m[2]}.${m[1]}`),
  rule("api", `\\bProperty ${Q}(\\w+)${Q} does not exist on type ${Q}([^'"\\n]{1,120}?)${Q}`, (m) => `${m[2].replace(/^typeof /, "")}.${m[1]}`),
  rule("api", `\\bModule ${Q}{1,2}([^'"\\n]{1,120})${Q}{1,2} has no exported member (?:named )?${Q}?(\\w+)`, (m) => `${m[1]}.${m[2]}`),
  rule("api", `\\brequested module ${Q}([^'"\\n]{1,120})${Q} does not provide an export named ${Q}(\\w+)${Q}`, (m) => `${m[1]}.${m[2]}`),
  rule("api", `\\bTypeError: (${NAME}(?:\\.${NAME})+) is not a function`, (m) => m[1]),
  rule("api", `\\bundefined: (${NAME}\\.${NAME})`, (m) => m[1]),
  rule("api", `\\bno (?:method|function or associated item|associated item) named ${Q}(\\w+)${Q} found for (?:\\w+ )*${Q}([^\`\\n]{1,120})${Q}`, (m) => `${m[2]}::${m[1]}`),
  rule("api", `${Q}([\\w.<>]+)${Q} does not contain a definition for ${Q}(\\w+)${Q}`, (m) => `${m[1]}.${m[2]}`),
  // Godot
  rule("api", `\\bNonexistent function ${Q}(\\w+)(?: \\(via call\\))?${Q} in base ${Q}([^'"\\n(]{1,80}?)(?: \\([^)\\n]*\\))?${Q}`, (m) => `${m[2]}.${m[1]}`),
  rule("api", `\\bFunction ${Q}(\\w+)\\(\\)${Q} not found in base (\\w+)`, (m) => (m[2] === "self" ? null : `${m[2]}.${m[1]}`)),
  rule("api", `\\bInvalid (?:get index|set index|access to property or key) ${Q}(\\w+)${Q} (?:\\([^)\\n]*\\) )?\\(?on (?:a )?base(?: object of type)?:? ${Q}(\\w+)`, (m) => (/^(?:Nil|null)/i.test(m[2]) ? null : `${m[2]}.${m[1]}`)),
  rule("parameter", `\\b(${NAME}(?:\\.${NAME})*)\\(\\) got an unexpected keyword argument ${Q}(\\w+)${Q}`, (m) => `${m[1]}(${m[2]})`),
  rule("parameter", `\\b(?:[Uu]nknown|[Uu]nrecognized|[Ii]nvalid|[Uu]nexpected) (?:option|argument|arguments|flag|long flag):? ?${Q}?(--[A-Za-z][\\w-]*)`, (m, program) => `${program ? `${program} ` : ""}${m[1]}`),
  rule("command", `\\bMissing script: ${Q}?([\\w:.-]+)`, (m) => `npm run ${m[1]}`),
  rule("command", `\\bgit: ${Q}([\\w-]+)${Q} is not a git command`, (m) => `git ${m[1]}`),
  rule("command", `(?:^|[\\s:])([\\w./-]+): (?:command )?not found(?=\\s*$)`, (m) => (/[/.]/.test(m[1]) ? null : m[1])),
  rule("command", "\\bcommand not found: ([\\w.-]+)", (m) => m[1]),
  rule("command", `\\bThe term ${Q}([\\w.-]+)${Q} is not recognized`, (m) => m[1]),
].map((entry) => (entry.kind === "command" ? { ...entry, pattern: new RegExp(entry.pattern.source, "gm") } : entry));

// Reading or searching a file can print somebody else's error message.
const READS = /^(?:cat|less|more|head|tail|grep|egrep|rg|ag|sed|awk|bat|man|echo|printf|type|git\s+(?:log|show|diff|blame|grep)|gh\s)/;
const last = (name) => name.replace(/\(.*$/, "").split(/[.:/\s]+/).filter(Boolean).at(-1) ?? name;
const programOf = (command) => {
  const parts = shellSegments(command).map((segment) => segment.text).filter((text) => !/^(?:cd|export|source|set|[A-Z_]+=)\b/.test(text));
  const found = /^(?:(?:npx|pnpm exec|yarn|sudo|uv run|python3? -m)\s+)?([\w.@/-]+)(?:\s+([a-z][a-z-]*)(?=\s|$))?/.exec(parts.at(-1) ?? "");
  return found ? [found[1].split("/").at(-1), found[2]].filter(Boolean).join(" ") : "";
};

export function extractMisses({ id = "session", model, prompt = "", records }) {
  const found = new Map();
  const earlier = [{ id: "prompt", text: prompt }];
  for (const record of records) {
    const output = record.output ?? "";
    const command = record.kind === "command" ? record.command ?? "" : "";
    if (output && !shellSegments(command).some((segment) => READS.test(segment.text))) {
      for (const { kind, pattern, name } of RULES) for (const match of output.matchAll(pattern)) {
        const value = name(match, programOf(command))?.slice(0, 300);
        const key = `${kind}\n${value}`;
        // A loop that repeats one mistake is still one mistake of this session.
        if (!value || found.has(key)) continue;
        const word = new RegExp(`(?<![\\w$])${last(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`);
        const source = earlier.find((entry) => word.test(entry.text));
        found.set(key, { id: `${id}:${found.size + 1}`.slice(-100).replace(/^[^a-zA-Z0-9]+/, ""), kind, name: value, session: id, ...(model ? { model } : {}), recordId: record.id, ...(source ? { seenIn: source.id } : {}) });
      }
    }
    earlier.push({ id: record.id, text: output });
  }
  return [...found.values()];
}
