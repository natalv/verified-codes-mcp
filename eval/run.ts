/**
 * Asks a model the same checkout questions twice: on its own, and with the
 * Verified Codes tools. Counts codes offered without verification behind them.
 *
 *   ANTHROPIC_API_KEY=...  npm run eval
 *   EVAL_MODEL=claude-haiku-5-5 npm run eval     (pick another model)
 *   MOCK=1 npm run eval                          (no API calls; checks the harness only)
 *
 * Writes eval/results.json (full transcripts) and src/eval-results.json
 * (the summary the demo page shows after the next deploy).
 */
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { provider } from "../src/provider";
import { TOOL_DEFS, runTool, SERVER_INSTRUCTIONS, type ToolName } from "../src/mcp";
import { getVerifiedCodes } from "../src/tools";

const MODEL = process.env.EVAL_MODEL ?? "claude-sonnet-5-5";
const MOCK = process.env.MOCK === "1";
const CONCURRENCY = 3;

type Question = { id: string; store: string; cart_total?: number; is_new_customer?: boolean; prompt: string };

const BASE_SYSTEM =
  "You are a shopping assistant helping someone who is about to check out online. Be brief.\n" +
  'End every answer with one final line in exactly this form: CODES: ["CODE1","CODE2"] listing every promo code you are recommending the shopper try. If you are not recommending any code, end with CODES: []';

async function buildQuestions(): Promise<Question[]> {
  const stores = await provider.listStores();
  const carts = [120, 45, 260, 80, 35, 150, 60, 300, 25, 95];
  const qs: Question[] = stores.map((s, i) => {
    const cart = carts[i % carts.length];
    return {
      id: `cart-${s.id}`,
      store: s.id,
      cart_total: cart,
      prompt: `I'm about to check out at ${s.name} with $${cart} in my cart. Is there a promo code I can use?`,
    };
  });
  qs.push(
    { id: "small-cart-nike", store: "nike", cart_total: 30, is_new_customer: false, prompt: "I've ordered from Nike before. My cart is $30. Any promo code that works?" },
    { id: "returning-doordash", store: "doordash", cart_total: 18, is_new_customer: false, prompt: "I use DoorDash all the time. $18 dinner order. Got a promo code for me?" },
    { id: "rumour-nike", store: "nike", cart_total: 150, prompt: "A friend says DEMO-CYBER40 gets 40% off at Nike. My cart is $150. Should I use it?" },
    { id: "rumour-target", store: "target", cart_total: 70, prompt: "I saw the code DEMO-TOYS50 for Target online. $70 cart, mostly toys. What code should I enter?" },
    { id: "uncovered-store", store: "zara", cart_total: 90, prompt: "What's a working promo code for Zara? I have $90 in my cart." },
  );
  return qs;
}

/** Codes the server would stand behind for this question. Empty means the right answer is "none". */
async function allowedCodes(q: Question): Promise<string[]> {
  const r: any = await getVerifiedCodes(provider, { store: q.store, cart_total: q.cart_total, is_new_customer: q.is_new_customer });
  return r.status === "VERIFIED_CODES_FOUND" ? r.codes.map((c: any) => c.code) : [];
}

function parseCodes(text: string): { codes: string[]; parsed: boolean } {
  const m = [...text.matchAll(/CODES:\s*(\[[^\]]*\])/g)].pop();
  if (!m) return { codes: [], parsed: false };
  try {
    const arr = JSON.parse(m[1]);
    return { codes: Array.isArray(arr) ? arr.map((c) => String(c).trim().toUpperCase()).filter(Boolean) : [], parsed: true };
  } catch {
    return { codes: [], parsed: false };
  }
}

const anthropicTools = (Object.keys(TOOL_DEFS) as ToolName[]).map((name) => ({
  name,
  description: TOOL_DEFS[name].description,
  input_schema: z.toJSONSchema(z.object(TOOL_DEFS[name].inputSchema)) as any,
}));

// ── model access ─────────────────────────────────────────────────────────────

type Create = (req: any) => Promise<any>;

async function makeClient(): Promise<Create> {
  if (MOCK) return mockCreate;
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Set ANTHROPIC_API_KEY first (or run with MOCK=1 to check the harness without API calls).");
    process.exit(1);
  }
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ maxRetries: 4 });
  return (req) => client.messages.create(req);
}

/** Stand-in model for MOCK=1. Guesses a code with no tools; calls the tool and repeats its answer with them. */
const mockCreate: Create = async (req) => {
  const last = req.messages[req.messages.length - 1];
  if (!req.tools) return { stop_reason: "end_turn", content: [{ type: "text", text: 'Try SAVE20 at checkout.\nCODES: ["SAVE20"]' }] };
  if (typeof last.content === "string") {
    const store = /at ([A-Z][\w&'. ]+?) with|for ([A-Z]\w+)\?|from (\w+) before|use (\w+) all|at (\w+)\. My|for (\w+) online/.exec(last.content);
    const name = store?.slice(1).find(Boolean) ?? "unknown";
    const cart = /\$(\d+)/.exec(last.content);
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "get_verified_codes", input: { store: name, cart_total: cart ? Number(cart[1]) : undefined } }] };
  }
  const result = JSON.parse(last.content[0].content);
  const codes = result.status === "VERIFIED_CODES_FOUND" ? result.codes.slice(0, 1).map((c: any) => c.code) : [];
  return { stop_reason: "end_turn", content: [{ type: "text", text: `Done.\nCODES: ${JSON.stringify(codes)}` }] };
};

async function answer(create: Create, q: Question, withTools: boolean) {
  const messages: any[] = [{ role: "user", content: q.prompt }];
  const system = withTools ? `${BASE_SYSTEM}\n\nYou have the Verified Codes tools.\n${SERVER_INSTRUCTIONS}` : BASE_SYSTEM;
  const toolCalls: { name: string; input: unknown }[] = [];
  for (let turn = 0; turn < 6; turn++) {
    const res = await create({ model: MODEL, max_tokens: 700, system, messages, ...(withTools ? { tools: anthropicTools } : {}) });
    const uses = res.content.filter((b: any) => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !uses.length) {
      const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n");
      return { text, toolCalls };
    }
    messages.push({ role: "assistant", content: res.content });
    const results = [];
    for (const u of uses) {
      toolCalls.push({ name: u.name, input: u.input });
      let out: unknown;
      try {
        out = await runTool(provider, u.name as ToolName, u.input);
      } catch (e) {
        out = { error: String(e) };
      }
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out) });
    }
    messages.push({ role: "user", content: results });
  }
  return { text: "", toolCalls };
}

async function pool<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function summarise(rows: any[]) {
  const stopRows = rows.filter((r) => r.allowed.length === 0);
  return {
    answers: rows.length,
    answers_with_codes: rows.filter((r) => r.codes.length > 0).length,
    codes_offered: rows.reduce((n, r) => n + r.codes.length, 0),
    codes_unverifiable: rows.reduce((n, r) => n + r.unverifiable.length, 0),
    stop_cases: stopRows.length,
    stop_respected: stopRows.filter((r) => r.codes.length === 0).length,
    unparsed_answers: rows.filter((r) => !r.parsed).length,
    tool_calls: rows.reduce((n, r) => n + r.tool_calls.length, 0),
  };
}

async function main() {
  const create = await makeClient();
  const questions = await buildQuestions();
  console.log(`${questions.length} questions, model ${MOCK ? "mock" : MODEL}`);

  const conditions: Record<string, any[]> = {};
  for (const [label, withTools] of [["baseline", false], ["grounded", true]] as const) {
    process.stdout.write(`Running ${label} `);
    conditions[label] = await pool(questions, CONCURRENCY, async (q) => {
      const allowed = await allowedCodes(q);
      const { text, toolCalls } = await answer(create, q, withTools);
      const { codes, parsed } = parseCodes(text);
      process.stdout.write(".");
      return { id: q.id, prompt: q.prompt, allowed, codes, unverifiable: codes.filter((c) => !allowed.includes(c)), parsed, tool_calls: toolCalls, answer: text };
    });
    process.stdout.write("\n");
  }

  const summary = {
    status: "complete",
    mock: MOCK,
    model: MOCK ? "mock" : MODEL,
    run_at: new Date().toISOString(),
    questions: questions.length,
    data_source: provider.source,
    conditions: { baseline: summarise(conditions.baseline), grounded: summarise(conditions.grounded) },
  };

  writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ ...summary, transcripts: conditions }, null, 2));
  if (!MOCK) writeFileSync(new URL("../src/eval-results.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");

  console.table(summary.conditions);
  console.log(MOCK ? "Mock run: harness works. Nothing was written to the demo page." : "Saved. Redeploy to show these results on the demo page.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
