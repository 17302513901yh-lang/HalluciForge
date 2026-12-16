import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {run} from "../src/core.mjs";

const kinds=["observation","sourced_claim","unsupported_claim","speculation","creative_seed","action"];
const input={fragments:kinds.map((kind,i)=>({id:"f"+i,kind,text:" Fictional input ",...(kind==="sourced_claim"?{sourceIds:["citation"]}:{})}))};

test("six caller labels are separated without elevating claims or authorizing actions",()=>{
  const output=run("hf_epistemic_split",input);
  assert.deepEqual(output.fragments.map(f=>f.status),["unverified","caller_cited","unverified","speculative","speculative","proposed"]);
  assert.deepEqual(output.fragments.map(f=>f.text),input.fragments.map(f=>f.text));
  assert.deepEqual(output.fragments[1].sourceIds,["citation"]);
  assert.equal(output.verified,false);
  assert.equal(output.executionAuthorized,false);
  output.fragments[1].sourceIds.push("not-in-input");
  assert.deepEqual(input.fragments[1].sourceIds,["citation"]);
});
test("reject forged states, unbound citations, duplicate IDs and invalid labels",()=>{
  for (const edit of [
    i=>{i.fragments[0].verified=true},
    i=>{delete i.fragments[1].sourceIds},
    i=>{i.fragments[1].sourceIds=["citation","citation"]},
    i=>{i.fragments[0].sourceIds=["citation"]},
    i=>{i.fragments[1].id=i.fragments[0].id},
    i=>{i.fragments[0].kind="verified"},
    i=>{i.fragments=Array.from({length:51},(_,j)=>({...i.fragments[0],id:"f"+j}))},
  ]) {
    const next=structuredClone(input); edit(next);
    assert.throws(()=>run("hf_epistemic_split",next));
  }
});
test("CLI exposes the same deterministic result",()=>{
  const cli=spawnSync(process.execPath,["src/cli.mjs","hf_epistemic_split"],{encoding:"utf8",input:JSON.stringify(input),timeout:5000});
  assert.equal(cli.status,0,cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout),run("hf_epistemic_split",input));
});
