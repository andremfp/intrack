import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const scripts: Record<string, string> = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"),
).scripts;

// `deno test --lock=deno.lock` silently rewrites a stale lockfile, and
// Dependabot never updates it. `--frozen` turns that drift into a failure
// (so CI catches it) and `test:rate-limit:lock` is the explicit refresh.
describe("deno.lock freshness", () => {
  it.each(["test:rate-limit", "test:quiet"])(
    "%s fails on a stale deno.lock instead of rewriting it",
    (name) => {
      expect(scripts[name]).toMatch(/deno test .*--frozen /);
      expect(scripts[name]).not.toMatch(/--frozen=false/);
    },
  );

  it("provides a script that refreshes deno.lock", () => {
    expect(scripts["test:rate-limit:lock"]).toMatch(
      /deno test .*--frozen=false .*--lock=deno\.lock/,
    );
  });
});
