import test from "node:test";
import assert from "node:assert/strict";
import {scoreFrozenPairs} from "../bench/frozen-pairs.mjs";

const truth=Object.freeze([Object.freeze({id:"a",label:"match"}),Object.freeze({id:"b",label:"other"})]);
const left=[{id:"b",label:"match"},{id:"a",label:"match"}];
test("frozen labels join by ID, regardless of prediction order",()=>{
  assert.equal(scoreFrozenPairs(truth,left,truth).delta,0.5);
  assert.equal(scoreFrozenPairs(truth,truth,left).delta,-0.5);
  assert.equal(scoreFrozenPairs(truth,truth,truth).externalSuperiorityEstablished,false);
  assert.equal(scoreFrozenPairs(truth,truth,truth).ties,2);
});
test("reject missing, duplicate and extra predictions without exposing held-out labels",()=>{
  for (const right of [[truth[0]],[truth[0],truth[0]],[truth[0],{id:"c",label:"wrong"}]]) {
    assert.throws(()=>scoreFrozenPairs(truth,left,right),/case/i);
  }
});
