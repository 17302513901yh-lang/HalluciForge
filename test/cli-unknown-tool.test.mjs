import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function invoke(name, args) {
  const result = spawnSync(process.execPath, ["src/cli.mjs", name], {
    input: JSON.stringify(args) ?? "",
    encoding: "utf8",
    timeout: 5000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test("CLI accepts a known tool and rejects an unknown tool with valid JSON", () => {
  const control = invoke("hf_capture", {
    id: "control",
    domain: "software",
    observation: "The queue grew",
    claim: "Batching reduces latency",
    proposer: "tester",
  });
  assert.equal(control.status, 0, control.stderr);
  assert.equal(JSON.parse(control.stdout).hypothesis.id, "control");

  const name = "hf_fictional_missing_tool";
  const rejected = invoke(name, {});
  assert.notEqual(rejected.status, 0);
  assert.equal(rejected.stdout.trim(), "");
  assert.match(rejected.stderr, /unknown|unrecognized|not found|unsupported/i);
  assert.ok(rejected.stderr.includes(name), rejected.stderr);
});

test("CLI suggests commands and tools before parsing stdin", () => {
  for (const [name, suggestion] of [["chek", "check"], ["hf_captur", "hf_capture"]]) {
    const result = invoke(name);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, "");
    assert.ok(result.stderr.includes(name), result.stderr);
    assert.ok(result.stderr.includes(suggestion), result.stderr);
  }
});

test("CLI accepts tool aliases", () => {
  const result = invoke("hf_execution_check", { report: "All tests pass.", records: [] });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).claims[0].reason, "no_such_run");
});
