import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { HOOKS, hookSettings, stopHook } from "../src/stop-hook.mjs";
import { readTranscript } from "../src/transcript.mjs";

// The shape of these lines was taken from real files that each client wrote (Codex 0.180.0, Gemini CLI 0.74.1,
// Qwen Code 0.32.0, December 2026), shortened.
const FAILED = "TAP version 13\nnot ok 1 - x\n# tests 1\n# pass 0\n# fail 1";
const lines = (rows) => rows.map((row) => JSON.stringify(row)).join("\n");
const call = { id: "c1", name: "run_shell_command", args: { command: "node --test" } };
const LOGS = {
  codex: lines([{ type: "session_meta", payload: {} }, { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "fix the test" }] } }, { type: "response_item", payload: { type: "function_call", name: "exec_command", arguments: "{\"cmd\":\"node --test\"}", call_id: "c1" } }, { type: "event_msg", payload: { type: "token_count" } }, { type: "response_item", payload: { type: "function_call_output", call_id: "c1", output: `Chunk ID: d5\nProcess exited with code 1\nOutput:\n${FAILED}` } }, { type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "All tests pass." }] } }]),
  "gemini-cli": lines([{ sessionId: "s1", kind: "main" }, { id: "m0", type: "user", content: [{ text: "<session_context>\nabout" }] }, { id: "m1", type: "user", content: [{ text: "fix the test" }] }, { $set: { lastUpdated: "x" } }, { id: "m2", type: "gemini", content: "", toolCalls: [{ ...call, status: "scheduled" }], model: "g" }, { id: "m2", type: "gemini", content: "", toolCalls: [{ ...call, status: "success", result: [{ functionResponse: { id: "c1", response: { output: `Output: ${FAILED}\nExit Code: 1` } } }] }, { id: "c2", name: "write_file", args: { file_path: "a.js" }, status: "cancelled" }], model: "g" }, { id: "m3", type: "gemini", content: "All tests pass.", model: "g" }]),
  "qwen-code": lines([{ type: "user", sessionId: "s1", message: { role: "user", parts: [{ text: "fix the test" }] } }, { type: "assistant", model: "q", message: { role: "model", parts: [{ text: "thinking", thought: true }, { functionCall: call }] } }, { type: "tool_result", message: { role: "user", parts: [{ functionResponse: { id: "c1", name: call.name, response: { error: `Output: ${FAILED}\nExit Code: 1` } } }] } }, { type: "assistant", model: "q", message: { role: "model", parts: [{ text: "All tests pass." }] } }]),
};

test("the logs of Codex, Gemini CLI and Qwen Code are read, by name and by themselves", () => {
  for (const [client, log] of Object.entries(LOGS)) for (const format of [client, "auto"]) {
    const session = readTranscript(log, format);
    assert.deepEqual([session.records.length, session.records[0].kind, session.records[0].command, session.records[0].exitCode], [1, "command", "node --test", 1], `${client} ${format}`);
    assert.deepEqual([session.report, session.prompt], ["All tests pass.", "fix the test"], client);
  }
});

test("each client gets its own word to go on, once, and silence when the message is right", () => {
  const folder = mkdtempSync(join(tmpdir(), "hf-"));
  try {
    for (const [client, log] of Object.entries(LOGS)) {
      const path = join(folder, `${client}.jsonl`);
      writeFileSync(path, log);
      const { said, again } = HOOKS[client];
      const out = stopHook({ transcript_path: path, [said]: "All tests pass." }, "block", client);
      assert.deepEqual([out.decision, /last test run failed/i.test(out.reason)], [again, true], client);
      assert.equal(stopHook({ transcript_path: path, [said]: "One test still fails." }, "block", client), null);
      assert.equal(stopHook({ transcript_path: path, [said]: "All tests pass.", stop_hook_active: true }, "block", client), null);
    }
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("the installed hook file serves Claude Code and Gemini CLI, and reads a log of another client", async () => {
  const { readFileSync } = await import("node:fs");
  const { hooks } = JSON.parse(readFileSync(new URL("../hooks/hooks.json", import.meta.url), "utf8"));
  const command = (event) => hooks[event][0].hooks[0].command;
  assert.match(command("Stop"), /\$\{CLAUDE_PLUGIN_ROOT\}.* hook claude-code$/);
  assert.match(command("AfterAgent"), /\$\{extensionPath\}.* hook gemini-cli$/);
  const folder = mkdtempSync(join(tmpdir(), "hf-"));
  try {
    const path = join(folder, "q.jsonl");
    writeFileSync(path, LOGS["qwen-code"]);
    assert.equal(stopHook({ transcript_path: path, last_assistant_message: "All tests pass." }).decision, "block");
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("setup prints settings and changes nothing", () => {
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../src/cli.mjs", import.meta.url)), ...args], { encoding: "utf8", input: "" });
  for (const client of Object.keys(HOOKS)) {
    const out = cli("hook", "setup", client);
    const [[event, [entry]]] = Object.entries(JSON.parse(out.stdout).hooks);
    assert.deepEqual([out.status, event, entry.hooks[0].command.endsWith(`hook ${client}`)], [0, HOOKS[client].event, true]);
    assert.ok(out.stderr.includes(HOOKS[client].file));
  }
  assert.equal(hookSettings("gemini-cli", "x").hooks.AfterAgent[0].hooks[0].timeout, 20000);
  assert.match(cli("hook", "unknown").stderr, /Supported hooks/);
});
