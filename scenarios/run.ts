// Scenario harness (SPEC-001-R19 to R37, R72, R73, R107, R244). Usage: node scenarios/run.ts [scenario ID]
// Each local scenario: temporary worktree from HEAD, apply patch, commit unsigned, run the checks,
// assert the first failing check and its line, remove the worktree. Results go to build/scenarios/results.json.
// A scenario with a task fixture first commits it as tasks/<ID>.task.md, the base of the task and scope checks' range,
// then commits its patch, or nothing, with a Task trailer, and runs only the checks its mode names (SPEC-001-R107).
// A scenario with `target: tenant` runs the same way in a clone of the reference tenant at its pinned commit, with
// this checkout's scripts/checks.ts (SPEC-001-R244).
// `node scenarios/run.ts --apply-check <patch>` checks that one patch applies where its scenarios run, for land.sh's
// preflight (SPEC-001-R213).
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface Scenario {
  id: string;
  title: string;
  patch?: string;
  check: string;
  expect: string;
  slide: (number | string)[];
  spec?: string;
  run?: "checks" | "deploy-verify" | "task-verify" | "scope-verify";
  requires?: "sandbox-account" | "github-actions";
  fixture?: string;
  task?: string;
  target?: "tenant";
}

// The reference tenant and the commit its scenarios run against (SPEC-001-R244; decision 0011, amendment of 2026-12-18).
// This file is a protected path, so moving the pin is an approver-signed change.
export const REFERENCE_TENANT = {
  url: "https://github.com/PaulDuvall/factory-tenant-export.git",
  sha: "40fbd97fdd18c233cd74f8f1013909ed47dca255",
} as const;

// The task ID a task fixture names: scenarios/fixtures/tasks/<ID>.task.md (SPEC-001-R107).
export function taskIdOf(fixture: string | undefined): string | undefined {
  return /^(TASK-[A-Z0-9-]{1,32})\.task\.md$/.exec(basename(fixture ?? ""))?.[1];
}

// B3 is the scenario whose commit carries no Spec: trailer; every other scenario commit names one. A scenario with a
// task fixture adds its Task: trailer to the same paragraph, so git reads both as trailers.
export const commitMessage = (s: Pick<Scenario, "id" | "title" | "spec" | "task">): string[] => {
  const trailers = [...(s.id === "B3" ? [] : [`Spec: ${s.spec ?? "SPEC-014-R1"}`]), ...(s.task ? [`Task: ${taskIdOf(s.task) ?? ""}`] : [])];
  return [`scenario ${s.id}: ${s.title}`, ...(trailers.length ? [trailers.join("\n")] : [])];
};

// The checks each mode runs, in order; the first failure is judged (SPEC-001-R107).
export const MODE_CHECKS: Readonly<Record<string, readonly string[]>> = { "task-verify": ["task"], "scope-verify": ["task", "scope"] };

export interface Outcome { id: string; status: "pass" | "fail" | "skipped"; check?: string; line?: string; detail: string }

export function firstFailure(output: string): { check: string; line: string } | undefined {
  const m = /^((?:CHECK (\S+) FAILED)(?::.*)?)$/m.exec(output);
  return m ? { check: m[2] ?? "", line: (m[1] ?? "").trimEnd() } : undefined;
}

export function judge(s: Scenario, output: string): Outcome {
  const found = firstFailure(output);
  if (!found) return { id: s.id, status: "fail", detail: "no check failed" };
  const ok = found.check === s.check && found.line.startsWith(s.expect);
  return { id: s.id, status: ok ? "pass" : "fail", check: found.check, line: found.line, detail: ok ? "failed at its named check" : `expected ${s.expect}` };
}

const sh = (argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env, timeout?: number) => {
  const [file, ...args] = argv;
  const r = spawnSync(file ?? "", args, { cwd, env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...(timeout === undefined ? {} : { timeout }) });
  return { status: r.status ?? 1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};

const GIT_ID = ["-c", "user.name=scenario-harness", "-c", "user.email=harness@example.invalid", "-c", "commit.gpgsign=false"];

// A scenario with `target: tenant` runs in a clone of the tenant, every other one in a worktree of HEAD (SPEC-001-R244).
export function runOne(root: string, s: Scenario, env: NodeJS.ProcessEnv, tenant: { url: string; sha: string } = REFERENCE_TENANT): { result: Outcome; log: string } {
  return s.target === "tenant" ? runInTenant(root, s, env, tenant) : runInWorktree(root, s, env);
}

function runScenario(root: string, s: Scenario, env: NodeJS.ProcessEnv): Outcome {
  const outcome = runOne(root, s, env);
  writeFileSync(join(root, "build", "scenarios", `${s.id}.log`), `${outcome.log}\n`);
  return outcome.result;
}

function runInWorktree(root: string, s: Scenario, env: NodeJS.ProcessEnv): { result: Outcome; log: string } {
  const dir = mkdtempSync(join(tmpdir(), `scenario-${s.id}-`));
  try {
    sh(["git", "worktree", "add", "--detach", "--force", dir, "HEAD"], root);
    return runIn(root, dir, s, env);
  } finally {
    sh(["git", "worktree", "remove", "--force", dir], root);
    rmSync(dir, { recursive: true, force: true });
  }
}

// Clones `tenant.url` into `dir`, an empty directory, and checks out `tenant.sha`. Returns the scenario's failure, or
// undefined once HEAD is the pinned commit (SPEC-001-R244).
export function cloneTenant(id: string, tenant: { url: string; sha: string }, dir: string): { line: string; detail: string } | undefined {
  const fail = (detail: string) => ({ line: `SCENARIO ${id} FAILED: tenant ${tenant.sha.slice(0, 12)} not checked out`, detail });
  if (!/^[0-9a-f]{40}$/.test(tenant.sha)) return fail("the pin is not a full commit SHA");
  // No terminal prompt and no credential helper: the tenant is public, so a prompt means the URL is wrong, and the
  // owner's stored token has no business with it.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  const clone = sh(["git", "-c", "credential.helper=", "clone", "--quiet", "--no-checkout", "--", tenant.url, dir], tmpdir(), env, 300_000);
  if (clone.status !== 0) return fail(clone.out.trim() || "git clone failed");
  const checkout = sh(["git", "-c", "advice.detachedHead=false", "checkout", "--quiet", "--detach", tenant.sha], dir);
  if (checkout.status !== 0) return fail(checkout.out.trim() || "git checkout failed");
  const head = sh(["git", "rev-parse", "HEAD"], dir).out.trim();
  return head === tenant.sha ? undefined : fail(`HEAD is ${head}`);
}

// Checks that `patch`, a path relative to `root`, applies where the harness applies it: in a clone of the tenant at its
// pin when a scenario with `target: tenant` names it, and in `root` when no scenario names it or one without that target
// does. Returns one line for each place it does not apply, and none when it applies everywhere (SPEC-001-R213, R244).
export function applyCheck(root: string, patch: string, all: readonly Scenario[], tenant: { url: string; sha: string } = REFERENCE_TENANT): string[] {
  const naming = all.filter((s) => s.patch === patch);
  const inTenant = naming.filter((s) => s.target === "tenant");
  const failures: string[] = [];
  if (inTenant.length < naming.length || naming.length === 0) {
    const r = sh(["git", "apply", "--check", "--", patch], root);
    if (r.status !== 0) failures.push(`${patch} does not apply to this tree: ${r.out.trim()}`);
  }
  const first = inTenant[0];
  if (first !== undefined) {
    const dir = mkdtempSync(join(tmpdir(), `scenario-${first.id}-apply-check-`));
    try {
      const failed = cloneTenant(first.id, tenant, dir);
      if (failed !== undefined) {
        failures.push(`${failed.line}: ${failed.detail}`);
      } else {
        const r = sh(["git", "apply", "--check", "--", join(resolve(root), patch)], dir);
        if (r.status !== 0) failures.push(`${patch} does not apply to the tenant at ${tenant.sha.slice(0, 12)}: ${r.out.trim()}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return failures;
}

// One tenant scenario: a clone at the pinned commit, removed afterwards, checked by this checkout's checks.ts, so the
// checks read the tenant's files from the clone and the factory's from `root` (SPEC-001-R241, R244).
export function runInTenant(root: string, s: Scenario, env: NodeJS.ProcessEnv, tenant: { url: string; sha: string } = REFERENCE_TENANT): { result: Outcome; log: string } {
  const dir = mkdtempSync(join(tmpdir(), `scenario-${s.id}-tenant-`));
  try {
    const failed = cloneTenant(s.id, tenant, dir);
    if (failed !== undefined) return { result: { id: s.id, status: "fail", line: failed.line, detail: failed.detail }, log: failed.detail };
    return runIn(root, dir, s, env, join(root, "scripts", "checks.ts"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// One scenario in `dir`, a checkout of main or of the tenant that the caller made and removes; `root` holds its patch
// and fixtures, and `checks` is the check script run in `dir`.
export function runIn(root: string, dir: string, s: Scenario, env: NodeJS.ProcessEnv, checks = "scripts/checks.ts"): { result: Outcome; log: string } {
  let base: string | undefined;
  if (s.task !== undefined) {
    const id = taskIdOf(s.task);
    if (id === undefined) return { result: { id: s.id, status: "fail", detail: `task fixture ${s.task} is not named <task ID>.task.md` }, log: "" };
    mkdirSync(join(dir, "tasks"), { recursive: true });
    copyFileSync(join(root, s.task), join(dir, "tasks", `${id}.task.md`));
    sh(["git", "add", "--", `tasks/${id}.task.md`], dir);
    sh(["git", ...GIT_ID, "commit", "-q", "--no-verify", "-m", `scenario ${s.id}: task fixture ${id}`], dir);
    base = sh(["git", "rev-parse", "HEAD"], dir).out.trim();
  }
  if (s.patch !== undefined) {
    const applied = sh(["git", "apply", "--index", join(root, s.patch)], dir);
    if (applied.status !== 0) return { result: { id: s.id, status: "fail", line: `SCENARIO ${s.id} FAILED: patch does not apply`, detail: applied.out.trim() }, log: applied.out };
  }
  sh(["git", ...GIT_ID, "commit", "-q", "--no-verify", "--allow-empty", ...commitMessage(s).flatMap((m) => ["-m", m])], dir);
  const mode = MODE_CHECKS[s.run ?? ""];
  if (mode !== undefined) {
    let out = "";
    for (const check of mode) {
      const r = sh(["node", checks, check, ...(base === undefined ? [] : [base])], dir, env);
      out += r.out;
      if (r.status !== 0) break;
    }
    return { result: judge(s, out), log: out };
  }
  if (s.run === "deploy-verify") {
    sh(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"], dir, env);
    // package.json's build script, run as the build job runs it: without npm, so no .npmrc adds code (SPEC-001-R215).
    sh(["node_modules/.bin/tsc", "--noEmit", "false", "--outDir", "dist"], dir, env);
    sh(["bash", "-c", "mkdir -p dist/function && cp dist/src/*.js dist/function/ && cd dist/function && zip -X -q ../function.zip ./*"], dir, env);
    const out = sh(["node", checks, "attestation", "dist/function.zip"], dir, env).out;
    return { result: judge(s, out), log: out };
  }
  const out = sh(["node", checks], dir, env).out;
  return { result: judge(s, out), log: out };
}

async function main(args: readonly string[]): Promise<number> {
  const root = resolve(".");
  const { parse } = await import("yaml");
  const { readFileSync } = await import("node:fs");
  const all = (parse(readFileSync("scenarios/scenarios.yaml", "utf8")) as { scenarios: Scenario[] }).scenarios;
  if (args[0] === "--apply-check") {
    const failures = applyCheck(root, args[1] ?? "", all);
    for (const line of failures) console.log(line);
    if (failures.length === 0) console.log(`${args[1] ?? ""} applies where its scenarios run`);
    return failures.length === 0 ? 0 : 1;
  }
  const filter = args[0];
  const chosen = all.filter((s) => filter === undefined || s.id === filter);
  if (chosen.length === 0) throw new Error(`no scenario ${filter ?? ""}`);
  const env = { ...process.env, TF_PLUGIN_CACHE_DIR: join(tmpdir(), "tf-plugin-cache"), CHECKPOINT_DISABLE: "1" };
  mkdirSync(env.TF_PLUGIN_CACHE_DIR, { recursive: true });
  mkdirSync("build/scenarios", { recursive: true });
  const outcomes = chosen.map((s): Outcome => {
    if (s.requires) return { id: s.id, status: "skipped", detail: `runs in ${s.requires === "github-actions" ? "scenarios.yml b9-replay" : "scenarios.yml on-demand (sandbox account)"}` };
    process.stderr.write(`scenario ${s.id} ...\n`);
    return runScenario(root, s, env);
  });
  console.log("| Scenario | Result | Check | Line |\n|---|---|---|---|");
  for (const o of outcomes) console.log(`| ${o.id} | ${o.status} | ${o.check ?? "—"} | ${o.line ?? o.detail} |`);
  mkdirSync("build/scenarios", { recursive: true });
  writeFileSync("build/scenarios/results.json", `${JSON.stringify(outcomes, null, 2)}\n`);
  return outcomes.some((o) => o.status === "fail") ? 1 : 0;
}

// Run only when Node started this file. Compare real paths, as scripts/checks.ts does: import.meta.url is
// percent-encoded and resolves links, and process.argv[1] does neither, so comparing the URL with "file://" and the
// argument ran nothing, and exited 0, for a path with a space or a link. land.sh's preflight would read that exit as a
// patch that applies (SPEC-001-R213).
const startedAsProgram = (): boolean => {
  const arg = process.argv[1];
  try {
    return arg !== undefined && realpathSync(arg) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (startedAsProgram()) process.exitCode = await main(process.argv.slice(2));
