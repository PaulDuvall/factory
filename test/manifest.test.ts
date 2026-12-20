import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  CheckFailure, FLOORS, MANIFEST, ORDER, exportsOf, floorFailure, floorsFields, idMatcher, loadManifest, manifestCheck, manifestFields, protectedPaths, readManifest, requirementIds, reservedPaths, scopeCheck,
  signatureId, taskCheck, traceCheck, type Manifest,
} from "../scripts/checks.ts";
import { agentPrompt, commitMessage, editRules, scopeRefusal } from "../scripts/ci/producer.ts";

const CHECKS = join(process.cwd(), "scripts/checks.ts");
const SLOW = 30_000;
const read = (path: string) => readFileSync(path, "utf8");
const TENANT_TEXT = read(MANIFEST);
const TENANT = loadManifest();
const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});
const tempDir = (prefix: string) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
};

// A tenant with no deploy, another specs directory and ID scheme, and the test-title adapter (backlog factory-mfs).
const OTHER = {
  version: 1,
  specs: { dir: "requirements/", id: "REQ-\\d+" },
  trace: { adapter: "test-titles" },
  edit_scope: ["lib/", "tests/", "README.md"],
  protected_paths: "requirements/protected-paths.txt",
  approvers: "approvers.txt",
  allowlist: "allowed-deps.txt",
  sca_exceptions: "requirements/sca-exceptions.toml",
  checks: {
    install: { run: ["npm", "ci", "--ignore-scripts"] },
    lint: { run: ["node_modules/.bin/eslint", ".", "--format", "json"], format: "eslint-json" },
    typecheck: { run: ["node_modules/.bin/tsc", "--noEmit"], format: "tsc" },
    test: { run: ["node_modules/.bin/vitest", "run", "--reporter=json", "--outputFile={report}"], format: "vitest-json" },
    mutation: { run: ["node_modules/.bin/stryker", "run"], format: "stryker" },
  },
  thresholds: { mutation_break: 97 },
  iac: [],
  deploy: "none",
};
// A tenant that sets every field: trailers and tags, all five tenant checks, a build and a deploy. It is this repository's
// manifest before backlog factory-mov moved the export app to the reference tenant.
const FULL = {
  version: 1,
  specs: { dir: "specs/", id: "SPEC-\\d{3}-R\\d+" },
  trace: { adapter: "trailers-and-tags", trailer_paths: ["src/", "test/"], tagged_exports: ["src/"] },
  edit_scope: ["src/", "test/", "docs/", "traceability.md"],
  protected_paths: "specs/protected-paths.txt",
  approvers: "approvers.txt",
  allowlist: "allowed-deps.txt",
  sca_exceptions: "specs/sca-exceptions.toml",
  checks: {
    install: { run: ["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"] },
    lint: { run: ["node_modules/.bin/eslint", ".", "--format", "json"], format: "eslint-json" },
    typecheck: { run: ["node_modules/.bin/tsc", "--noEmit", "-p", "."], format: "tsc" },
    test: { run: ["node_modules/.bin/vitest", "run", "--reporter=json", "--outputFile={report}"], format: "vitest-json" },
    mutation: { run: ["node_modules/.bin/stryker", "run"], format: "stryker" },
  },
  thresholds: { mutation_break: 95 },
  iac: ["infra/factory", "infra/sandbox", "infra/org"],
  build: { artifact: "dist/function.zip" },
  deploy: { terraform: "infra/sandbox", paths: ["src", "infra/sandbox", "tsconfig.json", "package.json", "package-lock.json"] },
};
type Json = Record<string, unknown>;
// FULL with `change` applied: a value replaces the field at its dotted path, undefined removes it.
function changed(change: Record<string, unknown>, base: Json = structuredClone(FULL) as Json): Json {
  const copy = structuredClone(base);
  for (const [path, value] of Object.entries(change)) {
    const keys = path.split(".");
    const last = keys.pop() ?? "";
    const parent = keys.reduce<Json>((o, k) => o[k] as Json, copy);
    if (value === undefined) delete parent[last];
    else parent[last] = value;
  }
  return copy;
}
const fieldsOf = (value: unknown) => {
  const r = manifestFields(value);
  return typeof r === "string" ? r : "ok";
};
const manifestFailure = (files: Record<string, string>): string | undefined => {
  try {
    readManifest((path) => files[path]);
    return undefined;
  } catch (err) {
    if (err instanceof CheckFailure && err.check === "manifest") return err.id;
    throw err;
  }
};
const failureOf = (run: () => void): string | undefined => {
  try {
    run();
    return undefined;
  } catch (err) {
    if (err instanceof CheckFailure) return err.message;
    throw err;
  }
};

describe("SPEC-001 tenant manifest and floors (backlog factory-mfs)", () => {
  it("SPEC-001-R239 runs the manifest check first, and this repository's manifest holds this tenant's facts", () => {
    expect(ORDER[0]).toBe("manifest");
    expect([TENANT.specs, TENANT.edit_scope, TENANT.protected_paths, TENANT.approvers, TENANT.allowlist, TENANT.sca_exceptions, TENANT.iac]).toEqual([
      { dir: "specs/", id: "SPEC-\\d{3}-R\\d+" }, ["src/", "test/", "docs/", "traceability.md"], "specs/protected-paths.txt", "approvers.txt",
      "allowed-deps.txt", "specs/sca-exceptions.toml", ["infra/factory", "infra/sandbox", "infra/org"],
    ]);
    // Since backlog factory-mov: test titles only, no mutation check, and no build or deploy (SPEC-001-R40, R240).
    const raw = JSON.parse(TENANT_TEXT) as Json;
    expect([TENANT.trace, Object.keys(TENANT.checks), raw["build"], raw["deploy"]]).toEqual([{ adapter: "test-titles" }, ["install", "lint", "typecheck", "test"], undefined, "none"]);
    expect(TENANT.thresholds.mutation_break).toBe(JSON.parse(read("stryker.config.json")).thresholds.break);
    expect(fieldsOf(FULL)).toBe("ok");
    const r = spawnSync(process.execPath, [CHECKS, "manifest"], { encoding: "utf8" });
    expect([r.status, r.stdout]).toEqual([0, ""]);
  });

  it("SPEC-001-R239 holds for a tenant with no deploy, another ID scheme and the test-title adapter", () => {
    expect(fieldsOf(OTHER)).toBe("ok");
    expect(idMatcher(OTHER).test("REQ-12")).toBe(true);
    expect(idMatcher(OTHER).test("SPEC-014-R1")).toBe(false);
    expect(fieldsOf({ ...OTHER, deploy: { terraform: "infra", paths: ["lib"] } })).toBe("build.artifact");
    expect(fieldsOf({ ...OTHER, build: { artifact: "dist/a.zip" } })).toBe("ok");
    for (const id of ["R\\d+-\\d{2}", "REQ-\\d+|SPEC-\\d{3}-R\\d+", "a.b_c-1", "\\d{12}"]) expect([id, fieldsOf({ ...OTHER, specs: { dir: "r/", id } })]).toEqual([id, "ok"]);
  });

  it("SPEC-001-R239 matches requirement IDs by the manifest's form, with no regular expression built from it", () => {
    const form = "REQ-\\d+|SPEC-\\d{3}-R\\d+";
    expect(["REQ-1", "REQ-120", "SPEC-014-R7", "SPEC-14-R7", "REQ-", "REQ-1a", "XREQ-1", "SPEC-014-R"].map((id) => idMatcher({ specs: { dir: "r/", id: form } }).test(id)))
      .toEqual([true, true, true, false, false, false, false, false]);
    expect(requirementIds("| REQ-1 | a |\n| REQ-1. | b |\n| SPEC-001-R2 | c |\nREQ-9\n| REQ-3 |x|\n|REQ-4 | d |\n", form)).toEqual(["REQ-1", "SPEC-001-R2", "REQ-3"]);
    const source = "/**\n * @requirement REQ-12.\n * @requirement SPEC-001-R3, @requirement none\n */\nexport const x = 1;\nexport const y = 2;\n";
    expect(exportsOf(source, form)).toEqual([{ name: "x", tags: ["REQ-12", "SPEC-001-R3"] }, { name: "y", tags: [] }]);
    expect(idMatcher({ specs: { dir: "r/", id: "R\\d{2}" } }).test("R123")).toBe(false);
  });

  it("SPEC-001-R239 fails a missing file, or one that holds no JSON object, as tenant.json unreadable", () => {
    for (const text of [undefined, "", "{", "[]", "null", "1", '"x"']) {
      expect([text, manifestFailure(text === undefined ? {} : { [MANIFEST]: text })]).toEqual([text, "tenant.json unreadable"]);
    }
  });

  it("SPEC-001-R239 names the first field that is missing, breaks its rule or is not in the table, by its dotted path", () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ extra: 1 }, "extra"], [{ version: 2 }, "version"], [{ version: undefined }, "version"], [{ specs: "specs/" }, "specs"],
      [{ "specs.extra": 1 }, "specs.extra"], [{ "specs.dir": "specs" }, "specs.dir"], [{ "specs.dir": "../specs/" }, "specs.dir"],
      [{ "specs.id": "^SPEC-\\d+$" }, "specs.id"], [{ "specs.id": "\\d*" }, "specs.id"], [{ "specs.id": "(" }, "specs.id"], [{ "specs.id": 1 }, "specs.id"],
      [{ trace: undefined }, "trace"], [{ "trace.adapter": "titles" }, "trace.adapter"], [{ "trace.trailer_paths": [] }, "trace.trailer_paths"],
      [{ "trace.tagged_exports": ["src"] }, "trace.tagged_exports"], [{ "trace.adapter": "test-titles" }, "trace.trailer_paths"],
      [{ edit_scope: [] }, "edit_scope"], [{ edit_scope: ["src/", ".npmrc"] }, "edit_scope"], [{ edit_scope: ["src/", "src/"] }, "edit_scope"],
      [{ edit_scope: ["docs/.hidden/"] }, "edit_scope"], [{ protected_paths: "specs/" }, "protected_paths"], [{ approvers: "/approvers.txt" }, "approvers"],
      [{ allowlist: undefined }, "allowlist"], [{ sca_exceptions: "specs/sca.yaml" }, "sca_exceptions"], [{ checks: [] }, "checks"],
      [{ "checks.deploy": { run: ["x"] } }, "checks.deploy"], [{ "checks.install.format": "npm" }, "checks.install.format"],
      [{ "checks.lint.run": [] }, "checks.lint.run"], [{ "checks.lint.run": ["eslint", ""] }, "checks.lint.run"], [{ "checks.lint.run": "eslint ." }, "checks.lint.run"],
      [{ "checks.lint.format": "json" }, "checks.lint.format"], [{ "checks.lint.format": undefined }, "checks.lint.format"],
      [{ "checks.test.run": ["vitest", "run"] }, "checks.test.run"], [{ "checks.mutation.shell": true }, "checks.mutation.shell"],
      [{ "thresholds.mutation_break": 101 }, "thresholds.mutation_break"], [{ "thresholds.mutation_break": 95.5 }, "thresholds.mutation_break"],
      [{ "thresholds.break": 95 }, "thresholds.break"], [{ iac: ["infra/sandbox/"] }, "iac"], [{ "build.artifact": "dist/" }, "build.artifact"],
      [{ build: undefined }, "build.artifact"], [{ deploy: "yes" }, "deploy"], [{ deploy: undefined }, "deploy"], [{ "deploy.paths": [] }, "deploy.paths"],
      [{ "deploy.terraform": "infra/sandbox/" }, "deploy.terraform"], [{ "deploy.region": "x" }, "deploy.region"],
      // A pattern that closes the group the checks wrap it in; a key the table does not name before a bad adapter; build before deploy.
      [{ "specs.id": "a)|(b" }, "specs.id"], [{ trace: { adapter: "x", extra: 1 } }, "trace.extra"], [{ build: undefined, deploy: undefined }, "build.artifact"],
      // Only literals, \d, \d{n} and \d+ between top-level |, with no digit after \d+.
      [{ "specs.id": "R\\w+" }, "specs.id"], [{ "specs.id": "R\\d+\\d" }, "specs.id"], [{ "specs.id": "R\\d+0" }, "specs.id"], [{ "specs.id": "A||B" }, "specs.id"],
      [{ "specs.id": "R\\d{0}" }, "specs.id"], [{ "specs.id": "R\\d{3}+" }, "specs.id"], [{ "specs.id": "R|" }, "specs.id"], [{ "specs.id": "(a+)+b" }, "specs.id"],
    ];
    for (const [change, field] of cases) expect([change, fieldsOf(changed(change))]).toEqual([change, field]);
    expect(fieldsOf(changed({ "checks.mutation": undefined }))).toBe("ok");
    expect(fieldsOf(changed({ deploy: "none", build: undefined }))).toBe("ok");
    expect(manifestFailure({ [MANIFEST]: JSON.stringify(changed({ "specs.id": "" })) })).toBe("tenant.json specs.id");
  });

  it("SPEC-001-R239 fails an edit_scope entry over or under the specs directory, tasks/, the approvers file or a protected path, ignoring case", () => {
    const list = ".github/\nscripts/checks.ts\n";
    const policy = [["tenant.json"], ["floors.json"], ["allowed-deps.txt"], ["specs"], ["TASKS"], ["specs/protected-paths.txt"]];
    for (const scope of [["specs/"], ["Specs/x.md"], ["tasks/"], ["approvers.txt"], ["scripts/"], ["scripts/checks.ts"], [".github/"], ["SCRIPTS/CHECKS.TS"], ...policy]) {
      const text = JSON.stringify(changed({ edit_scope: scope }));
      expect([scope, manifestFailure({ [MANIFEST]: text, "specs/protected-paths.txt": list })]).toEqual([scope, "tenant.json edit_scope"]);
    }
    expect(manifestFailure({ [MANIFEST]: TENANT_TEXT, "specs/protected-paths.txt": list })).toBeUndefined();
    expect(manifestFailure({ [MANIFEST]: JSON.stringify(changed({ edit_scope: ["scripts/"] })), "specs/protected-paths.txt": ".github/\n" })).toBeUndefined();
    // Policy files the manifest moves into the edit scope: the allowlist, the SCA exceptions and their evidence, the protected-path file.
    for (const change of [{ allowlist: "docs/allow.txt" }, { sca_exceptions: "docs/sca.toml" }, { sca_exceptions: "lib/sca.toml", edit_scope: ["lib/sca.md"] },
      { protected_paths: "docs/protect.txt" }]) {
      expect([change, manifestFailure({ [MANIFEST]: JSON.stringify(changed(change)) })]).toEqual([change, "tenant.json edit_scope"]);
    }
  });

  it("SPEC-001-R239 makes every check that reads the manifest print the manifest check's line", () => {
    const dir = tempDir("manifest-readers-");
    execFileSync("git", ["init", "-q"], { cwd: dir });
    writeFileSync(join(dir, MANIFEST), JSON.stringify(changed({ "specs.dir": "specs" })));
    for (const check of ["allowlist", "install", "lint", "typecheck", "iac", "sca", "trace", "test", "mutation", "signatures"]) {
      const r = spawnSync(process.execPath, [CHECKS, check], { cwd: dir, encoding: "utf8" });
      expect([check, r.status, r.stdout]).toEqual([check, 1, "CHECK manifest FAILED: tenant.json specs.dir\n"]);
    }
  }, SLOW);

  it("SPEC-001-R241 runs the manifest's install command and reads its allowlist, iac and SCA exceptions paths", () => {
    const dir = tempDir("manifest-paths-");
    const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: dir, encoding: "utf8" });
    git("init", "-q");
    mkdirSync(join(dir, "deps"));
    const files = { "package.json": '{"dependencies":{"left-pad":"1.0.0"}}\n', "deps/allowed.txt": "vitest\n", "deps/sca.toml": "garbage\n" };
    for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
    git("add", "package.json");
    const tenant = (install: string) =>
      writeFileSync(join(dir, MANIFEST), JSON.stringify(changed({ "checks.install.run": ["node", "-e", install], allowlist: "deps/allowed.txt", iac: [], sca_exceptions: "deps/sca.toml" })));
    const run = (check: string) => {
      const r = spawnSync(process.execPath, [CHECKS, check], { cwd: dir, encoding: "utf8" });
      return [check, r.status, r.stdout];
    };
    tenant("process.exit(3)");
    expect(run("install")).toEqual(["install", 1, "CHECK install FAILED: package-lock.json\n"]);
    expect(run("allowlist")).toEqual(["allowlist", 1, "CHECK allowlist FAILED: left-pad\n"]);
    expect(run("iac")).toEqual(["iac", 0, ""]);
    expect(run("sca")).toEqual(["sca", 1, "CHECK sca FAILED: exceptions file line 1\n"]);
    tenant("0");
    writeFileSync(join(dir, "deps/allowed.txt"), "left-pad\n");
    expect([run("install"), run("allowlist")]).toEqual([["install", 0, ""], ["allowlist", 0, ""]]);
  }, SLOW);

  // An unsigned repository whose first commit is the signatures baseline, so every later commit is judged.
  function signedFrom(files: Record<string, string>) {
    const dir = realpathSync(tempDir("manifest-sig-"));
    const repo = join(dir, "repo");
    mkdirSync(repo);
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" }).trim();
    const put = (changes: Record<string, string>) => {
      for (const [path, text] of Object.entries(changes)) {
        mkdirSync(dirname(join(repo, path)), { recursive: true });
        writeFileSync(join(repo, path), text);
      }
      git("add", "-A");
      git("commit", "-q", "-m", "change");
    };
    git("init", "-q", "-b", "main");
    put({ "approvers.txt": "t@example.invalid sk-ssh-ed25519@openssh.com AAAA\n", ...files });
    const base = git("rev-parse", "HEAD");
    const source = read("scripts/checks.ts");
    writeFileSync(join(dir, "checks.ts"), source.replace(/^export const SIGNATURES_BASELINE = "[0-9a-f]{40}";$/m, `export const SIGNATURES_BASELINE = "${base}";`));
    const check = (changes: Record<string, string>) => {
      git("reset", "-q", "--hard", base);
      put(changes);
      const r = spawnSync(process.execPath, [join(dir, "checks.ts"), "signatures"], { cwd: repo, encoding: "utf8" });
      return [r.status, r.stdout.trim()];
    };
    return check;
  }

  it("SPEC-001-R241 judges each commit by the manifest as of its parent, so a commit cannot name a new protected-path or approvers file", () => {
    const check = signedFrom({ [MANIFEST]: TENANT_TEXT, "specs/protected-paths.txt": ".github/\ntasks/\ntenant.json\n", "specs/a.md": "a\n" });
    expect(check({ "src/a.ts": "x\n" })).toEqual([0, ""]);
    const guard = { "guard.txt": ".github/\ntasks/\ntenant.json\n" };
    expect(check({ [MANIFEST]: JSON.stringify(changed({ protected_paths: "guard.txt" })), ...guard, ".github/x.yml": "x\n" }))
      .toEqual([1, "CHECK signatures FAILED: unsigned change to .github/"]);
    expect(check({ [MANIFEST]: JSON.stringify(changed({ approvers: "mine.txt" })), "mine.txt": "me@example.invalid sk-ssh-ed25519@openssh.com AAAB\n" }))
      .toEqual([1, "CHECK signatures FAILED: unsigned change to tenant.json"]);
    expect(check({ [MANIFEST]: JSON.stringify(changed({ edit_scope: ["src/", "test/"] })) })).toEqual([1, "CHECK signatures FAILED: unsigned change to tenant.json"]);
  }, SLOW);

  it("SPEC-001-R241 guards the other tenant's specs directory and protected-path file, and not this repository's specs/", () => {
    const other = { ...OTHER, protected_paths: "policy/protected.txt" };
    const check = signedFrom({ [MANIFEST]: JSON.stringify(other), "policy/protected.txt": ".github/\n", "requirements/REQ-core.md": "| REQ-1 | one |\n" });
    expect(check({ "specs/x.md": "x\n", "lib/a.ts": "x\n" })).toEqual([0, ""]);
    expect(check({ "requirements/REQ-core.md": "x\n" })).toEqual([1, "CHECK signatures FAILED: unsigned change to requirements/"]);
    expect(check({ "policy/protected.txt": "\n" })).toEqual([1, "CHECK signatures FAILED: unsigned change to policy/protected.txt"]);
    expect(check({ ".github/x.yml": "x\n" })).toEqual([1, "CHECK signatures FAILED: unsigned change to .github/"]);
  }, SLOW);

  it("SPEC-001-R240 holds this repository's manifest to the floors: four tenant checks, a mutation break of 95, three protected paths", () => {
    const floors = floorsFields(JSON.parse(read(FLOORS)));
    expect(floors).toEqual({ tenant_checks: ["install", "lint", "typecheck", "test"], mutation_break: 95, protected_paths: ["tenant.json", "tasks/", ".github/"] });
    if (typeof floors === "string") return;
    const list = protectedPaths(read("specs/protected-paths.txt"));
    expect(list).toEqual(expect.arrayContaining(["tenant.json", "floors.json", "tasks/", ".github/"]));
    expect(floorFailure(TENANT, floors, list)).toBeUndefined();
    const other = manifestFields(OTHER) as Manifest;
    expect(floorFailure(other, floors, ["tenant.json", "tasks/", ".github/"])).toBeUndefined();
  });

  it("SPEC-001-R240 names the first floor broken: a dropped tenant check, a lower mutation break, then an unprotected floor path", () => {
    const floors = { tenant_checks: ["install", "lint", "typecheck", "test", "mutation"] as const, mutation_break: 95, protected_paths: ["tenant.json", "tasks/", ".github/"] };
    const f = { ...floors, tenant_checks: [...floors.tenant_checks] };
    const list = ["tenant.json", "tasks/", ".github/"];
    const without = (change: Record<string, unknown>) => manifestFields(changed(change)) as Manifest;
    expect(floorFailure(without({ "checks.mutation": undefined, "checks.lint": undefined }), f, list)).toBe("floor tenant_checks lint");
    expect(floorFailure(without({ "thresholds.mutation_break": 90, "checks.test": undefined }), f, list)).toBe("floor tenant_checks test");
    expect(floorFailure(without({ "thresholds.mutation_break": 94 }), f, list)).toBe("floor thresholds.mutation_break 95");
    expect(floorFailure(without({ "thresholds.mutation_break": 100 }), f, list)).toBeUndefined();
    const full = manifestFields(FULL) as Manifest;
    expect(floorFailure(full, f, ["tasks/", ".github/"])).toBe("floor protected_paths tenant.json");
    expect(floorFailure(full, f, ["tenant.json", "tasks/x.task.md", ".github/"])).toBe("floor protected_paths tasks/");
    expect(floorFailure(full, { ...f, protected_paths: [".github/workflows/"] }, [".github/"])).toBeUndefined();
    expect(floorFailure(without({ "checks.mutation": undefined }), { ...f, tenant_checks: ["install"] }, list)).toBeUndefined();
  });

  it("SPEC-001-R240 fails floors that are missing, hold no JSON object or break a rule, and prints one line from the manifest check", () => {
    expect([undefined, [], { version: 1 }].map((v) => floorsFields(v))).toEqual(["unreadable", "unreadable", "tenant_checks"]);
    const good = JSON.parse(read(FLOORS)) as Json;
    expect([
      floorsFields({ ...good, extra: 1 }), floorsFields({ ...good, version: 2 }), floorsFields({ ...good, tenant_checks: ["deploy"] }),
      floorsFields({ ...good, tenant_checks: ["lint", "lint"] }), floorsFields({ ...good, thresholds: { mutation_break: -1 } }),
      floorsFields({ ...good, thresholds: { break: 95 } }), floorsFields({ ...good, protected_paths: ["../x"] }),
    ]).toEqual(["extra", "version", "tenant_checks", "tenant_checks", "thresholds.mutation_break", "thresholds.break", "protected_paths"]);
    const dir = tempDir("manifest-check-");
    const run = (files: Record<string, string | undefined>, check = "manifest") => {
      for (const [path, text] of Object.entries(files)) {
        if (text === undefined) rmSync(join(dir, path), { force: true });
        else writeFileSync(join(dir, path), text);
      }
      const r = spawnSync(process.execPath, [CHECKS, check], { cwd: dir, encoding: "utf8" });
      return [r.status, r.stdout];
    };
    mkdirSync(join(dir, "specs"));
    expect(run({})).toEqual([1, "CHECK manifest FAILED: tenant.json unreadable\n"]);
    // The floors come from the factory's checkout, beside scripts/checks.ts, so a floors.json in the tenant changes nothing (SPEC-001-R241).
    expect(run({ [MANIFEST]: TENANT_TEXT, [FLOORS]: JSON.stringify({ ...good, protected_paths: [] }) })).toEqual([1, "CHECK manifest FAILED: floor protected_paths tenant.json\n"]);
    expect(run({ "specs/protected-paths.txt": "tenant.json\ntasks/\n.github/\n" })).toEqual([0, ""]);
    expect(run({ [MANIFEST]: JSON.stringify(changed({ "thresholds.mutation_break": 90 })) })).toEqual([1, "CHECK manifest FAILED: floor thresholds.mutation_break 95\n"]);
    expect(run({ [FLOORS]: JSON.stringify({ ...good, tenant_checks: ["install"] }), [MANIFEST]: JSON.stringify(changed({ "checks.typecheck": undefined, "checks.mutation": undefined })) }))
      .toEqual([1, "CHECK manifest FAILED: floor tenant_checks typecheck\n"]);
    // A tenant check the manifest leaves out passes without running; the manifest check is what fails it while the floors require it.
    expect(run({}, "mutation")).toEqual([0, ""]);
    const factory = tempDir("manifest-factory-");
    const withFloors = (text: string | undefined) => {
      if (text === undefined) rmSync(join(factory, FLOORS), { force: true });
      else writeFileSync(join(factory, FLOORS), text);
      return () => manifestCheck(dir, factory);
    };
    expect(withFloors(undefined)).toThrow(new CheckFailure("manifest", "floors.json unreadable"));
    expect(withFloors("[]")).toThrow(new CheckFailure("manifest", "floors.json unreadable"));
    expect(withFloors(JSON.stringify({ ...good, version: 2 }))).toThrow(new CheckFailure("manifest", "floors.json version"));
    expect(withFloors(read(FLOORS))).toThrow(new CheckFailure("manifest", "floor tenant_checks typecheck"));
    expect(withFloors(JSON.stringify({ ...good, tenant_checks: ["install"] }))).not.toThrow();
    expect(run({ [MANIFEST]: JSON.stringify(changed({ "specs.dir": "specs" })) }, "allowlist")).toEqual([1, "CHECK manifest FAILED: tenant.json specs.dir\n"]);
  }, SLOW);

  describe("SPEC-001-R241 trace, task and scope against a synthetic manifest", () => {
    const dir = tempDir("manifest-tenant-");
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
    const commit = (message: string, files: Record<string, string>) => {
      for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
      git("add", "-A");
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-F", "-"],
        { cwd: dir, input: message, encoding: "utf8" });
      return git("rev-parse", "HEAD").trim();
    };
    const task = (requirements: string, produces: string) => `---\nrequirements: [${requirements}]\nproduces: [${produces}]\n---\nDo it.\n`;
    git("init", "-q", "-b", "main");
    commit("base\n\nSpec: REQ-1", {
      [MANIFEST]: JSON.stringify(OTHER),
      "requirements/REQ-core.md": "| ID | Requirement |\n|---|---|\n| REQ-1 | one |\n| REQ-10 | ten |\n",
      "requirements/protected-paths.txt": ".github/\n",
      "lib/a.ts": "export const a = 1;\n",
      "tasks/TASK-R.task.md": task("REQ-1", "lib/a.ts, tests/"),
      "tasks/TASK-OLD.task.md": task("SPEC-014-R1", "lib/a.ts"),
      "tasks/TASK-SRC.task.md": task("REQ-1", "src/a.ts"),
      "tasks/TASK-SPECS.task.md": task("REQ-1", "requirements/x.md"),
      "tasks/TASK-UN.task.md": task("REQ-9", "lib/a.ts"),
    });
    const fresh = () => {
      git("checkout", "-q", "-f", "-B", "work", "main");
      git("clean", "-qfdx");
    };

    it("SPEC-001-R241 traces the other specs directory and ID scheme, and the test-title adapter applies only rule (b)", () => {
      fresh();
      commit("no trailer", { "lib/b.ts": "export const untagged = 2;\n" });
      expect(failureOf(() => traceCheck(dir, () => "REQ-1 works\nREQ-10 works"))).toBeUndefined();
      expect(failureOf(() => traceCheck(dir, () => "REQ-10 works"))).toBe("CHECK trace FAILED: REQ-1 has no test");
      expect(failureOf(() => traceCheck(dir, () => "REQ-1 works\nREQ-100 works"))).toBe("CHECK trace FAILED: REQ-10 has no test");
      commit("tags", { [MANIFEST]: JSON.stringify({ ...OTHER, trace: { adapter: "trailers-and-tags", trailer_paths: ["lib/"], tagged_exports: ["lib/"] } }) });
      expect(failureOf(() => traceCheck(dir, () => "REQ-1 works\nREQ-10 works"))).toBe("CHECK trace FAILED: missing Spec trailer");
      fresh();
      commit("tagged\n\nSpec: REQ-1", { "lib/b.ts": "/** @requirement REQ-1 */\nexport const b = 2;\n" });
      commit("untagged\n\nSpec: REQ-10", { "lib/c.ts": "export const c = 3;\n" });
      commit("tags", { [MANIFEST]: JSON.stringify({ ...OTHER, trace: { adapter: "trailers-and-tags", trailer_paths: ["lib/"], tagged_exports: ["lib/"] } }) });
      expect(failureOf(() => traceCheck(dir, () => "REQ-1 works\nREQ-10 works"))).toBe("CHECK trace FAILED: export a has no requirement");
    }, SLOW);

    it("SPEC-001-R241 checks a task against the other ID scheme, specs directory and edit scope at the base", () => {
      const tasked = (id: string, files: Record<string, string> = {}) => {
        fresh();
        commit(`work\n\nTask: ${id}`, files);
        return failureOf(() => taskCheck([], dir));
      };
      expect(tasked("TASK-R")).toBeUndefined();
      expect(tasked("TASK-OLD")).toBe("CHECK task FAILED: TASK-OLD invalid requirements");
      expect(tasked("TASK-SRC")).toBe("CHECK task FAILED: TASK-SRC invalid produces");
      expect(tasked("TASK-SPECS")).toBe("CHECK task FAILED: TASK-SPECS invalid produces");
      expect(tasked("TASK-UN")).toBe("CHECK task FAILED: TASK-UN cites unapproved REQ-9");
      // The range's own manifest would admit SPEC-014-R1 and then find it unapproved; the base's rejects it first.
      const wider = { ...OTHER, specs: { dir: "requirements/", id: "REQ-\\d+|SPEC-\\d{3}-R\\d+" } };
      expect(tasked("TASK-OLD", { [MANIFEST]: JSON.stringify(wider) })).toBe("CHECK task FAILED: TASK-OLD invalid requirements");
    }, SLOW);

    it("SPEC-001-R241 holds a task's commits to the other edit scope and reserves the other specs directory, at the base", () => {
      const scoped = (files: Record<string, string>) => {
        fresh();
        commit("work\n\nTask: TASK-R\nSpec: REQ-1", files);
        return failureOf(() => scopeCheck([], dir));
      };
      expect(scoped({ "lib/a.ts": "export const a = 2;\n", "tests/a.test.ts": "x\n" })).toBeUndefined();
      expect(scoped({ "lib/a.ts": "export const a = 2;\n", "README.md": "x\n" })).toBe("CHECK scope FAILED: README.md");
      expect(scoped({ "requirements/REQ-core.md": "x\n" })).toBe("CHECK scope FAILED: requirements/REQ-core.md");
      // The manifest is outside the task's produces, and SPEC-001-R239 keeps it out of every edit scope.
      expect(scoped({ [MANIFEST]: JSON.stringify({ ...OTHER, edit_scope: ["lib/", "tests/", "README.md", "src/"] }), "lib/a.ts": "x\n" }))
        .toBe("CHECK scope FAILED: tenant.json");
    }, SLOW);

    it("SPEC-001-R241 gives the producer and the signatures check the other tenant's scope, specs directory and IDs", () => {
      const other = manifestFields(OTHER) as Manifest;
      expect(reservedPaths(other)).toEqual(["requirements/", "tasks/", "approvers.txt"]);
      expect(signatureId(["requirements/REQ-core.md"], [], other)).toBe("unsigned change to requirements/");
      expect(signatureId([".github/x.yml"], [".github/"], other)).toBe("unsigned change to .github/");
      expect(editRules(other.edit_scope)).toEqual(["Edit(lib/**)", "Edit(tests/**)", "Edit(README.md)"]);
      expect(agentPrompt("TASK-R", { requirements: ["REQ-1"], produces: ["lib/a.ts"], body: "Do it.\n" }, false, other.edit_scope))
        .toContain("- Change only files under lib/ or tests/, or README.md. Do not commit");
      const entry = (path: string) => ({ status: "A", mode: "100644", path });
      expect(["lib/a.ts", "src/a.ts", "requirements/x.md", ".github/x.yml"].map((p) => scopeRefusal([entry(p)], [".github/"], 10, ["lib/", "src/", "requirements/", ".github/"], other)))
        .toEqual([undefined, "outside scope src/a.ts", "protected path requirements/x.md", "protected path .github/x.yml"]);
      const url = "https://github.com/o/r/actions/runs/1";
      expect(commitMessage("TASK-R", ["REQ-1"], "Add it", url, idMatcher(other))).toContain("\nSpec: REQ-1\n");
      expect(() => commitMessage("TASK-R", ["SPEC-014-R7"], "Add it", url, idMatcher(other))).toThrow(/task requirements/);
    });
  });
});
