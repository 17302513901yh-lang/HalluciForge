import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkNames, namesInScript, readApi } from "../src/api-names.mjs";

const GODOT = JSON.stringify({
  classes: [
    { name: "Object", methods: [{ name: "connect" }] }, { name: "Node", inherits: "Object", methods: [{ name: "add_child" }], signals: [{ name: "ready" }], enums: [{ name: "ProcessMode", values: [{ name: "PROCESS_MODE_ALWAYS" }] }] },
    { name: "Tween", inherits: "Object", methods: [{ name: "kill" }, { name: "tween_property" }] }, { name: "OS", inherits: "Object", methods: [{ name: "alert" }] }, { name: "Time", inherits: "Object", methods: [{ name: "get_ticks_msec" }] },
  ],
  builtin_classes: [{ name: "Color", methods: [], constants: [{ name: "WHITE" }] }, { name: "Dictionary", methods: [{ name: "get" }] }],
  singletons: [{ name: "OS", type: "OS" }, { name: "Time", type: "Time" }],
});
const verdicts = (api, names) => Object.fromEntries(checkNames(api, names).results.map((entry) => [entry.name, entry.verdict]));

test("Godot names are checked with everything a class inherits", () => {
  const api = readApi(GODOT);
  assert.deepEqual(verdicts(api, ["Tween.kill", "Tween.connect", "Node.PROCESS_MODE_ALWAYS", "Node.new", "Tween.fade_out", "Color.white", "Nodes"]), { "Tween.kill": "exists", "Tween.connect": "exists", "Node.PROCESS_MODE_ALWAYS": "exists", "Node.new": "exists", "Tween.fade_out": "missing", "Color.white": "different_case", Nodes: "missing" });
  assert.deepEqual(checkNames(api, ["OS.get_ticks_msec"]).results[0].elsewhere, ["Time.get_ticks_msec"]);
  assert.equal(checkNames(api, ["Tween.fade_out"]).misses[0].name, "Tween.fade_out");
});

test("a script is read without comments, strings, keys and unknown types", () => {
  const script = `extends Node
class_name Mine
enum Color2 { A }
var tween: Tween
var bag: Dictionary = {}
var other := Tween.new()
var free = 3
# OS.nothing()
func go(node: Node, list: Array[Node]) -> void:
	tween.fade_out()
	other.kill()
	bag.anything = 1
	free.magic()
	list.magic()
	print("Tween.in_text")
	self.tween.skipped()
	print(OS.get_ticks_msec())
	node.hit.emit()
`;
  const uses = namesInScript(script, readApi(GODOT));
  assert.deepEqual(uses.map((use) => [use.name, use.line, use.sure]), [["Tween.new", 6, true], ["Tween.fade_out", 10, false], ["Tween.kill", 11, false], ["OS.get_ticks_msec", 17, true], ["Node.hit", 18, false]]);
});

test("other lists: MCP tools, OpenAPI, packages and lines", () => {
  assert.deepEqual(verdicts(readApi(JSON.stringify({ result: { tools: [{ name: "render", inputSchema: { properties: { fps: {} } } }] } })), ["render", "render.fps", "render.magic"]), { render: "exists", "render.fps": "exists", "render.magic": "missing" });
  assert.deepEqual(verdicts(readApi(JSON.stringify({ openapi: "3.1.0", paths: { "/users": { get: { operationId: "listUsers" }, parameters: [] } } })), ["GET /users", "POST /users", "listUsers"]), { "GET /users": "exists", "POST /users": "missing", listUsers: "exists" });
  assert.equal(verdicts(readApi(JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "node_modules/a/node_modules/@b/c": {} } })), ["@b/c"])["@b/c"], "exists");
  assert.equal(verdicts(readApi("# list\nalpha\nbeta\n"), ["beta"]).beta, "exists");
  assert.throws(() => readApi("{}"), /Unknown file/);
  assert.throws(() => namesInScript("x", readApi("alpha")), /Godot/);
});

test("names and measure from the command line, with exit codes", () => {
  const folder = mkdtempSync(join(tmpdir(), "hf-"));
  try {
    const put = (name, value) => { const file = join(folder, name); writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value)); return file; };
    const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../src/cli.mjs", import.meta.url)), ...args], { encoding: "utf8" });
    const api = put("api.json", GODOT);
    const bad = cli("names", api, "--in", put("a.gd", "func f():\n\tOS.get_ticks_msec()\n"));
    assert.deepEqual([bad.status, /MISSING.*OS\.get_ticks_msec.*a\.gd:2[\s\S]*Exists as Time/.test(bad.stdout)], [1, true]);
    assert.equal(cli("names", api, "Tween.kill").status, 0);
    // A name that an attached script can add is mentioned, and does not fail the command.
    const maybe = cli("names", api, "--in", put("b.gd", "func f(n: Node):\n\tn.hit.emit()\n"));
    assert.deepEqual([maybe.status, maybe.stdout.startsWith("POSSIBLY")], [0, true]);
    assert.equal(cli("names", join(folder, "none.json"), "x").status, 2);
    const reports = (label, values) => values.map((value, index) => put(`${label}${index}.json`, { frame_ms: { p50: value }, memory: 100 })).join(",");
    const [before, after] = [reports("b", [16.1, 16.4, 16.2, 16.8, 16.3]), reports("a", [12.1, 12.4, 12.2, 12.6, 12.3])];
    const faster = cli("measure", "--before", before, "--after", after, "--metrics", "frame_ms.p50:lower,memory", "--claim", "better", "--percent", "25");
    assert.deepEqual([faster.status, /BETTER\s+frame_ms\.p50/.test(faster.stdout), /CLAIM supported/.test(faster.stdout)], [0, true, true], faster.stdout + faster.stderr);
    assert.equal(cli("measure", "--before", after, "--after", before, "--metrics", "frame_ms.p50:lower").status, 1);
    const wrong = cli("measure", "--before", before, "--after", after, "--metrics", "nothing:lower");
    assert.deepEqual([wrong.status, /has no number at "nothing"/.test(wrong.stderr)], [2, true]);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("the example in the README gives the output that the README shows", async () => {
  const { readFileSync } = await import("node:fs");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const { stdout, status } = spawnSync(process.execPath, ["src/cli.mjs", "measure", "--before", "examples/runs/before", "--after", "examples/runs/after", "--metrics", "frame_ms.p50:lower,video_mem_mb:lower", "--claim", "better", "--percent", "40"], { encoding: "utf8", cwd: root });
  assert.equal(status, 1);
  for (const file of ["README.md", "docs/integrations.md"]) assert.ok(readFileSync(root + file, "utf8").includes(stdout.trim()), file);
});
