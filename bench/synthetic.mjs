import {run} from "../src/core.mjs";
const cases=[{id:"education",expected:"yes",baseline:"yes",candidate:"no"},{id:"engineering",expected:"no",baseline:"yes",candidate:"no"},{id:"logistics",expected:"yes",baseline:"yes",candidate:"yes"},{id:"agriculture",expected:"no",baseline:"no",candidate:"yes"},{id:"materials",expected:"yes",baseline:"yes",candidate:"yes"},{id:"energy",expected:"no",baseline:"no",candidate:"no"}];
console.log(JSON.stringify({fixture:"synthetic demonstration; not a real model comparison",...run("hf_benchmark",{cases})},null,2));
