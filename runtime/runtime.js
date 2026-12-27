// PayPromise browser runtime. Worldwide Agentic Web MVP Profile 0.2 (6 Nov 2026,
// pinned at submission start, cognizant-ai-labs/agentic-web fd872b9).
// 2.x data-only Neuro SAN JSON network; 3.1 validate/fail-closed, bounded,
// site actions + human confirmation before write; 3.2 peer loading with
// consent, exact network name, key never to peer; 4 zero-key default +
// optional BYOK OpenAI-compatible router; 5 sly_data deny-by-default.
// Honest limit: small purpose-built runtime, not nsDeploy reference runtime.
// No MCP, coded-tool bundles, or streaming. See README remaining gaps.
export const LIMITS={maxAgentInvocations:12,maxPeerHops:1,maxElapsedMs:30000};
export const demos=[
 {invoice_id:"INV-DEMO-001",supplier:"Desert Fitout LLC",buyer:"Marina Retail Group",amount:18400,currency:"AED",due_date:"2026-11-30",days_late:26,part_payment:7000,balance_date:"2027-01-15",buyer_reason:"Our own client payment was delayed"},
 {invoice_id:"INV-DEMO-002",supplier:"Bright Agency FZ",buyer:"Palm Hospitality",amount:9250,currency:"AED",due_date:"2026-12-05",days_late:21,part_payment:9250,balance_date:"2027-01-05",buyer_reason:"Invoice is approved, it is in our finance cycle"}];
const money=(c,n)=>`${c} ${Number(n).toLocaleString("en-US")}`;
export function validateNetwork(network,frontMan){
 const errors=[];
 if(!network||typeof network!=="object")return["network is not an object"];
 if(!network.metadata?.description)errors.push("metadata.description is required");
 if(!Array.isArray(network.tools)||network.tools.length<2)errors.push("tools must list at least two agents");
 const names=new Set();
 for(const a of network.tools||[]){
  if(!a.name){errors.push("every agent needs a name");continue}
  if(names.has(a.name))errors.push(`duplicate agent name: ${a.name}`);names.add(a.name);
  if(!a.function?.description)errors.push(`${a.name}: function.description is required`);
  const p=a.function?.parameters;
  if(p!==undefined){if(p.type!=="object"||typeof p.properties!=="object")errors.push(`${a.name}: parameters must be JSON Schema object`);
   for(const[f,s]of Object.entries(p.properties||{}))if(!s?.type)errors.push(`${a.name}: parameter ${f} has no type`)}
  if(!a.instructions)errors.push(`${a.name}: instructions are required`);
  if(!Array.isArray(a.tools))errors.push(`${a.name}: tools must be a list`);
  const allow=a.allow?.to_downstream?.sly_data;
  if(allow!==undefined&&!Array.isArray(allow))errors.push(`${a.name}: sly_data allow must be a list`)}
 for(const a of network.tools||[])for(const r of a.tools||[])
  if(typeof r==="string"&&!r.startsWith("http")&&!names.has(r))errors.push(`${a.name}: references missing agent ${r}`);
 const front=frontMan||network.metadata?.front_man||network.tools?.[0]?.name;
 if(!front||!names.has(front))errors.push(`invalid front agent: ${front}`);
 return errors}
export function validateManifest(m){
 const errors=[];if(!m||typeof m!=="object")return["manifest is not an object"];
 if(!Array.isArray(m.networks)||!m.networks.length)errors.push("manifest.networks must list at least one network");
 for(const n of m.networks||[]){if(!n.name)errors.push("each network needs a name");
  if(!n.front_man)errors.push(`network ${n.name||"?"}: front_man is required (spec 3.3)`);
  if(!n.hocon)errors.push(`network ${n.name||"?"}: hocon is required (spec 3.3)`)}
 if(!m.llm_router&&!m.llm)errors.push("top-site LLM router metadata is required (spec 3.3)");
 if(!m.peer_policy&&!m.allowed_peers)errors.push("peer policy metadata is required (spec 3.3)");
 return errors}
export function validateInvoice(i){
 const e=[];for(const f of["invoice_id","supplier","buyer","amount","currency","due_date","part_payment","balance_date"])
  if(i[f]===undefined||i[f]==="")e.push(`${f} is required`);
 if(!(Number(i.amount)>0))e.push("amount must be greater than 0");
 if(Number(i.part_payment)<0)e.push("part_payment cannot be negative");
 if(Number(i.part_payment)>Number(i.amount))e.push("part_payment cannot exceed the invoice amount");
 return e}
export function negotiate(input){
 const errors=validateInvoice(input);if(errors.length)throw new Error(errors.join("; "));
 const balance=Number(input.amount)-Number(input.part_payment);
 const supplier=`${input.supplier}: Invoice ${input.invoice_id} for ${money(input.currency,input.amount)} was due ${input.due_date}${input.days_late?`, ${input.days_late} days late`:""}. Please confirm a payment date, or a part payment now plus a date for the balance.`;
 const buyer=balance===0
  ?`${input.buyer}: ${input.buyer_reason||"We can settle this in full"}. We will pay the full ${money(input.currency,input.amount)} by ${input.balance_date}.`
  :`${input.buyer}: ${input.buyer_reason||"Cash flow is tight this month"}. We can pay ${money(input.currency,input.part_payment)} now, and the remaining ${money(input.currency,balance)} by ${input.balance_date}.`;
 const promise=balance===0
  ?`Promise: ${input.buyer} pays ${input.supplier} the full ${money(input.currency,input.amount)} for ${input.invoice_id} by ${input.balance_date}. Human approval required before use.`
  :`Promise: ${input.buyer} pays ${input.supplier} ${money(input.currency,input.part_payment)} now and ${money(input.currency,balance)} by ${input.balance_date} for ${input.invoice_id} (total ${money(input.currency,input.amount)}). Human approval required before use.`;
 return{supplier,buyer,promise,balance,trace:["promise_coordinator -> supplier_agent","promise_coordinator -> buyer_agent","promise_coordinator: promise drafted, awaiting human approval"]}}
export async function negotiateWithByok(input,byok,network,fetchImpl=fetch){
 if(!byok?.baseUrl||!byok?.model||!byok?.key)throw new Error("BYOK needs router base URL, model and key. Clear them to use zero-key demo.");
 const front=network.tools.find(a=>a.name==="promise_coordinator")||network.tools[0];
 const url=byok.baseUrl.replace(/\/$/,"")+"/chat/completions";
 const res=await fetchImpl(url,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${byok.key}`},
  body:JSON.stringify({model:byok.model,messages:[{role:"system",content:front.instructions},
   {role:"user",content:`Negotiate this invoice. Reply with three short labelled lines: Supplier:, Buyer:, Promise:. Invoice: ${JSON.stringify(input)}`}]})});
 if(!res.ok)throw new Error(`Router returned ${res.status}. Check base URL, model and key. Nothing was sent anywhere else.`);
 const data=await res.json();const text=data.choices?.[0]?.message?.content;
 if(!text)throw new Error("Router reply had no message content.");
 const pick=l=>{const m=text.match(new RegExp(l+":\\s*(.+)"));return m?m[1].trim():""};
 const base=negotiate(input);
 return{supplier:pick("Supplier")||base.supplier,buyer:pick("Buyer")||base.buyer,promise:base.promise,balance:base.balance,
  trace:[...base.trace,`BYOK router ${new URL(url).origin} model ${byok.model} (key sent only there)`]}}
// Chat tool loop (page-check path): tools are derived from actions.json, read
// tools run immediately, and the write tool only runs after an explicit human
// confirmation naming the action and its arguments. A decline is returned to
// the model as a tool result and nothing is recorded.
export const CHAT_SYSTEM_PROMPT=[
 "You are the PayPromise assistant on this web page. PayPromise helps a supplier and a buyer turn one late B2B invoice into one clear payment promise that a human approves. Nothing is sent, filed, or paid.",
 "Grounding: state facts only from tool results or from the invoice data shown on this page. Never invent amounts, dates, company names, or a recorded promise.",
 "When the user asks for help, first call website_get_invoice_state to read the current invoice and promise state, then answer from that result. You may call website_run_negotiation to draft a promise.",
 "Recording a promise with website_record_promise is a write action. The page will ask the human to confirm, naming the action and arguments, before anything is recorded. If the tool result says the user declined, say plainly that nothing was recorded and do not retry the write in this turn.",
 "Keep replies short and concrete."].join("\n");
export function actionsToChatTools(actionsDoc){
 return (actionsDoc?.actions||[]).filter(a=>a?.name&&a?.description).map(a=>({
  type:"function",
  function:{name:a.name,description:a.description,
   parameters:a.parameters||{type:"object",properties:{},required:[]}}}))}
export async function runChatTurn({messages,byok,tools,executeTool,confirmWrite,
 fetchImpl=fetch,maxSteps=6,writeToolNames=["website_record_promise"]}={}){
 if(!byok?.baseUrl||!byok?.model||!byok?.key)
  throw new Error("Chat with a model needs a router base URL, model and key. Add a key below, or use the zero-key demo.");
 if(!Array.isArray(messages)||!messages.length)throw new Error("Chat needs at least one message.");
 const url=byok.baseUrl.replace(/\/+$/,"")+"/chat/completions";
 const convo=[...messages];const writeTools=new Set(writeToolNames);
 for(let step=0;step<maxSteps;step++){
  const res=await fetchImpl(url,{method:"POST",
   headers:{"Content-Type":"application/json",Authorization:`Bearer ${byok.key}`},
   body:JSON.stringify({model:byok.model,messages:convo,tools,tool_choice:"auto"})});
  if(!res.ok)throw new Error(`Router returned ${res.status}. Check the router base URL, model and key. Nothing was sent anywhere else.`);
  const data=await res.json();const message=data.choices?.[0]?.message;
  if(!message)throw new Error("Router reply had no message.");
  const toolCalls=Array.isArray(message.tool_calls)?message.tool_calls:[];
  if(!toolCalls.length)return{text:typeof message.content==="string"?message.content:"",messages:convo,steps:step+1};
  convo.push({role:"assistant",content:message.content??null,tool_calls:toolCalls});
  for(const call of toolCalls){
   const name=call.function?.name||"unknown_tool";let args={};
   try{args=JSON.parse(call.function?.arguments||"{}")}catch{args={}}
   let result;
   try{
    if(writeTools.has(name)){
     const confirmed=confirmWrite?await confirmWrite(name,args):false;
     result=confirmed
      ?await executeTool(name,{...args,approved_by_human:true})
      :{ok:false,declined:true,error:`User declined confirmation for ${name}. Nothing was recorded.`};
    }else result=await executeTool(name,args);
   }catch(e){result={ok:false,error:e.message}}
   convo.push({role:"tool",tool_call_id:call.id,content:JSON.stringify(result??null)});}}
 return{text:"I reached the tool step limit for this turn, so I stopped. Please ask again in a shorter step.",messages:convo,steps:maxSteps}}
let chatContextProvider=null;
export function setChatContext(provider){chatContextProvider=typeof provider==="function"?provider:null}
export function getInvoiceState(){
 const extra=chatContextProvider?chatContextProvider():{};
 return{invoice:extra.invoice??null,current_promise:extra.currentPromise??null,
  recorded:[...state.recorded],note:"State from this page only. Nothing has been sent, filed, or paid."}}
export function recordPromise(input,targetState){
 if(!input?.approved_by_human)throw new Error("A human must approve the promise before it is recorded.");
 if(!input.invoice_id||!input.promise_text)throw new Error("Recording needs invoice_id and promise_text. Nothing was recorded.");
 const record={invoice_id:input.invoice_id,promise_text:input.promise_text,
  recorded_at:new Date().toISOString(),scope:"this browser only; nothing sent, filed or paid"};
 const store=targetState||state;store.recorded.push(record);
 try{if(typeof localStorage!=="undefined")
  localStorage.setItem("paypromise.recorded",JSON.stringify(store.recorded))}catch{}
 return record}
export function createActions(state,confirmWrite){return{
 website_list_demos:{effect:"read",run:async()=>demos},
 website_get_invoice_state:{effect:"read",run:async()=>getInvoiceState()},
 website_run_negotiation:{effect:"read",run:async input=>negotiate(input)},
 website_record_promise:{effect:"write",run:async input=>{
  if(!input.approved_by_human)throw new Error("A human must approve the promise before it is recorded.");
  if(!(await confirmWrite("website_record_promise",input)))throw new Error("Human declined. Nothing was recorded.");
  return recordPromise(input,state)}}}}
export async function loadPeerNetwork(peerUrl,{consent,fetchImpl=fetch}={}){
 const url=new URL(peerUrl);
 if(url.protocol!=="https:"&&!["localhost","127.0.0.1"].includes(url.hostname))
  throw new Error("Peer networks need HTTPS (loopback HTTP allowed for local development).");
 const name=url.pathname.split("/").filter(Boolean).pop();const base=new URL("./",url).href;
 const approved=consent?await consent(url.origin,`fetch ${base}agent-manifest.json and run the "${name}" network in your browser`):false;
 if(!approved)throw new Error(`Consent declined for ${url.origin}. No contact was made.`);
 const mr=await fetchImpl(base+"agent-manifest.json",{credentials:"omit"});
 if(!mr.ok)throw new Error(`Peer manifest fetch failed: ${mr.status}`);
 const manifest=await mr.json();
 const entry=(manifest.networks||[]).find(n=>n.name===name);
 if(!entry)throw new Error(`Peer manifest has no network named exactly "${name}". Failing closed.`);
 const nr=await fetchImpl(new URL(entry.hocon,base).href,{credentials:"omit"});
 if(!nr.ok)throw new Error(`Peer network fetch failed: ${nr.status}`);
 const network=await nr.json();const errors=validateNetwork(network,entry.front_man);
 if(errors.length)throw new Error("Peer network failed validation: "+errors.join("; "));
 return{manifest,entry,network,note:"Peer runs locally with caller's router; your key is never sent to the peer site."}}
const state={recorded:[],lastResult:null,invocations:0};
export async function run(input,options={}){
 const started=Date.now();state.invocations+=1;
 if(state.invocations>LIMITS.maxAgentInvocations)throw new Error("Execution limit reached for this page session.");
 let result;
 if(options.byok?.key){const network=options.network||await(await fetch("paypromise.network.json")).json();
  const errors=validateNetwork(network,"promise_coordinator");
  if(errors.length)throw new Error("Network failed validation: "+errors.join("; "));
  result=await negotiateWithByok(input,options.byok,network)}
 else result=negotiate(input);
 if(Date.now()-started>LIMITS.maxElapsedMs)throw new Error("Execution time limit exceeded.");
 state.lastResult=result;return result}
export function getState(){return{recorded:[...state.recorded],lastResult:state.lastResult,limits:LIMITS}}
if(typeof window!=="undefined"){
 const actions=createActions(state,async(name,args)=>window.confirm(
  `Allow ${name} on this site?\n\n${JSON.stringify(args,null,2)}\n\nRecords in this browser only. Nothing is sent, filed, or paid.`));
 window.PayPromise={demos,negotiate,run,validateNetwork,validateManifest,loadPeerNetwork,getState,
  actionsToChatTools,runChatTurn,setChatContext,getInvoiceState,recordPromise};
 window.OpenAgenticWeb={
  manifest:async()=>{const r=await fetch("agent-manifest.json");if(!r.ok)throw new Error(`manifest ${r.status}`);return r.json()},
  run,callTool:async(name,args={})=>{const a=actions[name];if(!a)throw new Error(`Unknown action: ${name}. See actions.json.`);return a.run(args)},
  getState,
  loadPeerNetwork:url=>loadPeerNetwork(url,{consent:async(origin,purpose)=>
   window.confirm(`Contact ${origin} to ${purpose}? Your API key, if any, will not be sent there.`)})};}
