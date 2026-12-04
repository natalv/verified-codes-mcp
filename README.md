# Verified Codes MCP

An MCP server that gives AI agents promo codes with evidence behind them, and
tells them to stop when there are none.

**Unofficial prototype.** Not affiliated with SimplyCodes or Product.ai. Every
code is invented sample data with a `DEMO-` prefix. Nothing was copied from any
coupon site.

## Why

Ask a chatbot for a promo code and it tends to produce one, whether or not it
works. The fix is not a better prompt. It is a source of truth the agent must
consult, with a clear answer for the case where no code exists.

## What is in here

| Path | What it is |
|---|---|
| `src/index.ts` | Cloudflare Worker: MCP at `/mcp`, JSON API at `/api/*`, demo page at `/` |
| `src/mcp.ts` | The four tool definitions and the server instructions |
| `src/tools.ts` | Tool logic: store matching, eligibility, ranking, the stop condition |
| `src/provider.ts` | `CodeProvider`, the single place real data would plug in |
| `src/data/stores.ts` | Sample data for 25 stores |
| `src/page.html` | The demo page |
| `src/config.ts` | Your name and links for the page footer |
| `eval/run.ts` | Test: the same questions with and without the tools |
| `test/smoke.ts` | 20 checks run through a real MCP client |

## Tools

- `find_store(query)` resolves a name or domain to a covered store.
- `get_verified_codes(store, cart_total?, is_new_customer?)` returns verified
  codes ranked for the cart, or `NO_VERIFIED_CODE`.
- `check_code(store, code)` returns `VERIFIED`, `UNVERIFIED`, `FAILED` or
  `UNKNOWN_CODE` with the reason.
- `report_result(store, code, worked, cart_total?)` records an outcome.

`NO_VERIFIED_CODE` comes with a reason (`none_on_record` or
`none_eligible_for_this_cart`) and an `agent_instruction` telling the model not
to suggest a code. Three sample stores (Apple, Costco, Instacart) have no
verified code so the stop condition can be shown.

## Run it locally

Needs Node 20 or later.

```bash
npm install
npm run dev        # http://localhost:8787
npm test           # in a second terminal
```

## Deploy to Cloudflare

```bash
npx wrangler login
npm run deploy
```

Wrangler prints the address, something like
`https://verified-codes-mcp.<you>.workers.dev`. Check it:

```bash
npm test -- https://verified-codes-mcp.<you>.workers.dev
```

## Add it to Claude

In Claude, add a custom connector and paste `https://<your-worker>/mcp`. It
needs no sign-in. Then ask:

- "I have $120 of running shoes in my Nike cart. Is there a promo code?"
- "Any promo code for Apple?"
- "A friend says DEMO-CYBER40 works at Nike. Should I use it?"

## Run the test

```bash
export ANTHROPIC_API_KEY=...     # keep this out of the repo
npm run eval
npm run deploy                   # the page now shows the results
```

It asks 30 checkout questions twice, once with no tools and once with the four
tools, and counts:

- codes the model offered that the server does not stand behind
- how often the model offered a code for a store or cart that has none

`EVAL_MODEL=<model id>` picks a different model. `MOCK=1 npm run eval` checks
the harness with no API calls.

**How to read the numbers.** The data is sample data, so the test cannot say
whether a code offered by the model alone would work at a real checkout. It
measures something narrower: how often the model offers a code with no
verification behind it. Pointed at a real verification engine, the same harness
would report a real failure rate.

## Going live with real data

Write a class that implements `CodeProvider` in `src/provider.ts` and export it
as `provider`. The tools, API, page and test do not change.

## Before you share it

- Fill in `src/config.ts`.
- Keep the "unofficial prototype" notice on the page.
