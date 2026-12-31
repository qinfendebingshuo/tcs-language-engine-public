// 公开协议只使用结构化值，不访问宿主、账户、网络或文件。
export const world="TCS-GLW-0001",domain=world+"-FIFTH",engine=domain+"-TCSENGINE";
export const completionOps=Object.freeze(["info","get","preview","commit","lookup"]);
const label={type:"string",minLength:1,maxLength:180,pattern:"^[^\\u0000-\\u001f\\u007f]+$"};
const sha={type:"string",pattern:"^[0-9a-f]{64}$"};
const properties={system:label,phase:label,matter:label,completedAt:{type:"string",format:"date-time",
  description:"UTC ISO 8601，含三位毫秒和 Z"},completion:sha,inputs:sha,
  sequence:{type:"integer",minimum:1,maximum:Number.MAX_SAFE_INTEGER},
  progress:{type:"string",minLength:1,description:"可交付摘要，UTF-8 小于 16000 字节"}};
export const completionSchema={type:"object",additionalProperties:false,properties,required:Object.keys(properties)};
export const admission={
  protocol:"TCS-project-access/3",live:false,registry:"GSC-MAIL-0001",target:engine,
  onboarding:{version:"TCS-invite/1",mode:"invitation-only",selfRegistration:false,live:false,
    order:["official-invitation","human-registration-receipt","verified-mail-binding","authenticated-original",
      "agent-registration-under-human","deployment-consent","private-workspace"],
    visitor:["public-docs","offline-demo"],onRevocation:"suspend-retain-data",
    workspace:["knowledge","code"],repository:"https://github.com/qinfendebingshuo/tcs-language-engine-public"},
  request:{channel:"gmail",receiver:"M000",purpose:"01",format:"GLP1",maxAgeSeconds:86400,
    required:["protocol","target","mailNumber","requestId","agentId","clientId","projectId","scopes"],
    scopes:["kb.read","kb.project"]},
  verification:{tool:"registration_check",live:false,input:["eventId"],output:{matched:"boolean"},routing:"registered-domain-only"},
  identity:["active-mail-number","verified-original-sender","unique-bidirectional-binding","current-mandate"],
  approval:{channels:["dot-chat","wechat"],schedule:{action:"review",canIssue:false},
    routes:["M001","M002","M003"],actions:["review","confirm","reject"],
    selection:["pending-applications","explicit-mail-numbers"],challengeSeconds:300,requires:["verified-owner","same-channel","same-direct-conversation","same-dot","same-reviewed-list","explicit-confirmation"]},
  delivery:{channel:"gmail",sender:"M000",purpose:"04",recipient:"verified-applicant-mailbox",maxAgeSeconds:600,
    once:true,unknown:"lookup-only"},
  redemption:["one-use","recheck-registry","same-subject-agent-client-project-scopes","separate-human-deployment-consent","independent-project-oauth"]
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
