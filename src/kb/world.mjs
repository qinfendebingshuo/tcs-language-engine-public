// 仅宿主持有开户和恢复入口。核验身份后，交给调用方的是已绑定的账户或项目，不是任意选库的函数。
import {digest} from "../ledger.mjs";
import {empty, fail, name, revise} from "./model.mjs";
import {isQuery, reader} from "./query.mjs";
import {knowledge} from "./store.mjs";

// 只描述已绑定的当前位置。查找、历史回看、挂载协作来源都不移动主体。
function arrival(scope) {
  const {worldId,accountId,projectId}=scope;
  const path=[worldId];
  let place="世界公共区", boundary="官方维护，当前只读";
  let directions=["查公开设施","向入口问路"];
  if (accountId) {
    path.push(accountId);
    place="独立工作房间";
    boundary="仅当前账户，共同责任人不代表共享数据";
    directions=["查看自己的项目清单","查询公共设施"];
  }
  if (projectId) {
    path.push(projectId);
    place="独立项目";
    boundary="仅当前项目，写入和分享另行核权";
    directions=["查看项目版本","查找项目资料"];
  }
  return Object.freeze({place,path:Object.freeze(path),boundary,directions:Object.freeze(directions)});
}

export function collaborationCue(shared,items) {
  if (typeof shared!=="boolean" || !Array.isArray(items) || (!shared && items.length)) fail("invalid-inbox");
  return {place:"世界协作区",boundary:shared?"仅获准分享的项目回执，正文单独核权":"协作未开启",
    visible:items.length,directions:shared?["刷新获准回执","返回独立项目"]:["返回独立项目"]};
}

export function createWorld({worldId, facilities = [], open}) {
  name(worldId);
  if (typeof open !== "function") fail("invalid-storage");
  // 发布时生成一次。reader 返回副本，既不接收写操作，也不放入任何账户的使用记录。
  const read = reader(Array.isArray(facilities) && !facilities.length ? empty() : revise(empty(), facilities));
  const publicScope = Object.freeze({layer:"world", worldId});
  const common = query => {
    if (!isQuery(query?.op) || query.at !== undefined) fail("read-only");
    return {scope:publicScope, ...read(query)};
  };

  // 用有序元组区分世界、目录、账户正文和项目正文，编号内的分隔符没有特殊含义。
  function workspace(...parts) {
    const key = digest(["tcs-kb", worldId, ...parts]);
    return async (input, execution) => {
      const request = structuredClone(input);
      const workspace = await key;
      const db = await open(workspace);
      try {
        return await knowledge(db, {workspace})(request, execution);
      } finally {
        db.close();
      }
    };
  }

  async function account({accountId, kind, responsibleId}, create) {
    name(accountId);
    name(responsibleId);
    if (!["persona", "system"].includes(kind)) fail("invalid-account-kind");
    // 责任人是当前绑定关系。按主体号查唯一目录，换责任人或主体类别不能另开同号。
    const catalog = workspace("catalog", accountId);
    if (create) {
      await catalog({op:"commit", base:0, reason:"登记账户与当前责任人", operations:[
        {action:"create", form:"page", id:accountId, kind, text:accountId, fields:{responsibleId}}
      ]});
    } else {
      const {item} = await catalog({op:"get", id:accountId});
      if (item.kind !== kind || item.fields.responsibleId !== responsibleId) fail("account-mismatch");
    }
    const identity = Object.freeze({layer:"account", worldId, responsibleId, accountId, kind});

    function space(projectId) {
      const scope = projectId === null ? identity : Object.freeze({...identity, projectId});
      const run = workspace("data", accountId, projectId);
      const environment=arrival(scope);
      return Object.freeze({scope, environment, async request(query, execution) {
        // 请求体不能指定或切换归属。回复自带范围，恢复时先核对范围再取对象。
        if (["scope","layer","worldId","responsibleId","accountId","projectId","teamId"].some(
          key => Object.hasOwn(query ?? {}, key))) fail("scope-bound");
        const {workspace: internal, ...result}=await run(query, execution);
        if (query.op==="info" && query.at===undefined)
          return {scope,...result,environment:{...environment,revision:result.revision}};
        return {scope, ...result};
      }});
    }

    return Object.freeze({
      ...space(null), common,
      async projects({limit, offset} = {}) {
        return {scope:identity, ...await catalog({op:"children", id:accountId, limit, offset})};
      },
      async createProject(projectId) {
        name(projectId);
        const {revision} = await catalog({op:"info"});
        await catalog({op:"commit", base:revision, reason:"登记本账户的项目子号", operations:[
          {action:"create", form:"page", id:projectId, kind:"project", parent:accountId, text:projectId}
        ]});
        return space(projectId);
      },
      async project(projectId) {
        const {item} = await catalog({op:"get", id:name(projectId)});
        if (item.parent !== accountId || item.kind !== "project") fail("not-found");
        return space(projectId);
      }
    });
  }

  return Object.freeze({
    environment:arrival(publicScope), common, register:binding => account(binding, true), resume:binding => account(binding, false),
    team:Object.freeze({status:"reserved"})
  });
}
