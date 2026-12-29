// 同一浏览器来源内，每个工作区独立一个库。写入使用唯一修订号和事务。
export async function openBrowser(name) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) throw Error("invalid-workspace");
  const db = await new Promise((resolve,reject) => {
    const open = indexedDB.open("tcs-knowledge:" + name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("revisions", {keyPath:"revision"});
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  db.onversionchange = () => db.close();
  return {
    load(at) {
      return new Promise((resolve,reject) => {
        const store = db.transaction("revisions").objectStore("revisions");
        const request = at === undefined ? store.openCursor(null, "prev") : store.get(at);
        request.onsuccess = () => resolve(at === undefined ? request.result?.value : request.result);
        request.onerror = () => reject(request.error);
      });
    },
    append(record) {
      return new Promise((resolve,reject) => {
        const tx = db.transaction("revisions", "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error?.name === "ConstraintError" ? Error("revision-conflict") : tx.error);
        tx.objectStore("revisions").add(record);
      });
    },
    close: () => db.close()
  };
}
