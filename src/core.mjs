// 只验证调用方提供的对象和关系。持久化与可见范围由上层负责。
export function build({objects, types, links}) {
  const index = new Map();
  for (const o of objects) {
    if (!o.id || !o.kind || index.has(o.id)) throw Error("invalid-object");
    index.set(o.id, o);
  }
  const rules = new Map();
  for (const t of types) {
    if (!t.id || !t.from || !t.to || rules.has(t.id)) throw Error("invalid-type");
    rules.set(t.id, t);
  }
  for (const {type, from, to} of links) {
    const rule = rules.get(type);
    if (!rule) throw Error("unknown-type");
    if (index.get(from)?.kind !== rule.from || index.get(to)?.kind !== rule.to)
      throw Error("invalid-endpoint");
  }
  return (id, type) => links.filter(l => l.from === id && l.type === type)
    .map(l => index.get(l.to));
}
