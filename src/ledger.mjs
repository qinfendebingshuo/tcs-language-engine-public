// 约定使用 JSON 字段的写入顺序和 UTF-8。校验一致性，不提供身份认证。
export async function digest(value) {
  const data = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function entry(history, data) {
  const seq = history.length + 1;
  const prev = history.at(-1)?.hash ?? null;
  return {seq, prev, data, hash: await digest({seq, prev, data})};
}

export async function verify(history, expected) {
  if (!Array.isArray(history)) throw Error("链格式错误");
  let tail = null;
  for (const [i, event] of history.entries()) {
    const {seq, prev, data, hash} = event;
    if (seq !== i + 1 || prev !== tail || !data ||
        hash !== await digest({seq, prev, data})) throw Error("记录链不一致 #" + (i + 1));
    tail = hash;
  }
  if (expected !== undefined && tail !== expected) throw Error("链尾与给定锚点不同，请核对版本");
  return tail;
}
