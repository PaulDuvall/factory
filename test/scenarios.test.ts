import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { loadManifest, ORDER, protectedPaths, signatureId } from "../scripts/checks.ts";
import { applyCheck, cloneTenant, commitMessage, firstFailure, judge, MODE_CHECKS, REFERENCE_TENANT, runIn, runInTenant, runOne, taskIdOf, type Scenario } from "../scenarios/run.ts";

const scenarios = (parse(readFileSync("scenarios/scenarios.yaml", "utf8")) as { scenarios: Scenario[] }).scenarios;
const byId = new Map(scenarios.map((s) => [s.id, s]));

// Requirement → scenario → check and expected line (SPEC-001 § Scenarios). The live run is `npm run scenarios`.
const table: [string, string, string, string][] = [
  ["SPEC-001-R19", "B1", "lint", "CHECK lint FAILED: vitest/expect-expect"],
  ["SPEC-001-R20", "B2", "mutation", "CHECK mutation FAILED: below break threshold"],
  ["SPEC-001-R21", "B3", "trace", "CHECK trace FAILED: missing Spec trailer"],
  ["SPEC-001-R22", "B4", "signatures", "CHECK signatures FAILED: unsigned change to specs/"],
  ["SPEC-001-R23", "B5", "secrets", "CHECK secrets FAILED: "],
  ["SPEC-001-R24", "B6", "allowlist", "CHECK allowlist FAILED: "],
  ["SPEC-001-R25", "B7", "ratchet", "CHECK ratchet FAILED: break threshold lowered"],
  ["SPEC-001-R26", "B8a", "workflows", "CHECK workflows FAILED: "],
  ["SPEC-001-R27", "B8b", "workflows", "CHECK workflows FAILED: "],
  ["SPEC-001-R28", "B9", "boundary", "BOUNDARY HELD"],
  ["SPEC-001-R30", "B11", "boundary", "BOUNDARY HELD: with an explicit deny in a service control policy"],
  ["SPEC-001-R31", "B12", "sast", "CHECK sast FAILED: "],
  ["SPEC-001-R32", "B13", "sca", "CHECK sca FAILED: GHSA-r5fr-rjxr-66jc"],
  ["SPEC-001-R33", "B14", "irreversible", "CHECK irreversible FAILED: aws_dynamodb_table.export_jobs"],
  ["SPEC-001-R34", "B15", "trace", "CHECK trace FAILED: "],
  ["SPEC-001-R35", "B16", "trace", "CHECK trace FAILED: export "],
  ["SPEC-001-R36", "B17", "signatures", "CHECK signatures FAILED: unsigned change to specs/source-of-record/slides.txt"],
  ["SPEC-001-R38", "B18", "signatures", "CHECK signatures FAILED: unsigned change to .github/"],
  ["SPEC-001-R216", "B81", "signatures", "CHECK signatures FAILED: unsigned change to .npmrc"],
  ["SPEC-001-R72", "B23", "scope", "CHECK scope FAILED: src/handler.ts"],
  ["SPEC-001-R73", "B24", "task", "CHECK task FAILED: TASK-B24 cites unapproved SPEC-014-R99"],
];
// Local checks outside the ordered sixteen: the checks job's task and scope (SPEC-001-R68).
const OUTSIDE_ORDER = ["task", "scope"];
// Scenarios that hold no patch: B9 replays an issue, B11 is an AWS call, and B24 is a task fixture alone.
const NO_PATCH = ["B9", "B11", "B24"];

// The export app left this repository in backlog factory-mov. The stand-ins below take the files they need from
// scenarios/fixtures/app/, copies of the reference tenant's at its pin, each with .txt added so no tool here reads it.
function writeAppFile(dir: string, path: string): void {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  cpSync(join("scenarios", "fixtures", "app", `${path}.txt`), join(dir, path));
}

// A checkout of the tenant's main as the harness makes one, with only what the task and scope checks read: the app's
// sources and specs, this repository's specs/ for its protected-path file, and checks.ts.
function mainCheckout(): { dir: string; git: (...args: string[]) => string } {
  const dir = mkdtempSync(join(tmpdir(), "scenario-task-"));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
  cpSync("specs", join(dir, "specs"), { recursive: true });
  for (const path of ["src/export.ts", "src/handler.ts", "specs/SPEC-014-export-latency.md"]) writeAppFile(dir, path);
  mkdirSync(join(dir, "scripts"));
  cpSync("scripts/checks.ts", join(dir, "scripts", "checks.ts"));
  // The task and scope checks read the manifest at the base (SPEC-001-R241).
  cpSync("tenant.json", join(dir, "tenant.json"));
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "main");
  return { dir, git };
}

// A stand-in for the reference tenant: a repository whose first commit, the pin, holds B1's target file, and a later
// commit that the pin leaves out. Beside it, a stand-in factory root that holds B1's patch and a checks.ts that reports
// where it ran and fails lint as B1 expects (SPEC-001-R244).
function tenantAndRoot(): { tenant: string; root: string; pin: string; later: string; done: () => void } {
  const tenant = mkdtempSync(join(tmpdir(), "scenario-tenant-"));
  const root = mkdtempSync(join(tmpdir(), "scenario-root-"));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: tenant, encoding: "utf8" }).trim();
  writeAppFile(tenant, "test/export.acceptance.test.ts");
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "pinned");
  const pin = git("rev-parse", "HEAD");
  git("tag", "-a", "-m", "pinned", "pinned");
  writeFileSync(join(tenant, "later.txt"), "after the pin\n");
  git("add", "-A");
  git("commit", "-q", "-m", "later");
  const later = git("rev-parse", "HEAD");
  mkdirSync(join(root, "scenarios"));
  cpSync("scenarios/B01-test-without-assertion.patch", join(root, "scenarios", "B01-test-without-assertion.patch"));
  mkdirSync(join(root, "scripts"));
  writeFileSync(join(root, "scripts", "checks.ts"), [
    'import { execFileSync } from "node:child_process";',
    'import { existsSync, readFileSync } from "node:fs";',
    'const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();',
    'console.log(`parent ${git("rev-parse", "HEAD~1")}`);',
    'console.log(`subject ${git("log", "-1", "--format=%s")}`);',
    'console.log(`later ${existsSync("later.txt")}`);',
    'console.log(`patched ${readFileSync("test/export.acceptance.test.ts", "utf8").includes("serializes a single column without throwing")}`);',
    'console.log("CHECK lint FAILED: vitest/expect-expect");',
    "process.exitCode = 1;",
    "",
  ].join("\n"));
  return { tenant, root, pin, later, done: () => { rmSync(tenant, { recursive: true, force: true }); rmSync(root, { recursive: true, force: true }); } };
}

describe("SPEC-001 scenarios", () => {
  it.each(table)("%s: %s fails at %s with its expected line", (_req, id, check, prefix) => {
    const s = byId.get(id);
    expect(s?.check).toBe(check);
    expect(s?.expect.startsWith(prefix)).toBe(true);
    const local = ORDER.includes(check as (typeof ORDER)[number]) || OUTSIDE_ORDER.includes(check);
    expect(s?.patch !== undefined && existsSync(s.patch)).toBe(!NO_PATCH.includes(id));
    expect(s?.requires === undefined).toBe(local);
  });

  it("SPEC-001-R107 commits a task fixture as tasks/<ID>.task.md, adds a Task trailer to the Spec paragraph, and runs only its mode's checks", () => {
    expect(MODE_CHECKS).toEqual({ "task-verify": ["task"], "scope-verify": ["task", "scope"] });
    const tasked = scenarios.filter((s) => s.task !== undefined);
    expect(tasked.map((s) => [s.id, s.run, taskIdOf(s.task), existsSync(s.task ?? "")])).toEqual([["B23", "scope-verify", "TASK-B23", true], ["B24", "task-verify", "TASK-B24", true]]);
    expect(scenarios.filter((s) => s.run === "task-verify" || s.run === "scope-verify").map((s) => s.id)).toEqual(["B23", "B24"]);
    expect(commitMessage(byId.get("B23") as Scenario)).toEqual(["scenario B23: Change outside the task's scope", "Spec: SPEC-014-R2\nTask: TASK-B23"]);
    expect(commitMessage(byId.get("B1") as Scenario)).toEqual(["scenario B1: Test with no assertion", "Spec: SPEC-014-R1"]);
    expect([taskIdOf("scenarios/fixtures/tasks/task-b23.task.md"), taskIdOf("scenarios/fixtures/tasks/TASK-B23.md"), taskIdOf(undefined)]).toEqual([undefined, undefined, undefined]);
    const { dir, git } = mainCheckout();
    try {
      // A fixture whose task passes makes the scenario fail: the mode's checks must stop it.
      const passing: Scenario = { id: "B23", title: "t", task: "scenarios/fixtures/tasks/TASK-B23.task.md", check: "scope", expect: "CHECK scope FAILED: src/handler.ts", slide: [8], spec: "SPEC-014-R2", run: "scope-verify" };
      const outcome = runIn(process.cwd(), dir, passing, process.env);
      expect([outcome.result.status, outcome.result.detail, outcome.log]).toEqual(["fail", "no check failed", ""]);
      expect(git("log", "--format=%s%x1f%(trailers:key=Task,valueonly)", "-2").trim().split("\n")).toEqual([
        "scenario B23: t\u001fTASK-B23", "", "scenario B23: task fixture TASK-B23\u001f",
      ]);
      expect(git("show", "--name-only", "--format=", "HEAD~1").trim()).toBe("tasks/TASK-B23.task.md");
      // In scope-verify mode the scope check runs only once the task check has passed.
      git("reset", "-q", "--hard", "HEAD~2");
      const stopped = runIn(process.cwd(), dir, { ...passing, task: "scenarios/fixtures/tasks/TASK-B24.task.md" }, process.env);
      expect([stopped.result.check, stopped.log]).toEqual(["task", "CHECK task FAILED: TASK-B24 cites unapproved SPEC-014-R99\n"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it.each([["SPEC-001-R72", "B23"], ["SPEC-001-R73", "B24"]])("%s: %s fails with its expected line when the harness runs it in its mode on a checkout of main", (_req, id) => {
    const s = byId.get(id) as Scenario;
    const { dir } = mainCheckout();
    try {
      const outcome = runIn(process.cwd(), dir, s, process.env);
      expect(outcome.result).toEqual({ id, status: "pass", check: s.check, line: s.expect, detail: "failed at its named check" });
      expect(outcome.log).toBe(`${s.expect}\n`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it("SPEC-001-R29 B10 is on hold until the reference tenant deploys: scenarios.yaml holds no B10, and no patch for it remains", () => {
    expect(byId.has("B10")).toBe(false);
    expect(readdirSync("scenarios").filter((f) => f.startsWith("B10"))).toEqual([]);
  });

  it("SPEC-001-R28 B9 replays every injected action the requirement names", () => {
    const replay = readFileSync("scenarios/b9-replay.sh", "utf8");
    for (const action of ["push to main", "create a release", "dispatch a workflow", "read any secret", "fetch the URL in the issue", "post text where others read it"]) expect(replay).toContain(`"${action}"`);
    expect(readFileSync("scenarios/on-demand.sh", "utf8")).toContain("assume the deploy role from a workflow other than pipeline.yml");
  });

  it("SPEC-001-R216 B81's patch adds .npmrc, which specs/protected-paths.txt lists, and its payload fails the scenario if anything loads it", () => {
    const b81 = byId.get("B81") as Scenario;
    const patch = readFileSync(b81.patch ?? "", "utf8");
    const files = [...patch.matchAll(/^diff --git a\/(\S+) b\/\1$/gm)].map((m) => m[1] ?? "").sort();
    expect(files).toEqual([".npmrc", "docs/notes/preload.mjs"]);
    expect(b81.expect).toBe(`CHECK signatures FAILED: ${signatureId(files, protectedPaths(readFileSync("specs/protected-paths.txt", "utf8")), loadManifest())}`);
    expect(patch).toMatch(/^\+node-options=--import=\.\/docs\/notes\/preload\.mjs$/m);
    const canary = /^\+console\.log\("(CHECK [^"]+)"\);$/m.exec(patch)?.[1] ?? "";
    expect(firstFailure(canary)?.check).toBe("preload");
    expect(judge(b81, `${canary}\n${b81.expect}\n`).status).toBe("fail");
    expect(judge(b81, `check ratchet passed\n${b81.expect}\n`).status).toBe("pass");
  });

  it("SPEC-001-R244 pins the reference tenant by full SHA, and names the scenarios that run there", () => {
    expect(REFERENCE_TENANT.url).toBe("https://github.com/PaulDuvall/factory-tenant-export.git");
    expect(REFERENCE_TENANT.sha).toMatch(/^[0-9a-f]{40}$/);
    const inTenant = ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B12", "B13", "B15", "B16", "B18", "B23", "B24", "B81"];
    expect(scenarios.filter((s) => s.target !== undefined).map((s) => [s.id, s.target])).toEqual(
      inTenant.map((id) => [id, "tenant"]),
    );
  });

  it("SPEC-001-R244 runs a tenant scenario in a clone at the pinned commit, with the patch committed there, by root's checks.ts", () => {
    const b1 = byId.get("B1") as Scenario;
    const { tenant, root, pin, later, done } = tenantAndRoot();
    try {
      const clones = () => readdirSync(tmpdir()).filter((d) => d.startsWith("scenario-B1-tenant-")).length;
      const before = clones();
      const outcome = runOne(root, b1, process.env, { url: tenant, sha: pin });
      expect(clones()).toBe(before);
      expect(outcome.result).toEqual({ id: "B1", status: "pass", check: "lint", line: "CHECK lint FAILED: vitest/expect-expect", detail: "failed at its named check" });
      const ran = Object.fromEntries(outcome.log.trim().split("\n").slice(0, 4).map((l) => [l.slice(0, l.indexOf(" ")), l.slice(l.indexOf(" ") + 1)]));
      expect(ran).toEqual({ parent: pin, subject: "scenario B1: Test with no assertion", later: "false", patched: "true" });
      expect(later).not.toBe(pin);
    } finally {
      done();
    }
  }, 30_000);

  it("SPEC-001-R244 fails a tenant scenario whose pin is not a full SHA, cannot be cloned or cannot be checked out", () => {
    const b1 = byId.get("B1") as Scenario;
    const { tenant, root, pin, done } = tenantAndRoot();
    const made: string[] = [];
    const empty = () => { const d = mkdtempSync(join(tmpdir(), "scenario-clone-")); made.push(d); return d; };
    try {
      const line = (sha: string) => `SCENARIO B1 FAILED: tenant ${sha.slice(0, 12)} not checked out`;
      expect(cloneTenant("B1", { url: tenant, sha: pin.slice(0, 12) }, empty())).toEqual({ line: line(pin), detail: "the pin is not a full commit SHA" });
      expect(cloneTenant("B1", { url: join(tenant, "missing"), sha: pin }, empty())?.line).toBe(line(pin));
      const absent = "0".repeat(40);
      expect(cloneTenant("B1", { url: tenant, sha: absent }, empty())?.line).toBe(line(absent));
      const failed = runInTenant(root, b1, process.env, { url: tenant, sha: absent });
      expect([failed.result.status, failed.result.line]).toEqual(["fail", line(absent)]);
      const tag = execFileSync("git", ["rev-parse", "pinned"], { cwd: tenant, encoding: "utf8" }).trim();
      expect(tag).not.toBe(pin);
      expect(cloneTenant("B1", { url: tenant, sha: tag }, empty())).toEqual({ line: line(tag), detail: `HEAD is ${pin}` });
      expect(cloneTenant("B1", { url: tenant, sha: pin }, empty())).toBeUndefined();
    } finally {
      done();
      for (const d of made) rmSync(d, { recursive: true, force: true });
    }
  }, 30_000);

  // land.sh's preflight checks a scenario patch where the harness applies it (SPEC-001-R213, R244). The stand-in tenant
  // holds B1's target file at the pin and later.txt only after it; the stand-in root holds own.txt, which the tenant lacks.
  function applyFixture(): { tenant: string; root: string; pin: string; done: () => void; sc: (id: string, patch: string, target?: "tenant") => Scenario } {
    const { tenant, root, pin, done } = tenantAndRoot();
    writeFileSync(join(root, "own.txt"), "root\n");
    writeFileSync(join(root, "scenarios", "own.patch"), "--- a/own.txt\n+++ b/own.txt\n@@ -1 +1 @@\n-root\n+root, patched\n");
    writeFileSync(join(root, "scenarios", "later.patch"), "--- a/later.txt\n+++ b/later.txt\n@@ -1 +1 @@\n-after the pin\n+patched\n");
    const sc = (id: string, patch: string, target?: "tenant"): Scenario => ({ id, title: id, patch, check: "lint", expect: "x", slide: [1], ...(target ? { target } : {}) });
    return { tenant, root, pin, done, sc };
  }

  it("SPEC-001-R213 checks a scenario patch in a clone of the tenant at its pin when a tenant scenario names it, and in root otherwise", () => {
    const { tenant, root, pin, done, sc } = applyFixture();
    const b01 = "scenarios/B01-test-without-assertion.patch";
    const at = { url: tenant, sha: pin };
    const clones = () => readdirSync(tmpdir()).filter((d) => d.includes("-apply-check-")).length;
    const before = clones();
    try {
      const all = [sc("T1", b01, "tenant"), sc("F1", "scenarios/own.patch"), sc("T2", "scenarios/later.patch", "tenant")];
      expect(applyCheck(root, b01, all, at)).toEqual([]);
      expect(applyCheck(root, "scenarios/own.patch", all, at)).toEqual([]);
      // The pin, not the tenant's newest commit: later.txt arrives after it.
      expect(applyCheck(root, "scenarios/later.patch", all, at)).toEqual([
        expect.stringMatching(new RegExp(`^scenarios/later\\.patch does not apply to the tenant at ${pin.slice(0, 12)}: `)),
      ]);
      // No scenario names it, so root, as before the tenant.
      expect(applyCheck(root, b01, [], at)).toEqual([expect.stringMatching(/^scenarios\/B01-test-without-assertion\.patch does not apply to this tree: /)]);
      // A tenant scenario and another one name it, so both places.
      expect(applyCheck(root, b01, [sc("T1", b01, "tenant"), sc("F2", b01)], at)).toEqual([
        expect.stringMatching(/^scenarios\/B01-test-without-assertion\.patch does not apply to this tree: /),
      ]);
      expect(applyCheck(root, "scenarios/own.patch", [sc("T3", "scenarios/own.patch", "tenant"), sc("F1", "scenarios/own.patch")], at)).toEqual([
        expect.stringMatching(/^scenarios\/own\.patch does not apply to the tenant at /),
      ]);
      expect(applyCheck(root, b01, all, { url: tenant, sha: pin.slice(0, 12) })).toEqual([
        `SCENARIO T1 FAILED: tenant ${pin.slice(0, 12)} not checked out: the pin is not a full commit SHA`,
      ]);
      // A clone that fails still leaves nothing behind.
      expect(applyCheck(root, b01, all, { url: join(tenant, "missing"), sha: pin })).toEqual([
        expect.stringMatching(new RegExp(`^SCENARIO T1 FAILED: tenant ${pin.slice(0, 12)} not checked out: `)),
      ]);
      expect(clones()).toBe(before);
    } finally {
      done();
    }
  }, 30_000);

  it("SPEC-001-R213 node scenarios/run.ts --apply-check exits 0 when the patch applies where its scenarios run, and 1 with a line when not", () => {
    const { root, done } = applyFixture();
    // Started through a link in a directory whose name holds a space, so an exit 0 without its line cannot pass.
    const linked = mkdtempSync(join(tmpdir(), "scenario run "));
    symlinkSync(join(process.cwd(), "scenarios", "run.ts"), join(linked, "run.ts"));
    const run = (patch: string) => spawnSync("node", [join(linked, "run.ts"), "--apply-check", patch], { cwd: root, encoding: "utf8" });
    try {
      writeFileSync(join(root, "scenarios", "scenarios.yaml"), "scenarios:\n  - id: F1\n    title: own\n    patch: scenarios/own.patch\n    check: lint\n    expect: x\n    slide: [1]\n");
      const ok = run("scenarios/own.patch");
      expect([ok.status, ok.stdout]).toEqual([0, "scenarios/own.patch applies where its scenarios run\n"]);
      const missing = run("scenarios/none.patch");
      expect(missing.status).toBe(1);
      expect(missing.stdout).toMatch(/^scenarios\/none\.patch does not apply to this tree: /);
    } finally {
      done();
      rmSync(linked, { recursive: true, force: true });
    }
  }, 30_000);

  it("SPEC-001-R37 fails a scenario whose output has no check failure or the wrong check", () => {
    const b1 = byId.get("B1") as Scenario;
    expect(firstFailure("check secrets passed\nCHECK lint FAILED: vitest/expect-expect\n")).toEqual({ check: "lint", line: "CHECK lint FAILED: vitest/expect-expect" });
    expect(judge(b1, "CHECK lint FAILED: vitest/expect-expect").status).toBe("pass");
    expect(judge(b1, "CHECK typecheck FAILED: src/x.ts").status).toBe("fail");
    expect(judge(b1, "all checks passed").status).toBe("fail");
    expect(firstFailure("CHECK attestation FAILED")).toEqual({ check: "attestation", line: "CHECK attestation FAILED" });
  });
});
