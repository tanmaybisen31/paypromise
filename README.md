# PayPromise

Supplier and buyer agents negotiate a late B2B invoice into one clear,
human-approved payment promise, running in the visitor's browser.
Built for the Cognizant Open Agentic Web Challenge. **Not published, not submitted.**

Deadline: 11 Jan 2027, 16:00 UTC = 20:00 Dubai. Prizes: US$5,000 / 3,000 / 2,000
(plus Mozilla Otari credit), winners around 19 Jan 2027.

## Run locally

```bash
cd ~/workspace/paypromise
node tools/serve.mjs 4173        # static server with CORS headers
# open http://127.0.0.1:4173/
node tools/validate.mjs          # local MVP 0.2-shaped validation
node --test tests/paypromise.test.mjs
```

No API key is needed: the demo runs on a deterministic zero-key engine.
BYOK is optional (visitor's own OpenAI-compatible router base URL + model + key;
the key stays in the tab and is sent only to that router).

## Spec basis (researched 26 Dec 2026)

- Pinned spec at submission start (11 Nov 2026): MVP Profile **0.2**, 6 Nov 2026,
  `cognizant-ai-labs/agentic-web` commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`,
  `docs/worldwide_agentic_web_mvp_spec.md`. A later 0.3 exists on main; this build
  targets 0.2 and borrows only compatible extras (actions.json, .well-known).
- Devpost rules require: public site, conforming `.json` agent network, a
  `runtime` file that runs it in the browser, a user/agent interface, optional
  LLM/key config, text description, screenshots, and a video under 2 minutes
  showing the project in a browser with the entrant (not AI) narrating.
- Office-hour Q&A (24 Nov 2026): manifest + runtime + index is not enough, you
  also need the agent network JSON, and an `actions.json` if agents take actions
  on the site. Validation script lives in the repo at
  `skills/agentify-website/scripts` (`check_partner.mjs`, `build_network.mjs`).

## How each MVP 0.2 requirement is met locally

| Spec | Requirement | Here |
|---|---|---|
| 2 / 2.1 | Neuro SAN data model, resolved data-only JSON, no includes/substitutions | `paypromise.network.json`: `metadata.description` + `tools[]` (coordinator, supplier, buyer), each `name`, `function.description` + typed JSON-Schema `parameters`, `instructions`, `tools` refs, `allow.to_downstream.sly_data: []` |
| 3.3 | `agent-manifest.json` with networks `name`/`front_man`/`hocon`, top-site LLM router metadata, peer policy, public GET + CORS | `agent-manifest.json` (`paypromise` / `promise_coordinator` / `paypromise.network.json`, `llm_router`, `peer_policy` consent-required, no pre-approved peers); CORS via `_headers` / `netlify.toml` / `vercel.json` (prepare only, not deployed) |
| 3.3 | `links.json` peer link map `{version:1, networks:{...}}` | `links.json` (no peer bindings yet) |
| 3.3 | `.well-known/nsdeploy/` optional, not required | `.well-known/nsdeploy.json` added as discovery extra; `.nojekyll` so GitHub Pages does not strip it |
| 3.1 | Parse/validate, fail closed, bounded execution, site actions with confirmation before write | `runtime/runtime.js`: `validateNetwork`/`validateManifest`, duplicate/missing/front-agent rejection, invocation + time limits, `website_record_promise` write action needs human approval + confirm dialog showing arguments |
| 3.2 | Peer loading: exact named network from `<base>/agent-manifest.json`, consent naming origin before contact, key never to peer | `loadPeerNetwork()` implements this; tested for consent-declined (no fetch) and exact-name mismatch |
| 4 | Pluggable inference, BYOK key handling | Zero-key deterministic default; optional BYOK OpenAI-compatible; key only in tab memory, only to chosen router, delete button; promise amounts/dates always from invoice data, never the model |
| 5 | sly_data deny-by-default, fail closed, observable execution | No sly_data fields allow-listed; trace panel shows agent calls; errors shown, never represented as success |
| 6 | Two-agent network, internal agent call, grounded capability | 3 agents, coordinator delegates to supplier + buyer, grounded site actions in `actions.json` |

Interface for other agents: `window.OpenAgenticWeb` with `manifest()`, `run(invoice)`,
`callTool(name, args)`, `getState()`, `loadPeerNetwork(url)`. Peer URL form once
hosted: `https://<host>/paypromise`.

## Files

- `index.html` invoice form + demos, supplier/buyer/promise panels, BYOK, trace, artifact links
- `agent-manifest.json`, `paypromise.network.json` (+ `agent-network.json` identical copy for older links), `links.json`, `actions.json`
- `runtime/runtime.js` browser runtime (also importable in Node for tests)
- `tools/validate.mjs` local validator, `tools/serve.mjs` local CORS server, `tests/paypromise.test.mjs`
- `_headers` (Netlify/Cloudflare Pages), `netlify.toml`, `vercel.json`, `.nojekyll` (GitHub Pages) - hosting config prepared, **not deployed**

## Tests run 26 Dec 2026

- `node tools/validate.mjs` -> 0 errors, 1 warning (no publisher-funded default router, see gaps)
- `node --test tests/paypromise.test.mjs` -> 9/9 pass (manifest/network shape, fail-closed,
  both demos zero-key, overpayment rejected, write-action confirmation, peer consent + exact name, links shape)
- Local server + `curl` with cross-origin `Origin` header: `/`, manifest, network, links,
  actions, runtime, `.well-known/nsdeploy.json` all 200 with `Access-Control-Allow-Origin: *`

## Remaining gaps - honest, do not claim conformance yet

1. **Not published.** No public HTTPS URL, so cross-origin peer loading and CORS
   are only proven locally. Needs Tanmay's approval to publish (free static host:
   GitHub Pages / Cloudflare Pages / Netlify / Vercel; configs are ready).
2. **Official validator not run.** `check_partner.mjs` / `build_network.mjs` from
   `cognizant-ai-labs/agentic-web` need the published URL (partner form
   `https://<host>/paypromise`). Local validator mirrors the pinned spec but is
   not the official checker. Expect possible fixes after running it, especially
   around manifest fields the 0.3-era runtime expects (bridge/action files).
3. **Runtime is purpose-built, not nsDeploy.** No MCP tool calls, no coded-tool
   bundles, no model streaming, no action bridge iframe. Spec 6 also asks for a
   live second-origin peer run and private-context absence demo; code supports
   peer loading but it has not been demonstrated against a real second origin.
4. **No publisher-funded default LLM router.** Spec 4: BYOK-optional conformance
   assumes a published default that runs the network. Our default is the
   deterministic engine, which runs with no key, but a judge testing the LLM
   path needs their own key. Test BYOK once with a real key before submitting;
   do not embed any key in the site.
5. **Video + screenshots + Devpost submit** still need Tanmay: under-2-minute
   human-narrated video (script in the submit pack), screenshots of the live
   site, then submit before 11 Jan 2027 20:00 Dubai. Keep the site live through judging.
6. Demo companies/invoices are fictional. Nothing here sends, files, or pays anything,
   and it is not legal or financial advice.

## Checklist

- [x] Manifest/network schema vs pinned MVP 0.2
- [x] actions.json, links.json, .well-known discovery, CORS hosting configs (prepared)
- [x] Local validator + tests + local server/curl check
- [ ] Tanmay approves publishing; deploy to free static HTTPS host
- [ ] Run official `check_partner.mjs` on `https://<host>/paypromise`, fix findings
- [ ] Test signed-out browser, both demos, approve flow, one real BYOK run
- [ ] Screenshots
- [ ] Video under 2 min, Tanmay narrating, no AI narration
- [ ] Devpost description + public URL, submit before 11 Jan 2027 20:00 Dubai
- [ ] Do not touch Mustahaq (separate project, untouched by this work)
