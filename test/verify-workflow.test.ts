import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const WORKFLOW = ".github/workflows/verify.yml";
const text = readFileSync(WORKFLOW, "utf8");
interface Step { name?: string; uses?: string; run?: string; "working-directory"?: string; with?: Record<string, unknown> }
type Job = Record<string, unknown> & { steps: Step[] };
const workflow = parse(text) as { on: unknown; permissions: unknown; "cache-mode"?: string; jobs: Record<string, Job> };
const job = workflow.jobs["verify"] as Job;
const action = (uses: string | undefined): string => uses?.split("@")[0] ?? "";
const INSTALL = [
  'scripts/ci/install-tools.sh "$RUNNER_TEMP/tools/bin"',
  'echo "$RUNNER_TEMP/tools/bin" >> "$GITHUB_PATH"',
  "npm ci --ignore-scripts --no-audit --no-fund",
  "",
].join("\n");

describe("SPEC-001-R243 the factory's checks as a reusable workflow for a tenant", () => {
  it("SPEC-001-R243 is triggered only by workflow_call, with no inputs, secrets or outputs, and no permissions or cache at workflow level", () => {
    expect(workflow.on).toEqual({ workflow_call: null });
    expect(workflow.permissions).toEqual({});
    expect(workflow["cache-mode"]).toBe("none");
  });

  it("SPEC-001-R243 has one job, verify, not checks, on ubuntu-24.04 with only contents: read and no environment, env, condition or continue-on-error", () => {
    expect(Object.keys(workflow.jobs)).toEqual(["verify"]);
    expect(Object.keys(job).sort()).toEqual(["permissions", "runs-on", "steps", "timeout-minutes"]);
    expect(job["runs-on"]).toBe("ubuntu-24.04");
    expect(job["permissions"]).toEqual({ contents: "read" });
    const extra = job.steps.flatMap((s, i) => Object.keys(s).filter((k) => !["name", "uses", "with", "run", "working-directory"].includes(k)).map((k) => `${i}:${k}`));
    expect(extra).toEqual([]);
  });

  it("SPEC-001-R243 pins every action by SHA and references no secret", () => {
    const uses = job.steps.flatMap((s) => (s.uses === undefined ? [] : [s.uses]));
    expect(uses).toHaveLength(4);
    expect(uses.filter((u) => !/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(u))).toEqual([]);
    expect(text).not.toMatch(/\bsecrets\b/);
  });

  it("SPEC-001-R243 checks out the tenant and the factory at the called commit without credentials, installs in the factory, and runs every check in the tenant last", () => {
    expect(job.steps.map((s) => ({ action: action(s.uses), with: s.with, run: s.run, dir: s["working-directory"] }))).toEqual([
      { action: "actions/checkout", with: { path: "tenant", "persist-credentials": false, "fetch-depth": 0 }, run: undefined, dir: undefined },
      {
        action: "actions/checkout",
        with: { repository: "${{ job.workflow_repository }}", ref: "${{ job.workflow_sha }}", path: "factory", "persist-credentials": false },
        run: undefined,
        dir: undefined,
      },
      { action: "actions/setup-node", with: { "node-version-file": "factory/package.json", "package-manager-cache": false }, run: undefined, dir: undefined },
      { action: "astral-sh/setup-uv", with: { version: "0.11.32", "enable-cache": false }, run: undefined, dir: undefined },
      { action: "", with: undefined, run: INSTALL, dir: "factory" },
      { action: "", with: undefined, run: "node ../factory/scripts/checks.ts", dir: "tenant" },
    ]);
  });
});
