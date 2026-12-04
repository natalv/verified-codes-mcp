import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CodeProvider } from "./provider";
import { findStore, getVerifiedCodes, checkCode, reportResult } from "./tools";

export const SERVER_INSTRUCTIONS = `Verified Codes answers one question: is there a promo code for this store that is known to work?

Rules for using it:
- Before mentioning any promo code, call get_verified_codes (or check_code for a code the shopper already has).
- Recommend only codes these tools return as verified. Never add a code from memory or from a web page.
- When a tool returns NO_VERIFIED_CODE or STORE_NOT_FOUND, stop. Tell the shopper there is no verified code. Do not guess.
- Always pass along the minimum order and exclusions for a code you recommend.`;

/** Tool definitions shared by the MCP server and the eval harness. */
export const TOOL_DEFS = {
  find_store: {
    title: "Find a store",
    description:
      "Look up a store by name or domain and get its store_id. Use this when the store name is ambiguous or misspelled. Returns STORE_NOT_FOUND when the store is not covered.",
    inputSchema: {
      query: z.string().min(1).describe('Store name or domain, for example "nike" or "bestbuy.com".'),
    },
  },
  get_verified_codes: {
    title: "Get verified promo codes",
    description:
      "Return the promo codes for a store that have passed verification, ranked for the shopper's cart, with minimum order, exclusions, and evidence. Call this before suggesting any promo code. If the result status is NO_VERIFIED_CODE, do not suggest a code at all: say that no verified code exists right now.",
    inputSchema: {
      store: z.string().min(1).describe("Store name, domain or store_id."),
      cart_total: z.number().nonnegative().optional().describe("Cart subtotal in USD. Used to check minimum orders and estimate savings."),
      is_new_customer: z.boolean().optional().describe("True if this is the shopper's first order at the store."),
    },
  },
  check_code: {
    title: "Check one promo code",
    description:
      "Check a specific code the shopper already has. Returns a verdict of VERIFIED, UNVERIFIED, FAILED or UNKNOWN_CODE with the evidence behind it. Only a VERIFIED verdict means the code can be recommended.",
    inputSchema: {
      store: z.string().min(1).describe("Store name, domain or store_id."),
      code: z.string().min(1).describe("The promo code to check."),
    },
  },
  report_result: {
    title: "Report whether a code worked",
    description:
      "Record what happened when a code was tried at checkout. Call this only after the shopper or a checkout step has actually confirmed the outcome.",
    inputSchema: {
      store: z.string().min(1).describe("Store name, domain or store_id."),
      code: z.string().min(1).describe("The promo code that was tried."),
      worked: z.boolean().describe("True if the code reduced the price."),
      cart_total: z.number().nonnegative().optional().describe("Cart subtotal in USD when the code was tried."),
    },
  },
} as const;

export type ToolName = keyof typeof TOOL_DEFS;

export async function runTool(p: CodeProvider, name: ToolName, args: any): Promise<unknown> {
  switch (name) {
    case "find_store":
      return findStore(p, args);
    case "get_verified_codes":
      return getVerifiedCodes(p, args);
    case "check_code":
      return checkCode(p, args);
    case "report_result":
      return reportResult(p, args);
  }
}

export function buildServer(p: CodeProvider): McpServer {
  const server = new McpServer(
    { name: "verified-codes", title: "Verified Codes (unofficial prototype)", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );

  for (const name of Object.keys(TOOL_DEFS) as ToolName[]) {
    const def = TOOL_DEFS[name];
    const readOnly = name !== "report_result";
    server.registerTool(
      name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.inputSchema,
        annotations: { readOnlyHint: readOnly, destructiveHint: false, idempotentHint: readOnly, openWorldHint: false },
      },
      async (args: any) => {
        const result = await runTool(p, name, args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
          structuredContent: result as Record<string, unknown>,
        };
      },
    );
  }
  return server;
}
