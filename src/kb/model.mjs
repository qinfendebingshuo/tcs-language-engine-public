// 知识实体的身份、层级和语义类型彼此独立。数组顺序决定同级顺序。
import {build} from "../core.mjs";

export const empty = () => ({revision: 0, items: [], types: [], links: [], retired: []});
export const sameLink = (a, b) => a.type === b.type && a.from === b.from && a.to === b.to;
export const fail = message => { throw Error(message); };

export function name(value) {
  if (typeof value !== "string" || !value.trim() || value !== value.trim() ||
      value.length > 180 || /[\u0000-\u001f]/u.test(value)) fail("invalid-name");
  return value;
}

export function fields(value) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) fail("invalid-fields");
  for (const [key, v] of Object.entries(value)) {
    name(key);
    if (typeof v !== "string" && typeof v !== "boolean" && !Number.isFinite(v) &&
        !(Array.isArray(v) && v.every(s => typeof s === "string"))) fail("invalid-field-value");
  }
  return value;
}

// 视图只描述筛选与排序。没有执行表达式或访问其他工作区的入口。
export function validateView(view) {
  if (!view || Object.getPrototypeOf(view) !== Object.prototype ||
      Object.keys(view).some(k => !["text","form","kind","where","sort","descending"].includes(k)))
    fail("invalid-view");
  if (view.text !== undefined && typeof view.text !== "string") fail("invalid-text");
  if (view.form !== undefined && !["block","page"].includes(view.form)) fail("invalid-form");
  if (view.kind !== undefined) name(view.kind);
  if (view.where !== undefined) fields(view.where);
  if (view.sort !== undefined) name(view.sort);
  if (view.descending !== undefined && (typeof view.descending !== "boolean" || !view.sort))
    fail("invalid-sort");
}

export function validate(state) {
  const byId = new Map(state.items.map(item => [item.id, item]));
  const retired = new Set(state.retired);
  const done = new Set();
  for (const item of state.items) {
    name(item.id);
    name(item.kind);
    if (retired.has(item.id)) fail("retired-id");
    if (!["page","block"].includes(item.form) || typeof item.text !== "string" ||
        !item.text.trim() || typeof item.source !== "string") fail("invalid-item");
    fields(item.fields);
    if (item.view !== undefined) validateView(item.view);
    const path = new Set();
    for (let cursor = item; !done.has(cursor.id);) {
      if (path.has(cursor.id)) fail("parent-cycle");
      path.add(cursor.id);
      if (cursor.parent === null) {
        if (cursor.form !== "page") fail("root-must-be-page");
        break;
      }
      cursor = byId.get(cursor.parent) ?? fail("missing-parent");
    }
    for (const id of path) done.add(id);
  }
  // 沿用合成样例和工程路径共用的类型与端点检查。
  build({objects:state.items, types:state.types, links:state.links});
  return state;
}

const allowed = {
  create: ["id","kind","form","text","parent","before","fields","source","view"],
  edit: ["id","text","fields","source","view"],
  move: ["id","parent","before"],
  remove: ["id"],
  define: ["id","from","to"],
  link: ["type","from","to"],
  unlink: ["type","from","to"]
};

export function revise(state, operations) {
  if (!Array.isArray(operations) || !operations.length) fail("empty-batch");
  const next = structuredClone(state);
  const {items, types, links, retired} = next;
  const index = new Map(items.map(item => [item.id, item]));
  function place(item, before) {
    if (before == null) return items.push(item);
    const sibling = index.get(before);
    if (!sibling || sibling === item || sibling.parent !== item.parent) fail("invalid-sibling");
    items.splice(items.indexOf(sibling), 0, item);
  }

  for (const op of structuredClone(operations)) {
    if (!op || typeof op.action !== "string" || !Object.hasOwn(allowed, op.action)) fail("unknown-action");
    if (Object.keys(op).some(k => k !== "action" && !allowed[op.action].includes(k)))
      fail("unknown-argument");
    const {action, id, from, to} = op;
    if (action === "define") {
      types.push({id:name(id), from:name(from), to:name(to)});
    } else if (action === "link" || action === "unlink") {
      const edge = {type:name(op.type), from:name(from), to:name(to)};
      const i = links.findIndex(l => sameLink(l, edge));
      if (action === "link") {
        if (i !== -1) fail("duplicate-link");
        links.push(edge);
      } else {
        if (i < 0) fail("missing-link");
        links.splice(i, 1);
      }
    } else if (action === "create") {
      if (index.has(id)) fail("duplicate-id");
      const {form, kind, text, parent = null, fields = {}, source = ""} = op;
      const item = {id, form, kind, text, parent, fields, source};
      if (op.view !== undefined) item.view = op.view;
      place(item, op.before);
      index.set(id, item);
    } else {
      const item = index.get(id) ?? fail("not-found");
      if (action === "edit") {
        if (Object.keys(op).length === 2) fail("empty-edit");
        if (op.view === null) delete item.view;
        else if (op.view !== undefined) item.view = op.view;
        for (const key of ["text","source","fields"]) if (Object.hasOwn(op,key)) item[key] = op[key];
      } else if (action === "move") {
        if (!Object.hasOwn(op, "parent")) fail("missing-destination");
        items.splice(items.indexOf(item), 1);
        item.parent = op.parent;
        place(item, op.before);
      } else {
        items.splice(items.indexOf(item), 1);
        index.delete(id);
        retired.push(name(id));
      }
    }
  }
  // 整批校验。移除仍被引用或仍有子项的对象会令这次提交整体失败。
  next.revision++;
  return validate(next);
}

export function restore(state, prior) {
  const result = structuredClone(prior);
  const retained = new Set(result.items.map(item => item.id));
  const used = new Set([...state.retired, ...state.items.map(item => item.id)]);
  result.retired = [...used].filter(id => !retained.has(id));
  result.revision = state.revision + 1;
  return validate(result);
}
