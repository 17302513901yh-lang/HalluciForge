import { run } from "./core.mjs";

// Reads lists of real names in the formats that tools already write, so that hf_check_refs can be used without
// copying. The caller opens the file. Known: Godot's extension_api.json (godot --dump-extension-api) and the same
// data in Godotwright, a tool list of an MCP server, OpenAPI, package.json, a lock file, and plain lines.
const namesOf = (list) => (list ?? []).map((entry) => (typeof entry === "string" ? entry : entry.name)).filter(Boolean);

function godot(data) {
  const classes = new Map();
  for (const entry of [...(data.classes ?? []), ...(data.builtin_classes ?? [])]) {
    classes.set(entry.name, { inherits: entry.inherits || null, own: new Set([...namesOf(entry.methods), ...namesOf(entry.properties), ...namesOf(entry.members), ...namesOf(entry.signals), ...namesOf(entry.constants), ...(entry.constants ?? []).map((item) => item.enum).filter(Boolean), ...(entry.enums ?? []).flatMap((item) => [item.name, ...namesOf(item.values)])]) });
  }
  const members = new Map();
  const all = (name) => {
    if (members.has(name)) return members.get(name);
    const entry = classes.get(name);
    const found = new Set(entry ? [...entry.own, ...(entry.inherits && classes.has(entry.inherits) ? all(entry.inherits) : []), "new"] : []);
    members.set(name, found);
    return found;
  };
  return { format: "godot", kind: "godot_api", classes, members: all, singletons: new Map((data.singletons ?? []).map((entry) => [entry.name, entry.type])) };
}

export function readApi(source) {
  let data;
  try { data = JSON.parse(source); } catch { return { format: "lines", kind: "name", names: [...new Set(source.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#")))] }; }
  if (Array.isArray(data?.classes) && data.classes.some((entry) => entry.methods)) return godot(data);
  const tools = Array.isArray(data) && data[0]?.inputSchema ? data : (data?.tools ?? data?.result?.tools);
  if (Array.isArray(tools)) return { format: "mcp_tools", kind: "tool", names: tools.flatMap((tool) => [tool.name, ...Object.keys(tool.inputSchema?.properties ?? {}).map((key) => `${tool.name}.${key}`)]) };
  if (data?.openapi || data?.swagger) return { format: "openapi", kind: "endpoint", names: Object.entries(data.paths ?? {}).flatMap(([path, item]) => Object.entries(item).filter(([method]) => /^(?:get|put|post|delete|patch|head|options|trace)$/.test(method)).flatMap(([method, call]) => [`${method.toUpperCase()} ${path}`, ...(call.operationId ? [call.operationId] : [])])) };
  if (data?.lockfileVersion && data.packages) return { format: "package_lock", kind: "package", names: [...new Set(Object.keys(data.packages).filter(Boolean).map((path) => path.split("node_modules/").at(-1)))] };
  if (data?.dependencies || data?.devDependencies) return { format: "package_json", kind: "package", names: [...new Set(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"].flatMap((key) => Object.keys(data[key] ?? {})))] };
  if (Array.isArray(data) && namesOf(data).length === data.length) return { format: "list", kind: "name", names: [...new Set(namesOf(data))] };
  throw new Error("Unknown file. Pass Godot's extension_api.json, an MCP tool list, OpenAPI, package.json, a lock file, a JSON list of names, or one name per line");
}

// Only what the names need: Godot has more names than one call may hold.
export function checkNames(api, wanted) {
  const names = [...new Set(wanted)];
  if (!names.length) throw new Error("Pass at least one name");
  let list = api.names;
  if (api.format === "godot") {
    const owners = [...new Set(names.filter((name) => name.includes(".")).map((name) => name.split(".")[0]))];
    list = [...api.classes.keys(), ...owners.flatMap((owner) => [...api.members(api.classes.has(owner) ? owner : api.singletons.get(owner) ?? owner)].map((member) => `${owner}.${member}`))];
  }
  const results = [];
  const misses = [];
  for (let start = 0; start < names.length; start += 300) {
    const part = names.slice(start, start + 300);
    const heads = new Set(part.map((name) => name.split(".")[0]));
    const near = list.length > 20000 ? list.filter((name) => heads.has(name.split(".")[0]) || !name.includes(".")).slice(0, 20000) : list;
    const found = run("hf_check_refs", { inventory: [{ kind: api.kind, complete: near.length === list.length || api.format === "godot", names: near }], refs: part.map((name, index) => ({ id: `n${start + index + 1}`, kind: api.kind, name })) });
    results.push(...found.results.map((entry) => {
      const name = part[Number(entry.id.slice(1)) - start - 1];
      const member = name.split(".")[1];
      // A name that moved to another class is a common mistake after a new major version.
      const elsewhere = api.format === "godot" && entry.verdict !== "exists" && member ? [...api.classes].filter(([, item]) => item.own.has(member)).map(([owner]) => `${owner}.${member}`) : [];
      return { ...entry, name, ...(elsewhere.length && elsewhere.length <= 5 ? { elsewhere } : {}) };
    }));
    misses.push(...(found.misses ?? []));
  }
  return { format: api.format, checked: names.length, results, misses };
}

// GDScript: names whose owner is written down. A variable without a type, or a script's own class, is left alone.
export function namesInScript(source, api) {
  if (api.format !== "godot") throw new Error("Reading scripts needs Godot's extension_api.json");
  const blank = (match) => match.replace(/[^\n]/g, " ");
  const code = source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g, blank);
  const line = (index) => code.slice(0, index).split("\n").length;
  const own = new Set([...code.matchAll(/\b(?:class_name|class|enum|const|preload)\s+([A-Z]\w*)/g)].map((match) => match[1]));
  const typed = new Map();
  const declare = (name, type) => typed.set(name, typed.has(name) && typed.get(name) !== type ? null : type);
  for (const match of code.matchAll(/\b(?:var|const)\s+(\w+)\s*(?::\s*([\w.]+)?\s*(\[)?)?(?:\s*=\s*([A-Z]\w*)\.new\()?/g)) declare(match[1], match[2] && !match[3] ? match[2] : !match[2] && match[4] && /:\s*=/.test(match[0]) ? match[4] : null);
  for (const match of code.matchAll(/\b(?:func\s*\w*|signal\s+\w+)\s*\(([^)]*)\)/g)) for (const part of match[1].split(",")) { const [, name, type] = /^\s*(\w+)\s*(?::\s*([\w.]+))?/.exec(part) ?? []; if (name) declare(name, type && !part.includes("[") ? type : null); }
  for (const match of code.matchAll(/\bfor\s+(\w+)(?:\s*:\s*([\w.]+))?\s+in\b/g)) declare(match[1], match[2] ?? null);
  const found = [];
  for (const match of code.matchAll(/(?<![\w.$%@)\]])([A-Za-z_]\w*)\.([A-Za-z_]\w*)/g)) {
    const [, head, member] = match;
    const owner = typed.has(head) ? typed.get(head) : api.classes.has(head) || api.singletons.has(head) ? head : null;
    // dict.key reads a key, and a Variant can be anything.
    if (!owner || own.has(owner) || owner === "Variant" || (owner === "Dictionary" && head !== owner) || (!api.classes.has(owner) && !api.singletons.has(owner))) continue;
    // A subclass can have more than the declared type shows, and a script on the node too.
    found.push({ name: `${owner}.${member}`, line: line(match.index), sure: owner === head });
  }
  return found;
}
