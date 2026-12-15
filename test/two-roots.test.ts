import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { COMMANDS, CheckFailure, FACTORY_ROOT, semgrepExcludes } from "../scripts/checks.ts";

// Backlog factory-vrf, slice vrf-1: the checks run in a tenant's checkout and read the factory's own files from the
// checkout that holds scripts/checks.ts. These tests run the real check script in a synthetic tenant, with stand-ins
// for the scanners that record their arguments, so they need no scanner and behave the same on macOS and Linux.

const SLOW = 30_000;
const CHECKS = join(FACTORY_ROOT, "scripts/checks.ts");
const read = (path: string) => readFileSync(path, "utf8");
const root = mkdtempSync(join(tmpdir(), "two-roots-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const bin = join(root, "bin"), log = join(root, "log");
mkdirSync(bin);
// Each call writes its name, each argument on a line of its own, and, for osv-scanner, the size of its --config file.
const STAND_IN = [
  "#!/bin/sh",
  'name=$(basename "$0")',
  '{ echo "call $name"; for a in "$@"; do echo "arg $a"; done; } >> "$LOG"',
  "prev=",
  'for a in "$@"; do',
  '  if [ "$name" = osv-scanner ] && [ "$prev" = --config ]; then echo "config-bytes $(wc -c < "$a" | tr -d " ")" >> "$LOG"; fi',
  '  prev=$a',
  "done",
  "exit 0",
  "",
].join("\n");
for (const name of ["gitleaks", "zizmor", "semgrep", "osv-scanner", "terraform", "tflint"]) writeFileSync(join(bin, name), STAND_IN, { mode: 0o755 });

const tenant = join(root, "tenant");
mkdirSync(join(tenant, "infra"), { recursive: true });
execFileSync("git", ["init", "-q"], { cwd: tenant });
writeFileSync(join(tenant, "tenant.json"), JSON.stringify({ ...(JSON.parse(read(join(FACTORY_ROOT, "tenant.json"))) as object), iac: ["infra"] }));

type Call = { name: string; args: string[]; configBytes?: number };
const calls = (): Call[] => {
  const out: Call[] = [];
  let text = "";
  try {
    text = read(log);
  } catch {
    return out;
  }
  for (const line of text.split("\n")) {
    const last = out.at(-1);
    if (line.startsWith("call ")) out.push({ name: line.slice(5), args: [] });
    else if (line.startsWith("arg ") && last) last.args.push(line.slice(4));
    else if (line.startsWith("config-bytes ") && last) last.configBytes = Number(line.slice(13));
  }
  return out;
};
const run = (check: string, ...args: string[]) => {
  rmSync(log, { force: true });
  const r = spawnSync(process.execPath, [CHECKS, check, ...args], { cwd: tenant, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env["PATH"] ?? ""}`, LOG: log } });
  return { status: r.status, stdout: r.stdout, calls: calls() };
};

describe("SPEC-001-R241 two roots: the tenant's tree, the factory's scanner configuration", () => {
  it("SPEC-001-R2 passes gitleaks the factory's .gitleaks.toml with gitleaks:allow comments off, and refuses a .gitleaksignore in the tenant, a dangling link included, before gitleaks runs", () => {
    expect(run("secrets")).toEqual({ status: 0, stdout: "", calls: [{ name: "gitleaks", args: [...COMMANDS.secrets.slice(1), "--report-path", expect.stringMatching(/report\.json$/) as string] }] });
    expect(COMMANDS.secrets).toEqual(expect.arrayContaining(["--config", join(FACTORY_ROOT, ".gitleaks.toml"), "--ignore-gitleaks-allow"]) as string[]);
    writeFileSync(join(tenant, ".gitleaksignore"), "src/a.ts:generic-api-key:1\n");
    expect(run("secrets")).toEqual({ status: 1, stdout: "CHECK secrets FAILED: .gitleaksignore\n", calls: [] });
    rmSync(join(tenant, ".gitleaksignore"));
    symlinkSync(join(root, "missing"), join(tenant, ".gitleaksignore"));
    expect(run("secrets")).toEqual({ status: 1, stdout: "CHECK secrets FAILED: .gitleaksignore\n", calls: [] });
    rmSync(join(tenant, ".gitleaksignore"));
  }, SLOW);

  it("SPEC-001-R4 runs zizmor with neither a zizmor.yml nor ignore comments, and judges deploy-cache, npm-run and replay-parity on the factory's workflows, not the tenant's", () => {
    mkdirSync(join(tenant, ".github/workflows"), { recursive: true });
    writeFileSync(join(tenant, ".github/workflows/pipeline.yml"), "on: push\njobs:\n  deploy:\n    steps:\n      - uses: actions/cache@v4\n      - run: npm run build\n");
    writeFileSync(join(tenant, "zizmor.yml"), "rules:\n  unpinned-uses:\n    disable: true\n");
    const r = run("workflows");
    expect(r).toEqual({ status: 0, stdout: "", calls: [{ name: "zizmor", args: COMMANDS.workflows.slice(1) }] });
    expect(r.calls[0]?.args).toEqual(expect.arrayContaining(["--offline", "--no-config", "--no-ignores", ".github/workflows"]) as string[]);
  }, SLOW);

  it("SPEC-001-R9 runs semgrep with every .semgrepignore ignored and the factory's patterns as --exclude, so a tenant's .semgrepignore hides nothing", () => {
    writeFileSync(join(tenant, ".semgrepignore"), "src/\n");
    mkdirSync(join(tenant, "src"), { recursive: true });
    writeFileSync(join(tenant, "src/.semgrepignore"), "*\n");
    const excludes = semgrepExcludes(read(join(FACTORY_ROOT, ".semgrepignore")));
    expect(run("sast")).toEqual({ status: 0, stdout: "", calls: [{ name: "semgrep", args: [...COMMANDS.sast.slice(1), ...excludes] }] });
    expect(COMMANDS.sast).toContain("--x-ignore-semgrepignore-files");
    expect(excludes).not.toContain("src/");
    expect(excludes).toEqual(expect.arrayContaining(["--exclude", "node_modules/", "--exclude", "scenarios/*.patch"]) as string[]);
  }, SLOW);

  it("SPEC-001-R9 turns the factory's .semgrepignore into --exclude pairs, dropping blank lines, comments and directives, and fails on the first negated pattern with its line", () => {
    expect(semgrepExcludes(":include .gitignore\n\n# comment\nbuild/\r\n*.min.js\n")).toEqual(["--exclude", "build/", "--exclude", "*.min.js"]);
    expect(semgrepExcludes("")).toEqual([]);
    expect(() => semgrepExcludes("build/\r\n!build/keep.ts\n!x\n")).toThrow(new CheckFailure("sast", ".semgrepignore line 2"));
    expect(semgrepExcludes(read(join(FACTORY_ROOT, ".semgrepignore"))).filter((a) => a !== "--exclude").every((p) => !p.startsWith("!") && !p.startsWith(":"))).toBe(true);
  });

  it("SPEC-001-R10 always gives osv-scanner one --config, an empty file when the tenant has no exceptions file, so an osv-scanner.toml beside a lockfile ignores nothing", () => {
    writeFileSync(join(tenant, "osv-scanner.toml"), '[[IgnoredVulns]]\nid = "GHSA-r5fr-rjxr-66jc"\n');
    const bare = run("sca");
    expect(bare).toMatchObject({ status: 0, stdout: "", calls: [{ name: "osv-scanner", configBytes: 0 }] });
    expect(bare.calls[0]?.args.filter((a) => a === "--config")).toHaveLength(1);
    mkdirSync(join(tenant, "specs"), { recursive: true });
    for (const file of ["specs/sca-exceptions.toml", "specs/sca-exceptions.md"]) writeFileSync(join(tenant, file), read(join(FACTORY_ROOT, file)));
    const own = run("sca");
    expect(own).toMatchObject({ status: 0, stdout: "", calls: [{ name: "osv-scanner" }] });
    const args = own.calls[0]?.args ?? [];
    expect([args.filter((a) => a === "--config").length, args[args.indexOf("--config") + 1]]).toEqual([1, "specs/sca-exceptions.toml"]);
  }, SLOW);

  it("SPEC-001-R8 runs tflint in each of the tenant's iac directories with the factory's .tflint.hcl, not one the tenant holds", () => {
    writeFileSync(join(tenant, "infra/.tflint.hcl"), 'rule "terraform_required_version" {\n  enabled = false\n}\n');
    const r = run("iac");
    expect(r.status).toBe(0);
    expect(r.calls.map((c) => c.name)).toEqual(["terraform", "terraform", "terraform", "tflint", "tflint"]);
    for (const c of r.calls.filter((x) => x.name === "tflint")) expect(c.args.slice(-2)).toEqual(["--config", join(FACTORY_ROOT, ".tflint.hcl")]);
  }, SLOW);

  it("SPEC-001-R13 judges the factory's practices, slide snapshot, scenarios and listed files from its checkout, so a tenant without them passes", () => {
    expect(run("slides")).toEqual({ status: 0, stdout: "", calls: [] });
  }, SLOW);

  it("SPEC-001-R1 runs the checks, and prints the failure line, when started through a path to the factory's checkout that holds a space and a link", () => {
    const linked = join(root, "my factory");
    symlinkSync(FACTORY_ROOT, linked);
    writeFileSync(join(tenant, ".gitleaksignore"), "x\n");
    const r = spawnSync(process.execPath, [join(linked, "scripts/checks.ts"), "secrets"], { cwd: tenant, encoding: "utf8" });
    rmSync(join(tenant, ".gitleaksignore"));
    expect([r.status, r.stdout]).toEqual([1, "CHECK secrets FAILED: .gitleaksignore\n"]);
  }, SLOW);

  it("SPEC-001-R241 the irreversible check reads the approvers file the tenant's manifest names", () => {
    const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: tenant, encoding: "utf8" });
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", join(root, "key")]);
    const pub = read(join(root, "key.pub")).split(" ").slice(0, 2).join(" ");
    const manifest = JSON.parse(read(join(tenant, "tenant.json"))) as Record<string, unknown>;
    writeFileSync(join(tenant, "tenant.json"), JSON.stringify({ ...manifest, approvers: "keys/allowed-signers" }));
    git("add", "tenant.json");
    git("-c", "gpg.format=ssh", "-c", "gpg.ssh.program=ssh-keygen", "-c", `user.signingkey=${join(root, "key")}`, "commit", "-q", "-S", "-m", "signed");
    writeFileSync(join(tenant, "plan.json"), JSON.stringify({ resource_changes: [{ address: "aws_dynamodb_table.t", type: "aws_dynamodb_table", change: { actions: ["delete", "create"] } }] }));
    // The key is in approvers.txt, which this manifest does not name, so the change is refused until the named file holds it.
    writeFileSync(join(tenant, "approvers.txt"), `t@example.invalid namespaces="git" ${pub}\n`);
    expect(run("irreversible", "plan.json")).toMatchObject({ status: 1, stdout: "CHECK irreversible FAILED: aws_dynamodb_table.t\n" });
    mkdirSync(join(tenant, "keys"));
    writeFileSync(join(tenant, "keys/allowed-signers"), `t@example.invalid namespaces="git" ${pub}\n`);
    expect(run("irreversible", "plan.json")).toMatchObject({ status: 0, stdout: "" });
  }, SLOW);
});
