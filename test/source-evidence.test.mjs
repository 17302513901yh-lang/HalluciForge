import test from "node:test";
import assert from "node:assert/strict";
import {fingerprintBytes,sourceEvidence} from "../src/source-evidence.mjs";
const abc="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
test("bytes have stable identity and a caller locator does not prove authenticity",()=>{
  const a=sourceEvidence("YWJj",{locator:"fixture-a"});
  const b=sourceEvidence("YWJj",{locator:"fixture-b",expectedSha256:abc});
  assert.equal(a.id,"sha256:"+abc);
  assert.equal(b.id,a.id);
  assert.equal(a.byteLength,3);
  assert.deepEqual(b.authentication,{state:"caller-declared",verified:false});
  assert.equal(JSON.stringify(a).includes("YWJj"),false);
  assert.notEqual(fingerprintBytes("YWJk").id,a.id);
  assert.throws(()=>fingerprintBytes("YWJk",abc),/mismatch/);
  assert.equal(fingerprintBytes("").byteLength,0);
});
test("reject noncanonical encodings and excess bytes",()=>{
  for (const x of ["YQ", "YR==", "YQ==\n", "----", "YQ==="]) assert.throws(()=>fingerprintBytes(x));
  assert.equal(fingerprintBytes(Buffer.alloc(131072).toString("base64")).byteLength,131072);
  assert.throws(()=>fingerprintBytes(Buffer.alloc(131073).toString("base64")),/maximum/);
});
test("source metadata cannot override authentication or output",()=>{
  for (const metadata of [{authentication:{verified:true}},{locator:"  "},{license:"x".repeat(513)},{license:null},{expectedSha256:"x"},[]]) {
    assert.throws(()=>sourceEvidence("YWJj",metadata));
  }
  assert.equal(Object.hasOwn(sourceEvidence("YWJj",{expectedSha256:abc}),"expectedSha256"),false);
});
