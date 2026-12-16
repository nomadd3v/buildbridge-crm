// Turns a visit transcript into structured lead fields.
// Two engines: Claude (when ANTHROPIC_API_KEY is set) and a small heuristic
// fallback that never invents anything, so the route still works offline.
import Anthropic from "@anthropic-ai/sdk";
import { EXTRACT_MODEL, EXTRACT_SYSTEM_BLOCK } from "./prompt";

export type Priority = "hot" | "warm" | "cold" | "";
export type VisitStatus =
  | "come_back" | "dmu_unavailable" | "dropped_folder" | "not_interested" | "no_answer" | "already_customer" | "";
export type FieldKey =
  | "contact" | "phone" | "email" | "address" | "website" | "problems" | "fixes"
  | "decisionMaker" | "priority" | "followUpDate" | "summary" | "proposedStatus";

export interface Extraction {
  business: { name: string; city: string };
  fields: {
    contact: string; phone: string; email: string; address: string; website: string;
    problems: string[]; fixes: string[]; decisionMaker: string; priority: Priority; followUpDate: string;
  };
  summary: string;
  proposedStatus: VisitStatus;
  unsure: FieldKey[];
}

const MAX_PROBLEMS = 6;
const MAX_FIXES = 3;
const PRIORITIES: readonly Priority[] = ["hot", "warm", "cold", ""];
const STATUSES: readonly VisitStatus[] = [
  "come_back", "dmu_unavailable", "dropped_folder", "not_interested", "no_answer", "already_customer", "",
];
const FIELD_KEYS: readonly FieldKey[] = [
  "contact", "phone", "email", "address", "website", "problems", "fixes",
  "decisionMaker", "priority", "followUpDate", "summary", "proposedStatus",
];

/** Parse the model's reply. Tolerates prose around the JSON; returns null when unusable. */
export function parseExtraction(text: string): Extraction | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let obj: unknown;
  try { obj = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (!isObj(obj) || !isObj(obj["business"]) || !isObj(obj["fields"])) return null;
  const b = obj["business"];
  const f = obj["fields"];
  const priority = str(f["priority"]).toLowerCase() as Priority;
  const status = str(obj["proposedStatus"]).toLowerCase() as VisitStatus;
  const date = str(f["followUpDate"]);
  return {
    business: { name: str(b["name"]), city: str(b["city"]) },
    fields: {
      contact: str(f["contact"]), phone: str(f["phone"]), email: str(f["email"]),
      address: str(f["address"]), website: str(f["website"]),
      problems: strList(f["problems"], MAX_PROBLEMS), fixes: strList(f["fixes"], MAX_FIXES),
      decisionMaker: str(f["decisionMaker"]),
      priority: PRIORITIES.includes(priority) ? priority : "",
      followUpDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    },
    summary: str(obj["summary"]),
    proposedStatus: STATUSES.includes(status) ? status : "",
    unsure: [...new Set(Array.isArray(obj["unsure"]) ? obj["unsure"].map(str) : [])]
      .filter((k): k is FieldKey => FIELD_KEYS.includes(k as FieldKey)),
  };
}

/**
 * No-key fallback: pull only what is literally in the text (phone, email,
 * website, a slate "Business, Town." opening) and keep the transcript as the
 * summary. Everything it can't see stays blank for the rep to fill.
 */
export function heuristicExtract(transcript: string): Extraction {
  const t = transcript.trim();
  const phone = t.match(/(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]\d{4}\b/)?.[0] ?? "";
  const email = t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? "";
  const website = email ? "" : (t.match(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|net|org|biz|us)\b/i)?.[0] ?? "");
  const slate = t.match(/^([A-Z][\w'&. -]{1,60}?),\s*([A-Z][\w .'-]{1,40}?)[.!\n]/);
  const lower = t.toLowerCase();
  const priority: Priority =
    /not interested|no thanks|happy with (their|the) site/.test(lower) ? "cold"
      : /interested|wants a quote|send (her|him|them) a quote/.test(lower) ? "warm" : "";
  return {
    business: { name: slate?.[1].trim() ?? "", city: slate?.[2].trim() ?? "" },
    fields: {
      contact: "", phone, email, address: "", website, problems: [], fixes: [],
      decisionMaker: "", priority, followUpDate: "",
    },
    summary: t,
    proposedStatus: "",
    unsure: priority ? ["priority"] : [],
  };
}

export interface ExtractResult { extraction: Extraction; engine: string }

/** Claude when a key is present, otherwise (or on any failure) the heuristic. */
export async function extract(transcript: string, today: string, apiKey = process.env.ANTHROPIC_API_KEY): Promise<ExtractResult> {
  if (!apiKey) return { extraction: heuristicExtract(transcript), engine: "heuristic (no API key)" };
  try {
    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: EXTRACT_MODEL,
      max_tokens: 1024,
      system: [{ type: "text", text: EXTRACT_SYSTEM_BLOCK, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: `Today's date: ${today}\n\nTranscript:\n${transcript}` }],
    });
    if (msg.stop_reason === "max_tokens" || msg.stop_reason === "refusal") throw new Error(`stop_reason ${msg.stop_reason}`);
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = parseExtraction(text);
    if (!parsed) throw new Error("unparseable model reply");
    return { extraction: parsed, engine: EXTRACT_MODEL };
  } catch (e) {
    return { extraction: heuristicExtract(transcript), engine: `heuristic (Claude failed: ${(e as Error).message.slice(0, 80)})` };
  }
}

function isObj(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v); }
function str(v: unknown): string { return typeof v === "string" ? v.trim() : ""; }
function strList(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const s = str(item);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
