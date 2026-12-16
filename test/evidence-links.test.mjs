import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { run } from "../src/core.mjs";
const claims=[{id:"c",claim:"One fictional shelf is warmer."},{id:"empty",claim:"No reports yet."}];
const sources=[{id:"s",locator:"fixture-a",originCluster:"a",reviewer:"alice"},{id:"t",locator:"fixture-b",originCluster:"a",reviewer:"bob"}];
const report={claimId:"c",sourceId:"s",relation:"supports",excerpt:"  Shelves measured at 20 and 19. "};
const core={claims,sources,reports:[report,{...report},{...report,relation:"contradicts"},{...report,sourceId:"t",relation:"unknown"}]};
const provided={...core,includeLinks:true};
test("linked view keeps explicit reports and coalesces exact duplicates without elevating truth",()=>{
  const result=run("hf_provenance",provided);
  assert.equal(result.authenticated,false);
  assert.equal(result.links.length,3);
  assert.ok(result.claims.find(c=>c.claimId==="empty").unlinked);
  assert.deepEqual(result.links.map(l=>l.relation).sort(),["contradicts","supports","unknown"]);
  assert.ok(result.links.every(l=>l.claimId==="c"&&l.excerpt===report.excerpt&&l.status==="caller_reported"&&!l.verified));
  assert.equal(new Set(result.links.map(l=>l.linkId)).size,3);
  assert.match(result.links[0].linkId,/^link-v1-[a-f0-9]{64}$/);
  const reordered={...provided,claims:claims.toReversed(),sources:sources.toReversed(),reports:core.reports.toReversed()};
  assert.deepEqual(run("hf_provenance",reordered).links,result.links);
  assert.notEqual(run("hf_provenance",{...provided,reports:[{...report,excerpt:report.excerpt.trim()}]}).links[0].linkId,result.links.find(l=>l.relation==="supports").linkId);
});
test("classic call stays unchanged; bad or forged links are rejected",()=>{
  const classic=run("hf_provenance",core);
  assert.equal(Object.hasOwn(classic,"links"),false);
  assert.deepEqual(classic,run("hf_provenance",{...core,includeLinks:false}));
  assert.deepEqual(run("hf_provenance",{...provided,reports:[]}).links,[]);
  for(const input of [{...core,includeLinks:"true"},...["claimId","sourceId"].map(k=>({...provided,reports:[{...report,[k]:"unknown-id"}]})),{...provided,reports:[{...report,verified:true}]}]){
    assert.throws(()=>run("hf_provenance",input));
  }
});
test("CLI and MCP return the same opt-in evidence record",()=>{
  const wanted=run("hf_provenance",provided);
  const cli=spawnSync(process.execPath,["src/cli.mjs","hf_provenance"],{input:JSON.stringify(provided),encoding:"utf8",timeout:5000});
  assert.equal(cli.status,0,cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout),wanted);
  const rpc=[
    {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25"}},
    {jsonrpc:"2.0",id:2,method:"tools/list"},
    {jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"hf_provenance",arguments:provided}}
  ];
  const mcp=spawnSync(process.execPath,["src/cli.mjs","mcp"],{input:rpc.map(JSON.stringify).join("\n")+"\n",encoding:"utf8",timeout:5000});
  assert.equal(mcp.status,0,mcp.stderr);
  const [,listed,called]=mcp.stdout.trim().split("\n").map(line=>JSON.parse(line));
  const spec=listed.result.tools.find(t=>t.name==="hf_provenance").inputSchema;
  assert.equal(spec.properties.includeLinks.type,"boolean");
  assert.ok(!spec.required.includes("includeLinks"));
  assert.deepEqual(called.result.structuredContent,wanted);
});
