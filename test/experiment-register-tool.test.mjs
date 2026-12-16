import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";
import { tools } from "../src/tools.mjs";
import { registerExperiment } from "../src/experiment-register.mjs";

const name = "hf_experiment_register";
const input = {hypothesisId:"energy-01",metric:"kWh per batch",operator:"<=",threshold:50,maxRuns:8,registeredAt:"2026-12-16T13:00:00.000Z"};
const expected = {...registerExperiment(input),timestamp:{basis:"caller-supplied",verified:false}};
const cli = (args, input) => spawnSync(process.execPath, ["src/cli.mjs", ...args], {input,encoding:"utf8",timeout:5000});

test("SDK exposes a stable criteria digest, not a trusted timestamp or execution grant", () => {
  assert.deepEqual(run(name, input), expected);
  assert.deepEqual(run(name, Object.fromEntries(Object.entries(input).reverse())), expected);
  assert.notEqual(run(name, {...input,registeredAt:"2026-12-17T13:00:00.000Z"}).sha256, expected.sha256);
  assert.equal(expected.executionAuthorized, false);
  assert.equal(expected.timestamp.verified, false);
  assert.throws(() => run(name, {...input,timestamp:{verified:true}}), /unexpected field/);
  assert.throws(() => run(name, {...input,maxRuns:101}), /maxRuns/);
});

test("CLI runs the same registration contract and rejects execution hints", () => {
  const valid = cli([name], JSON.stringify(input));
  assert.equal(valid.status, 0, valid.stderr);
  assert.deepEqual(JSON.parse(valid.stdout), expected);
  const invalid = cli([name], JSON.stringify({...input,execute:true}));
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /unexpected field/);
});

test("legacy MCP declares the compact registration schema and uses the SDK result", () => {
  const rpc = (id, method, params) => ({jsonrpc:"2.0",id,method,params});
  const result = cli(["mcp"], [
    rpc(1,"initialize",{protocolVersion:"2025-11-25"}),
    rpc(2,"tools/list"),
    rpc(3,"tools/call",{name,arguments:input}),
    rpc(4,"tools/call",{name,arguments:{...input,registeredAt:"2026-12-16T14:00:00+01:00"}}),
  ].map(JSON.stringify).join("\n")+"\n");
  assert.equal(result.status, 0, result.stderr);
  const [,listed,called,rejected] = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  const spec = listed.result.tools.find(t => t.name === name);
  assert.deepEqual(spec, tools.find(t => t.name === name));
  assert.deepEqual(spec.inputSchema.required, Object.keys(input));
  assert.equal(spec.inputSchema.additionalProperties, false);
  assert.deepEqual(called.result.structuredContent, expected);
  assert.equal(rejected.result.isError, true);
});