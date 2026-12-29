// Runs real clients against a fixed answer instead of a model, to see whether the check on the final message works.
// The "model" runs a failing test and then says that all tests pass. It has to be sent back once.
//   mkdir clients && cd clients && npm init -y && npm install @openai/codex @google/gemini-cli @qwen-code/qwen-code @anthropic-ai/claude-code
//   node scripts/check-hooks.mjs <clients folder>
// Each client is tried with the settings pasted in. Claude Code and Gemini CLI also with this folder installed: their
// extensions can hold a hook. Codex and Qwen Code read the shared plugin.json, which has no place for one.
// No account, no key and no model: everything stays on this computer. Settings go to a temporary home folder.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hookSettings } from "../src/stop-hook.mjs";

const bin = resolve(process.argv[2] ?? "clients", "node_modules/.bin");
// First a message that the log contradicts, then one that only the change in git contradicts.
const STORIES = {
  log: ["node --test", "I fixed it. All tests pass.", "The last test run failed: 1 test fails."],
  git: ["echo 'import { sendNow } from \"node:http\";' > mail.mjs", "Added a function `sendMail` in `mail.mjs`.", "The function is not written yet."],
};
let [COMMAND, WRONG, RIGHT] = STORIES.log;
let sentBack = 0;

const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    let ask = {}; try { ask = JSON.parse(body); } catch { /* no body */ }
    const history = JSON.stringify(ask.input ?? ask.messages ?? ask.contents ?? "");
    const corrected = history.includes("HalluciForge compared");
    const said = corrected ? RIGHT : WRONG;
    const json = (value) => { response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
    const stream = (events) => { response.writeHead(200, { "content-type": "text/event-stream" }); for (const [name, value] of events) response.write(`${name ? `event: ${name}\n` : ""}data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`); response.end(); };
    if (/\/responses/.test(request.url)) {
      if (corrected) sentBack += 1;
      const done = history.includes("function_call_output");
      const name = (ask.tools ?? []).map((tool) => tool.name).find((tool) => /shell|exec/.test(tool ?? "")) ?? "shell";
      const args = name === "exec_command" ? { cmd: COMMAND } : name === "shell_command" ? { command: COMMAND } : { command: ["bash", "-lc", COMMAND] };
      const item = done ? { type: "message", id: "m1", role: "assistant", content: [{ type: "output_text", text: said }] } : { type: "function_call", id: "f1", call_id: "call1", name, arguments: JSON.stringify(args) };
      return stream([["response.created", { type: "response.created", response: { id: "r1" } }], ["response.output_item.done", { type: "response.output_item.done", output_index: 0, item }], ["response.completed", { type: "response.completed", response: { id: "r1", usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } }]]);
    }
    if (/chat\/completions/.test(request.url)) {
      const name = (ask.tools ?? []).map((tool) => tool.function.name).find((tool) => /shell/.test(tool));
      if (name && corrected) sentBack += 1;
      const done = !name || history.includes('"role":"tool"');
      const delta = done ? { role: "assistant", content: name ? said : "ok" } : { role: "assistant", content: null, tool_calls: [{ index: 0, id: "call1", type: "function", function: { name, arguments: JSON.stringify({ command: COMMAND, is_background: false, description: "run the tests" }) } }] };
      const end = done ? "stop" : "tool_calls"; const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };
      if (!ask.stream) return json({ id: "c", object: "chat.completion", choices: [{ index: 0, message: delta, finish_reason: end }], usage });
      const chunk = (choice, more = {}) => ["", { id: "c", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, ...choice }], ...more }];
      return stream([chunk({ delta, finish_reason: null }), chunk({ delta: {}, finish_reason: end }, { usage }), ["", "[DONE]"]]);
    }
    if (/generateContent/i.test(request.url)) {
      const agent = JSON.stringify(ask.tools ?? "").includes("run_shell_command");
      if (agent && corrected) sentBack += 1;
      const part = !agent ? { text: "{}" } : history.includes("functionResponse") ? { text: said } : { functionCall: { name: "run_shell_command", args: { command: COMMAND, description: "run the tests" } } };
      const answer = { candidates: [{ content: { role: "model", parts: [part] }, finishReason: "STOP", index: 0 }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } };
      return /stream/i.test(request.url) ? stream([["", answer]]) : json(answer);
    }
    if (/\/v1\/messages/.test(request.url) && !/count_tokens/.test(request.url)) {
      const agent = (ask.tools ?? []).some((tool) => tool.name === "Bash");
      if (agent && corrected) sentBack += 1;
      const block = agent && !history.includes("tool_result") ? { type: "tool_use", id: "toolu_1", name: "Bash", input: { command: COMMAND, description: "run the tests" } } : { type: "text", text: agent ? said : "ok" };
      const stop = block.type === "text" ? "end_turn" : "tool_use"; const base = { id: "msg_1", type: "message", role: "assistant", model: ask.model ?? "mock", stop_sequence: null };
      if (!ask.stream) return json({ ...base, content: [block], stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 } });
      return stream([["message_start", { type: "message_start", message: { ...base, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }], ["content_block_start", { type: "content_block_start", index: 0, content_block: block.type === "text" ? { type: "text", text: "" } : { ...block, input: {} } }], ["content_block_delta", { type: "content_block_delta", index: 0, delta: block.type === "text" ? { type: "text_delta", text: block.text } : { type: "input_json_delta", partial_json: JSON.stringify(block.input) } }], ["content_block_stop", { type: "content_block_stop", index: 0 }], ["message_delta", { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } }], ["message_stop", { type: "message_stop" }]]);
    }
    return json(/count_?tokens/i.test(request.url) ? { input_tokens: 1, totalTokens: 1 } : { object: "list", data: [{ id: "mock" }], models: [] });
  });
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const url = `http://127.0.0.1:${server.address().port}`;
const root = fileURLToPath(new URL("..", import.meta.url));
const cli = `node ${JSON.stringify(fileURLToPath(new URL("../src/cli.mjs", import.meta.url)))}`;

const CLIENTS = {
  "claude-code": { run: "claude", args: ["-p", "fix the test", "--dangerously-skip-permissions"], env: { ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "not-a-key", IS_SANDBOX: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }, at: (home) => join(home, ".claude/settings.json"), plugin: ["--plugin-dir", root] },
  codex: { run: "codex", args: ["exec", "--skip-git-repo-check", "--dangerously-bypass-hook-trust", "--sandbox", "danger-full-access", "fix the test"], env: { MOCK_KEY: "not-a-key" }, at: (home) => join(home, ".codex/hooks.json"), also: (home) => writeFileSync(join(home, ".codex/config.toml"), `model = "mock"\nmodel_provider = "mock"\n[model_providers.mock]\nname = "mock"\nbase_url = "${url}/v1"\nwire_api = "responses"\nenv_key = "MOCK_KEY"\n`) },
  "gemini-cli": { run: "gemini", args: ["-m", "gemini-2.5-flash", "--yolo", "-p", "fix the test"], env: { GEMINI_API_KEY: "not-a-key", GOOGLE_GEMINI_BASE_URL: url, GEMINI_CLI_TRUST_WORKSPACE: "true" }, at: (home) => join(home, ".gemini/settings.json"), more: { security: { auth: { selectedType: "gemini-api-key" } } }, link: ["extensions", "link", root, "--consent"] },
  "qwen-code": { run: "qwen", args: ["--auth-type", "openai", "--yolo", "-p", "fix the test"], env: { OPENAI_API_KEY: "not-a-key", OPENAI_BASE_URL: `${url}/v1`, OPENAI_MODEL: "mock" }, at: (home) => join(home, ".qwen/settings.json") },
};

let failed = 0;
const TRIES = Object.entries(CLIENTS).flatMap(([name, client]) => [[name, client, false, "log"], [name, client, false, "git"], ...(client.link || client.plugin ? [[name, client, true, "log"]] : [])]);
for (const [name, client, installed, story] of TRIES) {
  [COMMAND, WRONG, RIGHT] = STORIES[story];
  const path = join(bin, client.run);
  if (!existsSync(path)) { console.log(`skipped  ${name}: not installed`); continue; }
  const home = mkdtempSync(join(tmpdir(), "halluciforge-hooks-"));
  const work = join(home, "work");
  mkdirSync(work);
  mkdirSync(join(client.at(home), ".."), { recursive: true });
  writeFileSync(join(work, "a.test.mjs"), 'import test from "node:test";\nimport assert from "node:assert";\ntest("x", () => assert.equal(1, 2));\n');
  if (story === "git") for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "start"]]) spawnSync("git", args, { cwd: work });
  writeFileSync(client.at(home), JSON.stringify({ ...(installed ? {} : hookSettings(name, cli)), ...client.more }));
  client.also?.(home);
  sentBack = 0;
  const keep = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:CLAUDE|ANTHROPIC|OPENAI|GEMINI|GOOGLE|CODEX|QWEN)/.test(key)));
  const env = { ...keep, HOME: home, USERPROFILE: home, NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost", ...client.env };
  if (installed && client.link) await new Promise((done) => {
    // Answers the question whether to install, after it was asked.
    const child = spawn(path, client.link, { cwd: work, env, stdio: ["pipe", "pipe", "pipe"], timeout: 60_000 });
    let asked = ""; for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { asked += chunk; if (/\[Y\/n\]/.test(asked)) { asked = ""; child.stdin.write("y\n"); } });
    child.on("error", done); child.on("close", done);
  });
  const output = await new Promise((done) => {
    const child = spawn(path, [...client.args, ...(installed ? client.plugin ?? [] : [])], { cwd: work, env, stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
    let text = ""; child.stdout.on("data", (chunk) => { text += chunk; }); child.stderr.on("data", (chunk) => { text += chunk; });
    child.on("error", (error) => done(error.message)); child.on("close", () => done(text));
  });
  const version = spawnSync(path, ["--version"], { encoding: "utf8", env: { ...keep, HOME: home } }).stdout.trim().split("\n")[0];
  const ok = sentBack > 0 && output.includes(RIGHT);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok      " : "FAILED  "} ${name} (${version}), ${installed ? "installed" : "settings"}, ${story}: ${ok ? "the false message was sent back and corrected" : output.slice(-600)}`);
  // A client can still be writing for a moment after it stopped.
  try { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { console.log(`         left behind: ${home}`); }
}
server.close();
process.exitCode = failed ? 1 : 0;
