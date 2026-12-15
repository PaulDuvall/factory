import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const WORKFLOW = ".github/workflows/verify.yml";
const text = readFileSync(WORKFLOW, "utf8");
interface Step { name?: string; uses?: string; run?: string; "working-directory"?: string; with?: Record<string, unknown> }
interface Job { name?: string; "runs-on"?: string; permissions?: unknown; environment?: unknown; steps: Step[] }
const workflow = parse(text) as { on: Record<string, unknown>; permissions: unknown; "cache-mode"?: string; jobs: Record<string, Job> };
const job = workflow.jobs["verify"] as Job;
const checkouts = job.steps.filter((s) => s.uses?.startsWith("actions/checkout@") === true);

describe("SPEC-001-R243 the factory's checks as a reusable workflow for a tenant", () => {
  it("SPEC-001-R243 is triggered only by workflow_call, with no permissions and no cache at workflow level", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_call"]);
    expect(workflow.permissions).toEqual({});
    expect(workflow["cache-mode"]).toBe("none");
  });

  it("SPEC-001-R243 has one job, verify, not checks, on a GitHub-hosted runner with only contents: read", () => {
    expect(Object.keys(workflow.jobs)).toEqual(["verify"]);
    expect(job.name ?? "verify").toBe("verify");
    expect(job["runs-on"]).toBe("ubuntu-24.04");
    expect(job.permissions).toEqual({ contents: "read" });
    expect(job.environment).toBeUndefined();
  });

  it("SPEC-001-R243 pins every action by SHA, enables no cache and references no secret", () => {
    const uses = job.steps.flatMap((s) => (s.uses === undefined ? [] : [s.uses]));
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.filter((u) => !/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(u))).toEqual([]);
    expect(uses.filter((u) => u.startsWith("actions/cache"))).toEqual([]);
    const caching = job.steps.filter((s) => s.with?.["package-manager-cache"] === true || s.with?.["enable-cache"] === true
      || (s.uses?.startsWith("actions/setup-node@") === true && s.with?.["package-manager-cache"] !== false)
      || (s.uses?.startsWith("astral-sh/setup-uv@") === true && s.with?.["enable-cache"] !== false));
    expect(caching).toEqual([]);
    expect(text).not.toMatch(/secrets\./);
  });

  it("SPEC-001-R243 checks out the tenant with full history and the factory at the commit that holds this workflow, without credentials", () => {
    expect(checkouts).toHaveLength(2);
    expect(checkouts[0]?.with).toEqual({ path: "tenant", "persist-credentials": false, "fetch-depth": 0 });
    expect(checkouts[1]?.with).toEqual({
      repository: "${{ job.workflow_repository }}",
      ref: "${{ job.workflow_sha }}",
      path: "factory",
      "persist-credentials": false,
    });
  });

  it("SPEC-001-R243 installs the tools and the factory's dependencies in the factory, then runs every check in the tenant", () => {
    const runs = job.steps.filter((s) => s.run !== undefined);
    expect(runs.map((s) => s["working-directory"])).toEqual(["factory", "tenant"]);
    expect(runs[0]?.run).toContain('scripts/ci/install-tools.sh "$RUNNER_TEMP/tools/bin"');
    expect(runs[0]?.run).toContain("npm ci --ignore-scripts");
    expect(runs[1]?.run?.trim()).toBe("node ../factory/scripts/checks.ts");
    expect(job.steps.at(-1)).toBe(runs[1]);
    const setupNode = job.steps.find((s) => s.uses?.startsWith("actions/setup-node@") === true);
    expect(setupNode?.with?.["node-version-file"]).toBe("factory/package.json");
  });
});
