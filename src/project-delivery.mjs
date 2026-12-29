// 交付逻辑不接触宿主凭据。call、持久化 mark 和提交前 guard 由宿主按实际授权绑定。
import {isDeepStrictEqual as equal} from "node:util";
const hex=s=>typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
const requireOk=(ok,why)=>{if(!ok)throw Error(why)};

function confirmed(r,action,binding){
  requireOk(r?.state==="完成" && r.feedback==="已确认" && r.action===action &&
    r.version===binding.version && r.hash===binding.hash && equal(r.view?.scope,binding.scope),
    "回执、目录或工作区未核实");
  return r.view;
}

export async function deliver({binding,page,job,call,mark,guard}){
  const {id,form,kind,text,fields}=page;
  requireOk(form==="page" && kind==="项目回执" && page.action==="create" &&
    id==="tcs-completion-"+fields?.completion && hex(fields.completion) &&
    Object.keys(page).length===6 && typeof text==="string" && text.trim() &&
    typeof guard==="function" && typeof mark==="function" && job &&
    ["pending","uncertain"].includes(job.status),"非完成页或无投递依据");
  async function get(){
    const r=await call("get",{id});
    if(r?.state==="拒绝" && r.feedback==="已确认" && r.reason==="not-found")return null;
    const {item,revision}=confirmed(r,"read",binding);
    requireOk(equal(item,{id,form,kind,text,fields,parent:null,source:""}) &&
      Number.isSafeInteger(revision) && revision>0,"同号内容不一致，停止写入");
    return revision;
  }
  async function lookup(requestId,preview,base){
    const row=confirmed(await call("lookup",{requestId}),"read",binding);
    requireOk(row.committed===true && row.requestId===requestId && row.preview===preview &&
      row.revision===base+1 && hex(row.hash),"原请求未查证");
    return row;
  }
  const info=confirmed(await call("info"),"read",binding);
  const base=info.revision;
  requireOk(Number.isSafeInteger(base)&&base>=0,"修订无效");
  if(job.request){
    const proof=await lookup(job.request,job.preview,job.base);
    requireOk(await get()>=proof.revision,"已写目标未读回");
    return {revision:proof.revision,request:job.request,hash:proof.hash};
  }
  const found=await get();
  if(found!==null)return {revision:found,observed:true};
  // 上次发送时连接中断且无请求号。只能按确定编号对账，不能凭超时再提交。
  requireOk(job.status!=="uncertain","未查到上次提交，保留待核");
  const plan={base,reason:"工程验收 "+fields.matter,operations:[page]};
  const preview=confirmed(await call("preview",plan),"preview",binding);
  requireOk(preview.committed===false && preview.revision===base+1 && hex(preview.hash) &&
    equal(preview.added,[id]) && ["edited","removed","defined","removedTypes","linked","unlinked"]
      .every(k=>equal(preview[k],[])),"预览差异异常");
  await guard();
  await mark({base,preview:preview.hash});
  const response=await call("commit",{...plan,expect:preview.hash});
  if(response?.state==="未知" && response.id)await mark({base,preview:preview.hash,request:response.id});
  const saved=confirmed(response,"commit",binding);
  requireOk(saved.committed===true && saved.preview===preview.hash && saved.revision===base+1 &&
    hex(saved.hash) && saved.requestId && saved.requestId===response.id &&
    equal(saved.added,[id]),"写入结果未核实");
  await mark({base,preview:preview.hash,request:saved.requestId});
  const proof=await lookup(saved.requestId,preview.hash,base);
  requireOk(proof.hash===saved.hash && await get()>=proof.revision,"回读与提交不一致");
  return {revision:proof.revision,request:saved.requestId,hash:saved.hash};
}
