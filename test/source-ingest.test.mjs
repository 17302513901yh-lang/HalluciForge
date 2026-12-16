import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";
import { tools } from "../src/tools.mjs";

const hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
const input = {base64:"YWJj",metadata:{locator:"https://fixture.invalid/a",license:"MIT",mediaType:"text/plain",expectedSha256:hash}};
const expected = {schemaVersion:1,id:"sha256:"+hash,contentHash:hash,byteLength:3,locator:"https://fixture.invalid/a",license:"MIT",mediaType:"text/plain",authentication:{state:"caller-declared",verified:false}};

test('source ingest stamps byte identity, never source authenticity',()=>{
  assert.deepEqual(run("hf_source_ingest",input),expected);
  assert.equal(run("hf_source_ingest",{base64:""}).byteLength,0);
  assert.equal(run("hf_source_ingest",{base64:"YWJj",metadata:{locator:"fixture-2"}}).id,expected.id);
  assert.equal(Object.hasOwn(expected,"base64"),false);
});

test('reject invalid transport, hash and authority fields at SDK boundary',()=>{
  const inherited=Object.create({base64:"YWJj"});
  for(const a of [{},{url:"https://fixture.invalid"},{...input,path:"source.txt"},{...input,metadata:{authentication:{verified:true}}},{...input,metadata:null},{...input,metadata:[]},{base64:"YR=="},{base64:"YWJk",metadata:{expectedSha256:hash}},{base64:Buffer.alloc(131073).toString("base64")},inherited]){
    assert.throws(()=>run("hf_source_ingest",a));
  }
});

test('CLI and legacy MCP share the source ingest SDK contract',()=>{
  const cli=spawnSync(process.execPath,["src/cli.mjs","hf_source_ingest"],{input:JSON.stringify(input),encoding:"utf8",timeout:5000});
  assert.equal(cli.status,0,cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout),expected);
  const rpc=[
    {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25"}},
    {jsonrpc:"2.0",id:2,method:"tools/list"},
    {jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"hf_source_ingest",arguments:input}},
    {jsonrpc:"2.0",id:4,method:"tools/call",params:{name:"hf_source_ingest",arguments:{base64:"YWJj",metadata:{verified:true}}}},
  ];
  const mcp=spawnSync(process.execPath,["src/cli.mjs","mcp"],{input:rpc.map(JSON.stringify).join("\n")+"\n",encoding:"utf8",timeout:5000});
  assert.equal(mcp.status,0,mcp.stderr);
  const [,listed,called,rejected]=mcp.stdout.trim().split("\n").map(line=>JSON.parse(line));
  assert.deepEqual(listed.result.tools.find(t=>t.name==="hf_source_ingest"),tools.find(t=>t.name==="hf_source_ingest"));
  assert.deepEqual(called.result.structuredContent,expected);
  assert.equal(rejected.result.isError,true);
});
