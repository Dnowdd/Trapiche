import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { READS, WRITES } from "@/components/developer/endpoints";

const ROOT = join(__dirname, "../../app/api/v1");
const CATCH_ALL = "[[...path]]/route.ts";

function served() {
  return readdirSync(ROOT, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("route.ts") && file !== CATCH_ALL)
    .flatMap((file) => {
      const path = file
        .replace(/\/route\.ts$/, "")
        .replace(/\[(\w+)\]/g, "{$1}");
      const source = readFileSync(join(ROOT, file), "utf8");
      return [
        ...source.matchAll(
          /export (?:const|(?:async )?function) (GET|POST|PUT|PATCH|DELETE)\b/g,
        ),
      ].map(([, method]) => `${method} /${path}`);
    })
    .sort();
}

const documented = [
  ...READS.map((r) => `GET ${r.path}`),
  ...WRITES.flatMap((w) => w.methods.map((m) => `${m} ${w.path}`)),
].sort();

describe("API docs", () => {
  it("list exactly the routes that exist", () => {
    expect(served().length).toBeGreaterThan(30);
    expect(documented).toEqual(served());
  });
});
