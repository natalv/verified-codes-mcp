/**
 * The one seam in this project.
 *
 * Everything above this file (tools, MCP server, REST API, eval) talks to a
 * CodeProvider and nothing else. SampleCodeProvider serves invented data.
 * A production provider would call a real verification engine and return the
 * same shapes.
 */
import { STORES } from "./data/stores";
import type { Store, Feedback } from "./types";

export interface CodeProvider {
  /** "sample" or "live". Passed through on every response so agents and people know what they are looking at. */
  readonly source: "sample" | "live";
  listStores(): Promise<Store[]>;
  getStore(id: string): Promise<Store | null>;
  recordFeedback(f: Feedback): Promise<{ accepted: boolean; reports_for_code: number }>;
}

// Kept in memory, so reports reset whenever the Worker isolate recycles.
// A real provider would write to the verification pipeline instead.
const feedbackLog: Feedback[] = [];

export class SampleCodeProvider implements CodeProvider {
  readonly source = "sample" as const;

  async listStores() {
    return STORES;
  }

  async getStore(id: string) {
    return STORES.find((s) => s.id === id) ?? null;
  }

  async recordFeedback(f: Feedback) {
    feedbackLog.push(f);
    if (feedbackLog.length > 500) feedbackLog.shift();
    const reports_for_code = feedbackLog.filter((x) => x.store_id === f.store_id && x.code === f.code).length;
    return { accepted: true, reports_for_code };
  }
}

export const provider: CodeProvider = new SampleCodeProvider();
