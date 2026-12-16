import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {run} from "../src/core.mjs";

const fixture = (prefix, domain, fabricatedClaim, mechanism) => ({
  original:{id:prefix+"-claim",text:fabricatedClaim},
  correction:{text:"The named feature is not in this fictional fixture.",basis:"Fixture contract supplied by the caller."},
  innovation:{
    id:prefix+"-idea",domain,proposer:"fixture",
    mechanism,prediction:"The mechanism reduces time under a controlled trial.",
    assumptions:["Inputs stay fixed across the comparison."],
    supportCriterion:{id:"timing",procedure:"Compare median time for five paired trials.",metric:"seconds saved",unit:"s",operator:">=",threshold:1}
  }
});
const cases = [
  fixture("software","software","The fictional render engine has magicPrefetch().","Prepare the next scene before it is selected."),
  fixture("logistics","logistics","The fictional sorter already groups items by route.","Group items by route before packing."),
  fixture("education","education","The fictional workbook automatically schedules recall.","Schedule short recall exercises one day apart.")
];
test("three domains preserve an idea without asserting its premise or correction",()=>{
  for (const input of cases) {
    const out = run("hf_harvest",input);
    assert.deepEqual(run("hf_harvest",input),out);
    assert.equal(out.original.text,input.original.text);
    assert.equal(out.original.status,"unverified");
    assert.equal(out.correction.status,"caller_reported");
    assert.equal(out.correction.verified,false);
    assert.equal(out.candidate.derivedFrom,input.original.id);
    assert.equal(out.candidate.status,"speculative");
    assert.deepEqual(out.candidate.dossier.evidence,[]);
    const a=run("hf_assess",{dossier:out.candidate.dossier});
    assert.equal(a.results[0].status,"untested");
    assert.equal(a.verified,false);
  }
});
test("unknown stays unknown; correction-only does not force an idea",()=>{
  assert.equal(run("hf_harvest",{original:cases[0].original}).correction,null);
  assert.equal(run("hf_harvest",{original:cases[0].original,correction:cases[0].correction}).candidate,null);
});
test("reject injected statuses and evidence, reused IDs and malformed supportCriterions",()=>{
  for (const edit of [
    i=>{i.original.status="verified"},
    i=>{i.correction.verified=true},
    i=>{i.innovation.evidence=[]},
    i=>{i.innovation.id=i.original.id},
    i=>{i.innovation.supportCriterion.threshold=NaN},
    i=>{i.innovation.supportCriterion.operator="!"},
    i=>{i.innovation=null},
  ]) {
    const i=structuredClone(cases[0]); edit(i);
    assert.throws(()=>run("hf_harvest",i));
  }
});
test("CLI and legacy MCP give identical harvest results without reporting evidence",()=>{
  const expected=run("hf_harvest",cases[0]);
  const cli=spawnSync(process.execPath,["src/cli.mjs","hf_harvest"],{encoding:"utf8",input:JSON.stringify(cases[0]),timeout:5000});
  assert.equal(cli.status,0,cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout),expected);
  const input=[
    {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25"}},
    {jsonrpc:"2.0",id:2,method:"tools/list"},
    {jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"hf_harvest",arguments:cases[0]}}
  ].map(JSON.stringify).join("\n")+"\n";
  const mcp=spawnSync(process.execPath,["src/cli.mjs","mcp"],{encoding:"utf8",input,timeout:5000});
  assert.equal(mcp.status,0,mcp.stderr);
  const [,listed,called]=mcp.stdout.trim().split("\n").map(JSON.parse);
  assert.ok(listed.result.tools.some(t=>t.name==="hf_harvest"&&t.annotations.openWorldHint===false));
  assert.deepEqual(called.result.structuredContent,expected);
});
test("support criterion polarity is explicit and failing measurements are counterevidence",()=>{
  const d=run("hf_harvest",cases[0]).candidate.dossier;
  const report={id:"measure",testId:"timing",observer:"peer",source:"synthetic fixture",method:"paired timing",unit:"s"};
  const good=run("hf_record",{dossier:d,evidence:{...report,value:2}});
  const bad=run("hf_record",{dossier:d,evidence:{...report,value:0}});
  assert.equal(run("hf_assess",{dossier:good}).results[0].status,"support_reported");
  assert.equal(run("hf_assess",{dossier:bad}).results[0].status,"counterevidence_reported");
});
