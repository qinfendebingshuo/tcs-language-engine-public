// 只接收 reader 已裁剪的索引。第一次只列结构，第二次从同一起点复查并取所选路径。
import {fail, name} from "./model.mjs";

const allowed = new Set(["op","id","depth","direction","type","limit","children","select","revision","at","expect"]);

export function navigate(q, {get, refs, children, revision}) {
  const {id, direction="out", type, depth=2, limit=24, children:descend=false, select} = q;
  if (Object.keys(q).some(k => !allowed.has(k))) fail("invalid-navigation");
  if (!["out","in","both"].includes(direction) || typeof descend !== "boolean") fail("invalid-navigation");
  if (!Number.isInteger(depth) || depth < 1 || depth > 8) fail("invalid-depth");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail("invalid-range");
  if (type !== undefined) name(type);
  if (select !== undefined) {
    name(select);
    if (q.revision === undefined) fail("revision-required");
  }
  if (q.revision !== undefined && q.revision !== revision) fail("stale-result-search-again");
  const start = get(name(id));
  const describe = ({id,kind,form}, distance) => ({id,kind,form,distance});
  const nodes = [describe(start,0)], edges = [];
  const parents = new Map([[id,null]]);
  // 限制关系数而非仅限制节点数，避免稠密图绕过上限。保留非树边，节点只展开一次。
  function* neighbors(from) {
    for (const edge of refs.get(from) ?? []) {
      if (direction !== "both" && edge.direction !== direction) continue;
      if (type !== undefined && edge.type !== type) continue;
      yield {from, to:edge.target, direction:edge.direction, type:edge.type};
    }
    if (descend) for (const child of children.get(from) ?? [])
      yield {from, to:child.id, direction:"child"};
  }
  let truncated = false;
  walk: for (const node of nodes) {
    if (node.distance >= depth) continue;
    for (const edge of neighbors(node.id)) {
      if (edges.length === limit) { truncated = true; break walk; }
      edges.push(edge);
      if (parents.has(edge.to)) continue;
      parents.set(edge.to,edge);
      nodes.push(describe(get(edge.to),node.distance+1));
    }
  }
  if (select === undefined) return {start:id,depth,nodes,edges,truncated};
  // 不直接按 select 取库。不可见、未连通或超预算的目标均不返回正文。
  if (!parents.has(select)) fail("not-reached");
  const path = [], quotes = [];
  for (let key=select; ; ) {
    const item = get(key), via = parents.get(key);
    const {text,source,fields} = item;
    const quote = {id:key,kind:item.kind,text,source:source ?? null};
    if (fields?.page && fields.asOf) {
      quote.origin = {page:fields.page,asOf:fields.asOf,excerpt:fields.excerpt === true};
      if (fields.line !== undefined) quote.origin.line = fields.line;
      if (fields.field !== undefined) quote.origin.field = fields.field;
      if (typeof fields.raw === "string") quote.origin.raw = fields.raw;
    }
    quotes.unshift(quote);
    if (!via) break;
    path.unshift(via);
    key = via.from;
  }
  return {start:id,selected:select,path,quotes,truncated};
}

// 仅绑定调用方已获准的查询端。保留第一次看见的路径，不缓存原文或登录凭据。
export async function openNavigation(read, options) {
  const q = structuredClone(options);
  if (q.select !== undefined || q.op !== undefined) fail("invalid-navigation");
  const map = await read({...q,op:"navigate"});
  const {scope,revision,snapshot,workspace} = map;
  if (!Number.isSafeInteger(revision) || revision < 0 || map.start !== q.id) fail("unconfirmed-map");
  const parents = new Map();
  for (const edge of map.edges) {
    if (edge.to !== q.id && !parents.has(edge.to)) parents.set(edge.to,edge);
  }
  return {
    map:structuredClone(map),
    async open(select) {
      if (select !== q.id && !parents.has(select)) fail("not-reached");
      const expected = [];
      for (let id=select; id!==q.id;) {
        const edge = parents.get(id);
        if (!edge || expected.length >= map.depth) fail("unconfirmed-map");
        expected.unshift(edge);
        id = edge.from;
      }
      const r = await read({...q,op:"navigate",select,revision,...(snapshot ? {expect:snapshot} : {})});
      if (revision !== r.revision || snapshot !== r.snapshot || workspace !== r.workspace ||
          JSON.stringify(scope) !== JSON.stringify(r.scope)) fail("navigation-changed");
      const ids = [q.id,...expected.map(e=>e.to)];
      if (r.start !== q.id || r.selected !== select || JSON.stringify(expected) !== JSON.stringify(r.path) ||
          !Array.isArray(r.quotes) || r.quotes.length !== ids.length ||
          r.quotes.some((x,i)=>x.id !== ids[i] || typeof x.text !== "string")) fail("unconfirmed-path");
      return r;
    }
  };
}
