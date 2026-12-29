// 公开协议只使用结构化值，不访问宿主、账户、网络或文件。
export const world="TCS-GLW-0001",domain=world+"-D06",engine=domain+"-TCSENGINE";
export const completionOps=Object.freeze(["info","get","preview","commit","lookup"]);
const label={type:"string",minLength:1,maxLength:180,pattern:"^[^\\u0000-\\u001f\\u007f]+$"};
const sha={type:"string",pattern:"^[0-9a-f]{64}$"};
const properties={system:label,phase:label,matter:label,completedAt:{type:"string",format:"date-time",
  description:"UTC ISO 8601，含三位毫秒和 Z"},completion:sha,inputs:sha,
  sequence:{type:"integer",minimum:1,maximum:Number.MAX_SAFE_INTEGER},
  progress:{type:"string",minLength:1,description:"可交付摘要，UTF-8 小于 16000 字节"}};
export const completionSchema={type:"object",additionalProperties:false,properties,required:Object.keys(properties)};
export const admission={
  registry:"GSC-MAIL-0001",receiver:"M002",role:"拾汐",live:false,
  registration:"首次参与按现行登记簿使用本人邮箱申请，核验和获准绑定后才有发起号。没有编号不得猜号。",
  subject:"[GLP1-M002-01-{sender}]【协作】{matter}/{child}｜申请 TCS 独立项目准入",
  reply:"[GLP1-{sender}-04-M002]【交付】{matter}/{nextChild}｜TCS 独立项目准入",
  request:{protocol:"TCS-project-access/1",facility:"GSC-MAIL-0001",target:engine,
    pattern:"Mddd-YYYYMMDD-nnn",firstChild:"01",scopes:["kb.read","kb.project"],
    required:["message_id","matter","child","sender","subjectId","agentId","mandateId","projectId","clientId","scopes"]},
  conditions:["registered-member","verified-mailbox","delegated-request","eligible-project","active-issuer"],
  redemption:["one-use","expires","bound-subject-agent-project-client-scopes","separate-human-deployment-consent","recheck-registry"]
};

// 宿主适配层先对照已授权连接，提供原方法名及其实际调用句柄。禁止按相似名称匹配。
export function mapTools(rows){
  const resolved=new Map();
  for(const op of completionOps){
    const matches=rows.filter(x=>x.name==="project_"+op);
    if(matches.length!==1 || !matches[0].handle || [...resolved.values()].includes(matches[0].handle))
      throw Error("tool-binding-invalid");
    resolved.set(op,matches[0].handle);
  }
  return resolved;
}

// 每次装配依照当前宿主实际探测，不维护平台版本表。输出只说明可用路径。
export function assessHost({version,tools,completionEvent,durableState,authorized,protocol}={}){
  const missing=[];
  if(typeof version!=="string"||!version.trim())missing.push("host-version");
  if(protocol!=="TCS-project/1")missing.push("protocol");
  if(authorized!==true)missing.push("authorization");
  if(durableState!==true)missing.push("outbox");
  if(completionEvent!==true)missing.push("verified-completion-event");
  try{mapTools(tools)}catch{missing.push("tool-binding")}
  return {ready:!missing.length,missing};
}

export function completionPage(event){
  if(!event || Object.keys(event).length!==completionSchema.required.length ||
    !completionSchema.required.every(k=>Object.hasOwn(event,k)))throw Error("invalid-completion");
  const {system,phase,matter,completedAt,completion,inputs,sequence,progress}=event;
  if(![system,phase,matter].every(x=>typeof x==="string" && x.length<=180 && new RegExp(label.pattern).test(x)) ||
     ![completion,inputs].every(x=>typeof x==="string" && new RegExp(sha.pattern).test(x)) ||
     !Number.isSafeInteger(sequence) || sequence<1 || typeof completedAt!=="string" ||
     !Number.isFinite(Date.parse(completedAt)) || new Date(completedAt).toISOString()!==completedAt ||
     typeof progress!=="string" || !progress.trim() || new TextEncoder().encode(progress).length>=16000)
    throw Error("invalid-completion");
  return {action:"create",form:"page",kind:"项目回执",id:"tcs-completion-"+completion,
    fields:{system,phase,matter,completedAt,completion,inputs,sequence},
    text:[system+" · "+phase+" · 阶段验收通过",progress,"完成时间 "+completedAt,"事项 "+matter,
      "完成编号 "+completion].join("\n")};
}
