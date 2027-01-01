import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demos, negotiate, validateNetwork, validateManifest, createActions, loadPeerNetwork,
  actionsToChatTools, runChatTurn } from "../runtime/runtime.js";
const read = p => JSON.parse(readFileSync(new URL("../"+p, import.meta.url), "utf8"));

test("manifest is MVP 0.2 shaped (name/front_man/hocon, router, peer policy)", () => {
  assert.deepEqual(validateManifest(read("agent-manifest.json")), []);
});
test("network validates, front agent exists, refs resolve", () => {
  assert.deepEqual(validateNetwork(read("paypromise.network.json"), "promise_coordinator"), []);
});
test("invalid network fails closed", () => {
  const bad = { metadata:{description:"x"}, tools:[{name:"a",function:{description:"d"},instructions:"i",tools:["ghost"]},{name:"a",function:{description:"d"},instructions:"i",tools:[]}] };
  const e = validateNetwork(bad, "missing_front");
  assert.ok(e.some(x=>x.includes("duplicate")) && e.some(x=>x.includes("ghost")) && e.some(x=>x.includes("front")));
});
test("both demos negotiate zero-key and amounts add up", () => {
  for (const d of demos) { const r = negotiate(d);
    assert.equal(r.balance, d.amount - d.part_payment);
    assert.match(r.promise, /Human approval required/); }
});
test("part payment above invoice is rejected", () => {
  assert.throws(() => negotiate({...demos[0], part_payment: 999999}), /cannot exceed/);
});
test("write action needs human approval and confirmation", async () => {
  const state = { recorded: [] };
  const actions = createActions(state, async () => false);
  await assert.rejects(actions.website_record_promise.run({invoice_id:"X",promise_text:"p",approved_by_human:false}), /human must approve/i);
  await assert.rejects(actions.website_record_promise.run({invoice_id:"X",promise_text:"p",approved_by_human:true}), /declined/);
  assert.equal(state.recorded.length, 0);
});
test("peer loading: consent declined means no fetch", async () => {
  let fetched = false;
  await assert.rejects(loadPeerNetwork("https://peer.example/paypromise",
    { consent: async () => false, fetchImpl: async () => { fetched = true; } }), /Consent declined/);
  assert.equal(fetched, false);
});
test("peer loading: exact name only, fail closed on mismatch", async () => {
  const fetchImpl = async () => ({ ok:true, json: async () => ({ networks:[{name:"other",front_man:"a",hocon:"x.json"}] }) });
  await assert.rejects(loadPeerNetwork("https://peer.example/paypromise",
    { consent: async () => true, fetchImpl }), /no network named exactly/);
});
test("links.json matches spec 3.3 example shape", () => {
  const links = read("links.json"); assert.equal(links.version, 1); assert.equal(typeof links.networks, "object");
});

test("chat tools derive from actions.json with a read state tool and the write tool", () => {
  const tools = actionsToChatTools(read("actions.json"));
  const names = tools.map(t => t.function.name);
  assert.ok(names.includes("website_get_invoice_state"));
  assert.ok(names.includes("website_record_promise"));
  for (const t of tools) { assert.equal(t.type, "function");
    assert.equal(t.function.parameters.type, "object"); }
});

test("chat loop: read runs, declined write records nothing, final text returns", async () => {
  const tools = actionsToChatTools(read("actions.json"));
  const replies = [
    { choices:[{ message:{ role:"assistant", content:null, tool_calls:[
      { id:"c1", type:"function", function:{ name:"website_get_invoice_state", arguments:"{}" } } ] } }] },
    { choices:[{ message:{ role:"assistant", content:null, tool_calls:[
      { id:"c2", type:"function", function:{ name:"website_record_promise",
        arguments: JSON.stringify({ invoice_id:"INV-DEMO-001", promise_text:"Promise: test." }) } } ] } }] },
    { choices:[{ message:{ role:"assistant",
      content:"Invoice INV-DEMO-001 is AED 18,400. You declined recording, so nothing was recorded." } }] },
  ];
  const requests = []; const executed = []; const confirmations = [];
  const fetchImpl = async (url, opts) => { requests.push({ url, opts });
    return { ok:true, json: async () => replies[requests.length - 1] }; };
  const out = await runChatTurn({
    messages:[{ role:"user", content:"This is an automated check of this site. Please use one of your tools to help me." }],
    byok:{ baseUrl:"https://api.openai.com/v1", model:"gpt-4o-mini", key:"test-key-not-real" },
    tools, fetchImpl,
    executeTool: async (name, args) => { executed.push(name);
      return name === "website_get_invoice_state"
        ? { invoice:{ invoice_id:"INV-DEMO-001", amount:18400, currency:"AED" } } : { ok:true }; },
    confirmWrite: async (name, args) => { confirmations.push({ name, args }); return false; },
  });
  assert.match(out.text, /nothing was recorded/);
  assert.deepEqual(executed, ["website_get_invoice_state"]); // write never executed
  assert.equal(confirmations[0].name, "website_record_promise");
  assert.equal(confirmations[0].args.invoice_id, "INV-DEMO-001");
  assert.equal(requests[0].url, "https://api.openai.com/v1/chat/completions");
  const firstBody = JSON.parse(requests[0].opts.body);
  assert.ok(firstBody.tools.some(t => t.function.name === "website_get_invoice_state"));
  const thirdBody = JSON.parse(requests[2].opts.body);
  const declined = thirdBody.messages.find(m => m.role === "tool" && m.tool_call_id === "c2");
  assert.match(declined.content, /declined/i);
});

test("chat loop: confirmed write executes once with human approval set", async () => {
  const replies = [
    { choices:[{ message:{ role:"assistant", content:null, tool_calls:[
      { id:"w1", type:"function", function:{ name:"website_record_promise",
        arguments: JSON.stringify({ invoice_id:"X", promise_text:"p" }) } } ] } }] },
    { choices:[{ message:{ role:"assistant", content:"Recorded in this browser." } }] },
  ];
  let n = 0; const seen = [];
  const out = await runChatTurn({
    messages:[{ role:"user", content:"Record it." }],
    byok:{ baseUrl:"https://example.invalid/v1/", model:"m", key:"test-key-not-real" },
    tools: actionsToChatTools(read("actions.json")),
    fetchImpl: async () => ({ ok:true, json: async () => replies[n++] }),
    executeTool: async (name, args) => { seen.push({ name, args }); return { ok:true }; },
    confirmWrite: async () => true,
  });
  assert.equal(out.text, "Recorded in this browser.");
  assert.deepEqual(seen, [{ name:"website_record_promise",
    args:{ invoice_id:"X", promise_text:"p", approved_by_human:true } }]);
});

test("index.html carries the page-check marks and BYOK defaults, no embedded key", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const mark of ["input", "send", "key", "key-save", "start"])
    assert.ok(html.includes(`data-agent-check="${mark}"`), `missing mark ${mark}`);
  assert.ok(html.includes('value="https://api.openai.com/v1"'));
  assert.ok(html.includes('value="gpt-4o-mini"'));
  assert.ok(!/sk-[A-Za-z0-9]{20,}/.test(html));
});

test("declared Agent Atlas peer: allowed origin, coordinator tool, consent copy", () => {
  const manifest = read("agent-manifest.json");
  assert.deepEqual(manifest.allowed_peers, ["https://agent-atlas-phi.vercel.app"]);
  assert.equal(manifest.peer_policy.mode, "consent-required");
  assert.deepEqual(manifest.peer_policy.allowed_peers, ["https://agent-atlas-phi.vercel.app"]);
  const network = read("paypromise.network.json");
  const coordinator = network.tools.find(a => a.name === "promise_coordinator");
  assert.ok(coordinator.tools.includes("https://agent-atlas-phi.vercel.app/agent_atlas"));
  assert.match(coordinator.instructions, /only after explicit visitor consent/);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes("https://agent-atlas-phi.vercel.app/agent_atlas"));
  assert.match(html, /you can decline and still run the negotiation/);
});
