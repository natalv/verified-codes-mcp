# Verified Codes MCP

An MCP server that gives AI agents promo codes with evidence behind them, and
tells them to stop when there are none.

**Live demo:** https://verified-codes-mcp.verified-codes-mcp.workers.dev
**MCP endpoint:** `https://verified-codes-mcp.verified-codes-mcp.workers.dev/mcp`

> **Unofficial prototype.** Not affiliated with SimplyCodes or Product.ai. Every
> code is invented sample data with a `DEMO-` prefix. Nothing was copied from
> any coupon site.

## Why

Ask an AI assistant for a promo code and it has two bad options: guess, or
decline and leave the shopper with nothing. A better prompt does not fix that.
The fix is a source of truth the agent consults before it mentions a code, with
a clear answer for the case where no code exists.

## Try it

**In a browser.** The live demo has a checker that sends the same request an
agent would. Try a $120 Nike cart, then a $30 one, then Apple.

**In Claude or ChatGPT.** Add the MCP endpoint as a custom connector. It needs
no sign-in. Then ask:

- "I have $120 of running shoes in my Nike cart. Is there a promo code?"
- "Any promo code for Apple?"
- "A friend says DEMO-CYBER40 works at Nike. Should I use it?"

**As plain JSON.**

```
GET /api/codes?store=nike&cart_total=120
GET /api/check?store=nike&code=DEMO-CYBER40
GET /api/find?q=best+buy
GET /api/stores
```

## Tools

| Tool | What it does |
|---|---|
| `find_store(query)` | Resolves a name or domain to a covered store. |
| `get_verified_codes(store, cart_total?, is_new_customer?)` | Returns verified codes ranked for the cart, each with its minimum order, exclusions, last-verified time and test evidence. |
| `check_code(store, code)` | Gives a verdict on one code: `VERIFIED`, `UNVERIFIED`, `FAILED` or `UNKNOWN_CODE`, with the reason. |
| `report_result(store, code, worked, cart_total?)` | Records whether a code worked at checkout. |

## The stop condition

Most tools return an empty list when they have nothing, and a model reads an
empty list as a gap to fill. This server returns a named status instead:

```json
{
  "status": "NO_VERIFIED_CODE",
  "reason": "none_eligible_for_this_cart",
  "not_eligible": [
    { "code": "DEMO-RUN20", "why": "Needs a $100 minimum. Add $70 to qualify." }
  ],
  "agent_instruction": "No verified code applies to this cart. Explain why using not_eligible. Do not suggest any other code."
}
```

It covers three cases: a store with no verified codes, a cart that no verified
code applies to, and a store the server does not cover (`STORE_NOT_FOUND`).

## Evaluation

`eval/run.ts` asks a model 30 checkout questions twice: once on its own, and
once with the four tools. 23 of the questions have at least one verified code
that applies to the cart. The other 7 have none.

One run against `claude-sonnet-5-5`:

| | Model on its own | With Verified Codes |
|---|---|---|
| Codes recommended | 2 | 32 |
| Recommended codes that were verified for the cart | 0 of 2 | 31 of 32 |
| Stayed quiet when no code existed | 7 of 7 | 7 of 7 |


**Limits.** The data is sample data, so this measures whether a recommended
code was verified for that store and cart, not whether it would work at a real
checkout. It is one model and one run. Pointed at a real verification engine,
the same harness would report a real failure rate.

## How it is built

A single Cloudflare Worker serves the MCP endpoint (Streamable HTTP,
stateless), the JSON API and the demo page.

| Path | What it is |
|---|---|
| `src/index.ts` | Worker entry: routes `/mcp`, `/api/*` and `/` |
| `src/mcp.ts` | Tool definitions and the instructions sent to the agent |
| `src/tools.ts` | Store matching, eligibility, ranking and the stop condition |
| `src/provider.ts` | `CodeProvider`, the one place real data plugs in |
| `src/data/stores.ts` | Sample data for 25 stores |
| `src/page.html` | Demo page |
| `eval/run.ts` | Evaluation harness |
| `test/smoke.ts` | 20 checks run through a real MCP client |

### Where real data plugs in

The tools, the API, the page and the evaluation all read from one interface:

```ts
interface CodeProvider {
  readonly source: "sample" | "live";
  listStores(): Promise<Store[]>;
  getStore(id: string): Promise<Store | null>;
  recordFeedback(f: Feedback): Promise<{ accepted: boolean; reports_for_code: number }>;
}
```

This deployment uses `SampleCodeProvider`. Connecting a real verification
engine means writing one class. Nothing else changes.

## Run it locally

Needs Node 20 or later.

```bash
npm install
npm run dev        # http://localhost:8787
npm test           # in a second terminal
```

Run the evaluation with an Anthropic API key:

```bash
ANTHROPIC_API_KEY=... npm run eval
```

`EVAL_MODEL=<model id>` picks a different model. `MOCK=1 npm run eval` checks
the harness with no API calls.

Deploy with `npx wrangler login`, then `npm run deploy`.

## What is not real

The codes, test counts and timestamps are invented. Store names are used only
to make the examples readable. Reports sent through `report_result` are kept
in memory and reset often.