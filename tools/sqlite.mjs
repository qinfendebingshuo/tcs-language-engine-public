import {DatabaseSync} from "node:sqlite";
import {mkdirSync,existsSync} from "node:fs";
import {join} from "node:path";

// 一个工作区一个本机文件。预览和查询不创建文件。
export function openLocal(name, root = ".lab/knowledge") {
  if (!/^[a-z0-9_-]{1,64}$/.test(name)) throw Error("invalid-workspace");
  const path = join(root, name + ".sqlite");
  let db;
  function connect() {
    if (!db) {
      db = new DatabaseSync(path);
      db.exec("PRAGMA busy_timeout = 5000");
    }
    return db;
  }
  return {
    load(at) {
      if (!db && !existsSync(path)) return undefined;
      const conn = connect();
      if (!conn.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='revisions'").get()) return undefined;
      const row = at === undefined
        ? conn.prepare("SELECT body FROM revisions ORDER BY rev DESC LIMIT 1").get()
        : conn.prepare("SELECT body FROM revisions WHERE rev=?").get(at);
      return row && JSON.parse(row.body);
    },
    append(record) {
      mkdirSync(root, {recursive:true, mode:0o700});
      const conn = connect();
      conn.exec("CREATE TABLE IF NOT EXISTS revisions (rev INTEGER PRIMARY KEY, body TEXT NOT NULL)");
      const {changes} = conn.prepare(`
        INSERT INTO revisions(rev,body) SELECT ?,?
        WHERE COALESCE((SELECT max(rev) FROM revisions),0) = ?`)
        .run(record.revision, JSON.stringify(record), record.revision - 1);
      if (changes !== 1) throw Error("revision-conflict");
    },
    close: () => db?.close()
  };
}
