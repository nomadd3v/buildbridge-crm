import { describe, expect, it } from "vitest";
import { extract, heuristicExtract, parseExtraction } from "../src/extract";

const good = {
  business: { name: " Harbor Lane Bakery ", city: "Pelican Bay" },
  fields: {
    contact: "Rosa Delgado (owner)", phone: "555-0142", email: "", address: "", website: "",
    decisionMaker: "", priority: "HOT", followUpDate: "2026-12-24",
    problems: ["no website", "no website", "", "no online ordering"], fixes: ["a", "b", "c", "d"],
  },
  summary: "Met the owner.", proposedStatus: "come_back", unsure: ["phone", "bogus", "phone"],
};

describe("parseExtraction", () => {
  it("reads JSON wrapped in prose and normalises it", () => {
    const x = parseExtraction("Here you go:\n" + JSON.stringify(good) + "\nDone.")!;
    expect(x.business.name).toBe("Harbor Lane Bakery");
    expect(x.fields.priority).toBe("hot");
    expect(x.fields.problems).toEqual(["no website", "no online ordering"]);
    expect(x.fields.fixes).toHaveLength(3);
    expect(x.proposedStatus).toBe("come_back");
    expect(x.unsure).toEqual(["phone"]);
  });
  it("blanks invalid enums and dates instead of failing", () => {
    const x = parseExtraction(JSON.stringify({ ...good, proposedStatus: "maybe", fields: { ...good.fields, priority: "lukewarm", followUpDate: "next week" } }))!;
    expect(x.fields.priority).toBe("");
    expect(x.fields.followUpDate).toBe("");
    expect(x.proposedStatus).toBe("");
  });
  it("returns null for junk or a missing shape", () => {
    expect(parseExtraction("no json here")).toBeNull();
    expect(parseExtraction("{not json}")).toBeNull();
    expect(parseExtraction(JSON.stringify({ summary: "x" }))).toBeNull();
  });
  it("treats non-array lists as empty", () => {
    const x = parseExtraction(JSON.stringify({ ...good, unsure: "phone", fields: { ...good.fields, problems: "lots" } }))!;
    expect(x.unsure).toEqual([]);
    expect(x.fields.problems).toEqual([]);
  });
});

describe("heuristicExtract", () => {
  const t = "Harbor Lane Bakery, Pelican Bay. Talked to the owner. She is interested. Her number is 555-0142, email rosa@example.com.";
  it("takes only what is literally there", () => {
    const x = heuristicExtract(t);
    expect(x.business).toEqual({ name: "Harbor Lane Bakery", city: "Pelican Bay" });
    expect(x.fields.phone).toBe("555-0142");
    expect(x.fields.email).toBe("rosa@example.com");
    expect(x.fields.website).toBe("");
    expect(x.fields.contact).toBe("");
    expect(x.fields.priority).toBe("warm");
    expect(x.summary).toBe(t);
  });
  it("reads a brush-off as cold", () => {
    expect(heuristicExtract("Owner said not interested.").fields.priority).toBe("cold");
  });
});

describe("extract", () => {
  it("falls back to the heuristic with no API key", async () => {
    const r = await extract("Gull Street Barbers, Pelican Bay. No answer.", "2026-12-15", "");
    expect(r.engine).toMatch(/^heuristic/);
    expect(r.extraction.business.name).toBe("Gull Street Barbers");
  });
});
