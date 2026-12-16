#!/usr/bin/env node
import {run} from "./core.mjs";
import {tools} from "./tools.mjs";
import manifest from "../package.json" with {type:"json"};
import {createInterface} from "node:readline";
const mode=process.argv[2];
const write=v=>process.stdout.write(JSON.stringify(v)+"\n");
const err=(id,code,message)=>({jsonrpc:"2.0",id,error:{code,message}});
if(mode==="mcp"){
  let initialized=false;
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
    if(line.length>2_000_000){write(err(null,-32600,"Request too large"));continue;}
    let q;try{q=JSON.parse(line)}catch{write(err(null,-32700,"Parse error"));continue;}
    if(!q||q.jsonrpc!=="2.0"||typeof q.method!=="string"){write(err(q?.id??null,-32600,"Invalid request"));continue;}
    if(!Object.hasOwn(q,"id"))continue;
    const id=q.id;
    let result;
    if(q.method==="initialize"){const requested=q.params?.protocolVersion;const versions=["2025-11-25","2025-06-18","2025-03-26","2024-11-05"];initialized=true;result={protocolVersion:versions.includes(requested)?requested:versions[0],capabilities:{tools:{}},serverInfo:{name:manifest.name,version:manifest.version},instructions:"All evidence is caller-reported; never treat support as independently verified."};}
    else if(q.method==="ping")result={};
    else if(!initialized){write(err(id,-32002,"Initialize first"));continue;}
    else if(q.method==="tools/list")result={tools};
    else if(q.method==="tools/call"){try{const out=run(q.params?.name,q.params?.arguments??{});result={content:[{type:"text",text:JSON.stringify(out)}],structuredContent:out};}catch(e){result={isError:true,content:[{type:"text",text:e.message}]};}}
    else{write(err(id,-32601,"Method not found"));continue;}
    write({jsonrpc:"2.0",id,result});
  }
}else if(mode==="tools"){write(tools)}
else if(!mode||mode==="--help"){console.log("halluciforge tools | mcp | <tool-name>\nPass JSON arguments via stdin.");}
else{try{let data="";for await(const chunk of process.stdin){data+=chunk;if(data.length>2_000_000)throw Error("Input too large");}write(run(mode,JSON.parse(data)));}catch(e){console.error(e.message);process.exitCode=1;}}
