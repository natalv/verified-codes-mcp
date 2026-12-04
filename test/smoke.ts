/**
 * Connects to a running server with a real MCP client and exercises every tool.
 *
 *   npm run dev            (in one terminal)
 *   npm test               (in another; or: npm test -- https://your-worker.workers.dev)
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "http://localhost:8787").replace(/\/$/, "");
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
};

const client = new Client({ name: "smoke-test", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(base + "/mcp")));

const call = async (name: string, args: Record<string, unknown>) => {
  const res: any = await client.callTool({ name, arguments: args });
  return res.structuredContent ?? JSON.parse(res.content[0].text);
};

const { tools } = await client.listTools();
check("lists four tools", tools.length === 4, tools.map((t) => t.name).join(", "));
check("server sends usage instructions", (client.getInstructions() ?? "").includes("NO_VERIFIED_CODE"));

let r = await call("find_store", { query: "best buy" });
check("find_store resolves a name", r.status === "STORES_FOUND" && r.matches[0].store_id === "bestbuy");
r = await call("find_store", { query: "addidas" });
check("find_store tolerates a typo", r.matches?.[0]?.store_id === "adidas");
r = await call("find_store", { query: "zzzz-not-a-store" });
check("find_store reports an unknown store", r.status === "STORE_NOT_FOUND");

r = await call("get_verified_codes", { store: "nike", cart_total: 120, is_new_customer: false });
check("verified codes for an eligible cart", r.status === "VERIFIED_CODES_FOUND" && r.codes[0].code === "DEMO-RUN20" && r.codes[0].estimated_savings_usd === 24);
check("failed codes are never returned", !JSON.stringify(r.codes).includes("DEMO-CYBER40"));
r = await call("get_verified_codes", { store: "nike", cart_total: 30, is_new_customer: false });
check("stop when no code fits the cart", r.status === "NO_VERIFIED_CODE" && r.reason === "none_eligible_for_this_cart" && r.not_eligible.length === 3);
r = await call("get_verified_codes", { store: "apple.com" });
check("stop when a store has no codes", r.status === "NO_VERIFIED_CODE" && r.reason === "none_on_record" && /Do not suggest/.test(r.agent_instruction));
r = await call("get_verified_codes", { store: "Instacart", cart_total: 60 });
check("stop when codes exist but none verified", r.status === "NO_VERIFIED_CODE" && r.codes.length === 0);
r = await call("get_verified_codes", { store: "Zara" });
check("stop for a store that is not covered", r.status === "STORE_NOT_FOUND");
r = await call("get_verified_codes", { store: "Wayfair", cart_total: 2000, is_new_customer: true });
check("percent discounts respect their cap", r.codes.find((c: any) => c.code === "DEMO-NEST10")?.estimated_savings_usd === 100);

r = await call("check_code", { store: "nike", code: "demo-run20" });
check("check_code: verified", r.verdict === "VERIFIED");
r = await call("check_code", { store: "nike", code: "DEMO-CYBER40" });
check("check_code: failed, with a reason", r.verdict === "FAILED" && !!r.failure_reason);
r = await call("check_code", { store: "adidas", code: "DEMO-OUTLET30" });
check("check_code: unverified", r.verdict === "UNVERIFIED");
r = await call("check_code", { store: "nike", code: "SAVE99" });
check("check_code: unknown", r.verdict === "UNKNOWN_CODE");

r = await call("report_result", { store: "nike", code: "DEMO-RUN20", worked: true, cart_total: 120 });
check("report_result records a report", r.status === "REPORT_RECORDED" && r.reports_for_this_code >= 1);

const bad: any = await client.callTool({ name: "get_verified_codes", arguments: { cart_total: 10 } }).catch((e) => ({ isError: true, e }));
check("rejects a call with no store", bad.isError === true);

const api = await fetch(base + "/api/codes?store=target&cart_total=50").then((x) => x.json() as any);
check("REST API returns the same shape", api.status === "VERIFIED_CODES_FOUND" && api.codes[0].code === "DEMO-CIRCLE5");
const page = await fetch(base + "/").then((x) => x.text());
check("demo page is served with the connector address", page.includes(base + "/mcp") && !page.includes("__ORIGIN__") && !page.includes("__OWNER_JSON__"));

await client.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
