/**
 * Tool logic, free of any transport. The MCP server, the REST API and the
 * eval harness all call these four functions.
 */
import type { CodeProvider } from "./provider";
import type { Code, Store } from "./types";

export const STOP_INSTRUCTION =
  "Do not suggest, guess or recall any promo code for this store. Tell the shopper there is no verified code right now.";

const SAMPLE_NOTICE =
  "Sample data from an unofficial prototype. Codes are invented and carry a DEMO- prefix; they will not work at a real checkout.";

const norm = (v: string) => v.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[^a-z0-9]/g, "");

function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

function matchScore(query: string, store: Store): number {
  const q = norm(query);
  if (!q) return 0;
  const keys = [store.id, store.name, store.domain, ...store.aliases].map(norm);
  let best = 0;
  for (const k of keys) {
    if (k === q) return 1;
    if (q.length >= 3 && (k.startsWith(q) || q.startsWith(k))) best = Math.max(best, 0.85);
    else if (q.length >= 4 && (k.includes(q) || q.includes(k))) best = Math.max(best, 0.75);
    else {
      const sim = 1 - levenshtein(q, k) / Math.max(q.length, k.length);
      if (sim >= 0.75) best = Math.max(best, sim * 0.9);
    }
  }
  return best;
}

const passRate = (c: Code) => (c.evidence.cart_tests ? c.evidence.cart_tests_passed / c.evidence.cart_tests : 0);

function storeSummary(s: Store) {
  return {
    store_id: s.id,
    name: s.name,
    domain: s.domain,
    category: s.category,
    verified_code_count: s.codes.filter((c) => c.status === "verified").length,
    live_listing_url: `https://simplycodes.com/store/${s.domain}`,
  };
}

function describeDiscount(c: Code): string {
  const d = c.discount;
  if (d.type === "percent") return `${d.value}% off${d.max_savings ? ` (up to $${d.max_savings})` : ""}`;
  if (d.type === "fixed") return `$${d.value} off`;
  return "Free shipping";
}

function estimateSavings(c: Code, cartTotal?: number): number | null {
  if (cartTotal === undefined) return null;
  const d = c.discount;
  if (d.type === "fixed") return Math.min(d.value, cartTotal);
  if (d.type === "percent") {
    const raw = (cartTotal * d.value) / 100;
    return Math.round(Math.min(raw, d.max_savings ?? raw) * 100) / 100;
  }
  return null; // free shipping: value depends on the store's shipping fee
}

function codeView(c: Code, cartTotal?: number) {
  return {
    code: c.code,
    offer: c.title,
    discount: describeDiscount(c),
    estimated_savings_usd: estimateSavings(c, cartTotal),
    minimum_order_usd: c.min_order,
    exclusions: c.exclusions,
    new_customers_only: c.new_customers_only,
    expires: c.expires,
    last_verified: c.last_verified,
    evidence: {
      cart_tests_passed: `${c.evidence.cart_tests_passed} of ${c.evidence.cart_tests}`,
      pass_rate: Math.round(passRate(c) * 100) / 100,
      community_confirmations: c.evidence.community_confirmations,
    },
  };
}

async function resolveStore(p: CodeProvider, query: string) {
  const stores = await p.listStores();
  const ranked = stores
    .map((s) => ({ s, score: matchScore(query, s) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  // Only auto-resolve a confident match; a loose match is offered as a suggestion.
  if (top && top.score >= 0.85 && (ranked.length === 1 || ranked[1].score < top.score)) return { store: top.s, ranked };
  return { store: null, ranked };
}

function storeNotFound(p: CodeProvider, query: string, ranked: { s: Store }[]) {
  return {
    status: "STORE_NOT_FOUND" as const,
    query,
    did_you_mean: ranked.slice(0, 3).map((x) => storeSummary(x.s)),
    agent_instruction:
      "This store is not covered, so nothing is known about its codes. " + STOP_INSTRUCTION,
    data_source: p.source,
  };
}

// ── find_store ───────────────────────────────────────────────────────────────

export async function findStore(p: CodeProvider, args: { query: string }) {
  const stores = await p.listStores();
  const matches = stores
    .map((s) => ({ s, score: matchScore(args.query, s) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (!matches.length) return storeNotFound(p, args.query, []);
  return {
    status: "STORES_FOUND" as const,
    query: args.query,
    matches: matches.map((m) => ({ ...storeSummary(m.s), match_confidence: Math.round(m.score * 100) / 100 })),
    data_source: p.source,
  };
}

// ── get_verified_codes ───────────────────────────────────────────────────────

export async function getVerifiedCodes(
  p: CodeProvider,
  args: { store: string; cart_total?: number; is_new_customer?: boolean },
) {
  const { store, ranked } = await resolveStore(p, args.store);
  if (!store) return storeNotFound(p, args.store, ranked);

  const verified = store.codes.filter((c) => c.status === "verified");
  const base = {
    store: storeSummary(store),
    cart_total_usd: args.cart_total ?? null,
    is_new_customer: args.is_new_customer ?? null,
    data_source: p.source,
    ...(p.source === "sample" ? { notice: SAMPLE_NOTICE } : {}),
  };

  if (!verified.length) {
    const others = store.codes.length;
    return {
      status: "NO_VERIFIED_CODE" as const,
      reason: "none_on_record" as const,
      detail: others
        ? `${others} code(s) are on record for ${store.name}, but none passed verification.`
        : `No codes are on record for ${store.name}.`,
      codes: [],
      agent_instruction: STOP_INSTRUCTION,
      ...base,
    };
  }

  const eligible: Code[] = [];
  const notEligible: { code: string; offer: string; why: string }[] = [];
  for (const c of verified) {
    if (c.new_customers_only && args.is_new_customer === false) {
      notEligible.push({ code: c.code, offer: c.title, why: "New customers only." });
    } else if (args.cart_total !== undefined && args.cart_total < c.min_order) {
      const gap = Math.round((c.min_order - args.cart_total) * 100) / 100;
      notEligible.push({ code: c.code, offer: c.title, why: `Needs a $${c.min_order} minimum. Add $${gap} to qualify.` });
    } else {
      eligible.push(c);
    }
  }

  if (!eligible.length) {
    return {
      status: "NO_VERIFIED_CODE" as const,
      reason: "none_eligible_for_this_cart" as const,
      detail: `${store.name} has verified codes, but none apply to this cart.`,
      codes: [],
      not_eligible: notEligible,
      agent_instruction:
        "No verified code applies to this cart. Explain why using not_eligible. Do not suggest any other code.",
      ...base,
    };
  }

  eligible.sort((a, b) => {
    const sa = estimateSavings(a, args.cart_total) ?? -1;
    const sb = estimateSavings(b, args.cart_total) ?? -1;
    if (args.cart_total !== undefined && sa !== sb) return sb - sa;
    return passRate(b) - passRate(a) || b.evidence.community_confirmations - a.evidence.community_confirmations;
  });

  const caveats: string[] = [];
  if (args.cart_total === undefined) caveats.push("No cart total given, so minimum orders were not checked. Confirm the minimum before recommending a code.");
  if (args.is_new_customer === undefined && eligible.some((c) => c.new_customers_only))
    caveats.push("Some codes are for new customers only. Ask whether this is a first order.");
  if (eligible.some((c) => c.exclusions.length))
    caveats.push("Savings estimates assume the whole cart qualifies. Check exclusions against what is in the cart.");

  return {
    status: "VERIFIED_CODES_FOUND" as const,
    ranked_by: args.cart_total !== undefined ? "estimated savings for this cart" : "cart-test pass rate",
    codes: eligible.map((c) => codeView(c, args.cart_total)),
    not_eligible: notEligible,
    caveats,
    agent_instruction:
      "Recommend only codes from this list, and mention the minimum order and exclusions. Do not add codes from memory.",
    ...base,
  };
}

// ── check_code ───────────────────────────────────────────────────────────────

export async function checkCode(p: CodeProvider, args: { store: string; code: string }) {
  const { store, ranked } = await resolveStore(p, args.store);
  if (!store) return storeNotFound(p, args.store, ranked);

  const wanted = args.code.trim().toUpperCase();
  const hit = store.codes.find((c) => c.code.toUpperCase() === wanted);
  const base = { store: storeSummary(store), code: wanted, data_source: p.source };

  if (!hit) {
    return {
      verdict: "UNKNOWN_CODE" as const,
      detail: `There is no record of "${wanted}" at ${store.name}. It has never been tested, so nothing supports it.`,
      agent_instruction: "Treat this code as unverified. Do not tell the shopper it works. Offer get_verified_codes instead.",
      ...base,
    };
  }
  if (hit.status === "verified") {
    return { verdict: "VERIFIED" as const, ...codeView(hit), agent_instruction: "Safe to recommend, with its minimum order and exclusions.", ...base };
  }
  if (hit.status === "failed") {
    return {
      verdict: "FAILED" as const,
      offer: hit.title,
      failure_reason: hit.failure_reason,
      last_tested: hit.last_verified,
      evidence: { cart_tests_passed: `${hit.evidence.cart_tests_passed} of ${hit.evidence.cart_tests}` },
      agent_instruction: "Tell the shopper this code does not work and why. Offer get_verified_codes for alternatives.",
      ...base,
    };
  }
  return {
    verdict: "UNVERIFIED" as const,
    offer: hit.title,
    detail: "Seen, but not enough passing tests to verify it.",
    last_tested: hit.last_verified,
    evidence: {
      cart_tests_passed: `${hit.evidence.cart_tests_passed} of ${hit.evidence.cart_tests}`,
      community_confirmations: hit.evidence.community_confirmations,
    },
    agent_instruction: "Do not present this as a working code. If you mention it, say it is unverified and may fail.",
    ...base,
  };
}

// ── report_result ────────────────────────────────────────────────────────────

export async function reportResult(
  p: CodeProvider,
  args: { store: string; code: string; worked: boolean; cart_total?: number },
) {
  const { store, ranked } = await resolveStore(p, args.store);
  if (!store) return storeNotFound(p, args.store, ranked);
  const code = args.code.trim().toUpperCase();
  const res = await p.recordFeedback({
    store_id: store.id,
    code,
    worked: args.worked,
    cart_total: args.cart_total,
    at: new Date().toISOString(),
  });
  return {
    status: "REPORT_RECORDED" as const,
    store: storeSummary(store),
    code,
    worked: args.worked,
    reports_for_this_code: res.reports_for_code,
    note:
      p.source === "sample"
        ? "Recorded in memory for this demo. In production this would feed the verification pipeline as a low-trust signal."
        : "Recorded.",
    data_source: p.source,
  };
}
