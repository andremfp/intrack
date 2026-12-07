import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

function getCsp(): Map<string, string[]> {
  const config = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
  const header = config.headers
    .flatMap((entry: { headers: { key: string; value: string }[] }) => entry.headers)
    .find((h: { key: string }) => h.key === "Content-Security-Policy");
  const directives = new Map<string, string[]>();
  for (const part of (header.value as string).split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) directives.set(name, values);
  }
  return directives;
}

describe("Content-Security-Policy", () => {
  // write-excel-file zips with fflate, which compresses any sheet >= 160 KB
  // (roughly 1000+ consultations) in a Web Worker built from a blob: URL. Without
  // worker-src allowing blob:, the Excel export fails in production only.
  it("allows blob: workers so large Excel exports can be compressed", () => {
    const workerSrc = getCsp().get("worker-src");
    expect(workerSrc).toEqual(expect.arrayContaining(["'self'", "blob:"]));
  });

  it("does not widen script-src to blob:", () => {
    expect(getCsp().get("script-src")).not.toContain("blob:");
  });
});
