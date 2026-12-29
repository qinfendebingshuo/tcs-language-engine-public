// 每次在新临时目录执行。只使用合成数据。
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {tmpdir} from "node:os";
import {assessHost} from "./src/project-protocol.mjs";
import {digest} from "./src/ledger.mjs";

const dir=mkdtempSync(join(tmpdir(),"tcs-demo-"));
const protocol=JSON.parse(readFileSync(new URL("./protocol.json",import.meta.url))).project;
const host={protocol:protocol.protocol,version:"synthetic-1",completionEvent:true,durableState:true,
  authorized:true,tools:protocol.tools.map(t=>({name:t.name,handle:"demo."+t.name}))};
function run(request,expected=0){
  const r=spawnSync(process.execPath,[fileURLToPath(new URL("./engine.mjs",import.meta.url))],
    {input:JSON.stringify(request),cwd:dir,encoding:"utf8"});
  assert.equal(r.status,expected,r.stderr);
  return expected ? r.stderr : JSON.parse(r.stdout);
}
try{
  assert.equal(assessHost(host).ready,true);
  assert.equal(assessHost({...host,completionEvent:false}).ready,false);
  assert.equal(run({op:"assess",host}).ready,true);
  assert.equal(assessHost({...host,tools:host.tools.filter(t=>t.name!=="project_commit")}).ready,false);
  const change={operations:[
    {action:"create",form:"page",kind:"日志",id:"demo",text:"本地试运行"},
    {action:"create",form:"block",kind:"记录",id:"note",text:"待核对",parent:"demo"}
  ],reason:"第一版",base:0};
  const commit=q=>run({...q,op:"commit",expect:run({...q,op:"preview"}).hash});
  const receipt=commit(change);
  assert.equal(run({op:"lookup",requestId:receipt.requestId}).hash,receipt.hash);
  const edit={base:1,reason:"核对后更新",operations:[{action:"edit",id:"note",text:"已完成"}]};
  const stale=run({...edit,op:"preview"});
  assert.match(run({...edit,op:"commit",expect:"0".repeat(64)},1),/preview-mismatch/);
  const revision=commit(edit);
  assert.equal(run({op:"get",id:"note"}).item.text,"已完成");
  assert.equal(run({op:"get",id:"note",at:1}).item.text,"待核对");
  assert.match(run({...edit,op:"commit",expect:stale.hash},1),/revision-conflict/);
  const event={system:"local-example",phase:"example-01",matter:"demo/01",sequence:1,
    progress:"离线读写已验收",completedAt:"2026-01-01T00:00:00.000Z",
    inputs:await digest([change,edit]),completion:revision.hash};
  const page=run({op:"format",event});
  commit({base:2,reason:"本地回执",operations:[page]});
  assert.equal(run({op:"get",id:page.id}).item.fields.completion,event.completion);
  assert.equal(run({op:"verify"}).verified,true);
  console.log("PASS · offline · 3 revisions · read / edit / history / conflict / completion / verify");
}finally{rmSync(dir,{recursive:true,force:true})}
