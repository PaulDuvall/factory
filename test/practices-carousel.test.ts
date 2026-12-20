import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// The carousel's own workflow runs every check, Chromium's included, but only after a push to main. These four need
// no display or network, so the test check runs them before main. factory-mov (1525f86) removed scenario B10, which
// page 11's stub cites, and only main's practices-carousel run (50681484879) caught it.
describe("SPEC-001-R15 the practices carousel's checks that need no display or network", () => {
  it("SPEC-001-R15 passes the carousel's schema, practices, phrasing and receipt checks", () => {
    const r = spawnSync(process.execPath, ["verify.mjs", "--only", "schema,practices,phrasing,receipt"], {
      cwd: "practices-carousel",
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(r.stdout).toContain("4/4 checks passed.");
    expect(r.status).toBe(0);
  }, 90_000);
});
