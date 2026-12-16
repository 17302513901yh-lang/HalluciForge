import test from "node:test";
import assert from "node:assert/strict";
import {registerExperiment} from "../src/experiment-register.mjs";
const input={hypothesisId:"h1",metric:"time",operator:">=",threshold:1,maxRuns:8,registeredAt:"2026-12-16T13:00:00.000Z"};
test("preregistered criteria use fixed field order, independent of input order",()=>{
 const a=registerExperiment(input);
 const b=registerExperiment(Object.fromEntries(Object.entries(input).reverse()));
 assert.deepEqual(a,b);
 assert.match(a.sha256,/^[a-f0-9]{64}$/);
 assert.notEqual(a.sha256,registerExperiment({...input,maxRuns:9}).sha256);
 assert.notEqual(a.sha256,registerExperiment({...input,threshold:0}).sha256);
 assert.equal(a.executionAuthorized,false);
 assert.equal(a.manifest.hypothesisId,"h1");
});
test("reject execution hints, acquired results, noncanonical times and invalid stop limits",()=>{
 for(const patch of [{maxRuns:0},{maxRuns:101},{maxRuns:0.9},{threshold:NaN},{hypothesisId:"bad:id"},{registeredAt:"2026-12-16T14:00:00+01:00"},{results:[]},{executionAuthorized:true}]){
  assert.throws(()=>registerExperiment({...input,...patch}));
 }
});
