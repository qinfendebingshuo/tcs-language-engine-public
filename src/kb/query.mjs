import {discover} from "./discovery.mjs";
import {navigate} from "./navigation.mjs";
import {fail, fields, validateView} from "./model.mjs";

export const isQuery = op => ["find","view","children","get","links","trace","context","navigate","discover"].includes(op);
const normalize = text => text.normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
const brief = item => ({id:item.id, form:item.form, kind:item.kind, text:item.text.slice(0,100)});
const append = (map,key,value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};

function page(list, {limit = 10, offset = 0}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
      !Number.isSafeInteger(offset) || offset < 0) fail("invalid-range");
  return {items: list.slice(offset, offset + limit),
    next: offset + limit < list.length ? offset + limit : null};
}

// 可见性来自宿主。先剪掉不可见分支，再建立可搜索内容与正反向索引。
export function reader(state, canRead = () => true) {
  const byId = new Map(state.items.map(o => [o.id, o]));
  const permitted = new Map();
  function visible(item) {
    const path = [];
    let ok = true;
    while (item) {
      if (permitted.has(item.id)) { ok = permitted.get(item.id); break; }
      path.push(item.id);
      if (canRead(item.id) !== true) { ok = false; break; }
      item = byId.get(item.parent);
    }
    for (const id of path) permitted.set(id, ok);
    return ok;
  }
  const children = new Map(), refs = new Map(), items = new Map();
  for (const item of state.items.filter(visible)) {
    append(children, item.parent, item);
    items.set(item.id, item);
  }
  for (const {type,from,to} of state.links) {
    if (!items.has(from) || !items.has(to)) continue;
    append(refs, from, {direction:"out",type, target:to});
    append(refs, to, {direction:"in",type, target:from});
  }
  const get = id => items.get(id) ?? fail("not-found");
  function path(item) {
    const result = [];
    while (item.parent !== null) {
      item = get(item.parent);
      result.push(brief(item));
    }
    return result.reverse();
  }
  const hit = item => ({...brief(item), source:item.source, path:path(item).map(p => p.id)});
  const edges = (id, q) => (refs.get(id) ?? []).filter(edge =>
    (!q.direction || edge.direction === q.direction) && (!q.type || edge.type === q.type));
  const render = edge => ({direction:edge.direction, type:edge.type, target:hit(get(edge.target))});

  function query(q) {
    if (q.op === "discover") return discover(q,{get,items,refs,children,revision:state.revision});
    if (q.op === "navigate") return navigate(q,{get,refs,children,revision:state.revision});
    if (q.op === "find" || q.op === "view") {
      const saved = q.op === "view" ? get(q.id).view ?? fail("not-a-view") : null;
      const {text = "", where = {}, kind, form, sort, descending} = saved ?? q;
      const {under} = q;
      if (!saved) validateView({text,where,kind,form,sort,descending});
      if (under !== undefined) get(under);
      if (typeof text !== "string") fail("invalid-text");
      const filter = Object.entries(fields(where));
      const needle = normalize(text);
      const matches = [...items.values()].filter(item => {
        if (saved && item.id === q.id) return false;
        if ((kind && kind !== item.kind) || (form && form !== item.form)) return false;
        if (needle && !normalize(item.text).includes(needle)) return false;
        if (!filter.every(([k,v]) => Object.hasOwn(item.fields,k) &&
          JSON.stringify(item.fields[k]) === JSON.stringify(v))) return false;
        return under === undefined || path(item).some(p => p.id === under);
      });
      if (sort) matches.sort((a,b) => {
        const left = Object.hasOwn(a.fields,sort) ? a.fields[sort] : undefined;
        const right = Object.hasOwn(b.fields,sort) ? b.fields[sort] : undefined;
        if (left === undefined || right === undefined) return Number(left === undefined) - Number(right === undefined);
        const compare = typeof left === "number" && typeof right === "number" ? left - right :
          String(left).localeCompare(String(right),"zh-CN",{numeric:true});
        return descending ? -compare : compare;
      });
      const result = page(matches,q);
      return {...result, items: result.items.map(hit)};
    }
    if (q.op === "children") {
      if (q.id !== null) get(q.id);
      const result = page(children.get(q.id) ?? [],q);
      return {...result, items: result.items.map(hit)};
    }
    const item = get(q.id);
    if (q.op === "context") {
      const siblings = children.get(item.parent);
      const pos = siblings.indexOf(item);
      const adjacent = [siblings[pos-1], siblings[pos+1]].filter(Boolean).map(brief);
      // 关联保留挂载位置。命中的是一行原话，引用往往挂在上级记录。
      const ancestors = path(item);
      const attachments = [];
      for (const record of [item, ...ancestors.slice().reverse()]) {
        for (const edge of edges(record.id,q)) attachments.push({on:record.id, edge});
      }
      const result = page(attachments,q);
      return {item, path:ancestors, adjacent,
        links:result.items.map(({on,edge}) => ({on,...render(edge)})), next:result.next};
    }
    if (q.op === "get") {
      const child = page(children.get(item.id) ?? [],q);
      const links = page(edges(item.id,q),q);
      return {item, path:path(item), children:child.items.map(brief), nextChild:child.next,
        links:links.items.map(render), nextLink:links.next};
    }
    if (q.op === "links") {
      const result = page(edges(item.id,q),q);
      return {...result, items:result.items.map(render)};
    }
    if (q.op === "trace") {
      const target = get(q.to);
      const depth = q.depth ?? 4;
      if (!Number.isInteger(depth) || depth < 1 || depth > 8) fail("invalid-depth");
      const seen = new Set([item.id]);
      const queue = [{id:item.id, steps:[]}];
      for (const {id, steps} of queue) {
        if (id === target.id) return {from:hit(item), steps:steps.map(render)};
        if (steps.length >= depth) continue;
        for (const edge of edges(id,q)) {
          if (seen.has(edge.target)) continue;
          seen.add(edge.target);
          queue.push({id:edge.target, steps:[...steps,edge]});
        }
      }
      return {from:hit(item), steps:null};
    }
    fail("unknown-query");
  }
  return q => structuredClone({revision:state.revision, ...query(q)});
}
