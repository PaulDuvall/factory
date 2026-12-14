import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { git, lines, runScript, scratchDir, tempRepo, TIMEOUT, writeFiles, type TempRepo as Repo } from "./helpers/temp-repo.ts";

// SPEC-001-R242: infra/sandbox is the tenant stack and infra/factory the factory stack, and
// scripts/bootstrap/split-stacks.sh moves the tenant's seven resources between their states once. The script runs in a
// temporary clone whose HEAD is its origin/main, with stand-ins for aws and terraform on PATH. The terraform stand-in
// keeps each stack's state as a JSON file and moves resources with jq; docs/notes/factory-stk.md records the same run
// against Terraform's own state commands. Nothing reaches AWS.
const script = "scripts/bootstrap/split-stacks.sh";
const SEVEN = [
  "aws_dynamodb_table.export_jobs", "aws_cloudwatch_log_group.export", "aws_iam_role.export_lambda", "aws_iam_role_policy.export_lambda_logs",
  "aws_iam_role_policy_attachment.export_lambda_xray", "aws_iam_policy.export_lambda_boundary", "aws_lambda_function.export",
];
const FACTORY_ONLY = ["aws_iam_role.deploy", "aws_kms_key.sandbox"];
const ACCOUNT = "111111111111";
const HASH = "c29tZSBoYXNo+/=";

const stubAws = [
  "#!/usr/bin/env bash",
  'printf "aws %s | %s\\n" "${AWS_PROFILE:-}" "$*" >> "$STUB_DIR/calls"',
  '[ -z "${STUB_NO_CREDS:-}" ] || { echo "The SSO session has expired" >&2; exit 255; }',
  'echo "$STUB_ACCOUNT"',
  "",
].join("\n");

// terraform: with -chdir=infra/<dir>, the backend's state is STUB_DIR/state-<dir>.json. state mv, run without -chdir,
// works on the files it names, as Terraform's -state and -state-out do. A plan's JSON comes from STUB_DIR/plan-<dir>.json.
const stubTerraform = [
  "#!/usr/bin/env bash",
  'printf "terraform %s | %s\\n" "${AWS_PROFILE:-}" "$*" >> "$STUB_DIR/calls"',
  'dir=""',
  'case "${1:-}" in -chdir=infra/*) dir="${1#-chdir=infra/}"; shift ;; esac',
  'remote="$STUB_DIR/state-$dir.json"',
  "pick='[.resources[] | select(.mode == \"managed\" and (.type + \".\" + .name) == $a)]'",
  "drop='del(.resources[] | select(.mode == \"managed\" and (.type + \".\" + .name) == $a)) | .serial += 1'",
  'case "$1 ${2:-}" in',
  '  "init "*) echo "Terraform has been successfully initialized!" ;;',
  '  "state pull") if [ -f "$remote" ]; then cat "$remote"; fi ;;',
  '  "state push")',
  '    shift 2; [ "$1" != -force ] || { [ -z "${STUB_FORCE_FAILS:-}" ] || { echo "Error: state lock" >&2; exit 1; }; shift; }',
  '    if [ "${STUB_PUSH_FAILS:-}" = "$dir" ]; then echo "Error acquiring the state lock" >&2; exit 1; fi',
  '    cp "$1" "$remote" ;;',
  '  "state rm") shift 2; for a in "$@"; do jq --arg a "$a" "$drop" "$remote" > "$remote.new" && mv "$remote.new" "$remote"; done ;;',
  '  "state mv")',
  '    src="${3#-state=}"; out="${4#-state-out=}"; a="$5"',
  '    [ -f "$out" ] || echo \'{"version":4,"serial":0,"lineage":"new","resources":[]}\' > "$out"',
  '    jq --arg a "$a" "$pick" "$src" > moving.json',
  '    jq --slurpfile m moving.json \'.resources += $m[0] | .serial += 1\' "$out" > out.new && mv out.new "$out"',
  '    jq --arg a "$a" "$drop" "$src" > src.new && mv src.new "$src" ;;',
  '  "plan "*)',
  '    for a in "$@"; do case "$a" in -out=*) echo "$dir" > "${a#-out=}" ;; esac; done',
  '    if [ "${STUB_PLAN_FAILS:-}" = "$dir" ]; then echo "Error: AccessDenied" >&2; exit 1; fi',
  '    echo "planned $dir" ;;',
  '  "show "*)',
  '    if [ "$2" = -json ]; then cat "$STUB_DIR/plan-$dir.json" 2>/dev/null || echo \'{"resource_changes":[{"change":{"actions":["no-op"]}}]}\'',
  '    else echo "Saved plan of $dir"; fi ;;',
  "esac",
  "",
].join("\n");

const resource = (address: string) => {
  const [type = "", name = ""] = address.split(".");
  const attributes: Record<string, string> = { id: name };
  if (type === "aws_lambda_function") Object.assign(attributes, { filename: "../../dist/function.zip", source_code_hash: HASH });
  return { mode: "managed", type, name, provider: 'provider["registry.terraform.io/hashicorp/aws"]', instances: [{ schema_version: 0, attributes }] };
};
const state = (addresses: string[]) => ({ version: 4, serial: 41, lineage: "factory-lineage", outputs: {}, resources: addresses.map(resource) });
const managed = (file: string): string[] => existsSync(file)
  ? (JSON.parse(readFileSync(file, "utf8")) as { resources: { mode: string; type: string; name: string }[] }).resources
    .filter((r) => r.mode === "managed").map((r) => `${r.type}.${r.name}`)
  : [];

describe("SPEC-001-R242 the tenant stack holds the export app's seven resources, and split-stacks.sh moves them once", () => {
  const scratch = scratchDir("split-stacks-");

  function makeRepo(factory: string[] = [...FACTORY_ONLY, ...SEVEN], tenant?: string[]): Repo {
    // The session's own AWS and Terraform variables would reach the script, so they are dropped, as aws-setup's test does.
    const repo = tempRepo(scratch(), {
      drop: /^(AWS_|TF_|GIT_|SSH_AUTH_SOCK$|STUB_)/, stubs: { aws: stubAws, terraform: stubTerraform },
      env: { SANDBOX_PROFILE: "sbx", STUB_ACCOUNT: ACCOUNT },
      files: { [script]: readFileSync(script, "utf8"), "infra/factory/versions.tf": "# stand-in\n", "infra/sandbox/versions.tf": "# stand-in\n" },
    });
    writeFileSync(join(repo.stub, "state-factory.json"), JSON.stringify(state(factory)));
    if (tenant) writeFileSync(join(repo.stub, "state-sandbox.json"), JSON.stringify({ ...state(tenant), lineage: "tenant-lineage" }));
    return repo;
  }
  const run = (repo: Repo, input = "", env: NodeJS.ProcessEnv = {}) => {
    rmSync(join(repo.stub, "calls"), { force: true });
    const r = runScript(repo, join(repo.work, script), [], { input, env });
    return { ...r, calls: lines(join(repo.stub, "calls")) };
  };
  const summary = (stdout: string) => stdout.slice(stdout.indexOf("--- split-stacks.sh summary")).trimEnd().split("\n");
  const writes = (calls: string[]) => calls.filter((c) => / state (mv|push|rm) | (apply|destroy|import)\b/.test(c));
  const emptyPlan = (repo: Repo, dir: string) => writeFileSync(join(repo.stub, `plan-${dir}.json`), '{"resource_changes":[]}');

  it("SPEC-001-R242 defines exactly the seven in infra/sandbox, reads the key by its alias, and keeps each stack's state object", () => {
    const tf = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".tf")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
    const resources = (text: string) => [...text.matchAll(/^resource "(\w+)" "(\w+)"/gm)].map((m) => `${m[1]}.${m[2]}`);
    const tenant = tf("infra/sandbox");
    const factory = tf("infra/factory");
    expect(resources(tenant).sort()).toEqual([...SEVEN].sort());
    expect(resources(factory).filter((r) => SEVEN.includes(r))).toEqual([]);
    expect(resources(factory)).toEqual(expect.arrayContaining(["aws_kms_key.sandbox", "aws_kms_alias.sandbox", "aws_iam_role.deploy", "aws_iam_user.break_glass"]));
    expect(tenant).toMatch(/data "aws_kms_alias" "sandbox" \{\n\s+name = "alias\/who-gets-the-keys-sandbox"\n\}/);
    expect(tenant).not.toMatch(/aws_kms_key\.|aws_iam_role\.(deploy|triage|probe|producer|break_glass)\b/);
    expect(/key\s+= "([^"]+)"/.exec(readFileSync("infra/sandbox/versions.tf", "utf8"))?.[1]).toBe("sandbox/tenant/terraform.tfstate");
    expect(/key\s+= "([^"]+)"/.exec(readFileSync("infra/factory/versions.tf", "utf8"))?.[1]).toBe("sandbox/terraform.tfstate");
    // The script moves exactly those seven.
    const list = /\nmoved="([^"]+)"\n/.exec(readFileSync(script, "utf8"))?.[1] ?? "";
    expect(list.split(/\s+/)).toEqual(SEVEN);
    // The factory's policies name the tenant's function, table, role, boundary and key alias as strings, so each string
    // must be the name the tenant stack gives that resource, or a rename there leaves a policy naming nothing.
    const local = (text: string, name: string) => new RegExp(`\\n\\s+${name}\\s+= "([^"]+)"`).exec(text)?.[1];
    for (const name of ["function_name", "role_path"]) expect([name, local(factory, name)]).toEqual([name, local(tenant, name)]);
    const named = (type: string, name: string) => new RegExp(`resource "${type}" "${name}" \\{\\n\\s+name\\s+= "([^"]+)"`).exec(tenant)?.[1];
    const role = named("aws_iam_role", "export_lambda");
    const boundary = named("aws_iam_policy", "export_lambda_boundary");
    const table = named("aws_dynamodb_table", "export_jobs");
    expect([role, boundary, table].every(Boolean)).toBe(true);
    expect(factory).toContain(`:role\${local.role_path}${role ?? ""}"`);
    expect(factory).toContain(`:policy\${local.role_path}${boundary ?? ""}"`);
    expect(factory).toContain(`:table/${table ?? ""}"`);
    expect(/resource "aws_kms_alias" "sandbox" \{\n\s+name\s+= "([^"]+)"/.exec(factory)?.[1]).toBe("alias/who-gets-the-keys-sandbox");
  });

  it("SPEC-001-R242 moves the seven after one yes, writing the tenant's state first, then plans both stacks and applies nothing", () => {
    const repo = makeRepo();
    const r = run(repo, "y\n");
    expect(r.status).toBe(0);
    expect(managed(join(repo.stub, "state-sandbox.json")).sort()).toEqual([...SEVEN].sort());
    expect(managed(join(repo.stub, "state-factory.json"))).toEqual(FACTORY_ONLY);
    expect(r.stdout).toContain("Go ahead? [y/N]");
    const at = (start: string) => r.calls.findIndex((c) => c.startsWith(start));
    const order = [
      "aws sbx | sts get-caller-identity --query Account --output text",
      `terraform sbx | -chdir=infra/factory init -input=false -reconfigure -lockfile=readonly -backend-config=bucket=who-gets-the-keys-tfstate-${ACCOUNT}-us-east-1-an`,
      `terraform sbx | -chdir=infra/sandbox init -input=false -reconfigure -lockfile=readonly -backend-config=bucket=who-gets-the-keys-tfstate-${ACCOUNT}-us-east-1-an`,
      "terraform sbx | -chdir=infra/factory state pull",
      "terraform sbx | -chdir=infra/sandbox state pull",
      "terraform  | state mv -state=factory.tfstate -state-out=sandbox.tfstate aws_dynamodb_table.export_jobs aws_dynamodb_table.export_jobs",
      "terraform sbx | -chdir=infra/sandbox state push ",
      "terraform sbx | -chdir=infra/factory state push ",
      "terraform sbx | -chdir=infra/factory plan -input=false -out=",
      "terraform sbx | -chdir=infra/sandbox plan -input=false -out=",
    ];
    const positions = order.map((start) => [start, at(start)] as const);
    expect(positions.filter(([, i]) => i < 0)).toEqual([]);
    expect(positions.map(([, i]) => i)).toEqual([...positions.map(([, i]) => i)].sort((a, b) => a - b));
    expect(r.calls.filter((c) => c.includes(" state mv "))).toHaveLength(7);
    expect(r.calls.find((c) => c.includes("-chdir=infra/sandbox plan "))?.endsWith(` -var artifact_sha256=${HASH}`)).toBe(true);
    expect(r.calls.filter((c) => /\b(apply|destroy|import)\b| -force/.test(c))).toEqual([]);
    // The saved states stay, readable only by the owner, and hold the states as they were before the move.
    const saved = /^Both states are saved in (\S+)\.$/m.exec(r.stdout)?.[1] ?? "";
    expect(statSync(saved).mode & 0o777).toBe(0o700);
    expect(managed(join(saved, "factory.tfstate"))).toEqual([...FACTORY_ONLY, ...SEVEN]);
    expect(readFileSync(join(saved, "sandbox.tfstate"), "utf8")).toBe("");
    // The summary: its result, the commit and each stack's plan, with no account ID (SPEC-001-R225).
    const head = git(repo, "rev-parse", "HEAD");
    expect(summary(r.stdout)).toEqual([
      "--- split-stacks.sh summary: paste this to the agent ---", "result: done", `commit: ${head.slice(0, 10)}`,
      "state: moved the seven to infra/sandbox", "infra/factory plan: no changes", "infra/sandbox plan: no changes",
      expect.stringMatching(/^saved states: \S+split-stacks-saved\.\w+$/), "---",
    ]);
    expect(summary(r.stdout).join("\n")).not.toMatch(/(^|[^0-9A-Za-z])\d{12}([^0-9A-Za-z]|$)/);

    // A rerun finds the states split, moves nothing and only plans.
    const again = run(repo);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain("infra/sandbox's state already holds the seven resources, and infra/factory's none. Nothing to move.");
    expect(writes(again.calls)).toEqual([]);
    expect(again.calls.filter((c) => c.includes(" plan "))).toHaveLength(2);
    expect(summary(again.stdout)).toContain("state: already split, nothing moved");
  }, TIMEOUT);

  it("SPEC-001-R242 keeps the split and names the updates when a plan only updates", () => {
    const repo = makeRepo();
    writeFileSync(join(repo.stub, "plan-factory.json"), '{"resource_changes":[{"change":{"actions":["update"]}},{"change":{"actions":["read"]}}]}');
    const r = run(repo, "y\n");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("Review the updates above: this run applied none of them.");
    expect(summary(r.stdout)).toContain("infra/factory plan: 1 update(s), nothing created or deleted");
    expect(managed(join(repo.stub, "state-sandbox.json"))).toHaveLength(7);
  }, TIMEOUT);

  it("SPEC-001-R242 puts both states back when a plan creates or deletes a resource after the move", () => {
    const repo = makeRepo();
    const before = readFileSync(join(repo.stub, "state-factory.json"), "utf8");
    writeFileSync(join(repo.stub, "plan-sandbox.json"), '{"resource_changes":[{"change":{"actions":["delete","create"]}}]}');
    const r = run(repo, "y\n");
    expect(r.status).toBe(1);
    expect(r.out).toContain("A plan creates or deletes resources, so both states were put back as they were.");
    expect(readFileSync(join(repo.stub, "state-factory.json"), "utf8")).toBe(before);
    expect(managed(join(repo.stub, "state-sandbox.json"))).toEqual([]);
    expect(r.calls.filter((c) => / state push -force /.test(c))).toEqual([expect.stringMatching(/^terraform sbx \| -chdir=infra\/factory state push -force \S+\/factory\.tfstate$/)]);
    expect(summary(r.stdout)).toEqual(expect.arrayContaining(["state: moved, then put back as it was", "infra/sandbox plan: 1 create(s) or delete(s)"]));
    // A rerun moves the seven into the tenant state that is left, which holds no resource, and keeps its lineage, so
    // Terraform accepts the push.
    const lineage = (JSON.parse(readFileSync(join(repo.stub, "state-sandbox.json"), "utf8")) as { lineage: string }).lineage;
    emptyPlan(repo, "sandbox");
    const again = run(repo, "y\n");
    expect(again.status).toBe(0);
    expect(managed(join(repo.stub, "state-sandbox.json")).sort()).toEqual([...SEVEN].sort());
    expect((JSON.parse(readFileSync(join(repo.stub, "state-sandbox.json"), "utf8")) as { lineage: string }).lineage).toBe(lineage);
  }, TIMEOUT);

  it("SPEC-001-R242 puts both states back, and plans infra/sandbox no further, when infra/factory's plan creates or deletes", () => {
    const repo = makeRepo();
    const before = readFileSync(join(repo.stub, "state-factory.json"), "utf8");
    writeFileSync(join(repo.stub, "plan-factory.json"), '{"resource_changes":[{"change":{"actions":["delete"]}}]}');
    // A tenant plan that would fail is never reached.
    const r = run(repo, "y\n", { STUB_PLAN_FAILS: "sandbox" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("A plan creates or deletes resources, so both states were put back as they were.");
    expect(readFileSync(join(repo.stub, "state-factory.json"), "utf8")).toBe(before);
    expect(managed(join(repo.stub, "state-sandbox.json"))).toEqual([]);
    expect(r.calls.filter((c) => c.includes("-chdir=infra/sandbox plan "))).toEqual([]);
    expect(summary(r.stdout)).toEqual(expect.arrayContaining([
      "state: moved, then put back as it was", "infra/factory plan: 1 create(s) or delete(s)", "infra/sandbox plan: not planned",
    ]));
  }, TIMEOUT);

  it("SPEC-001-R242 stops and names the saved state when it cannot put infra/factory's state back", () => {
    const repo = makeRepo();
    writeFileSync(join(repo.stub, "plan-sandbox.json"), '{"resource_changes":[{"change":{"actions":["create"]}}]}');
    const r = run(repo, "y\n", { STUB_FORCE_FAILS: "1" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("Could not put infra/factory's state back: Error: state lock");
    expect(r.out).toMatch(/It is saved in \S+\/factory\.tfstate\./);
    expect(r.calls.filter((c) => c.includes(" state rm "))).toEqual([]);
    expect(summary(r.stdout)).toEqual(expect.arrayContaining([
      "result: stopped: Could not put infra/factory's state back: Error: state lock", "state: moved the seven to infra/sandbox",
    ]));
  }, TIMEOUT);

  it("SPEC-001-R242 says how many of the seven each state holds when it refuses states in neither form", () => {
    // Both hold the seven, as after a run that stopped between its two writes.
    const repo = makeRepo([...FACTORY_ONLY, ...SEVEN], SEVEN);
    const r = run(repo, "y\n");
    expect(r.status).toBe(1);
    expect(summary(r.stdout)).toContain("state: infra/factory holds 7 of the seven; infra/sandbox 7, of 7 in all");
  }, TIMEOUT);

  it("SPEC-001-R225 names no account ID in the summary, even in a saved-state path that holds one", () => {
    const repo = makeRepo();
    const tmp = join(repo.stub, ACCOUNT);
    mkdirSync(tmp);
    const r = run(repo, "y\n", { TMPDIR: tmp });
    expect(r.status).toBe(0);
    expect(r.stdout.slice(0, r.stdout.indexOf("--- split-stacks.sh summary"))).toContain(ACCOUNT);
    expect(summary(r.stdout).find((line) => line.startsWith("saved states: "))).toMatch(/\/<account>\/split-stacks-saved\.\w+$/);
    expect(summary(r.stdout).join("\n")).not.toContain(ACCOUNT);
  }, TIMEOUT);

  it("SPEC-001-R242 moves nothing back on a rerun whose plan creates or deletes, and exits 1", () => {
    const repo = makeRepo(FACTORY_ONLY, SEVEN);
    writeFileSync(join(repo.stub, "plan-factory.json"), '{"resource_changes":[{"change":{"actions":["create"]}}]}');
    const r = run(repo);
    expect(r.status).toBe(1);
    expect(r.out).toContain("A plan creates or deletes resources, so the split is not complete. Nothing was applied.");
    expect(writes(r.calls)).toEqual([]);
  }, TIMEOUT);

  it("SPEC-001-R242 stops with exit 1 when a plan fails, keeping the split so a rerun plans again", () => {
    const repo = makeRepo();
    const r = run(repo, "y\n", { STUB_PLAN_FAILS: "sandbox" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("terraform plan failed in infra/sandbox. Run this again to plan again.");
    expect(summary(r.stdout)).toEqual(expect.arrayContaining(["state: moved the seven to infra/sandbox", "infra/sandbox plan: failed"]));
    expect(managed(join(repo.stub, "state-sandbox.json"))).toHaveLength(7);
  }, TIMEOUT);

  it("SPEC-001-R242 takes the seven out of the tenant's state again when the factory's state cannot be written", () => {
    const repo = makeRepo();
    const before = readFileSync(join(repo.stub, "state-factory.json"), "utf8");
    const r = run(repo, "y\n", { STUB_PUSH_FAILS: "factory" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("Cannot write infra/factory's state: Error acquiring the state lock");
    expect(readFileSync(join(repo.stub, "state-factory.json"), "utf8")).toBe(before);
    expect(managed(join(repo.stub, "state-sandbox.json"))).toEqual([]);
    expect(r.calls.filter((c) => c.includes(" plan "))).toEqual([]);
    expect(summary(r.stdout)).toContain("state: not moved: infra/factory's state was not written, and the seven left infra/sandbox's again");
  }, TIMEOUT);

  it.each([
    ["the answer is no", "n\n", () => undefined, "You chose not to go ahead."],
    ["the states are in neither form", "y\n", (repo: Repo) => {
      writeFileSync(join(repo.stub, "state-factory.json"), JSON.stringify(state([...FACTORY_ONLY, ...SEVEN.slice(0, 3)])));
      writeFileSync(join(repo.stub, "state-sandbox.json"), JSON.stringify(state(SEVEN.slice(3))));
    }, "The states are neither before nor after the split, so this moves nothing."],
    ["the working tree is not clean", "y\n", (repo: Repo) => writeFiles(repo.work, { "infra/factory/main.tf": "# edited\n" }),
      "The working tree is not clean."],
    ["HEAD is not origin/main", "y\n", (repo: Repo) => {
      writeFiles(repo.work, { "x.txt": "x\n" });
      git(repo, "add", "x.txt");
      git(repo, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "ahead");
    }, "HEAD is not origin/main."],
    ["the profile has no working credentials", "y\n", (repo: Repo) => { repo.env["STUB_NO_CREDS"] = "1"; },
      "Profile sbx has no working credentials: The SSO session has expired"],
    ["AWS credentials are set in the environment", "y\n", (repo: Repo) => { repo.env["AWS_ACCESS_KEY_ID"] = "AKIASTUB"; },
      "AWS credentials are set in the environment"],
  ])("SPEC-001-R242 refuses and changes nothing when %s", (_, input, setup, message) => {
    const repo = makeRepo();
    setup(repo);
    const factory = readFileSync(join(repo.stub, "state-factory.json"), "utf8");
    const r = run(repo, input);
    expect(r.status).toBe(1);
    expect(r.out).toContain(message);
    expect(r.out).toContain("Nothing changed.");
    expect(writes(r.calls)).toEqual([]);
    expect(r.calls.filter((c) => c.includes(" plan "))).toEqual([]);
    expect(readFileSync(join(repo.stub, "state-factory.json"), "utf8")).toBe(factory);
    expect(summary(r.stdout)[1]).toMatch(/^result: refused, nothing changed: /);
  }, TIMEOUT);

  it("SPEC-001-R242 split-stacks.sh needs SANDBOX_PROFILE, is executable, parses, and keeps to bash 3.2", () => {
    const repo = makeRepo();
    delete repo.env["SANDBOX_PROFILE"];
    const r = run(repo);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage: SANDBOX_PROFILE=<profile> scripts/bootstrap/split-stacks.sh");
    expect(r.calls).toEqual([]);
    expect(statSync(script).mode & 0o111).not.toBe(0);
    expect(spawnSync("bash", ["-n", script]).status).toBe(0);
    const text = readFileSync(script, "utf8");
    expect(text.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(text).toContain("\nset -euo pipefail\n");
    const code = text.split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");
    const bash4 = [/\bmapfile\b/, /\breadarray\b/, /\b(?:declare|local|typeset) -[a-zA-Z]*[An]/, /\$\{[^}]*(?:,,|\^\^)\}/, /\$\{[A-Za-z_][A-Za-z_0-9]*[,^]\}/,
      /\bcoproc\b/, /\|&/, /&>>/, /;;&/, /\bwait -n\b/, /\$\{[^}]*@[QEPAaKUuL]\}/, /\bEPOCH(?:SECONDS|REALTIME)\b/];
    for (const feature of bash4) expect([String(feature), feature.test(code)]).toEqual([String(feature), false]);
    expect(code).not.toMatch(/^\s*(?:eval|source|\.)\s/m);
    expect(code).not.toMatch(/terraform[^\n]*\b(apply|destroy|import)\b/);
  }, TIMEOUT);
});
