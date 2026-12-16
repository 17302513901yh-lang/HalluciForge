import test from "node:test";
import assert from "node:assert/strict";
import {pairedSummary} from "../src/paired-summary.mjs";

test("paired outcomes include wins, losses and both kinds of ties",()=>{
  const rows=[
    {id:"a",baseline:true,candidate:false},
    {id:"b",baseline:false,candidate:true},
    {id:"c",baseline:true,candidate:true},
    {id:"d",baseline:false,candidate:false},
    {id:"e",baseline:true,candidate:false},
  ];
  const expected={cases:5,wins:1,losses:2,ties:2,baselineAccuracy:0.6,candidateAccuracy:0.4,delta:-0.2};
  assert.deepEqual(pairedSummary(rows),expected);
  assert.deepEqual(pairedSummary(rows.toReversed()),expected);
});
test("reject empty, oversized, malformed and duplicate paired inputs",()=>{
  const a={id:"a",baseline:false,candidate:true};
  for (const x of [null,[],[a,a],[{...a,id:"  "}],[{...a,baseline:1}],[null],new Array(1001).fill(a)]) {
    assert.throws(()=>pairedSummary(x));
  }
});
