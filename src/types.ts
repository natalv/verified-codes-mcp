export type CodeStatus = "verified" | "unverified" | "failed";

export type Discount =
  | { type: "percent"; value: number; max_savings?: number }
  | { type: "fixed"; value: number }
  | { type: "free_shipping"; value: 0 };

export interface Evidence {
  cart_tests: number;
  cart_tests_passed: number;
  community_confirmations: number;
}

export interface Code {
  code: string;
  title: string;
  discount: Discount;
  status: CodeStatus;
  /** Minimum cart subtotal in USD. 0 means no minimum. */
  min_order: number;
  exclusions: string[];
  new_customers_only: boolean;
  evidence: Evidence;
  /** ISO timestamp of the most recent verification attempt. */
  last_verified: string;
  expires: string | null;
  failure_reason: string | null;
}

export interface Store {
  id: string;
  name: string;
  domain: string;
  category: string;
  aliases: string[];
  codes: Code[];
}

export interface Feedback {
  store_id: string;
  code: string;
  worked: boolean;
  cart_total?: number;
  at: string;
}
