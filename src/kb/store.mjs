// 每个修订保留完整快照。小型知识库可离线回查，宿主负责隔离工作区与分配访问权。
import {digest} from "../ledger.mjs";
import {empty, fail, name, restore, revise, sameLink} from "./model.mjs";
import {isQuery, reader} from "./query.mjs";

const difference = (a,b) => a.filter(edge => !b.some(other => sameLink(edge,other)));
function positions(items) {
  const previous = new Map();
  return new Map(items.map(({id,parent}) => {
    const after = previous.get(parent) ?? null;
    previous.set(parent,id);
    return [id,{parent,after}];
  }));
}

function delta(old, next) {
  const before = new Map(old.items.map(item => [item.id, JSON.stringify(item)]));
  const prev = positions(old.items), after = positions(next.items);
  const placement = [];
  for (const [id,to] of after) {
    const from = prev.get(id);
    if (!from || from.parent !== to.parent || from.after !== to.after)
      placement.push({id,from:from ?? null,to});
  }
  return {
    placement,
    added: next.items.filter(item => !before.has(item.id)).map(item => item.id),
    edited: next.items.filter(item => before.has(item.id) && before.get(item.id) !== JSON.stringify(item)).map(item => item.id),
    removed: [...before.keys()].filter(id => !after.has(id)),
    defined: next.types.filter(t => !old.types.some(prev => prev.id === t.id)),
    removedTypes: old.types.filter(t => !next.types.some(def => def.id === t.id)),
    linked: difference(next.links, old.links), unlinked: difference(old.links, next.links)
  };
}

// 仅保留项目回执的发布标记。历史回退不会恢复旧的分享许可。
function publications(previous, next, q, guard) {
  const publish = q.publish ?? [], withdraw = q.withdraw ?? [];
  if (![publish,withdraw].every(Array.isArray)) fail("invalid-sharing");
  const ids = [...publish,...withdraw].map(name);
  if (new Set(ids).size !== ids.length) fail("invalid-sharing");
  const rows = new Map((previous.publications ?? []).map(row=>[row.id,row]));
  const items = new Map(next.items.map(item=>[item.id,item]));
  const before = new Map(previous.state.items.map(item=>[item.id,item]));
  for (const id of withdraw) if (!rows.get(id)?.visible) fail("not-published");
  for (const [id,row] of rows) {
    if (row.visible && (withdraw.includes(id) || q.restore !== undefined ||
        items.get(id)?.text !== before.get(id)?.text)) rows.set(id,{...row,visible:false});
  }
  for (const id of publish) {
    if (items.get(id)?.kind !== "项目回执") fail("invalid-receipt");
    const old = rows.get(id);
    if (!old?.visible) rows.set(id,{id,version:(old?.version ?? 0)+1,visible:true});
  }
  const result = [...rows.values()];
  const changed = JSON.stringify(result) !== JSON.stringify(previous.publications ?? []);
  if (changed || ids.length) {
    if (typeof guard !== "function") fail("share-denied");
    guard("share");
  }
  return {result, changed};
}

export function knowledge(storage, {canRead, workspace} = {}) {
  if (canRead !== undefined && typeof canRead !== "function") fail("invalid-reader");
  if (workspace !== undefined && (typeof workspace !== "string" || !workspace)) fail("invalid-workspace");
  const binding=workspace===undefined ? {} : {workspace};
  async function load(at) {
    if (at !== undefined && (!Number.isSafeInteger(at) || at < 0)) fail("invalid-revision");
    if (at === 0) return {revision:0, hash:null, state:empty()};
    const record = await storage.load(at);
    if (!record && at === undefined) return load(0);
    if (!record) fail("revision-not-found");
    const {hash, ...body} = record;
    if (body.workspace !== workspace) fail("workspace-mismatch");
    if (body.revision !== body.state.revision || (at !== undefined && at !== body.revision) ||
        await digest(body) !== hash) fail("corrupt-revision");
    return record;
  }
  return async function request(input, execution) {
    const q = structuredClone(input);
    if (!q || typeof q.op !== "string") fail("invalid-request");
    // 限读会话只读当前投影，不能借历史、变更摘要或写入试探隐藏对象。
    if (canRead && (q.at !== undefined || !isQuery(q.op)))
      fail("read-only");
    if (isQuery(q.op)) {
      const {state} = await load(q.at);
      return {...binding,...reader(state, canRead)(q)};
    }
    if (q.op === "info") {
      const {revision, hash, parent, reason, state} = await load(q.at);
      return {...binding,revision, hash, parent, reason, items:state.items.length, types:state.types, links:state.links.length};
    }
    const old = await load();
    if (q.op === "published") {
      if (!execution) fail("denied");
      execution.guard("status");
      const items = new Map(old.state.items.map(item=>[item.id,item]));
      return {items:(old.publications ?? []).filter(row=>row.visible).map(({id,version})=>{
        const item = items.get(id);
        if (item?.kind !== "项目回执") fail("invalid-receipt");
        return {id,version,text:item.text};
      })};
    }
    if (q.op === "lookup") {
      name(q.requestId);
      let expected = old.hash;
      for (let rev=old.revision; rev>0; rev--) {
        const row = rev===old.revision ? old : await load(rev);
        if (row.hash !== expected) fail("history-mismatch");
        if (row.proof?.requestId === q.requestId)
          return {...row.proof,revision:rev,hash:row.hash,reason:row.reason,committed:true};
        expected = row.parent;
      }
      fail("not-found");
    }
    if (q.op === "verify") {
      let expected = q.expect ?? old.hash;
      for (let rev = old.revision; rev > 0; rev--) {
        const record = await load(rev);
        if (record.hash !== expected) fail("history-mismatch");
        expected = record.parent;
      }
      if (expected !== null) fail("history-mismatch");
      return {revision:old.revision, hash:old.hash, verified:true};
    }
    if (q.op !== "commit" && q.op !== "preview") fail("unknown-operation");
    if (q.base !== old.revision) fail("revision-conflict");
    if (typeof q.reason !== "string" || !q.reason.trim()) fail("reason-required");
    if ((q.restore !== undefined) === (q.operations !== undefined)) fail("ambiguous-batch");
    const sharingOnly = Array.isArray(q.operations) && q.operations.length===0 &&
      (q.publish?.length || q.withdraw?.length);
    const next = sharingOnly ? {...old.state,revision:old.revision+1}
      : q.restore === undefined ? revise(old.state, q.operations)
      : restore(old.state, (await load(q.restore)).state);
    const record = {revision:next.revision, parent:old.hash, reason:q.reason, state:next};
    // 同样的初始内容和操作，在不同账户或项目中也不能互用预览和回执。
    if (workspace !== undefined) record.workspace = workspace;
    const {result,changed} = publications(old,next,q,execution?.guard);
    if (sharingOnly && !changed) fail("unchanged");
    if (result.length) record.publications = result;
    const hash = await digest(record);
    if (q.expect !== undefined && q.expect !== hash) fail("preview-mismatch");
    const changes = delta(old.state,next);
    if (result.length) changes.published = result.filter(r=>r.visible).map(({id,version})=>({id,version}));
    if (q.op === "commit") {
      if (execution) {
        if (q.expect !== hash) fail("preview-mismatch");
        const proof = {requestId:name(execution.requestId),preview:hash};
        const saved = {...record,proof};
        const finalHash = await digest(saved);
        execution.guard(changed ? "share" : "write");
        execution.start?.();
        await storage.append({...saved,hash:finalHash});
        return {committed:true,revision:next.revision,hash:finalHash,...proof,...changes};
      }
      await storage.append({...record, hash});
    }
    return {committed:q.op === "commit", revision:next.revision, hash, ...changes};
  };
}
