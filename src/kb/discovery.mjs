// 只在 reader 提供的可见图内排名。没有边的命中只可当线索。
import {fail, name} from "./model.mjs";
import {navigate} from "./navigation.mjs";

const normalize = s => s.normalize("NFKC").toLowerCase();
function tokens(text) {
  const result = new Set();
  for (const [part] of normalize(text).matchAll(/\p{Script=Han}+|[\p{L}\p{N}_-]+/gu)) {
    const letters = Array.from(part);
    if (!/^\p{Script=Han}/u.test(part) || letters.length===1) result.add(part);
    else for (let i=1;i<letters.length;i++) result.add(letters[i-1]+letters[i]);
  }
  return result;
}

export function discover(q, graph) {
  const {text,id,mode="hybrid",limit=8,depth=3,select,kind,form} = q;
  if (Object.keys(q).some(k=>!["op","text","id","mode","limit","depth","select","revision",
    "kind","form","at","expect"].includes(k)) || !["local","global","hybrid"].includes(mode) ||
    typeof text!=="string" || !text.trim() || text.length>500 || !tokens(text).size ||
    (mode==="local" && id===undefined) || (form && !["page","block"].includes(form))) fail("invalid-discovery");
  if (!Number.isInteger(limit) || limit<1 || limit>50) fail("invalid-range");
  if (kind!==undefined) name(kind);
  if (q.revision!==undefined && q.revision!==graph.revision) fail("stale-result-search-again");
  if (select!==undefined && q.revision===undefined) fail("revision-required");
  const navigation = {id,depth,children:true,limit:100};
  const map = id===undefined ? null : navigate(navigation,graph);
  const distance = new Map(map?.nodes.map(n=>[n.id,n.distance]));
  const words = tokens(text), counts = new Map(), rows = [];
  for (const item of graph.items.values()) {
    if ((kind && kind!==item.kind) || (form && form!==item.form)) continue;
    const body = tokens(item.text);
    const related = [item.kind,...(graph.refs.get(item.id)??[]).map(e=>e.type)];
    if (item.parent!==null) related.push(graph.get(item.parent).text);
    const context = tokens(related.join(" "));
    const hits = [...words].filter(w=>body.has(w) || context.has(w));
    if (!hits.length) continue;
    for (const term of hits) counts.set(term,(counts.get(term)??0)+1);
    rows.push({item,hits,body});
  }
  const candidates = new Map();
  const ranked = rows.map(({item,hits,body})=>{
    const value = hits.reduce((sum,w)=>sum+(body.has(w)?1:0.24)*
      (1+Math.log((graph.items.size+1)/(counts.get(w)+1))),0);
    const exact = normalize(item.text).includes(normalize(text.trim()));
    const global = (exact ? 10 : 0)+value/Math.sqrt(1+body.size/80);
    const steps = distance.get(item.id);
    return {id:item.id,kind:item.kind,hits:hits.slice(0,8),steps:steps??null,
      global,local:steps===undefined ? 0 : global/(1+steps/3)};
  });
  for (const channel of mode==="hybrid" ? ["local","global"] : [mode]) {
    const list = ranked.filter(r=>r[channel]>0).sort((a,b)=>b[channel]-a[channel] ||
      (a.id<b.id?-1:1));
    list.forEach(({id,kind,hits,steps},index)=>{
      const candidate = candidates.get(id) ?? {id,kind,hits,steps,ranks:{},score:0};
      candidate.ranks[channel]=index+1;
      candidate.score+=1/(60+index+1);
      candidates.set(id,candidate);
    });
  }
  const items = [...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,limit)
    .map(({score,...row})=>row);
  if (select===undefined) return {items,truncated:candidates.size>limit,graphTruncated:map?.truncated??false};
  const candidate=items.find(x=>x.id===name(select)) ?? fail("not-a-candidate");
  const linked=candidate.steps!==null;
  return {candidate,linked,...navigate({...(linked?navigation:{id:select}),select,revision:q.revision},graph)};
}

export function pin({scope,workspace,revision,snapshot}) {
  if (!Number.isSafeInteger(revision) || revision<0) fail("revision-required");
  return JSON.stringify([scope,workspace,revision,snapshot]);
}

export async function openDiscovery(read,options) {
  const q=structuredClone(options);
  if (q.select!==undefined || q.op!==undefined) fail("invalid-discovery");
  const result=await read({op:"discover",...q});
  const key=pin(result);
  return {result:structuredClone(result), async open(select) {
    const candidate=result.items.find(i=>i.id===select) ?? fail("not-a-candidate");
    const proof=await read({op:"discover",...q,select,revision:result.revision,
      ...(result.snapshot ? {expect:result.snapshot} : {})});
    if (pin(proof)!==key || proof.selected!==select || proof.quotes.at(-1)?.id!==select ||
        JSON.stringify(proof.candidate)!==JSON.stringify(candidate)) fail("discovery-changed");
    return proof;
  }};
}
