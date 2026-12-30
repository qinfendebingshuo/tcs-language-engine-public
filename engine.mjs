// 离线、单用户、本机工程数据。固定相对目录，不监听端口，不接入远端身份系统。
import {readFileSync,realpathSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {knowledge} from "./src/kb/store.mjs";
import {isQuery} from "./src/kb/query.mjs";
import {openLocal} from "./tools/sqlite.mjs";
import {completionPage,assessHost} from "./src/project-protocol.mjs";
process.umask(0o077);
let db;
try{
  const q=JSON.parse(readFileSync(0,"utf8"));
  if(q?.op==="world"){
    console.log(readFileSync(new URL("./world.json",import.meta.url),"utf8").trim());
  }else if(q?.op==="assess"){
    const decision=assessHost(q.host);
    console.log(JSON.stringify(decision));
    if(!decision.ready)process.exitCode=2;
  }else if(q?.op==="format"){
    console.log(JSON.stringify(completionPage(q.event)));
  }else{
    const dir=resolve(".tcs-local");
    for(const p of [dir,resolve(dir,"project.sqlite")])
      if(existsSync(p) && realpathSync(p)!==p)throw Error("unsafe-path");
    if(!q || (!isQuery(q.op) && !["info","lookup","verify","preview","commit"].includes(q.op)) ||
        ["publish","withdraw","scope","layer","worldId","responsibleId","accountId","projectId","teamId"].some(k=>Object.hasOwn(q,k)))
      throw Error("unsupported-local-operation");
    if(q.op==="commit" && !/^[a-f0-9]{64}$/.test(q.expect??""))throw Error("preview-required");
    db=openLocal("project",dir);
    const run=knowledge(db,{workspace:"local"});
    const result=await run(q,{requestId:crypto.randomUUID(),guard(action){
      if(action!=="write")throw Error("not-local");
    }});
    console.log(JSON.stringify({local:true,...result}));
  }
}catch(e){
  console.error(JSON.stringify({local:true,error:/^[a-z-]+$/.test(e.message)?e.message:"invalid-or-unavailable"}));
  process.exitCode=1;
}finally{db?.close()}
