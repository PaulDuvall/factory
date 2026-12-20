import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { commitRecord } from "../scripts/receipt.ts";

describe("SPEC-001 receipt, slice 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "receipt-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" }).trim();
  const cli = (...args: string[]) => spawnSync("node", [resolve("scripts/receipt.ts"), ...args], { cwd: dir, encoding: "utf8" });

  it("SPEC-001-R45 records the commit's Spec and Agent trailers as reported, unfolding a folded trailer into one line, and never its model", () => {
    git("init", "-q", "-b", "main");
    git("commit", "-q", "--allow-empty", "-m", "agent change", "--trailer", "Spec: SPEC-001-R45", "--trailer", "Spec: SPEC-001-R50", "--trailer", "Agent: Claude\n Code", "--trailer", "Model: claude-opus-5-5");
    const agent = git("rev-parse", "HEAD");
    expect(commitRecord(agent, dir)).toEqual({ commit: agent, spec_ids: ["SPEC-001-R45", "SPEC-001-R50"], agent: "Claude Code", model: "not recorded" });
    expect(cli("predicate", agent).stdout).toBe(`${JSON.stringify({ commits: [commitRecord(agent, dir)] })}\n`);
    git("commit", "-q", "--allow-empty", "-m", "owner change");
    const owner = git("rev-parse", "HEAD");
    expect(commitRecord(owner, dir)).toEqual({ commit: owner, spec_ids: [], agent: "none reported", model: "not recorded" });
    expect(() => commitRecord("HEAD", dir)).toThrow("not a full commit SHA: HEAD");
    expect(() => commitRecord("0".repeat(40), dir)).toThrow("git cannot read commit");
    expect([cli("predicate", "0".repeat(40)).status, cli().status]).toEqual([1, 1]);
  });

  it("SPEC-001-R48 is on hold with the build and attest jobs until backlog factory-vrf: no workflow builds the artifact or signs an attestation", () => {
    const workflows = ".github/workflows";
    const texts = readdirSync(workflows).filter((f) => f.endsWith(".yml")).map((f) => [f, readFileSync(join(workflows, f), "utf8")] as const);
    expect(texts.filter(([, text]) => /actions\/attest|function\.zip/.test(text)).map(([f]) => f)).toEqual([]);
  });
});
