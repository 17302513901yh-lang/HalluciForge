import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/core.mjs";
import { extractMisses } from "../src/miss-extract.mjs";

const step = (output, command = "node app.js", id = "s1") => ({ id, kind: "command", command, exitCode: 1, output });
const names = (output, command) => extractMisses({ id: "s", records: [step(output, command)] }).map((miss) => `${miss.kind}:${miss.name}`);

test("error messages of many tools name what did not exist", () => {
  const cases = [
    ["Error: No such tool available: read_many", "tool:read_many"],
    ["npm error 404  'react-codeshift@*' is not in this registry.", "package:react-codeshift"],
    ["ERROR: No matching distribution found for fastjson-pro", "package:fastjson-pro"],
    ["AttributeError: module 'pandas' has no attribute 'read_exel'", "api:pandas.read_exel"],
    ["AttributeError: 'DataFrame' object has no attribute 'to_markdown_table'", "api:DataFrame.to_markdown_table"],
    ["ImportError: cannot import name 'retry_all' from 'tenacity' (/x/tenacity.py)", "api:tenacity.retry_all"],
    ["a.ts(3,5): error TS2339: Property 'flatten' does not exist on type 'string[]'.", "api:string[].flatten"],
    ["TypeError: fs.readFileSoon is not a function", "api:fs.readFileSoon"],
    ["./main.go:4:2: undefined: strings.Reverse", "api:strings.Reverse"],
    ["error[E0599]: no method named `push_all` found for struct `Vec<u8>` in the current scope", "api:Vec<u8>::push_all"],
    ["Invalid call. Nonexistent function 'fade_out' in base 'AudioStreamPlayer'.", "api:AudioStreamPlayer.fade_out"],
    ["Parse Error: Function \"set_speed()\" not found in base CharacterBody3D.", "api:CharacterBody3D.set_speed"],
    ["TypeError: connect() got an unexpected keyword argument 'retries'", "parameter:connect(retries)"],
  ];
  for (const [output, expected] of cases) assert.deepEqual(names(output), [expected], output);
  assert.deepEqual(names("error: unknown option '--fix-all'", "npx eslint --fix-all src"), ["parameter:eslint --fix-all"]);
  assert.deepEqual(names("error: unexpected argument '--quick' found", "cd app && cargo build --quick"), ["parameter:cargo build --quick"]);
  assert.deepEqual(names("bash: fastgrep: command not found", "fastgrep x"), ["command:fastgrep"]);
  assert.deepEqual(names('npm error Missing script: "check:all"', "npm run check:all"), ["command:npm run check:all"]);
});

test("messages that do not prove an invention are left alone", () => {
  assert.deepEqual(names("ModuleNotFoundError: No module named 'numpy'"), []);
  assert.deepEqual(names("AttributeError: 'NoneType' object has no attribute 'id'"), []);
  assert.deepEqual(names("Invalid access to property or key 'x' on a base object of type 'Nil'."), []);
  assert.deepEqual(names("TypeError: callback is not a function"), []);
  assert.deepEqual(names("AttributeError: module 'a' has no attribute 'b'", "grep -r attribute logs/"), []);
  assert.deepEqual(names("error: file not found"), []);
});

test("one session counts a repeated mistake once, and remembers where the name came from", () => {
  const error = "AttributeError: module 'maps' has no attribute 'route_all'";
  const [own, ...none] = extractMisses({ id: "s", records: [step(error), step(error, "node app.js", "s2")] });
  assert.equal(none.length, 0);
  assert.equal(own.seenIn, undefined);
  const read = { id: "r1", kind: "command", command: "cat README.md", exitCode: 0, output: "Call maps.route_all() first." };
  assert.equal(extractMisses({ id: "s", records: [read, step(error)] })[0].seenIn, "r1");
  assert.equal(extractMisses({ id: "s", prompt: "Use route_all from maps", records: [step(error)] })[0].seenIn, "prompt");
});

test("hf_mine reads sessions: the same need in three sessions becomes a candidate with existing parts", () => {
  const sessions = ["a", "b", "c"].map((id, index) => ({ id, model: `m${index}`, records: [step(`TypeError: files.${["batchRename", "bulkRename", "batch_rename"][index]} is not a function`)] }));
  const existing = [{ kind: "api", name: "files.rename" }, { kind: "api", name: "files.list" }];
  const [found] = run("hf_mine", { sessions, existing }).opportunities;
  assert.equal(found.decision, "build_candidate");
  assert.deepEqual(found.parts, { use: ["files.rename"], notCovered: ["batch"] });
  assert.equal(found.sharedCauses, undefined);
  assert.equal(run("hf_mine", { sessions: sessions.map((session) => ({ ...session, model: "m" })) }).opportunities[0].sharedCauses[0].cause, "one_model");
});

test("a name that agents had read first points at the text, not at a need", () => {
  const sessions = ["a", "b", "c"].map((id, index) => ({ id, model: `m${index}`, prompt: "The guide says: use exportAll.", records: [step("TypeError: report.exportAll is not a function")] }));
  const [found] = run("hf_mine", { sessions }).opportunities;
  assert.equal(found.decision, "fix_source");
  assert.deepEqual(found.sharedCauses[0], { cause: "named_in_input", misses: 3, where: ["a/prompt", "b/prompt", "c/prompt"] });
});

test("an invented package is guarded, whatever its origin", () => {
  const sessions = [{ id: "a", prompt: "install left-pad-pro", records: [step("npm error 404  'left-pad-pro@latest' is not in this registry.")] }];
  assert.equal(run("hf_mine", { sessions }).opportunities[0].decision, "guard");
  assert.throws(() => run("hf_mine", {}), /pass "misses", "sessions", or both/);
});

test("the command appends each session to a ledger once, and mine reads it", () => {
  const folder = mkdtempSync(join(tmpdir(), "halluciforge-misses-"));
  try {
    const cli = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));
    const log = join(folder, "log.jsonl");
    const ledger = join(folder, "misses.jsonl");
    writeFileSync(log, [
      { type: "user", sessionId: "abc", message: { role: "user", content: "Rename the files" } },
      { type: "assistant", sessionId: "abc", message: { role: "assistant", model: "some-model", content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "node rename.js" } }] } },
      { type: "user", sessionId: "abc", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", is_error: true, content: "TypeError: fs.renameAll is not a function" }] } },
    ].map((row) => JSON.stringify(row)).join("\n"));
    for (let i = 0; i < 2; i += 1) assert.equal(spawnSync(process.execPath, [cli, "misses", log, "--ledger", ledger], { encoding: "utf8" }).status, 0);
    const rows = readFileSync(ledger, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(rows.map(({ name, session, model }) => ({ name, session, model })), [{ name: "fs.renameAll", session: "abc", model: "some-model" }]);
    const mined = spawnSync(process.execPath, [cli, "mine", ledger], { encoding: "utf8" });
    assert.equal(JSON.parse(mined.stdout).opportunities[0].decision, "watch");
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("two methods of one class are not the same thing", () => {
  const sessions = ["a", "b", "c"].map((id, index) => ({ id, model: `m${index}`, records: [step("Invalid call. Nonexistent function 'fade_out' in base 'AudioStreamPlayer'.")] }));
  const existing = [{ kind: "api", name: "AudioStreamPlayer.stop" }, { kind: "api", name: "AudioStreamPlayer.play" }];
  assert.equal(run("hf_mine", { sessions, existing }).opportunities[0].decision, "build_candidate");
  assert.equal(run("hf_mine", { sessions, existing: [{ kind: "api", name: "AudioStreamPlayer.fadeOut" }] }).opportunities[0].decision, "add_alias");
  const two = run("hf_mine", { misses: [{ id: "1", kind: "api", name: "VeryLongControllerName.fade" }, { id: "2", kind: "api", name: "VeryLongControllerName.seek" }] });
  assert.equal(two.opportunities.length, 2);
});

test("the documented example runs from start to end", () => {
  const done = spawnSync(process.execPath, [fileURLToPath(new URL("../examples/invention.mjs", import.meta.url))], { encoding: "utf8" });
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /build_candidate/);
  assert.match(done.stdout, /Worth nothing: ask-agents-again/);
  assert.match(done.stdout, /one_origin/);
});
