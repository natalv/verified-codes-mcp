import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildServer, TOOL_DEFS } from "./mcp";
import { provider } from "./provider";
import { findStore, getVerifiedCodes, checkCode, reportResult } from "./tools";
import { OWNER } from "./config";
import evalResults from "./eval-results.json";
import pageHtml from "./page.html";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS },
  });

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const num = (v: string | null) => (v === null || v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v));
const bool = (v: string | null) => (v === null || v === "" ? undefined : v === "true" || v === "1");

async function handleMcp(request: Request): Promise<Response> {
  // Stateless: a fresh server and transport per request, so it runs on any
  // number of Worker isolates with no session storage.
  if (request.method !== "POST") {
    return json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. This server is stateless; use POST." }, id: null }, 405);
  }
  const server = buildServer(provider);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return withCors(await transport.handleRequest(request));
}

async function handleApi(url: URL, request: Request): Promise<Response> {
  const q = url.searchParams;
  switch (url.pathname) {
    case "/api/stores": {
      const stores = await provider.listStores();
      return json({
        data_source: provider.source,
        stores: stores.map((s) => ({
          store_id: s.id,
          name: s.name,
          domain: s.domain,
          category: s.category,
          verified_code_count: s.codes.filter((c) => c.status === "verified").length,
        })),
      });
    }
    case "/api/find": {
      const query = q.get("q");
      if (!query) return json({ error: "Add ?q=<store name or domain>." }, 400);
      return json(await findStore(provider, { query }));
    }
    case "/api/codes": {
      const store = q.get("store");
      if (!store) return json({ error: "Add ?store=<name, domain or store_id>." }, 400);
      return json(await getVerifiedCodes(provider, { store, cart_total: num(q.get("cart_total")), is_new_customer: bool(q.get("is_new_customer")) }));
    }
    case "/api/check": {
      const store = q.get("store");
      const code = q.get("code");
      if (!store || !code) return json({ error: "Add ?store=<store>&code=<code>." }, 400);
      return json(await checkCode(provider, { store, code }));
    }
    case "/api/report": {
      if (request.method !== "POST") return json({ error: "Use POST with a JSON body: { store, code, worked, cart_total? }." }, 405);
      let body: any;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Body must be JSON." }, 400);
      }
      if (typeof body?.store !== "string" || typeof body?.code !== "string" || typeof body?.worked !== "boolean")
        return json({ error: "Body needs store (string), code (string) and worked (boolean)." }, 400);
      return json(await reportResult(provider, { store: body.store, code: body.code, worked: body.worked, cart_total: typeof body.cart_total === "number" ? body.cart_total : undefined }));
    }
    case "/api/tools":
      return json(Object.entries(TOOL_DEFS).map(([name, d]) => ({ name, title: d.title, description: d.description })));
    default:
      return json({ error: "No such endpoint.", endpoints: ["/api/stores", "/api/find?q=", "/api/codes?store=", "/api/check?store=&code=", "POST /api/report", "/mcp"] }, 404);
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    try {
      if (url.pathname === "/mcp") return await handleMcp(request);
      if (url.pathname.startsWith("/api/")) return await handleApi(url, request);
      if (url.pathname === "/eval-results.json") return json(evalResults);
      if (url.pathname === "/health") return json({ ok: true, data_source: provider.source });
      if (url.pathname === "/" || url.pathname === "/index.html") {
        const html = pageHtml
          .replaceAll("__ORIGIN__", url.origin)
          .replace("__OWNER_JSON__", JSON.stringify(OWNER).replace(/</g, "\\u003c"));
        return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
      }
      return json({ error: "Not found." }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  },
};
