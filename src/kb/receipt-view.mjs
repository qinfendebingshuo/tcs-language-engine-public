// 宿主绑定已核验的项目和接收者。协作者只读当前发布清单，无需提供回执号。
import {fail, name} from "./model.mjs";

export function bindReceiptView({project, viewer, authorize}) {
  const source = project.scope, recipient = viewer.scope;
  if (source.layer !== "account" || recipient.layer !== "account" ||
      source.worldId !== recipient.worldId || source.accountId === recipient.accountId ||
      typeof authorize !== "function") fail("invalid-scope");
  const target = Object.freeze({
    worldId:name(source.worldId), owner:name(source.accountId), ownerResponsible:name(source.responsibleId),
    projectId:name(source.projectId), viewer:name(recipient.accountId),
    viewerResponsible:name(recipient.responsibleId)
  });
  function check() {
    if (authorize(target,"status") !== true) fail("denied");
  }
  async function current() {
    check();
    const {scope,items} = await project.request({op:"published"},{guard:check});
    check();
    if (scope?.worldId !== target.worldId || scope.accountId !== target.owner ||
        scope.responsibleId !== target.ownerResponsible || scope.projectId !== target.projectId ||
        !Array.isArray(items)) fail("invalid-receipt");
    const entries = items.map(({id,version,text})=>{
      if (!Number.isSafeInteger(version) || version<1 || typeof text!=="string") fail("invalid-receipt");
      const row = {owner:target.owner,projectId:target.projectId,receiptId:name(id),version,state:"回执已写入"};
      if (authorize(target,"text")===true) row.text=text;
      return row;
    });
    check();
    return entries;
  }
  return Object.freeze({target,current});
}

// 同一套订阅用于已核权的 TCS 收件操作和隔离存储试验。每次替换可见集合，不合并旧正文。
export function watchReceipts(read,onChange,interval=1000) {
  if (typeof read!=="function" || typeof onChange!=="function" ||
      !Number.isSafeInteger(interval) || interval<10 || interval>2147483647) fail("invalid-watch");
  let stopped=false,timer,last;
  function close(){stopped=true;clearTimeout(timer)}
  async function refresh(){
    let value;
    try {
      value=await read();
      if (!Array.isArray(value)) fail("unavailable");
    } catch {
      if (stopped) return;
      close();
      return onChange({state:"不可用",items:[]});
    }
    if (stopped) return;
    const key=JSON.stringify(value);
    if (key!==last) {
      last=key;
      await onChange({state:"已核对",items:value});
    }
    if (!stopped) schedule(interval);
  }
  function schedule(ms){timer=setTimeout(()=>refresh().catch(close),ms)}
  schedule(0);
  return close;
}
