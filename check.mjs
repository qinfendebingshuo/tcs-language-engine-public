// Offline comparison only. Never reads credentials or invokes a tool.
import {readFileSync} from "node:fs";
import {isDeepStrictEqual} from "node:util";
const spec=JSON.parse(readFileSync(new URL("protocol.json",import.meta.url)));
const {architecture,profiles}=spec.integration;
const groups=new Map([["kb",spec.tools],["project",spec.project.tools],
  ...Object.entries(profiles).map(([k,v])=>[k,v.tools])]);
const profile=process.argv[2],tools=groups.get(profile);
if(!tools)throw Error("选择 kb、world、project 或 live");
const removeDocs=x=>JSON.parse(JSON.stringify(x,(k,v)=>k==="description"?undefined:
  Array.isArray(v)&&["required","enum"].includes(k)?[...v].sort():v));
if(process.argv[3]==="--example"){
  console.log(JSON.stringify({architecture,protocol:spec.project.protocol,profile,
    tools:tools.map(({name,inputSchema})=>({name,inputSchema,handle:"example/"+name}))},null,2));
}else{
  const data=JSON.parse(readFileSync(0,"utf8"));
  const errors=[],handles=new Set();
  if(!isDeepStrictEqual(architecture,data.architecture))errors.push("architecture");
  if(data.protocol!==spec.project.protocol||data.profile!==profile)errors.push("protocol/profile");
  for(const {name,inputSchema} of tools){
    const hits=Array.isArray(data.tools)?data.tools.filter(t=>t?.name===name):[];
    if(hits.length!==1){errors.push(name+":binding");continue}
    const {handle,inputSchema:actual}=hits[0];
    if(typeof handle!=="string"||!handle.trim()||handles.has(handle))errors.push(name+":handle");
    handles.add(handle);
    if(!actual||!isDeepStrictEqual(removeDocs(actual),removeDocs(inputSchema)))errors.push(name+":schema");
  }
  console.log(JSON.stringify({profile,compatible:!errors.length,offline:true,grantsAccess:false,errors}));
  if(errors.length)process.exitCode=1;
}
